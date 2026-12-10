import React from 'react';
import { MessageSquare, MessagesSquare, Package } from 'lucide-react';

export default function KpiCards({ analytics }) {
  const items = [
    {
      label: 'Synced Products',
      value: analytics.totalProducts ?? 0,
      icon: Package,
    },
    {
      label: 'Total Conversations',
      value: analytics.totalSessions ?? 0,
      icon: MessageSquare,
    },
    {
      label: 'Total Messages',
      value: analytics.totalMessages ?? 0,
      icon: MessagesSquare,
    },
  ];

  return (
    <section className="kpi-grid" aria-label="Store metrics">
      {items.map(({ label, value, icon: Icon }) => (
        <div key={label} className="card kpi-card">
          <div>
            <div className="kpi-label">{label}</div>
            <div className="kpi-value">{value}</div>
          </div>
          <div className="kpi-icon">
            <Icon size={20} />
          </div>
        </div>
      ))}
    </section>
  );
}
