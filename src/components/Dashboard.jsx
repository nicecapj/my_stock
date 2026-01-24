import React, { useState } from 'react';
import { useStockData } from '../hooks/useStockData';
import { StockCard } from './StockCard';
import { RealEstateCard } from './RealEstateCard';
import { useRealEstateData } from '../hooks/useRealEstateData';
import { useExchangeRate } from '../hooks/useExchangeRate';
import { ExchangeRateChart } from './ExchangeRateChart';

export function Dashboard() {
    const { stocks } = useStockData();
    const { listings: realEstateListings, error: realEstateError } = useRealEstateData();

    const timeRanges = [
        { label: '1주', days: 7 },
        { label: '1달', days: 30 },
        { label: '1년', days: 365 },
        { label: '5년', days: 1825 }
    ];

    // Default to 1 month
    const [selectedRange, setSelectedRange] = useState(timeRanges[1]);

    const { rate, history } = useExchangeRate(selectedRange.days);

    const usStocks = stocks.filter(s => s.category === 'US');
    const krStocks = stocks.filter(s => s.category === 'KR');

    return (
        <div style={{
            maxWidth: '1200px',
            margin: '0 auto',
            padding: '2rem'
        }}>
            <header style={{ marginBottom: '3rem' }}>
                <h1 className="text-gradient" style={{
                    fontSize: '3rem',
                    fontWeight: '800',
                    marginBottom: '0.5rem',
                    letterSpacing: '-0.03em'
                }}>
                    Checked Infomation.
                </h1>
                <p style={{ color: 'var(--text-secondary)', fontSize: '1.125rem' }}>
                    Real-time market overview
                </p>
                {rate && (
                    <div style={{ marginTop: '1.5rem', maxWidth: '300px' }}>
                        <p style={{
                            color: 'var(--accent-green)',
                            fontSize: '1.5rem',
                            fontWeight: '700',
                        }}>
                            환율 : {Math.floor(rate)}won/1Dollor
                        </p>

                        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem', marginTop: '0.5rem' }}>
                            {timeRanges.map(range => (
                                <button
                                    key={range.label}
                                    onClick={() => setSelectedRange(range)}
                                    style={{
                                        background: selectedRange.label === range.label ? 'var(--accent-green)' : 'rgba(255, 255, 255, 0.1)',
                                        color: selectedRange.label === range.label ? '#000' : 'var(--text-secondary)',
                                        border: 'none',
                                        borderRadius: '4px',
                                        padding: '0.25rem 0.5rem',
                                        fontSize: '0.8rem',
                                        cursor: 'pointer',
                                        fontWeight: '600',
                                        transition: 'all 0.2s'
                                    }}
                                >
                                    {range.label}
                                </button>
                            ))}
                        </div>

                        <ExchangeRateChart data={history} color="var(--accent-green)" />
                    </div>
                )}
            </header>

            {/* US Stocks Section */}
            <section style={{ marginBottom: '3rem' }}>
                <h2 style={{
                    color: 'var(--text-primary)',
                    fontSize: '1.5rem',
                    marginBottom: '1.5rem',
                    borderLeft: '4px solid var(--accent-blue)',
                    paddingLeft: '1rem'
                }}>
                    US Market
                </h2>
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                    gap: '1.5rem'
                }}>
                    {usStocks.map(stock => (
                        <StockCard key={stock.symbol} stock={stock} />
                    ))}
                </div>
            </section>

            {/* Korean Stocks Section */}
            <section>
                <h2 style={{
                    color: 'var(--text-primary)',
                    fontSize: '1.5rem',
                    marginBottom: '1.5rem',
                    borderLeft: '4px solid var(--accent-purple)',
                    paddingLeft: '1rem'
                }}>
                    Korean Market
                </h2>
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                    gap: '1.5rem'
                }}>
                    {krStocks.map(stock => (
                        <StockCard key={stock.symbol} stock={stock} />
                    ))}
                </div>
            </section>

            {/* Real Estate Section */}
            <section>
                <h2 style={{
                    color: 'var(--text-primary)',
                    fontSize: '1.5rem',
                    marginBottom: '1.5rem',
                    borderLeft: '4px solid #ffd700',
                    paddingLeft: '1rem'
                }}>
                    Real Estate Watchlist
                </h2>
                {realEstateError ? (
                    <div style={{
                        padding: '2rem',
                        textAlign: 'center',
                        backgroundColor: 'rgba(239, 68, 68, 0.1)',
                        borderRadius: '12px',
                        border: '1px solid rgba(239, 68, 68, 0.2)',
                        color: '#ef4444' // Red color for error
                    }}>
                        <p style={{ margin: 0, fontWeight: '600' }}>정보를 가져오지 못했습니다</p>
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '3rem' }}>
                        {Object.entries(realEstateListings.reduce((acc, listing) => {
                            const group = listing.complexName || '기타';
                            if (!acc[group]) acc[group] = [];
                            acc[group].push(listing);
                            return acc;
                        }, {})).map(([complexName, listings]) => (
                            <div key={complexName}>
                                <h3 style={{
                                    color: 'var(--text-secondary)',
                                    fontSize: '1.2rem',
                                    marginBottom: '1rem',
                                    paddingBottom: '0.5rem',
                                    borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.5rem'
                                }}>
                                    <span style={{ color: '#ffd700' }}>🏢</span> {complexName}
                                    <span style={{ fontSize: '0.8rem', opacity: 0.6 }}>({listings.length})</span>
                                </h3>
                                <div style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                                    gap: '1.5rem'
                                }}>
                                    {listings.map(listing => (
                                        <RealEstateCard key={listing.id} listing={listing} />
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}

