import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
    DATA_DIR,
    collectStocks,
    collectExchangeRate,
    collectRealEstate,
    closeActiveBrowsers,
} from './scripts/collectors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.disable('x-powered-by');
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT) || 3000;

const MINUTE = 60 * 1000;
// 갱신 주기: 환경변수(분)로 덮어쓸 수 있음
const JOBS = [
    // 주가: 장중 변동 반영. Yahoo API 호출이 가볍고 소스 자체가 약 15분 지연 시세
    { name: 'stocks', run: collectStocks, intervalMs: (Number(process.env.STOCK_INTERVAL_MIN) || 10) * MINUTE },
    // 환율: 변동폭이 작아 30분이면 충분
    { name: 'exchange', run: collectExchangeRate, intervalMs: (Number(process.env.EXCHANGE_INTERVAL_MIN) || 30) * MINUTE },
    // 부동산: 매물은 하루 단위로 바뀌고, Puppeteer 부하 + 차단 위험이 있어 길게
    { name: 'realEstate', run: collectRealEstate, intervalMs: (Number(process.env.REAL_ESTATE_INTERVAL_MIN) || 360) * MINUTE },
];

const status = {};
const timers = [];
let shuttingDown = false;

async function runJob(job) {
    if (shuttingDown) return;
    const s = status[job.name] ||= { running: false, lastSuccess: null, lastError: null };
    if (s.running) return; // 이전 수집이 아직 진행 중이면 건너뜀
    s.running = true;
    const started = Date.now();
    try {
        await job.run();
        s.lastSuccess = new Date().toISOString();
        s.lastError = null;
        console.log(`[Scheduler] ${job.name} done in ${((Date.now() - started) / 1000).toFixed(1)}s`);
    } catch (e) {
        s.lastError = e.message;
        console.error(`[Scheduler] ${job.name} failed:`, e.message);
    } finally {
        s.running = false;
    }
}

function startScheduler() {
    for (const job of JOBS) {
        console.log(`[Scheduler] ${job.name}: every ${job.intervalMs / MINUTE} min`);
        timers.push(setInterval(() => runJob(job), job.intervalMs));
    }
    // 서버 시작 시 1회 갱신. 가벼운 것부터, Puppeteer를 쓰는 부동산은 마지막에 순차 실행
    (async () => {
        for (const job of JOBS) {
            if (shuttingDown) break;
            await runJob(job);
        }
    })();
}

app.use((req, res, next) => {
    const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (xfProto === 'https') {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    } else if (xfProto === 'http' && req.headers.host) {
        const host = String(req.headers.host).replace(/[\r\n]/g, '');
        const safeUrl = req.originalUrl.startsWith('/') ? req.originalUrl : '/';
        res.redirect(301, `https://${host}${safeUrl}`);
        return;
    }
    next();
});
app.get('/robots.txt', (req, res) => {
    res.type('text/plain; charset=utf-8').send('User-agent: *\nDisallow: /\n');
});
// 최신 수집 데이터는 dist 빌드본보다 우선해서 public/data 에서 직접 제공
app.use('/data', express.static(DATA_DIR, { cacheControl: false, etag: true }));
app.get('/api/status', (req, res) => res.json(status));
app.use(express.static(path.join(__dirname, 'dist')));
app.get(/.*/, (req, res) => res.sendFile(path.join(__dirname, 'dist', 'index.html')));

const server = app.listen(PORT, HOST, () => {
    console.log(`Server running on http://${HOST}:${PORT}`);
    startScheduler();
});

async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Server] Received ${signal}, shutting down...`);
    for (const timer of timers) clearInterval(timer);
    timers.length = 0;

    await Promise.all([
        new Promise(resolve => server.close(() => resolve())),
        closeActiveBrowsers(),
    ]);
    process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
