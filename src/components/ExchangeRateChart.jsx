import React, { useId } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

export function ExchangeRateChart({ data, color = '#10b981' }) {
    const rawId = useId();
    const gradientId = `fxGradient-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

    if (!data || data.length === 0) return null;

    const values = data.map(d => d.value).filter(v => typeof v === 'number' && Number.isFinite(v));
    if (values.length === 0) return null;

    const min = Math.min(...values);
    const max = Math.max(...values);
    const padding = Math.max((max - min) * 0.1, 5);
    const domain = [min - padding, max + padding];

    return (
        <div style={{ width: '100%', height: 100, marginTop: '1rem' }}>
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data}>
                    <defs>
                        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={color} stopOpacity={0.3} />
                            <stop offset="95%" stopColor={color} stopOpacity={0} />
                        </linearGradient>
                    </defs>
                    <XAxis
                        dataKey="date"
                        hide={true}
                    />
                    <YAxis
                        hide={true}
                        domain={domain}
                    />
                    <Tooltip
                        contentStyle={{
                            backgroundColor: '#1f2937',
                            border: '1px solid rgba(255, 255, 255, 0.08)',
                            borderRadius: '8px',
                            color: '#fff',
                            fontSize: '0.8rem'
                        }}
                        labelStyle={{ color: '#9ca3af', fontSize: '0.75rem', marginBottom: '4px' }}
                        itemStyle={{ color: '#fff' }}
                        formatter={(value) => [
                            typeof value === 'number' ? `${value.toFixed(2)} 원` : '-',
                            '환율'
                        ]}
                    />
                    <Area
                        type="monotone"
                        dataKey="value"
                        stroke={color}
                        fillOpacity={1}
                        fill={`url(#${gradientId})`}
                        strokeWidth={2}
                    />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}
