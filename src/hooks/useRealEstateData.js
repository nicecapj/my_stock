import { useState, useEffect } from 'react';

const DATA_URL = '/api/real-estate';

export function useRealEstateData() {
    const [listings, setListings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const parsePrice = (priceStr) => {
        if (!priceStr) return 0;
        // "18억" -> 1800000000
        // "17억 5,000" -> 1750000000
        try {
            let price = 0;
            const cleanStr = priceStr.replace(/,/g, '');
            const parts = cleanStr.split('억');
            if (parts[0]) {
                price += parseInt(parts[0].trim()) * 100000000;
            }
            if (parts[1]) {
                const remainder = parseInt(parts[1].trim());
                if (!isNaN(remainder)) {
                    price += remainder * 10000;
                }
            }
            return price;
        } catch (e) {
            return 0;
        }
    };

    const fetchData = async () => {
        try {
            const response = await fetch(DATA_URL);
            if (!response.ok) {
                throw new Error('Network response was not ok');
            }
            const scrapedData = await response.json();

            // Map scraper data to app format
            const formattedListings = scrapedData.map((item, index) => {
                return {
                    id: index, // Scraper doesn't give ID, so use index
                    name: item.name,
                    price: item.price,
                    rawPrice: parsePrice(item.price),
                    type: item.type || '매매',
                    specs: item.specs,
                    date: new Date().toLocaleDateString('ko-KR', { year: '2-digit', month: '2-digit', day: '2-digit' }) // Current date as fetch time
                };
            }).filter(item => item.rawPrice >= 1430000000);

            setListings(formattedListings);
            setLoading(false);
        } catch (err) {
            console.error("Failed to fetch data:", err);
            setError(err);
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 10 * 60 * 1000); // 10 minutes

        return () => clearInterval(interval);
    }, []);

    return { listings, loading, error };
}
