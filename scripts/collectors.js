// 데이터 수집기 모음: 주식 / 환율 / 부동산
// - scripts/scrape.js (GitHub Actions, 1회 실행) 와 server.js (상시 실행 + 주기 갱신) 에서 공용으로 사용
// - 결과는 public/data/*.json 에 저장되고, 프론트엔드는 ./data/*.json 을 읽는다
import puppeteer from 'puppeteer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.join(__dirname, '..', 'public', 'data');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function writeJson(fileName, data) {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    // 임시 파일에 쓴 뒤 rename: 읽는 쪽이 반쯤 쓰인 파일을 받지 않도록
    const target = path.join(DATA_DIR, fileName);
    const tmp = `${target}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, target);
}

// ============================================================
// 주식 (Yahoo Finance chart API)
// ============================================================
const STOCKS = [
    { symbol: 'SPY', yahoo: 'SPY', name: 'S&P 500 ETF', category: 'US' },
    { symbol: 'SCHD', yahoo: 'SCHD', name: 'Schwab US Div. ETF', category: 'US' },
    { symbol: 'AAPL', yahoo: 'AAPL', name: 'Apple Inc.', category: 'US' },
    { symbol: 'TSLA', yahoo: 'TSLA', name: 'Tesla, Inc.', category: 'US' },
    { symbol: '036570', yahoo: '036570.KS', name: 'NCSoft Corp', category: 'KR' },
];

async function fetchYahooChart(symbol, range, interval) {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`;
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`Yahoo ${symbol} ${range}: HTTP ${res.status}`);
    const json = await res.json();
    const result = json?.chart?.result?.[0];
    if (!result) throw new Error(`Yahoo ${symbol} ${range}: empty result`);
    const closes = result.indicators?.quote?.[0]?.close || [];
    const points = (result.timestamp || [])
        .map((t, i) => ({ time: t * 1000, price: closes[i] }))
        .filter(p => typeof p.price === 'number');
    return { meta: result.meta, points };
}

async function fetchStock(stock) {
    const [daily, intraday] = await Promise.all([
        fetchYahooChart(stock.yahoo, '1y', '1d'),
        fetchYahooChart(stock.yahoo, '5d', '30m'),
    ]);

    const price = daily.meta.regularMarketPrice ?? daily.points.at(-1)?.price;
    // 일봉의 마지막 봉 = 최근(또는 진행 중) 거래일, 그 직전 봉 종가 = 전일 종가
    const prevClose = daily.points.length >= 2 ? daily.points.at(-2).price : daily.meta.chartPreviousClose;
    const change = price - prevClose;

    return {
        symbol: stock.symbol,
        name: stock.name,
        category: stock.category,
        currency: daily.meta.currency || (stock.category === 'KR' ? 'KRW' : 'USD'),
        price,
        change,
        changePercent: prevClose ? (change / prevClose) * 100 : 0,
        marketTime: daily.meta.regularMarketTime ? daily.meta.regularMarketTime * 1000 : null,
        history: {
            '1W': intraday.points,
            '1M': daily.points.slice(-22),
            '1Y': daily.points,
        },
    };
}

export async function collectStocks() {
    console.log('[Stocks] Fetching...');
    const results = await Promise.allSettled(STOCKS.map(fetchStock));

    // 일부 종목만 실패하면 직전 파일의 값을 유지
    let previous = [];
    try {
        previous = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'stocks.json'), 'utf8')).stocks || [];
    } catch { /* 첫 실행 */ }

    const stocks = results.map((r, i) => {
        if (r.status === 'fulfilled') return r.value;
        console.error(`[Stocks] ${STOCKS[i].symbol} failed: ${r.reason?.message}`);
        return previous.find(p => p.symbol === STOCKS[i].symbol) || null;
    }).filter(Boolean);

    if (stocks.length === 0) throw new Error('all stock fetches failed');
    writeJson('stocks.json', { stocks, lastUpdated: new Date().toISOString() });
    console.log(`[Stocks] Saved ${stocks.length} stocks.`);
}

