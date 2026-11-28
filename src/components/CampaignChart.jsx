import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatNumber } from '../utils/formatters';

export const CHART_COLORS = { sent: '#64748b', delivered: '#128c7e', failed: '#dc2626' };

/**
 * Grouped bar chart: sent / delivered / failed.
 * data: [{ name, sent, delivered, failed }]
 */
export default function CampaignChart({ data, height = 280, keys = ['sent', 'delivered', 'failed'], xKey = 'name' }) {
  const labels = { sent: 'Sent', delivered: 'Delivered', failed: 'Failed', campaigns: 'Campaigns' };
  return (
    <div style={{ width: '100%', height }} role="img" aria-label="Bar chart of campaign results">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barGap={2}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey={xKey} tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} />
          <YAxis tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={false} tickFormatter={(v) => formatNumber(v)} />
          <Tooltip
            formatter={(v, name) => [formatNumber(v), labels[name] || name]}
            cursor={{ fill: 'rgba(148,163,184,0.12)' }}
            contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 13 }}
          />
          <Legend formatter={(v) => labels[v] || v} wrapperStyle={{ fontSize: 13 }} />
          {keys.map((k) => (
            <Bar key={k} dataKey={k} fill={CHART_COLORS[k] || '#64748b'} radius={[4, 4, 0, 0]} maxBarSize={36} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
