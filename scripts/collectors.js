// 데이터 수집기 모음: 주식 / 환율 / 부동산
// - scripts/scrape.js (GitHub Actions, 1회 실행) 와 server.js (상시 실행 + 주기 갱신) 에서 공용으로 사용
// - 결과는 public/data/*.json 에 저장되고, 프론트엔드는 ./data/*.json 을 읽는다
import puppeteer from 'puppeteer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.join(__dirname, '..', 'public', 'data');
const WATCHLIST_PATH = path.join(__dirname, '..', 'config', 'watchlist.json');

function loadWatchlist() {
    return JSON.parse(fs.readFileSync(WATCHLIST_PATH, 'utf8'));
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function readJsonSafe(fileName, fallback) {
    try {
        return JSON.parse(fs.readFileSync(path.join(DATA_DIR, fileName), 'utf8'));
    } catch {
        return fallback;
    }
}

function writeJson(fileName, data) {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    // 임시 파일에 쓴 뒤 rename: 읽는 쪽이 반쯤 쓰인 파일을 받지 않도록
    const target = path.join(DATA_DIR, fileName);
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, target);
}

// ============================================================
// 주식 (Yahoo Finance chart API)
// ============================================================
function resolvePrevClose(daily) {
    const metaPrev = daily.meta?.regularMarketPreviousClose ?? daily.meta?.previousClose;
    if (typeof metaPrev === 'number' && Number.isFinite(metaPrev)) {
        return metaPrev;
    }

    const points = daily.points || [];
    if (points.length >= 2) {
        const marketTimeMs = daily.meta?.regularMarketTime ? daily.meta.regularMarketTime * 1000 : null;
        const lastPoint = points.at(-1);
        if (marketTimeMs && lastPoint) {
            const tz = daily.meta?.exchangeTimezoneName || 'UTC';
            const fmt = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: tz });
            // 마지막 일봉이 오늘(최근 거래일) 봉이면 직전 봉 종가, 아니면 마지막 일봉 자체가 전일 종가
            return fmt(lastPoint.time) === fmt(marketTimeMs)
                ? points.at(-2).price
                : lastPoint.price;
        }
        return points.at(-2).price;
    }

    return daily.meta?.chartPreviousClose ?? points.at(-1)?.price ?? 0;
}

