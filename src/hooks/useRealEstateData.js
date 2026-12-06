import { useState, useEffect } from 'react';
import { REFRESH_MS } from './refresh';

const DATA_URL = './data/real_estate.json'; // Explicit relative path

// 구버전 데이터(네이버 약칭)의 단지명을 호갱노노와 동일하게 통일
const COMPLEX_NAME_ALIASES = {
    '성우': '봉천동 현대성우',
    '현대성우': '봉천동 현대성우',
    '대우디오슈페리움1단지': '봉천동 대우디오슈페리움1단지',
    '금강아미움': '봉천동 금강아미움',
    '서울대입구아이원': '봉천동 서울대입구아이원',
};

function parsePrice(priceStr) {
    if (!priceStr) return 0;
    // 월세("5억 / 170") 등은 보증금 부분만 가격으로 파싱
    const mainPart = String(priceStr).split('/')[0].replace(/,/g, '').trim();
    if (mainPart.includes('억')) {
        const [eokPart, manPart] = mainPart.split('억');
        let price = (parseInt(eokPart.trim(), 10) || 0) * 100000000;
        if (manPart) {
            const remainder = parseInt(manPart.trim(), 10);
            if (!isNaN(remainder)) price += remainder * 10000;
        }
        return price;
    }
    const manOnly = parseInt(mainPart, 10);
    return isNaN(manOnly) ? 0 : manOnly * 10000;
}

function normalizeComplexName(item) {
    if (item.complexName) return item.complexName;
    const raw = (item.name || '기타').replace(/\s+\d+동$/, '').trim();
    return COMPLEX_NAME_ALIASES[raw] || raw;
}

function normalizeTradeType(item) {
    if (item.type === '매매' || item.type === '전세' || item.type === '월세') {
        return item.type;
    }
    // 구버전 네이버 데이터는 realEstateTypeName("아파트", "오피스텔")이 들어있으며 모두 매매(b=A1) 필터 결과
    return '매매';
}

function formatPyeong(item) {
    const supply = Number(item.supplyArea) || null;
    const exclusive = Number(item.exclusiveArea) || null;

    if (supply) {
        const sP = Math.round(supply * 0.3025);
        if (exclusive && exclusive !== supply) {
            return `${sP}평 (전용 ${Math.round(exclusive * 0.3025)}평)`;
        }
        return `${sP}평`;
    }

    const specs = item.specs || '';
    // "110C / 84m²" 처럼 m²가 붙은 공급/전용 형식만 슬래시 분리 (네이버 층수 "3/15" 오파싱 방지)
    const slashAreaMatch = specs.match(/(\d+)[A-Za-z0-9]*\s*\/\s*(\d+)\s*m²/);
    if (slashAreaMatch) {
        const sP = Math.round(parseInt(slashAreaMatch[1], 10) * 0.3025);
        const eP = Math.round(parseInt(slashAreaMatch[2], 10) * 0.3025);
        return `${sP}평 (전용 ${eP}평)`;
    }

    if (Number(item.area) > 0) {
        const sP = Math.round(Number(item.area) * 0.3025);
        if (exclusive && exclusive !== Number(item.area)) {
            return `${sP}평 (전용 ${Math.round(exclusive * 0.3025)}평)`;
        }
        return `${sP}평`;
    }

    const pyeongMatch = specs.match(/(\d+)\s*평/);
    if (pyeongMatch) return `${pyeongMatch[1]}평`;

    const m2Match = specs.match(/(\d+)\s*m²/);
    if (m2Match) return `${Math.round(parseInt(m2Match[1], 10) * 0.3025)}평`;

    return '';
}

function extractFloorKey(item) {
    const specs = item.specs || '';
    if (item.source === 'Hogangnono') {
        // 구버전 버그("floor": "110") 대응: specs에서 실제 층수 우선 추출
        const m = specs.match(/(저층|중층|고층|\d+층)/);
        if (m) return m[0];
    }
    const rawFloor = String(item.floor || '').trim();
    if (!rawFloor) return '';
    // 네이버 "11/15" -> "11층", "저/15" -> "저층", "중/17" -> "중층"
    const naverMatch = rawFloor.match(/^(\d+|저|중|고)\/\d+$/);
    if (naverMatch) return `${naverMatch[1]}층`;
    return rawFloor;
}

