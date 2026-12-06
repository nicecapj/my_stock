import { useState, useEffect, useMemo } from 'react';
import { REFRESH_MS } from './refresh';

const DATA_URL = './data/exchange_rate.json';

const DAYS_TO_RANGE_KEY = {
    7: '1W',
    30: '1M',
    365: '1Y',
    1825: '5Y',
};

export function useExchangeRate(rangeOrDays = '1M') {
    const [rawData, setRawData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const response = await fetch(`${DATA_URL}?t=${Date.now()}`, { cache: 'no-store' });
                if (!response.ok) throw new Error(`Failed to fetch exchange rate data: ${response.status} ${response.statusText}`);

                const data = await response.json();
                setRawData(data || null);
                setError(null);
            } catch (err) {
                console.error('Error fetching exchange rate:', err);
                setError(err);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
        const id = setInterval(fetchData, REFRESH_MS);
        return () => clearInterval(id);
    }, []);

    const { rate, history, lastUpdated } = useMemo(() => {
        if (!rawData) return { rate: null, history: [], lastUpdated: null };

        const rangeKey = typeof rangeOrDays === 'string'
            ? rangeOrDays
            : (DAYS_TO_RANGE_KEY[rangeOrDays] || '1M');
        const fallbackDays = typeof rangeOrDays === 'number'
            ? rangeOrDays
            : ({ '1W': 7, '1M': 30, '1Y': 365, '5Y': 1825 }[rangeKey] || 30);

        const byRange = rawData.historyByRange?.[rangeKey];
        let selectedHistory = [];
        if (Array.isArray(byRange) && byRange.length > 0) {
            selectedHistory = byRange;
        } else if (Array.isArray(rawData.history)) {
            // 구버전 exchange_rate.json(30일 배열만 존재) 호환: 요청 기간만큼 슬라이싱
            selectedHistory = rawData.history.slice(-fallbackDays);
        }

        return {
            rate: rawData.rate ?? null,
            history: selectedHistory,
            lastUpdated: rawData.lastUpdated || null,
        };
    }, [rawData, rangeOrDays]);

    return { rate, history, lastUpdated, loading, error };
}
