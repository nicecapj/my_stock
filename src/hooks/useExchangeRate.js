import { useState, useEffect } from 'react';

export function useExchangeRate(days = 30) {
    const [rate, setRate] = useState(null);
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const fetchRate = async () => {
        try {
            // 1. Fetch Current Rate from Google
            const response = await fetch('https://api.allorigins.win/raw?url=https://www.google.com/finance/quote/USD-KRW');
            if (!response.ok) throw new Error('Failed to fetch rate');

            const html = await response.text();
            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');

            let price = null;
            let priceElement = doc.querySelector('div[data-last-price]');

            if (priceElement) {
                price = priceElement.getAttribute('data-last-price');
            } else {
                const el = doc.querySelector('.YMlKec.fxKbKc') || doc.querySelector('.rPF6Lc');
                if (el) price = el.textContent.replace(/,/g, '');
            }

            if (price) {
                setRate(parseFloat(price));
            }

        } catch (err) {
            console.error('Error fetching exchange rate:', err);
            setError(err);
        }
    };

    const fetchHistory = async () => {
        try {
            setLoading(true);
            // 2. Fetch History using CoinGecko (USDT/KRW) as a reliable proxy for USD/KRW chart
            // This avoids Yahoo/Google CORS and scraping issues. 1 USDT ~= 1 USD for charting purposes.
            // days mapping: 1 week = 7, 1 month = 30, 1 year = 365, 5 years = 1825
            const response = await fetch(
                `https://api.coingecko.com/api/v3/coins/tether/market_chart?vs_currency=krw&days=${days}&interval=daily`
            );

            if (!response.ok) throw new Error('Failed to fetch history');

            const data = await response.json();

            if (data && data.prices) {
                const formattedHistory = data.prices.map(([timestamp, price]) => ({
                    date: new Date(timestamp).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' }),
                    value: price
                }));

                setHistory(formattedHistory);
            }

        } catch (err) {
            console.error('Error fetching history:', err);
            // Fallback to empty history to prevent errors
            setHistory([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        // Initial fetch
        fetchRate();
        fetchHistory();

        // Refresh rate every 10 mins
        const rateInterval = setInterval(fetchRate, 10 * 60 * 1000);

        // Refresh history when days changes is handled by dependency array
        // We don't auto-refresh history every 10 mins strictly, but we could if needed. 
        // For now, let's keep rate refresh separate or re-trigger both.
        // To be simple: just re-trigger both periodically if "days" hasn't changed?
        // Actually, just separate intervals or put both in one. 
        // Let's stick to the previous pattern but include 'days' in the fetch calls.

        return () => clearInterval(rateInterval);
    }, [days]); // Refetch history when days changes

    return { rate, history, loading, error };
}
