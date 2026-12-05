import { useState, useEffect } from 'react';
import { REFRESH_MS } from './refresh';

const DATA_URL = './data/exchange_rate.json';

export function useExchangeRate(days = 30) {
    const [rate, setRate] = useState(null);
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchData = async () => {
            try {
                setLoading(true);
                const response = await fetch(`${DATA_URL}?t=${Date.now()}`, { cache: 'no-store' });
                if (!response.ok) throw new Error(`Failed to fetch exchange rate data: ${response.status} ${response.statusText}`);

                const data = await response.json();

                if (data) {
                    setRate(data.rate);
                    // Filter history based on days if needed, but for now just show what's in the file (which is 30 days)
                    // If the user requests more days later, we might need to store more history
                    if (data.history) {
                        // Resizing history based on 'days' prop if the file contains enough data could be added here
                        // For now, simple pass-through
                        setHistory(data.history);
                    }
                }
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
    }, [days]); // Re-fetch if days change (though file is same, logic remains consistent)

    return { rate, history, loading, error };
}