async function fetchYahooChart(symbol, range, interval) {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`;
    const res = await fetch(url, {
        headers: { 'User-Agent': UA },
        signal: AbortSignal.timeout(15000),
    });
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
    const prevClose = resolvePrevClose(daily);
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
    const { stocks: watchlistStocks = [] } = loadWatchlist();
    const results = await Promise.allSettled(watchlistStocks.map(fetchStock));

    // 일부 종목만 실패하면 직전 파일의 값을 유지
    const previous = readJsonSafe('stocks.json', {}).stocks || [];

    const stocks = results.map((r, i) => {
        if (r.status === 'fulfilled') return r.value;
        console.error(`[Stocks] ${watchlistStocks[i].symbol} failed: ${r.reason?.message}`);
        return previous.find(p => p.symbol === watchlistStocks[i].symbol) || null;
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

function formatFxDate(timestamp, includeYear = false) {
    const options = includeYear
        ? { year: '2-digit', month: 'numeric', day: 'numeric' }
        : { month: 'numeric', day: 'numeric' };
    return new Date(timestamp).toLocaleDateString('ko-KR', options);
}

function toFxHistory(points, includeYear = false) {
    return points.map(p => ({
        time: p.time,
        date: formatFxDate(p.time, includeYear),
        value: p.price,
    }));
}

export async function collectExchangeRate() {
    console.log('[Exchange] Fetching...');
    const previous = readJsonSafe('exchange_rate.json', {});
    let rate = null;
    const historyByRange = { ...(previous.historyByRange || {}) };

    // Yahoo Finance KRW=X로 현재 환율과 1주/1달/1년/5년 히스토리를 일관되게 수집
    const [intradayRes, dailyRes, weeklyRes] = await Promise.allSettled([
        fetchYahooChart('KRW=X', '5d', '1h'),
        fetchYahooChart('KRW=X', '1y', '1d'),
        fetchYahooChart('KRW=X', '5y', '1wk'),
    ]);

    if (dailyRes.status === 'fulfilled') {
        const { meta, points } = dailyRes.value;
        rate = meta.regularMarketPrice ?? points.at(-1)?.price ?? null;
        if (points.length > 0) {
            historyByRange['1M'] = toFxHistory(points.slice(-22));
            historyByRange['1Y'] = toFxHistory(points, true);
        }
    } else {
        console.error('[Exchange] Yahoo 1y error:', dailyRes.reason?.message);
    }

    if (intradayRes.status === 'fulfilled' && intradayRes.value.points.length > 0) {
        if (!rate) {
            rate = intradayRes.value.meta.regularMarketPrice ?? intradayRes.value.points.at(-1)?.price ?? null;
        }
        historyByRange['1W'] = toFxHistory(intradayRes.value.points);
    } else if (dailyRes.status === 'fulfilled' && dailyRes.value.points.length > 0) {
        historyByRange['1W'] = toFxHistory(dailyRes.value.points.slice(-7));
    } else if (intradayRes.status === 'rejected') {
        console.error('[Exchange] Yahoo 5d error:', intradayRes.reason?.message);
    }

    if (weeklyRes.status === 'fulfilled' && weeklyRes.value.points.length > 0) {
        historyByRange['5Y'] = toFxHistory(weeklyRes.value.points, true);
    } else if (weeklyRes.status === 'rejected') {
        console.error('[Exchange] Yahoo 5y error:', weeklyRes.reason?.message);
    }

    if (!rate) {
        const browser = await launchBrowser();
        try { rate = await scrapeExchangeRate(browser); } finally { await browser.close(); }
    }

    // 현재 환율 수집 실패 시 직전 정상 값을 유지 (null로 덮어쓰지 않음)
    if (!rate && previous.rate) {
        rate = previous.rate;
    }

    const history = historyByRange['1M'] || previous.history || [];
    if (!rate && history.length === 0) throw new Error('exchange rate unavailable');

    writeJson('exchange_rate.json', {
        rate,
        history,
        historyByRange,
        lastUpdated: new Date().toISOString(),
    });
    console.log(`[Exchange] Saved rate ${rate}.`);
}

// ============================================================
// 부동산 (네이버 부동산 + 호갱노노, Puppeteer)
// ============================================================
const activeBrowsers = new Set();

async function launchBrowser() {
    const browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-blink-features=AutomationControlled', '--window-size=1920,1080']
    });
    activeBrowsers.add(browser);
    browser.on('disconnected', () => activeBrowsers.delete(browser));
    return browser;
}

export async function closeActiveBrowsers() {
    const closing = [...activeBrowsers].map(b => b.close().catch(() => {}));
    await Promise.all(closing);
    activeBrowsers.clear();
}

async function scrapeNaver(page, url, complexName) {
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

    return (rawData || []).map(item => {
        const supplyArea = Number(item.area1) || null;
        const exclusiveArea = Number(item.area2) || null;
        const dong = item.buildingName || '';
        const baseName = complexName || item.articleName || item.name || 'Unknown';
        return {
            name: (baseName + (dong ? ` ${dong}` : '')).trim(),
            complexName: baseName,
            price: item.dealOrWarrantPrc || item.price,
            type: item.tradeTypeName || '매매',
            propertyType: item.realEstateTypeName || '',
            specs: `${item.areaName || ''} ${item.floorInfo || ''} ${item.direction || ''}`.trim(),
            link: item.articleNo ? `https://m.land.naver.com/article/info/${item.articleNo}` : null,
            floor: item.floorInfo || '',
            direction: item.direction || '',
            area: supplyArea,
            supplyArea,
            exclusiveArea,
            dong,
            source: 'Naver'
        };
    });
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
                        const fm = specLine.match(/(\d+)층/);
                        if (fm) floor = fm[0];
                    }
                    const slashAreaMatch = specLine.match(/(\d+)[A-Za-z0-9]*\s*\/\s*(\d+)\s*m²/);
                    const areaMatch = specLine.match(/(\d+)\s*m²/);
                    const supplyArea = slashAreaMatch ? parseInt(slashAreaMatch[1], 10) : null;
                    const exclusiveArea = slashAreaMatch
                        ? parseInt(slashAreaMatch[2], 10)
                        : (areaMatch ? parseInt(areaMatch[1], 10) : null);
                    results.push({
                        name: (cName + " " + (dongMatch ? dongMatch[0] : '')).trim(),
                        complexName: cName,
                        price: priceMatch[2],
                        type: priceMatch[1],
                        specs: specLine,
                        link: window.location.href,
                        floor: floor,
                        area: supplyArea || exclusiveArea || 0,
                        supplyArea,
                        exclusiveArea,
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
    const { complexes = [] } = loadWatchlist();
    const previousRaw = readJsonSafe('real_estate.json', null);
    const previousList = Array.isArray(previousRaw) ? previousRaw : (previousRaw?.listings || []);

    const browser = await launchBrowser();
    const all = [];
    let scrapedCount = 0;
    try {
        // 메모리 절약을 위해 단지별 순차 처리
        for (const complex of complexes) {
            let pageNaver;
            let pageHogang;
            try {
                pageNaver = await browser.newPage();
                pageHogang = await browser.newPage();
                await pageNaver.setUserAgent(UA);
                await pageHogang.setUserAgent(UA);

                console.log(`[RealEstate] Processing ${complex.name}...`);
                const [naverData, hogangData] = await Promise.all([
                    scrapeNaver(pageNaver, complex.naverUrl, complex.name).catch(e => { console.error(e); return []; }),
                    scrapeHogangnono(pageHogang, complex.hogangUrl, complex.name).catch(e => { console.error(e); return []; })
                ]);

                const combined = [...naverData, ...hogangData];
                if (combined.length > 0) {
                    scrapedCount += combined.length;
                    all.push(...combined);
                } else {
                    // 특정 단지만 차단/실패한 경우 직전 데이터를 유지
                    const prevForComplex = previousList.filter(item =>
                        (item.complexName || item.name?.replace(/\s\d+동$/, '').trim()) === complex.name
                    );
                    if (prevForComplex.length > 0) {
                        console.warn(`[RealEstate] ${complex.name} empty, keeping ${prevForComplex.length} previous listings.`);
                        all.push(...prevForComplex);
                    }
                }
            } catch (e) {
                console.error(`[RealEstate] Error processing ${complex.name}:`, e);
            } finally {
                if (pageNaver) await pageNaver.close().catch(() => {});
                if (pageHogang) await pageHogang.close().catch(() => {});
            }
        }
    } finally {
        await browser.close();
    }

    // 전부 실패(차단 등)했을 때 기존 데이터를 빈 배열로 덮어쓰지 않음
    if (scrapedCount === 0) throw new Error('no listings scraped, keeping previous file');
    writeJson('real_estate.json', {
        listings: all,
        lastUpdated: new Date().toISOString(),
    });
    console.log(`[RealEstate] Saved ${all.length} listings.`);
}
