import React from 'react';

const SOURCE_LABELS = {
    Naver: '네이버',
    Hogangnono: '호갱노노',
};

export function RealEstateCard({ listing }) {
    const accentColor = '#ffd700';
    const sourceLabel = SOURCE_LABELS[listing.source] || listing.source;

    const titleElement = (
        <h3 style={{
            margin: 0,
            fontSize: '1.25rem',
            fontWeight: '700',
            color: 'var(--text-primary)',
            lineHeight: '1.4',
            cursor: listing.link ? 'pointer' : 'default',
            transition: 'color 0.2s'
        }}
            onMouseEnter={listing.link ? (e) => { e.currentTarget.style.color = accentColor; } : undefined}
            onMouseLeave={listing.link ? (e) => { e.currentTarget.style.color = 'var(--text-primary)'; } : undefined}
        >
            {listing.name}{listing.link ? ' 🔗' : ''}
        </h3>
    );

    return (
        <div className="glass-panel" style={{
            padding: '1.5rem',
            borderRadius: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
            transition: 'transform 0.2s ease',
            cursor: 'default',
            position: 'relative',
            overflow: 'hidden'
        }}>
            {/* Header: Name and Date */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                {listing.link ? (
                    <a
                        href={listing.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ textDecoration: 'none' }}
                    >
                        {titleElement}
                    </a>
                ) : titleElement}
                {listing.date && (
                    <span style={{
                        fontSize: '0.75rem',
                        color: 'var(--text-secondary)',
                        backgroundColor: 'rgba(255, 255, 255, 0.05)',
                        padding: '4px 8px',
                        borderRadius: '12px',
                        whiteSpace: 'nowrap'
                    }}>
                        {listing.date}
                    </span>
                )}
            </div>

            {/* Price */}
            <div style={{ marginTop: '0.5rem' }}>
                <span style={{
                    fontSize: '1.75rem',
                    fontWeight: '700',
                    color: accentColor,
                    letterSpacing: '-0.02em'
                }}>
                    {listing.price}
                </span>
            </div>

            {/* Specs / Details */}
            <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.4rem',
                fontSize: '0.875rem',
                color: 'var(--text-secondary)',
                marginTop: 'auto',
                paddingTop: '1rem',
                borderTop: '1px solid var(--glass-border)'
            }}>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <span style={{ color: 'var(--text-primary)', fontWeight: '600' }}>
                        {listing.pyeong || (listing.specs || '').split(' ')[0]}
                    </span>
                    {listing.specDetail && (
                        <span style={{ fontSize: '0.75rem', opacity: 0.8 }}>
                            {listing.specDetail}
                        </span>
                    )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{
                        color: 'var(--bg-primary)',
                        background: 'var(--text-secondary)',
                        padding: '1px 6px',
                        borderRadius: '4px',
                        fontSize: '0.75rem',
                        fontWeight: '600'
                    }}>
                        {listing.type}
                    </span>
                    {sourceLabel && (
                        <span style={{
                            color: 'var(--text-secondary)',
                            border: '1px solid var(--glass-border)',
                            padding: '1px 6px',
                            borderRadius: '4px',
                            fontSize: '0.7rem',
                            fontWeight: '500'
                        }}>
                            {sourceLabel}
                        </span>
                    )}
                </div>
            </div>

            {/* Decorative accent */}
            <div style={{
                position: 'absolute',
                top: 0,
                right: 0,
                width: '60px',
                height: '60px',
                background: `radial-gradient(circle at top right, ${accentColor}20, transparent 70%)`,
                pointerEvents: 'none'
            }} />
        </div>
    );
}
