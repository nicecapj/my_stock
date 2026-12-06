import React, { useState } from 'react';
import { useStockData } from '../hooks/useStockData';
import { StockCard } from './StockCard';
import { RealEstateCard } from './RealEstateCard';
import { useRealEstateData } from '../hooks/useRealEstateData';
import { useExchangeRate } from '../hooks/useExchangeRate';
import { ExchangeRateChart } from './ExchangeRateChart';

function formatUpdatedAt(isoString) {
    if (!isoString) return null;
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleString('ko-KR', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function StatusBox({ message, isError = false }) {
    return (
        <div style={{
            padding: '2rem',
            textAlign: 'center',
            backgroundColor: isError ? 'rgba(239, 68, 68, 0.1)' : 'rgba(255, 255, 255, 0.03)',
            borderRadius: '12px',
            border: isError ? '1px solid rgba(239, 68, 68, 0.2)' : '1px solid var(--glass-border)',
            color: isError ? '#ef4444' : 'var(--text-secondary)'
        }}>
            <p style={{ margin: 0, fontWeight: '600' }}>{message}</p>
        </div>
    );
}

export function Dashboard() {
    const {
        stocks,
        lastUpdated: stockUpdatedAt,
        loading: stockLoading,
        error: stockError,
    } = useStockData();
    const {
        listings: realEstateListings,
        lastUpdated: realEstateUpdatedAt,
        loading: realEstateLoading,
        error: realEstateError,
    } = useRealEstateData();

    const timeRanges = [
        { key: '1W', label: '1주', days: 7 },
        { key: '1M', label: '1달', days: 30 },
        { key: '1Y', label: '1년', days: 365 },
        { key: '5Y', label: '5년', days: 1825 }
    ];

    // Default to 1 month
    const [selectedRange, setSelectedRange] = useState(timeRanges[1]);
    const [tradeTypeFilter, setTradeTypeFilter] = useState('매매');

    const { rate, history, lastUpdated: fxUpdatedAt } = useExchangeRate(selectedRange.key);

    const usStocks = stocks.filter(s => s.category === 'US');
    const krStocks = stocks.filter(s => s.category === 'KR');
    const filteredRealEstate = tradeTypeFilter === '전체'
        ? realEstateListings
        : realEstateListings.filter(l => l.type === tradeTypeFilter);

    const stockUpdatedLabel = formatUpdatedAt(stockUpdatedAt);
    const fxUpdatedLabel = formatUpdatedAt(fxUpdatedAt);
    const realEstateUpdatedLabel = formatUpdatedAt(realEstateUpdatedAt);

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
                    Checked Information.
                </h1>
                <p style={{ color: 'var(--text-secondary)', fontSize: '1.125rem', margin: 0 }}>
                    Real-time market overview
                </p>
                {rate && (
                    <div style={{ marginTop: '1.5rem', maxWidth: '340px' }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem', flexWrap: 'wrap' }}>
                            <p style={{
                                color: 'var(--accent-green)',
                                fontSize: '1.5rem',
                                fontWeight: '700',
                                margin: 0,
                            }}>
                                환율 : {rate.toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}원 / $1
                            </p>
                            {fxUpdatedLabel && (
                                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                    {fxUpdatedLabel} 기준
                                </span>
                            )}
                        </div>

                        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem', marginTop: '0.75rem' }}>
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
                <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    flexWrap: 'wrap',
                    gap: '0.5rem',
                    marginBottom: '1.5rem'
                }}>
                    <h2 style={{
                        color: 'var(--text-primary)',
                        fontSize: '1.5rem',
                        margin: 0,
                        borderLeft: '4px solid var(--accent-blue)',
                        paddingLeft: '1rem'
                    }}>
                        US Market
                    </h2>
                    {stockUpdatedLabel && (
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                            업데이트: {stockUpdatedLabel}
                        </span>
                    )}
                </div>
                {stockError && stocks.length === 0 ? (
                    <StatusBox message="주식 정보를 가져오지 못했습니다" isError />
                ) : stockLoading && stocks.length === 0 ? (
                    <StatusBox message="주식 데이터를 불러오는 중..." />
                ) : (
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                        gap: '1.5rem'
                    }}>
                        {usStocks.map(stock => (
                            <StockCard key={stock.symbol} stock={stock} />
                        ))}
                    </div>
                )}
            </section>

            {/* Korean Stocks Section */}
            <section style={{ marginBottom: '3rem' }}>
                <h2 style={{
                    color: 'var(--text-primary)',
                    fontSize: '1.5rem',
                    marginBottom: '1.5rem',
                    borderLeft: '4px solid var(--accent-purple)',
                    paddingLeft: '1rem'
                }}>
                    Korean Market
                </h2>
                {stockError && stocks.length === 0 ? (
                    <StatusBox message="주식 정보를 가져오지 못했습니다" isError />
                ) : stockLoading && stocks.length === 0 ? (
                    <StatusBox message="주식 데이터를 불러오는 중..." />
                ) : (
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                        gap: '1.5rem'
                    }}>
                        {krStocks.map(stock => (
                            <StockCard key={stock.symbol} stock={stock} />
                        ))}
                    </div>
                )}
            </section>

            {/* Real Estate Section */}
            <section>
                <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '1rem',
                    marginBottom: '1.5rem'
                }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <h2 style={{
                            color: 'var(--text-primary)',
                            fontSize: '1.5rem',
                            margin: 0,
                            borderLeft: '4px solid #ffd700',
                            paddingLeft: '1rem'
                        }}>
                            Real Estate Watchlist
                        </h2>
                        {realEstateUpdatedLabel && (
                            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                업데이트: {realEstateUpdatedLabel}
                            </span>
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                        {['매매', '전세', '월세', '전체'].map(type => (
                            <button
                                key={type}
                                onClick={() => setTradeTypeFilter(type)}
                                style={{
                                    background: tradeTypeFilter === type ? '#ffd700' : 'rgba(255, 255, 255, 0.1)',
                                    color: tradeTypeFilter === type ? '#000' : 'var(--text-secondary)',
                                    border: 'none',
                                    borderRadius: '6px',
                                    padding: '0.3rem 0.7rem',
                                    fontSize: '0.8rem',
                                    cursor: 'pointer',
                                    fontWeight: '600',
                                    transition: 'all 0.2s'
                                }}
                            >
                                {type}
                            </button>
                        ))}
                    </div>
                </div>
                {realEstateError && realEstateListings.length === 0 ? (
                    <StatusBox message="정보를 가져오지 못했습니다" isError />
                ) : realEstateLoading && realEstateListings.length === 0 ? (
                    <StatusBox message="부동산 매물 데이터를 불러오는 중..." />
                ) : filteredRealEstate.length === 0 ? (
                    <StatusBox message="해당 조건의 매물이 없습니다." />
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '3rem' }}>
                        {Object.entries(filteredRealEstate.reduce((acc, listing) => {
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


