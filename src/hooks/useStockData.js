import { useState, useEffect } from 'react';

const INITIAL_DATA = [
    { symbol: 'SPY', name: 'S&P 500 ETF', price: 445.20, change: 1.25, changePercent: 0.28, currency: 'USD', category: 'US' },
    { symbol: 'SCHD', name: 'Schwab US Div. ETF', price: 72.50, change: -0.15, changePercent: -0.21, currency: 'USD', category: 'US' },
    { symbol: 'AAPL', name: 'Apple Inc.', price: 178.35, change: 2.10, changePercent: 1.19, currency: 'USD', category: 'US' },
    { symbol: 'TSLA', name: 'Tesla, Inc.', price: 245.60, change: -5.40, changePercent: -2.15, currency: 'USD', category: 'US' },
    { symbol: '036570', name: 'NCSoft Corp', price: 215000, change: -3500, changePercent: -1.60, currency: 'KRW', category: 'KR' },
];

// Helper to generate mock history
const generateHistory = (basePrice, period) => {
    const data = [];
    let points = 0;
    let volatility = 0;

    switch (period) {
        case '1W':
            points = 7 * 24; // Hourly-ish
            volatility = 0.005;
            break;
        case '1M':
            points = 30;
            volatility = 0.01;
            break;
        case '1Y':
            points = 52;
            volatility = 0.03;
            break;
        default:
            points = 10;
    }

    let currentPrice = basePrice * (1 - (Math.random() * 0.1 - 0.05)); // Start slightly off

    for (let i = 0; i < points; i++) {
        const change = 1 + (Math.random() * volatility * 2 - volatility);
        currentPrice *= change;
        data.push({
            time: i,
            price: currentPrice
        });
    }
    // Ensure last point is close to current price
    data[data.length - 1].price = basePrice;
    return data;
};

export function useStockData() {
    const [stocks, setStocks] = useState(() =>
        INITIAL_DATA.map(stock => ({
            ...stock,
            history: {
                '1W': generateHistory(stock.price, '1W'),
                '1M': generateHistory(stock.price, '1M'),
                '1Y': generateHistory(stock.price, '1Y'),
            }
        }))
    );

    useEffect(() => {
        const interval = setInterval(() => {
            setStocks(currentStocks =>
                currentStocks.map(stock => {
                    // Simulate small random price movements
                    const volatility = 0.002; // 0.2% max change per tick
                    const changeFactor = 1 + (Math.random() * volatility * 2 - volatility);
                    const newPrice = stock.price * changeFactor;
                    const priceChange = newPrice - stock.price;

                    // Deep copy history for 1W to ensure immutability
                    const newHistory1W = [...stock.history['1W']];
                    const lastIndex = newHistory1W.length - 1;

                    if (lastIndex >= 0) {
                        newHistory1W[lastIndex] = {
                            ...newHistory1W[lastIndex],
                            price: newPrice
                        };
                    }

                    return {
                        ...stock,
                        price: newPrice,
                        change: stock.change + priceChange,
                        changePercent: ((stock.change + priceChange) / (newPrice - (stock.change + priceChange))) * 100,
                        history: {
                            ...stock.history,
                            '1W': newHistory1W
                        }
                    };
                })
            );
        }, 3000); // Update every 3 seconds

        return () => clearInterval(interval);
    }, []);

    return { stocks };
}