// ============================================================
// 환율
// ============================================================
async function scrapeExchangeRate(browser) {
    const page = await browser.newPage();
    try {
        await page.setUserAgent(UA);
        await page.goto('https://www.google.com/finance/quote/USD-KRW', { waitUntil: 'networkidle2', timeout: 30000 });
        return await page.evaluate(() => {
            const el = document.querySelector('div[data-last-price]')
                || document.querySelector('.YMlKec.fxKbKc')
                || document.querySelector('.rPF6Lc');
            return el ? parseFloat(el.getAttribute('data-last-price') || el.innerText.replace(/,/g, '')) : null;
        });
    } catch (e) {
        console.error('[Exchange] Google Finance error:', e.message);
        return null;
    } finally {
        await page.close();
    }
}

async function fetchExchangeHistory() {
    try {
        const response = await fetch('https://api.coingecko.com/api/v3/coins/tether/market_chart?vs_currency=krw&days=30&interval=daily');
        if (!response.ok) throw new Error(`CoinGecko HTTP ${response.status}`);
        const data = await response.json();
        return (data?.prices || []).map(([timestamp, price]) => ({
            date: new Date(timestamp).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' }),
            value: price
        }));
    } catch (e) {
        console.error('[Exchange] History fetch error:', e.message);
        return [];
    }
}

export async function collectExchangeRate() {
    console.log('[Exchange] Fetching...');
    let rate = null;
    // 1순위: Yahoo (가볍고 브라우저 불필요), 실패 시 Google Finance 스크래핑
    try {
        const { meta } = await fetchYahooChart('KRW=X', '1d', '5m');
        rate = meta.regularMarketPrice ?? null;
    } catch (e) {
        console.error('[Exchange] Yahoo error:', e.message);
    }
    if (!rate) {
        const browser = await launchBrowser();
        try { rate = await scrapeExchangeRate(browser); } finally { await browser.close(); }
    }
    const history = await fetchExchangeHistory();
    if (!rate && history.length === 0) throw new Error('exchange rate unavailable');

    writeJson('exchange_rate.json', { rate, history, lastUpdated: new Date().toISOString() });
    console.log(`[Exchange] Saved rate ${rate}.`);
}

// ============================================================
// 부동산 (네이버 부동산 + 호갱노노, Puppeteer)
// ============================================================
const COMPLEXES = [
    {
        name: 'e편한세상서울대입구',
        naverUrl: 'https://new.land.naver.com/complexes/114809?ms=37.478342,126.943897,19&a=APT:PRE&b=A1&e=RETAIL&g=180000&h=132&i=165&j=50&ad=true',
        hogangUrl: 'https://hogangnono.com/apt/aYXac/item-catalog'
    },
    {
        name: '봉천동 금강아미움',
        naverUrl: 'https://new.land.naver.com/complexes/101612?ms=37.481867,126.940652,17&a=APT:ABYG:JGC:PRE&b=A1&e=RETAIL&g=180000&h=132&i=165&j=50&ad=true',
        hogangUrl: 'https://hogangnono.com/apt/1wQda/0?dongId=234271'
    },
    {
        name: '봉천동 서울대입구아이원',
        naverUrl: 'https://new.land.naver.com/complexes/19370?ms=37.478721,126.945536,17&a=APT:ABYG:JGC:PRE&b=A1&e=RETAIL&f=70000&g=90000&h=66&i=99&j=10&ad=true',
        hogangUrl: 'https://hogangnono.com/apt/1wwbc/0'
    },
    {
        name: '봉천동 현대성우',
        naverUrl: 'https://new.land.naver.com/complexes/1056?ms=37.483701,126.937257,17&a=APT:ABYG:JGC:PRE&b=A1&e=RETAIL&f=70000&g=90000&h=66&i=99&j=10&ad=true',
        hogangUrl: 'https://hogangnono.com/apt/1yy5e/0'
    },
    {
        name: '봉천동 대우디오슈페리움1단지',
        naverUrl: 'https://new.land.naver.com/complexes/22363?ms=37.479851,126.952937,17&a=OPST:OBYG:PRE&b=A1&e=RETAIL&f=70000&g=90000&h=66&i=99&j=10&ad=true',
        hogangUrl: 'https://hogangnono.com/apt/1vVaf/0'
    }
];

