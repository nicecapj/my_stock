# My Stock & Real Estate Dashboard

관악구 관심 아파트 시세(네이버 부동산 / 호갱노노), 미국·한국 관심 주식(Yahoo Finance), USD/KRW 환율 추이를 한 화면에서 확인하는 대시보드입니다.

## 주요 기능

- **환율 (USD/KRW)**: Yahoo Finance `KRW=X` 기반 현재 환율 및 1주 / 1달 / 1년 / 5년 차트
- **주식 (US / KR)**: 종목별 현재가, 전일 대비 등락률, 1W / 1M / 1Y 인터랙티브 차트
- **관악구 부동산 매물**: 네이버 부동산 + 호갱노노 수집, 단지별 그룹핑, 중복 매물 제거, 매매/전세/월세 필터

## 관심 종목 / 단지 설정

[`config/watchlist.json`](./config/watchlist.json)에서 수집 대상 주식(`stocks`)과 아파트 단지(`complexes`)를 수정할 수 있습니다.

## 실행 방법

```bash
npm install

# 개발 모드 (Express 수집 서버 + Vite 개발 서버 동시 실행)
npm start

# 1회 데이터 수동 수집
npm run scrape

# 프로덕션 빌드 및 검증
npm run lint
npm run build
```

## 배포

VM(PM2) 상시 서버 실행 및 GitHub Pages 자동 배포 방법은 [`DEPLOY.md`](./DEPLOY.md)를 참고하세요.
