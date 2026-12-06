import { useState, useEffect } from 'react';
import { REFRESH_MS } from './refresh';

const DATA_URL = './data/stocks.json';

export function useStockData() {
    const [stocks, setStocks] = useState([]);
    const [lastUpdated, setLastUpdated] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const response = await fetch(`${DATA_URL}?t=${Date.now()}`, { cache: 'no-store' });
                if (!response.ok) throw new Error(`Failed to fetch stock data: ${response.status}`);
                const data = await response.json();
                setStocks(data.stocks || []);
                setLastUpdated(data.lastUpdated || null);
                setError(null);
            } catch (err) {
                console.error('Error fetching stock data:', err);
                setError(err);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
        const id = setInterval(fetchData, REFRESH_MS);
        return () => clearInterval(id);
    }, []);

    return { stocks, lastUpdated, loading, error };
}
