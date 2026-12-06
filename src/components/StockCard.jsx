import React, { useState } from 'react';
import { StockChart } from './StockChart';

export function StockCard({ stock }) {
    const [range, setRange] = useState('1W');
    const price = Number.isFinite(stock.price) ? stock.price : 0;
    const change = Number.isFinite(stock.change) ? stock.change : 0;
    const changePercent = Number.isFinite(stock.changePercent) ? stock.changePercent : 0;
    const isPositive = change >= 0;
    // Use hex codes directly to avoid issues with SVG IDs in charts
    const changeColor = isPositive ? '#00e676' : '#ff1744';
    const changeSign = isPositive ? '+' : '';

    const chartData = stock.history ? stock.history[range] : [];

    const formatPrice = (price) => {
        return new Intl.NumberFormat(stock.currency === 'KRW' ? 'ko-KR' : 'en-US', {
            style: 'currency',
            currency: stock.currency,
            minimumFractionDigits: stock.currency === 'KRW' ? 0 : 2,
            maximumFractionDigits: stock.currency === 'KRW' ? 0 : 2,
        }).format(price);
    };

    const formatChange = (change) => {
        // For change, we just want the number, not the currency symbol usually, 
        // but let's keep it consistent or just number. 
        // User request implied "won" representation.
        // Let's use the currency symbol for change too.
        return new Intl.NumberFormat(stock.currency === 'KRW' ? 'ko-KR' : 'en-US', {
            style: 'currency',
            currency: stock.currency,
            minimumFractionDigits: stock.currency === 'KRW' ? 0 : 2,
            maximumFractionDigits: stock.currency === 'KRW' ? 0 : 2,
            signDisplay: 'never' // We handle sign manually
        }).format(Math.abs(change));
    };

    return (
        <div className="glass-panel" style={{
            padding: '1.5rem',
            borderRadius: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
            transition: 'transform 0.2s ease',
            cursor: 'default',
            minHeight: '350px'
        }}
        >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                    <h3 style={{
                        margin: 0,
                        fontSize: '1.5rem',
                        fontWeight: '700',
                        color: 'var(--text-primary)'
                    }}>
                        {stock.symbol}
                    </h3>
                    <p style={{
                        margin: 0,
                        fontSize: '0.875rem',
                        color: 'var(--text-secondary)'
                    }}>
                        {stock.name}
                    </p>
                </div>
                <div style={{
                    padding: '4px 8px',
                    borderRadius: '8px',
                    backgroundColor: isPositive ? 'rgba(0, 230, 118, 0.1)' : 'rgba(255, 23, 68, 0.1)',
                    color: changeColor,
                    fontWeight: '600',
                    fontSize: '0.875rem'
                }}>
                    {changeSign}{changePercent.toFixed(2)}%
                </div>
            </div>

            <div style={{ marginTop: '0.5rem' }}>
                <span style={{
                    fontSize: '2rem',
                    fontWeight: '700',
                    letterSpacing: '-0.02em'
                }}>
                    {formatPrice(price)}
                </span>
                <span style={{
                    marginLeft: '0.5rem',
                    fontSize: '0.875rem',
                    color: changeColor
                }}>
                    {changeSign}{formatChange(change)}
                </span>
            </div>

            {/* Time Range Tabs */}
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
                {['1W', '1M', '1Y'].map(r => (
                    <button
                        key={r}
                        onClick={() => setRange(r)}
                        style={{
                            background: range === r ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                            border: 'none',
                            color: range === r ? 'var(--text-primary)' : 'var(--text-secondary)',
                            padding: '4px 12px',
                            borderRadius: '20px',
                            cursor: 'pointer',
                            fontSize: '0.75rem',
                            fontWeight: '600',
                            transition: 'all 0.2s ease'
                        }}
                    >
                        {r}
                    </button>
                ))}
            </div>

            {/* Chart */}
            <StockChart data={chartData} color={changeColor} currency={stock.currency} range={range} />
        </div>
    );
}
