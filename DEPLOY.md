# Deployment Guide

이 프로젝트는 두 가지 방식으로 배포할 수 있습니다.

1. **상시 Node.js 서버 (VM / GCP + PM2)** — `server.js`가 정적 프론트엔드 서빙과 주기적 데이터 수집(주가 10분 / 환율 30분 / 부동산 6시간)을 함께 수행합니다.
2. **GitHub Actions + GitHub Pages (정적 배포)** — `.github/workflows/update_data.yml`이 6시간마다 `npm run scrape`로 `public/data/*.json`을 갱신하고 `dist`를 빌드해 GitHub Pages에 자동 배포합니다.

---

## Option 1: Google Cloud / Linux VM (PM2)

### 1. Update Code
```bash
git pull origin main
```

### 2. Install Dependencies
```bash
npm ci
```

### 3. Build Frontend
```bash
npm run build
```

### 4. Install System Dependencies (Linux Only)
Puppeteer(Chrome) 실행에 필요한 시스템 라이브러리를 설치합니다 (Ubuntu 24.04+ `libasound2t64` 자동 대응):
```bash
chmod +x install_puppeteer_deps.sh
./install_puppeteer_deps.sh
```

### 5. Run the Application
`serve -s dist` 대신 `server.js`를 실행해야 백엔드 스케줄러(`/data`, `/api/status`)가 함께 동작합니다.

```bash
pm2 delete my-stock-app 2>/dev/null || true
chmod +x run_pm2_server.sh
./run_pm2_server.sh
```

필요 시 환경변수로 바인드 주소·포트와 수집 주기(분)를 조정할 수 있습니다(기본값 `HOST=127.0.0.1`, 외부 직접 노출 VM은 `HOST=0.0.0.0`):
```bash
HOST=0.0.0.0 PORT=3000 STOCK_INTERVAL_MIN=10 EXCHANGE_INTERVAL_MIN=30 REAL_ESTATE_INTERVAL_MIN=360 pm2 start server.js --name my-stock-app
```

### 6. Verify
```bash
pm2 logs my-stock-app
curl http://localhost:3000/api/status
```

---

## Option 2: GitHub Pages (Static + Actions)

- `.github/workflows/update_data.yml`이 6시간 주기(`cron: '0 */6 * * *'`) 및 수동 트리거(`workflow_dispatch`)로 데이터를 수집해 `public/data/*.json`을 커밋하고 `gh-pages` 브랜치로 배포합니다.
- 저장소 Settings → Pages에서 `gh-pages` 브랜치를 소스로 지정하면 별도 서버 없이 운영할 수 있습니다.

