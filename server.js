import express from 'express';
import puppeteer from 'puppeteer';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.static(path.join(__dirname, 'dist')));

let cachedData = null;
let lastFetchTime = 0;
const CACHE_DURATION = 10 * 60 * 1000; // 10분

const NAVER_URL = 'https://new.land.naver.com/complexes/114809?ms=37.478342,126.943897,19&a=APT:PRE&b=A1&e=RETAIL&g=180000&h=132&i=165&j=50&ad=true';
const HOGANG_URL = 'https://hogangnono.com/apt/aYXac/item-catalog';

async function scrapeNaver(page) {
    let rawData = null;
    page.on('response', async response => {
        if (response.url().includes('/api/articles/complex/114809') && response.request().method() === 'GET') {
            try {
                const json = await response.json();
                if (json.articleList && json.articleList.length > 0) rawData = json.articleList;
            } catch (e) { }
        }
    });

    console.log('[Naver] Navigating...');
    try { await page.goto(NAVER_URL, { waitUntil: 'networkidle2', timeout: 60000 }); }
    catch (e) { console.error('[Naver] Navigation error:', e.message); }

    if (!rawData) {
        console.warn('[Naver] API failed, trying DOM...');
        rawData = await page.evaluate(() => {
            return Array.from(document.querySelectorAll('.item_link')).map(item => ({
                articleName: item.querySelector('.item_title .text')?.innerText || 'Unknown',
                dealOrWarrantPrc: item.querySelector('.price')?.innerText || '0',
                areaName: item.querySelector('.spec')?.innerText || '',
                articleNo: null, buildingName: '', floorInfo: '', direction: ''
            }));
        });
    }

    return (rawData || []).map(item => ({
        name: ((item.articleName || item.name || "Unknown") + (item.buildingName ? (" " + item.buildingName) : "")).trim(),
        price: item.dealOrWarrantPrc || item.price,
        type: item.realEstateTypeName || "매매",
        specs: `${item.areaName || ''} ${item.floorInfo || ''} ${item.direction || ''}`.trim(),
        link: item.articleNo ? `https://new.land.naver.com/articles/${item.articleNo}` : null,
        floor: item.floorInfo,
        area: item.area1,
        dong: item.buildingName,
        source: 'Naver'
    }));
}

async function scrapeHogangnono(page) {
    console.log('[Hogangnono] Navigating...');
    try {
        await page.goto(HOGANG_URL, { waitUntil: 'networkidle2', timeout: 60000 });
        await page.waitForFunction(() => document.body.innerText.includes('매매'), { timeout: 10000 });
    } catch (e) {
        console.error('[Hogangnono] Navigation error:', e.message);
        return [];
    }

    return await page.evaluate(() => {
        const results = [];
        const lines = document.body.innerText.split('\n').map(l => l.trim()).filter(l => l);
        for (let i = 0; i < lines.length; i++) {
            const priceMatch = lines[i].match(/^(매매|전세|월세) (.+)/);
            if (priceMatch && i + 1 < lines.length) {
                const specLine = lines[i + 1];
                if (specLine.includes('m²') || specLine.includes('평')) {
                    const dongMatch = specLine.match(/(\d+)동/);
                    let floor = '';
                    if (specLine.includes('저층')) floor = '저층';
                    else if (specLine.includes('중층')) floor = '중층';
                    else if (specLine.includes('고층')) floor = '고층';
                    else {
                        const fm = specLine.match(/(\d+)(층|)/);
                        if (fm) floor = fm[0];
                    }
                    const areaMatch = specLine.match(/(\d+)m²/);
                    results.push({
                        name: ("e편한세상서울대입구 " + (dongMatch ? dongMatch[0] : '')).trim(),
                        price: priceMatch[2],
                        type: priceMatch[1],
                        specs: specLine,
                        link: 'https://hogangnono.com/apt/aYXac/item-catalog',
                        floor: floor,
                        area: areaMatch ? parseInt(areaMatch[1], 10) : 0,
                        dong: dongMatch ? dongMatch[0] : '',
                        source: 'Hogangnono'
                    });
                }
            }
        }
        return results;
    });
}

app.get('/api/real-estate', async (req, res) => {
    const now = Date.now();
    if (cachedData && (now - lastFetchTime < CACHE_DURATION)) {
        console.log('Serving from cache');
        return res.json(cachedData);
    }

    let browser;
    try {
        browser = await puppeteer.launch({
            headless: true,
            args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-blink-features=AutomationControlled', '--window-size=1920,1080']
        });

        const [pageNaver, pageHogang] = await Promise.all([browser.newPage(), browser.newPage()]);
        const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
        await pageNaver.setUserAgent(ua); await pageHogang.setUserAgent(ua);
        await pageNaver.setViewport({ width: 1920, height: 1080 }); await pageHogang.setViewport({ width: 1920, height: 1080 });

        const [naverData, hogangData] = await Promise.all([
            scrapeNaver(pageNaver).catch(e => { console.error(e); return []; }),
            scrapeHogangnono(pageHogang).catch(e => { console.error(e); return []; })
        ]);

        console.log(`Fetched: Naver(${naverData.length}), Hogang(${hogangData.length})`);
        const rawFormattedData = [...naverData, ...hogangData];

        const formattedData = rawFormattedData.filter(item => {
            // 1. 500동 대 제외
            let dongNum = 0;
            if (item.dong) {
                const match = item.dong.match(/\d+/);
                if (match) dongNum = parseInt(match[0], 10);
            }
            if (dongNum >= 500 && String(dongNum).startsWith('5')) return false;

            // 2. 평수 계산
            const pyeong = item.area ? (parseFloat(item.area) / 3.3058) : 0;

            // 3. 저층 제외
            const isLowFloor = item.floor && (item.floor.startsWith('저') || item.floor.includes('저층'));
            if (isLowFloor) return false;

            return true;
        });

        cachedData = formattedData;
        lastFetchTime = now;
        res.json(formattedData);
    } catch (error) {
        console.error('Scraping failed:', error);
        res.status(500).json({ error: 'Failed', details: error.message });
    } finally {
        if (browser) await browser.close();
    }
});

app.get(/.*/, (req, res) => res.sendFile(path.join(__dirname, 'dist', 'index.html')));

app.listen(PORT, '0.0.0.0', () => console.log(`Server running on http://0.0.0.0:${PORT}`));
