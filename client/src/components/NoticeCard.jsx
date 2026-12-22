import React from 'react';
import { Calendar, Clock, Building2, FileText, AlertTriangle } from 'lucide-react';

export function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function NoticeCard({ notice, onClick, showStatus = false }) {
  return (
    <article
      className={`notice-card ${notice.is_important ? 'important' : ''}`}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={onClick ? `Open notice: ${notice.title}` : undefined}
      onClick={() => onClick && onClick(notice)}
      onKeyDown={(event) => {
        if (onClick && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          onClick(notice);
        }
      }}
    >
      <div className="notice-top">
        <div className="badge-group">
          {notice.status === 'published' && (
            <span className="badge badge-published">
              <FileText size={13} /> Published notice
            </span>
          )}
          {showStatus && notice.status !== 'published' && (
            <span className={`badge badge-${notice.status}`}>
              {notice.status.toUpperCase()}
            </span>
          )}
          {notice.is_important === 1 && (
            <span className="badge badge-important">
              <AlertTriangle size={13} /> Important
            </span>
          )}
          <span
            className="badge"
            style={{
              background: `${notice.category_color || '#2563eb'}18`,
              color: notice.category_color || '#2563eb',
            }}
          >
            {notice.category_name}
          </span>
        </div>
        <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
          {notice.publication_date
            ? `Published ${formatDate(notice.publication_date)}`
            : `Submitted ${formatDate(notice.created_at)}`}
        </span>
      </div>

      <h3 className="notice-title">{notice.title}</h3>
      <p className="notice-desc">{notice.description}</p>

      <div className="notice-meta">
        <span>
          <Building2 size={14} /> {notice.source_office} ({notice.department_code}{notice.college_code ? ` · ${notice.college_code}` : ''})
        </span>
        {notice.deadline_date && (
          <span style={{ color: '#b45309', fontWeight: 600 }}>
            <Clock size={14} /> Deadline: {formatDate(notice.deadline_date)}
          </span>
        )}
        {notice.event_date && (
          <span style={{ color: '#0369a1', fontWeight: 600 }}>
            <Calendar size={14} /> Event: {formatDate(notice.event_date)}
          </span>
        )}
      </div>
    </article>
  );
}
