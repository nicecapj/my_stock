/* global process */
// 모든 데이터를 1회 수집 (GitHub Actions / 수동 실행용)
// 상시 서버에서의 주기 갱신은 server.js 참고
import { collectStocks, collectExchangeRate, collectRealEstate } from './collectors.js';

const jobs = [
    ['stocks', collectStocks],
    ['exchange', collectExchangeRate],
    ['realEstate', collectRealEstate],
];

let failed = 0;
for (const [name, job] of jobs) {
    try {
        await job();
    } catch (e) {
        failed++;
        console.error(`[${name}] failed:`, e.message);
    }
}

if (failed === jobs.length) process.exit(1);