function launchBrowser() {
    return puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-blink-features=AutomationControlled', '--window-size=1920,1080']
    });
}

async function scrapeNaver(page, url) {
    if (!url || url.includes('CHANGE_ME')) return [];
    let rawData = null;

    const responseHandler = async response => {
        if (response.url().match(/\/api\/articles\/complex\/\d+/) && response.request().method() === 'GET') {
            try {
                const json = await response.json();
                if (json.articleList && json.articleList.length > 0) rawData = json.articleList;
            } catch { /* ignore */ }
        }
    };
    page.on('response', responseHandler);

    console.log(`[Naver] Navigating to ${url}...`);
    try {
        await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
    } catch (e) {
        console.error(`[Naver] Navigation error: ${e.message}`);
    }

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

    page.off('response', responseHandler);

    return (rawData || []).map(item => ({
        name: ((item.articleName || item.name || "Unknown") + (item.buildingName ? (" " + item.buildingName) : "")).trim(),
        price: item.dealOrWarrantPrc || item.price,
        type: item.realEstateTypeName || "매매",
        specs: `${item.areaName || ''} ${item.floorInfo || ''} ${item.direction || ''}`.trim(),
        link: item.articleNo ? `https://m.land.naver.com/article/info/${item.articleNo}` : null,
        floor: item.floorInfo,
        area: item.area1,
        dong: item.buildingName,
        source: 'Naver'
    }));
}

async function scrapeHogangnono(page, url, complexName) {
    if (!url || url.includes('CHANGE_ME')) return [];
    console.log(`[Hogangnono] Navigating to ${url}...`);
    try {
        await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
        await page.waitForFunction(() => document.body.innerText.includes('매매'), { timeout: 10000 });
    } catch (e) {
        console.error(`[Hogangnono] Navigation error: ${e.message}`);
        return [];
    }

    return await page.evaluate((cName) => {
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
                        name: (cName + " " + (dongMatch ? dongMatch[0] : '')).trim(),
                        price: priceMatch[2],
                        type: priceMatch[1],
                        specs: specLine,
                        link: window.location.href,
                        floor: floor,
                        area: areaMatch ? parseInt(areaMatch[1], 10) : 0,
                        dong: dongMatch ? dongMatch[0] : '',
                        source: 'Hogangnono'
                    });
                }
            }
        }
        return results;
    }, complexName);
}

export async function collectRealEstate() {
    console.log('[RealEstate] Fetching...');
    const browser = await launchBrowser();
    const all = [];
    try {
        // 메모리 절약을 위해 단지별 순차 처리
        for (const complex of COMPLEXES) {
            try {
                const pageNaver = await browser.newPage();
                const pageHogang = await browser.newPage();
                await pageNaver.setUserAgent(UA);
                await pageHogang.setUserAgent(UA);

                console.log(`[RealEstate] Processing ${complex.name}...`);
                const [naverData, hogangData] = await Promise.all([
                    scrapeNaver(pageNaver, complex.naverUrl).catch(e => { console.error(e); return []; }),
                    scrapeHogangnono(pageHogang, complex.hogangUrl, complex.name).catch(e => { console.error(e); return []; })
                ]);

                await pageNaver.close();
                await pageHogang.close();
                all.push(...naverData, ...hogangData);
            } catch (e) {
                console.error(`[RealEstate] Error processing ${complex.name}:`, e);
            }
        }
    } finally {
        await browser.close();
    }

    // 전부 실패(차단 등)했을 때 기존 데이터를 빈 배열로 덮어쓰지 않음
    if (all.length === 0) throw new Error('no listings scraped, keeping previous file');
    writeJson('real_estate.json', all);
    console.log(`[RealEstate] Saved ${all.length} listings.`);
}
