import React from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

export function ExchangeRateChart({ data, color = '#10b981' }) {
    if (!data || data.length === 0) return null;

    const min = Math.min(...data.map(d => d.value));
    const max = Math.max(...data.map(d => d.value));
    const domain = [min - 10, max + 10]; // Add some padding

    return (
        <div style={{ width: '100%', height: 100, marginTop: '1rem' }}>
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data}>
                    <defs>
                        <linearGradient id="colorRate" x1="0" y1="0" x2="0" y2="1">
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
                            border: 'none',
                            borderRadius: '8px',
                            color: '#fff',
                            fontSize: '0.8rem'
                        }}
                        itemStyle={{ color: '#fff' }}
                        formatter={(value) => [`${value.toFixed(2)} 원`, '환율']}
                        labelStyle={{ display: 'none' }}
                    />
                    <Area
                        type="monotone"
                        dataKey="value"
                        stroke={color}
                        fillOpacity={1}
                        fill="url(#colorRate)"
                        strokeWidth={2}
                    />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}
