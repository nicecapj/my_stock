import puppeteer from 'puppeteer';

(async () => {
    const browser = await puppeteer.launch({
        headless: true,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-blink-features=AutomationControlled',
            '--window-size=1920,1080'
        ]
    });
    const page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');

    console.log('Setting up response listener...');

    // API 감지
    page.on('response', async response => {
        const url = response.url();
        const type = response.request().resourceType();

        if (type === 'xhr' || type === 'fetch') {
            try {
                // 호갱노노 API 패턴 추측 (GraphQL 또는 REST)
                if (url.includes('graphql') || url.includes('/api/')) {
                    const text = await response.text();
                    // 매물 관련 키워드가 있는지 확인
                    if (text.includes('price') && text.includes('floor')) {
                        console.log('--- POTENTIAL API MATCH ---');
                        console.log('URL:', url);
                        console.log('Snippet:', text.substring(0, 500));
                        console.log('---------------------------');
                    }
                }
            } catch (e) {
                // ignore
            }
        }
    });

    console.log('Navigating to Hogangnono...');
    await page.goto('https://hogangnono.com/apt/aYXac/item-catalog', { waitUntil: 'networkidle2', timeout: 30000 });

    console.log('Page loaded. Checking DOM...');

    // DOM 구조 확인
    const items = await page.evaluate(() => {
        // 호갱노노 클래스명은 난독화되어 있을 수 있으므로 일반적인 태그나 구조로 시도하거나, 
        // 현장에서 보이는 텍스트로 매칭되는 클래스를 찾아야 함.
        // 일단 전체 body 텍스트 일부만 가져와보거나, 특정 키워드(가격 등)가 포함된 엘리먼트를 찾아봄.

        // 예: 매물 리스트 아이템이 될만한 것들 찾기
        // 보통 리스트 아이템들은 반복되는 구조를 가짐.
        const bodyText = document.body.innerText;
        return {
            hasPrice: bodyText.includes('전세') || bodyText.includes('매매'),
            sampleText: bodyText.substring(0, 500)
        };
    });

    console.log('DOM Check:', items);

    await browser.close();
})();
