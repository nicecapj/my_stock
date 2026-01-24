import puppeteer from 'puppeteer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- Real Estate Configuration ---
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

// --- Helpers ---
function parsePrice(priceStr) {
    if (!priceStr) return 0;
    const cleanStr = priceStr.replace(/,/g, '').replace(/\s/g, '');
    let price = 0;
    if (cleanStr.includes('억')) {
        const parts = cleanStr.split('억');
        const uk = parseInt(parts[0], 10) || 0;
        const remainder = parts[1] ? parseInt(parts[1], 10) : 0;
        price = (uk * 10000) + remainder;
    } else {
        price = parseInt(cleanStr, 10) || 0;
    }
    return price;
}

// --- Scrapers ---
async function scrapeNaver(page, url) {
    if (!url || url.includes('CHANGE_ME')) return [];
    let rawData = null;

    // Intercept API response
    const responseHandler = async response => {
        if (response.url().match(/\/api\/articles\/complex\/\d+/) && response.request().method() === 'GET') {
            try {
                const json = await response.json();
                if (json.articleList && json.articleList.length > 0) rawData = json.articleList;
            } catch (e) { }
        }
    };
    page.on('response', responseHandler);

    console.log(`[Naver] Navigating to ${url}...`);
    try {
        await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
    } catch (e) {
        console.error(`[Naver] Navigation error: ${e.message}`);
    }

    // Fallback to DOM scraping if API failed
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

    page.off('response', responseHandler); // Clean up listener specific to this page usage if needed, but page closes anyway.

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

async function scrapeExchangeRate(page) {
    console.log('[Exchange] Fetching USD/KRW rate...');
    try {
        await page.goto('https://www.google.com/finance/quote/USD-KRW', { waitUntil: 'networkidle2', timeout: 30000 });
        const rate = await page.evaluate(() => {
            const el = document.querySelector('div[data-last-price]')
                || document.querySelector('.YMlKec.fxKbKc')
                || document.querySelector('.rPF6Lc');
            return el ? parseFloat(el.getAttribute('data-last-price') || el.innerText.replace(/,/g, '')) : null;
        });
        return rate;
    } catch (e) {
        console.error('[Exchange] Error fetching rate:', e);
        return null;
    }
}

async function fetchExchangeHistory() {
    console.log('[Exchange] Fetching history from CoinGecko...');
    try {
        // Fetch 30 days history
        const days = 30;
        const response = await fetch(`https://api.coingecko.com/api/v3/coins/tether/market_chart?vs_currency=krw&days=${days}&interval=daily`);
        if (!response.ok) throw new Error('CoinGecko API error');
        const data = await response.json();

        if (data && data.prices) {
            return data.prices.map(([timestamp, price]) => ({
                date: new Date(timestamp).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' }),
                value: price
            }));
        }
    } catch (e) {
        console.error('[Exchange] History fetch error:', e);
    }
    return [];
}

// --- Main Execution ---
(async () => {
    const browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-blink-features=AutomationControlled', '--window-size=1920,1080']
    });

    try {
        const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

        // 1. Scrape Real Estate
        const allRealEstate = [];
        for (const complex of COMPLEXES) {
            try {
                const pageNaver = await browser.newPage();
                const pageHogang = await browser.newPage();
                await pageNaver.setUserAgent(ua);
                await pageHogang.setUserAgent(ua);

                console.log(`Processing ${complex.name}...`);
                const [naverData, hogangData] = await Promise.all([
                    scrapeNaver(pageNaver, complex.naverUrl).catch(e => { console.error(e); return []; }),
                    scrapeHogangnono(pageHogang, complex.hogangUrl, complex.name).catch(e => { console.error(e); return []; })
                ]);

                await pageNaver.close();
                await pageHogang.close();

                allRealEstate.push(...naverData, ...hogangData);
            } catch (e) {
                console.error(`Error processing ${complex.name}:`, e);
            }
        }

        // 2. Scrape Exchange Rate
        const pageExchange = await browser.newPage();
        await pageExchange.setUserAgent(ua);
        const currentRate = await scrapeExchangeRate(pageExchange);
        await pageExchange.close();

        // 3. Fetch Exchange History (API)
        const history = await fetchExchangeHistory();

        // 4. Save Data
        const outputDir = path.join(__dirname, '..', 'public', 'data');
        if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

        // Save Real Estate
        fs.writeFileSync(path.join(outputDir, 'real_estate.json'), JSON.stringify(allRealEstate, null, 2));
        console.log(`Saved ${allRealEstate.length} real estate listings.`);

        // Save Exchange Rate
        const exchangeData = {
            rate: currentRate,
            history: history,
            lastUpdated: new Date().toISOString()
        };
        fs.writeFileSync(path.join(outputDir, 'exchange_rate.json'), JSON.stringify(exchangeData, null, 2));
        console.log('Saved exchange rate data.');

    } catch (err) {
        console.error('Script failed:', err);
        process.exit(1);
    } finally {
        await browser.close();
    }
})();
