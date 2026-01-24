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

const COMPLEXES = [
    {
        name: 'e편한세상서울대입구',
        naverUrl: 'https://new.land.naver.com/complexes/114809?ms=37.478342,126.943897,19&a=APT:PRE&b=A1&e=RETAIL&g=180000&h=132&i=165&j=50&ad=true',
        hogangUrl: 'https://hogangnono.com/apt/aYXac/item-catalog'
    },
    {
        name: '봉천동 금강아미움',
        // 유저분께서 실제 네이버 부동산/호갱노노 단지 URL로 변경해주셔야 합니다.
        naverUrl: 'https://new.land.naver.com/complexes/101612?ms=37.481867,126.940652,17&a=APT:ABYG:JGC:PRE&b=A1&e=RETAIL&g=180000&h=132&i=165&j=50&ad=true', // 예시 ID, 실제 ID를 찾아 수정해주세요 (네이버 부동산에서 해당 단지 접속 후 URL 확인)
        hogangUrl: 'https://hogangnono.com/apt/1wQda/0?dongId=234271' // 예시 ID, 실제 ID를 찾아 수정해주세요
    },
    {
        name: '신원매트로빌',
        naverUrl: 'https://new.land.naver.com/complexes/22069?ms=37.481845,126.951405,17&a=OBYG&b=A1&e=RETAIL&f=70000&g=90000&h=66&i=99&j=10&ad=true', // 실제 URL로 변경 필요
        hogangUrl: 'https://hogangnono.com/apt/1xra2/0' // 실제 URL로 변경 필요
    },
    {
        name: '봉천동 관악중앙하이츠포레',
        naverUrl: 'https://new.land.naver.com/complexes/140883?ms=37.479659,126.939854,17&a=APT:ABYG:JGC:PRE&b=A1&e=RETAIL&f=70000&g=90000&h=66&i=99&j=10&ad=true', // 실제 URL로 변경 필요
        hogangUrl: 'https://hogangnono.com/apt/e203c/0' // 실제 URL로 변경 필요
    },
    {
        name: '봉천동 서울대입구아이원',
        naverUrl: 'https://new.land.naver.com/complexes/19370?ms=37.478721,126.945536,17&a=APT:ABYG:JGC:PRE&b=A1&e=RETAIL&f=70000&g=90000&h=66&i=99&j=10&ad=true', // 실제 URL로 변경 필요
        hogangUrl: 'https://hogangnono.com/apt/1wwbc/0' // 실제 URL로 변경 필요
    },
    {
        name: '봉천동 현대성우',
        naverUrl: 'https://new.land.naver.com/complexes/1056?ms=37.483701,126.937257,17&a=APT:ABYG:JGC:PRE&b=A1&e=RETAIL&f=70000&g=90000&h=66&i=99&j=10&ad=true', // 실제 URL로 변경 필요
        hogangUrl: 'https://hogangnono.com/apt/1yy5e/0'
    },
    {
        name: '봉천동 대우디오슈페리움1단지',
        naverUrl: 'https://new.land.naver.com/complexes/22363?ms=37.479851,126.952937,17&a=OPST:OBYG:PRE&b=A1&e=RETAIL&f=70000&g=90000&h=66&i=99&j=10&ad=true', // 실제 URL로 변경 필요
        hogangUrl: 'https://hogangnono.com/apt/1vVaf/0' // 실제 URL로 변경 필요
    }
];

function parsePrice(priceStr) {
    if (!priceStr) return 0;
    // Remove all whitespace and commas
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

async function scrapeNaver(page, url) {
    if (!url || url.includes('CHANGE_ME')) return [];

    let rawData = null;
    page.on('response', async response => {
        // Match any complex ID in the API URL
        if (response.url().match(/\/api\/articles\/complex\/\d+/) && response.request().method() === 'GET') {
            try {
                const json = await response.json();
                if (json.articleList && json.articleList.length > 0) rawData = json.articleList;
            } catch (e) { }
        }
    });

    console.log(`[Naver] Navigating to ${url}...`);
    try { await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 }); }
    catch (e) { console.error(`[Naver] Navigation error for ${url}:`, e.message); }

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
        console.error(`[Hogangnono] Navigation error for ${url}:`, e.message);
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

        const allResults = [];
        const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

        // Process complexes in parallel or sequence. Parallel for performance.
        // Process complexes sequentially to save memory
        for (const complex of COMPLEXES) {
            try {
                const pageNaver = await browser.newPage();
                const pageHogang = await browser.newPage();

                // Set optimized settings
                await pageNaver.setUserAgent(ua);
                await pageHogang.setUserAgent(ua);

                // Disable images/css for performance if possible, but some sites need it. Keep simple.

                console.log(`Scraping ${complex.name}...`);

                const [naverData, hogangData] = await Promise.all([
                    scrapeNaver(pageNaver, complex.naverUrl).catch(e => { console.error(`Naver error for ${complex.name}:`, e.message); return []; }),
                    scrapeHogangnono(pageHogang, complex.hogangUrl, complex.name).catch(e => { console.error(`Hogangnono error for ${complex.name}:`, e.message); return []; })
                ]);

                await pageNaver.close();
                await pageHogang.close();

                allResults.push(...naverData, ...hogangData);
            } catch (err) {
                console.error(`Error processing ${complex.name}:`, err);
            }
        }

        // Removed Promise.all parallel processing
        const results = []; // Placeholder to minimize code change impact if needed, but we used allResults directly above.
        results.forEach(r => allResults.push(...r));

        console.log(`Fetched total items: ${allResults.length}`);

        const formattedData = allResults.filter(item => {
            // Filter logic moved to client or adjusted here. 
            // Currently allowing all items >= 14.3억 (143000) as per user intent, or sending all for client filtering.
            // Let's send everything so the client controls the view.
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
