import React from 'react';
import { Activity } from 'lucide-react';

export default function DashboardBanner({ label, title, description, children }) {
  return (
    <section className="dashboard-welcome">
      <div>
        <span className="dashboard-eyebrow"><Activity size={20} /> {label}</span>
        <h1>{title}</h1>
        <p>{description}</p>
        {children}
      </div>
    </section>
  );
}

export function Metric({ icon: Icon, count, label, onClick }) {
  const Container = onClick ? 'button' : 'article';
  return (
    <Container className="dashboard-metric" onClick={onClick}>
      <span className="dashboard-metric-icon"><Icon size={22} /></span>
      <span><strong>{count}</strong><span>{label}</span></span>
    </Container>
  );
}
