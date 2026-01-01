import React from 'react';
import { useStockData } from '../hooks/useStockData';
import { StockCard } from './StockCard';
import { RealEstateCard } from './RealEstateCard';
import { useRealEstateData } from '../hooks/useRealEstateData';

export function Dashboard() {
    const { stocks } = useStockData();
    const { listings: realEstateListings } = useRealEstateData();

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
                    My Portfolio
                </h1>
                <p style={{ color: 'var(--text-secondary)', fontSize: '1.125rem' }}>
                    Real-time market overview
                </p>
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
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                    gap: '1.5rem'
                }}>
                    {realEstateListings.map(listing => (
                        <RealEstateCard key={listing.id} listing={listing} />
                    ))}
                </div>
            </section>
        </div>
    );
}