function formatSpecDetail(item) {
    const specs = (item.specs || '').trim();
    if (item.source === 'Hogangnono') {
        // 앞의 면적 표기("110C / 84m², ") 제거
        return specs.replace(/^\d+[A-Za-z0-9]*\s*\/\s*\d+\s*m²,\s*/, '').trim();
    }
    // 네이버: 앞의 areaName("151 ", "138D ") 제거하여 층수/향만 표시
    return specs.replace(/^\d+[A-Za-z0-9]*\s+/, '').trim();
}

function deduplicateListings(items) {
    // 네이버(개별 매물 링크 보유)를 호갱노노보다 우선 유지
    const prioritized = [...items].sort((a, b) => {
        if (a.source === b.source) return 0;
        return a.source === 'Naver' ? -1 : 1;
    });

    const seenLinks = new Set();
    const seenUnits = new Set();
    const deduped = [];

    for (const item of prioritized) {
        if (item.source === 'Naver' && item.link) {
            if (seenLinks.has(item.link)) continue;
            seenLinks.add(item.link);
        }

        const floorKey = extractFloorKey(item);
        const unitKey = (item.dong && floorKey)
            ? `${item.complexName}|${item.dong}|${item.type}|${item.rawPrice}|${floorKey}`
            : null;

        if (unitKey) {
            if (seenUnits.has(unitKey)) continue;
            seenUnits.add(unitKey);
        }

        deduped.push(item);
    }

    return deduped;
}

export function useRealEstateData() {
    const [listings, setListings] = useState([]);
    const [lastUpdated, setLastUpdated] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchData = async () => {
            try {
                // Fetch from static JSON file
                const response = await fetch(`${DATA_URL}?t=${Date.now()}`, { cache: 'no-store' });
                if (!response.ok) {
                    throw new Error(`Failed to fetch real estate data: ${response.status} ${response.statusText}`);
                }
                const scrapedData = await response.json();
                const rawListings = Array.isArray(scrapedData) ? scrapedData : (scrapedData?.listings || []);
                const updatedIso = Array.isArray(scrapedData) ? null : (scrapedData?.lastUpdated || null);
                const formattedDate = updatedIso
                    ? new Date(updatedIso).toLocaleDateString('ko-KR', { year: '2-digit', month: '2-digit', day: '2-digit' })
                    : null;

                const mapped = rawListings.map((item, index) => {
                    const complexName = normalizeComplexName(item);
                    const dong = item.dong || '';
                    const displayName = (complexName + (dong ? ` ${dong}` : '')).trim();
                    const type = normalizeTradeType(item);
                    const rawPrice = parsePrice(item.price);

                    return {
                        id: item.link && item.source === 'Naver'
                            ? item.link
                            : `${item.source || 'src'}-${complexName}-${dong}-${type}-${item.price}-${index}`,
                        name: displayName,
                        complexName,
                        dong,
                        price: item.price,
                        rawPrice,
                        type,
                        specs: item.specs || '',
                        specDetail: formatSpecDetail(item),
                        pyeong: formatPyeong(item),
                        floor: extractFloorKey(item),
                        source: item.source || '',
                        link: item.link || null,
                        date: formattedDate,
                    };
                }).filter(item => item.type === '매매' ? item.rawPrice >= 700000000 : item.rawPrice > 0);

                const formattedListings = deduplicateListings(mapped)
                    .sort((a, b) => a.complexName.localeCompare(b.complexName) || a.rawPrice - b.rawPrice);

                setListings(formattedListings);
                setLastUpdated(updatedIso);
                setError(null);
                setLoading(false);
            } catch (err) {
                console.error("Failed to fetch real estate data:", err);
                setError(err);
                setLoading(false);
            }
        };

        fetchData();
        const id = setInterval(fetchData, REFRESH_MS);
        return () => clearInterval(id);
    }, []);

    return { listings, lastUpdated, loading, error };
}
