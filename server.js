import express from 'express';
import puppeteer from 'puppeteer';
import cors from 'cors';

const app = express();
const PORT = 3000;

app.use(cors());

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

    console.log('Fetching fresh data from Naver Land...');
    let browser;
    try {
        browser = await puppeteer.launch({
            headless: true, // Run in background
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-blink-features=AutomationControlled',
                '--window-size=1920,1080'
            ]
        });
        const page = await browser.newPage();

        // Set viewport to generic desktop to ensure desktop layout
        await page.setViewport({ width: 1920, height: 1080 });

        // Set User-Agent to mimic a real desktop browser
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');

        console.log('Navigating to page...');
        await page.goto(TARGET_URL, { waitUntil: 'networkidle2', timeout: 60000 });

        console.log('Waiting for selector...');
        // Wait for the article list to load with longer timeout
        await page.waitForSelector('.item_list--article', { timeout: 30000 });

        // Scrape the data
        const articles = await page.evaluate(() => {
            const items = document.querySelectorAll('.item_list--article .item');
            const data = [];

            items.forEach(item => {
                try {
                    const priceElement = item.querySelector('.price_line .price');
                    const nameElement = item.querySelector('.item_title .text');
                    const specElement = item.querySelector('.info_area .spec');
                    const typeElement = item.querySelector('.price_line .type');

                    if (priceElement && nameElement) {
                        data.push({
                            price: priceElement.innerText,
                            name: nameElement.innerText,
                            specs: specElement ? specElement.innerText : '',
                            type: typeElement ? typeElement.innerText : '매매', // Default or extracted
                            rawPriceText: priceElement.innerText
                        });
                    }
                } catch (e) {
                    console.error('Error parsing item', e);
                }
            });
            return data;
        });

        // Update cache
        cachedData = articles;
        lastFetchTime = now;

        console.log(`Successfully scraped ${articles.length} items`);
        res.json(articles);

    } catch (error) {
        console.error('Scraping failed:', error);
        res.status(500).json({ error: 'Failed to scrape data', details: error.message });
    } finally {
        if (browser) {
            await browser.close();
        }
    }
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
