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

// Serve static files from the React build directory
app.use(express.static(path.join(__dirname, 'dist')));

// Cache to store the scraped data safely
let cachedData = null;
let lastFetchTime = 0;
const CACHE_DURATION = 10 * 60 * 1000; // 10 minutes

const TARGET_URL = 'https://new.land.naver.com/complexes/114809?ms=37.4816915,126.9559462,15&a=APT&b=A1&e=RETAIL&g=180000&h=132&i=165&j=10';

app.get('/api/real-estate', async (req, res) => {
    const now = Date.now();

    // Serve cached data if valid
    if (cachedData && (now - lastFetchTime < CACHE_DURATION)) {
        console.log('Serving from cache');
        return res.json(cachedData);
    }

    console.log('Fetching fresh data from Naver Land API via Puppeteer...');
    let browser;
    try {
        browser = await puppeteer.launch({
            headless: true,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-blink-features=AutomationControlled',
                '--window-size=1920,1080'
            ]
        });
        const page = await browser.newPage();
        await page.setViewport({ width: 1920, height: 1080 });
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');

        let rawData = null;

        // Set up response interception
        page.on('response', async response => {
            const url = response.url();
            // Look for the API call that returns the article list
            // API pattern: https://new.land.naver.com/api/articles/complex/114809...
            if (url.includes('/api/articles/complex/114809') && response.request().method() === 'GET') {
                try {
                    const json = await response.json();
                    if (json.articleList && json.articleList.length > 0) {
                        console.log(`Captured API response with ${json.articleList.length} items`);
                        rawData = json.articleList;
                    }
                } catch (e) {
                    // Ignore JSON parse errors for non-JSON responses
                }
            }
        });

        console.log('Navigating to content page to trigger (or wait for) API calls...');
        // We go to the specific complex page. This triggers the API call from the client side.
        await page.goto(TARGET_URL, { waitUntil: 'networkidle2', timeout: 60000 });

        if (!rawData) {
            console.warn('API interception failed or timed out. Attempting fallback DOM scraping...');
            // Fallback scraping if API capture failed
            rawData = await page.evaluate(() => {
                const items = Array.from(document.querySelectorAll('.item_link'));
                return items.map(item => {
                    const priceNode = item.querySelector('.price');
                    const titleNode = item.querySelector('.item_title .text');
                    const specNode = item.querySelector('.spec');
                    // Try to guess articleNo from some attribute if possible, otherwise null
                    // Attempt to find articleNo from data attributes or parents
                    // Note: This is a best-effort fallback
                    return {
                        articleName: titleNode ? titleNode.innerText : 'Unknown',
                        dealOrWarrantPrc: priceNode ? priceNode.innerText : '0',
                        areaName: specNode ? specNode.innerText : '',
                        articleNo: null
                    };
                });
            });
        }

        // Process data to match frontend format
        const formattedData = (rawData || []).map(item => {
            // Check if it's from API (has articleNo) or fallback
            const isApi = !!item.articleNo;

            return {
                name: ((item.articleName || item.name || "Unknown") + (item.buildingName ? (" " + item.buildingName) : "")).trim(),
                price: item.dealOrWarrantPrc || item.price,
                type: item.realEstateTypeName || "매매", // '아파트' etc
                specs: `${item.areaName || ''} ${item.floorInfo || ''} ${item.direction || ''}`.trim(),
                link: item.articleNo ? `https://new.land.naver.com/articles/${item.articleNo}` : null,
                // Add raw fields for filtering if needed
                floor: item.floorInfo,
                area: item.area1, // m2
                dong: item.buildingName
            };
        });

        cachedData = formattedData;
        lastFetchTime = now;

        console.log(`Successfully fetched and processed ${formattedData.length} items.`);
        res.json(formattedData);

    } catch (error) {
        console.error('Scraping failed:', error);
        res.status(500).json({ error: 'Failed to scrape data', details: error.message });
    } finally {
        if (browser) {
            await browser.close();
        }
    }
});

// All other GET requests not handled before will return the React app
app.get(/.*/, (req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

const LISTEN_PORT = process.env.PORT || 3000;

app.listen(LISTEN_PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${LISTEN_PORT}`);
});
