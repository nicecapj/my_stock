import { useState, useEffect } from 'react';
import { REFRESH_MS } from './refresh';

const DATA_URL = './data/real_estate.json'; // Explicit relative path

export function useRealEstateData() {
    const [listings, setListings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const parsePrice = (priceStr) => {
        if (!priceStr) return 0;
        // "18억" -> 1800000000, "17억 5,000" -> 1750000000
        const cleanStr = String(priceStr).replace(/,/g, '');
        const parts = cleanStr.split('억');
        let price = 0;
        if (parts[0]) price += (parseInt(parts[0].trim(), 10) || 0) * 100000000;
        if (parts[1]) {
            const remainder = parseInt(parts[1].trim(), 10);
            if (!isNaN(remainder)) price += remainder * 10000;
        }
        return price;
    };

    useEffect(() => {
        const fetchData = async () => {
            try {
                // Fetch from static JSON file
                const response = await fetch(`${DATA_URL}?t=${Date.now()}`, { cache: 'no-store' });
                if (!response.ok) {
                    throw new Error(`Failed to fetch real estate data: ${response.status} ${response.statusText}`);
                }
                const scrapedData = await response.json();

                const formattedListings = scrapedData.map((item, index) => {
                    // Extract area information (Supply vs Exclusive)
                    // Naver Format: "112B/84m², ..." -> Supply: 112, Exclusive: 84
                    let pyeongStr = '';
                    if (item.specs) {
                        // Check for "Supplier/Exclusive" format (containing slash)
                        if (item.specs.includes('/')) {
                            const parts = item.specs.split('/');
                            // Part 1: Supply Area (remove non-digits, e.g. "112B" -> 112)
                            const part1 = parseInt(parts[0].replace(/\D/g, '') || '0', 10);

                            // Part 2: Exclusive Area (usually follows slash, e.g. "84m²")
                            const part2Str = parts[1] || '';
                            const part2Match = part2Str.match(/(\d+)/);
                            const part2 = part2Match ? parseInt(part2Match[1], 10) : 0;

                            if (part1) {
                                const sP = Math.round(part1 * 0.3025);
                                pyeongStr = `${sP}평`;
                                if (part2) {
                                    const eP = Math.round(part2 * 0.3025);
                                    pyeongStr += ` (전용 ${eP}평)`;
                                }
                            }
                        } else {
                            // No slash. Check for '평' or 'm²'.
                            const pyungMatch = item.specs.match(/(\d+)평/);
                            if (pyungMatch) {
                                pyeongStr = `${pyungMatch[1]}평`;
                            } else {
                                const m2Match = item.specs.match(/(\d+)m²/);
                                if (m2Match) {
                                    const sP = Math.round(parseInt(m2Match[1], 10) * 0.3025);
                                    pyeongStr = `${sP}평`;
                                }
                            }
                        }
                    }

                    // Extract Complex Name (remove " 101동" etc)
                    const complexName = item.name.replace(/\s\d+동$/, '').trim();

                    return {
                        id: index,
                        name: item.name,
                        complexName: complexName,
                        price: item.price,
                        rawPrice: parsePrice(item.price),
                        type: item.type || '매매',
                        specs: item.specs,
                        pyeong: pyeongStr,
                        link: item.link,
                        // Use a fixed date or the one from file if available, but for now just today
                        date: new Date().toLocaleDateString('ko-KR', { year: '2-digit', month: '2-digit', day: '2-digit' })
                    };
                }).filter(item => item.rawPrice >= 700000000)
                    .sort((a, b) => a.complexName.localeCompare(b.complexName) || a.rawPrice - b.rawPrice);

                setListings(formattedListings);
                setLoading(false);
            } catch (err) {
                console.error("Failed to fetch real estate data:", err);
                setError(err);
                setListings([]);
                setLoading(false);
            }
        };

        fetchData();
        const id = setInterval(fetchData, REFRESH_MS);
        return () => clearInterval(id);
    }, []);

    return { listings, loading, error };
}
