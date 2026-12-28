import { useLanguage } from '../Language';
import React from 'react';
import { Calendar, Clock, Building2, FileText, AlertTriangle, UsersRound } from 'lucide-react';

export function getAudienceLabel(notice, t) {
  if (notice.audience_type === 'campus') return t('Campus-wide');
  if (notice.audience_type === 'college') {
    return `${t('College')}: ${t(notice.audience_college_name || notice.college_name || '')}`;
  }
  return `${t('Department')}: ${t(notice.audience_department_name || notice.department_name || '')}`;
}

export function formatDate(language, iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(language, {
    timeZone: 'Africa/Addis_Ababa',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function NoticeCard({ notice, onClick, showStatus = false }) {
  const { t, language } = useLanguage();
  return (
    <article
      className={`notice-card ${notice.is_important ? 'important' : ''}`}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={onClick ? `${t('Open notice')}: ${t(notice.title)}` : undefined}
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
              <FileText size={13} /> {t("Published notice")}
            </span>
          )}
          {showStatus && notice.status !== 'published' && (
            <span className={`badge badge-${notice.status}`}>
              {t(notice.status).toUpperCase()}
            </span>
          )}
          {notice.is_important === 1 && (
            <span className="badge badge-important">
              <AlertTriangle size={13} /> {t("Important")}
            </span>
          )}
          <span
            className="badge"
            style={{
              background: `${notice.category_color || '#2563eb'}18`,
              color: notice.category_color || '#2563eb',
            }}
          >
            {t(notice.category_name)}
          </span>
        </div>
        <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
          {notice.publication_date
            ? `${t('Published')} ${formatDate(language, notice.publication_date)}`
            : `${t('Submitted')} ${formatDate(language, notice.created_at)}`}
        </span>
      </div>

      <h3 className="notice-title">{t(notice.title)}</h3>
      <p className="notice-desc">{t(notice.description)}</p>

      <div className="notice-meta">
        <span>
          <Building2 size={14} /> {t(notice.source_office)} ({notice.department_code}{notice.college_code ? ` · ${notice.college_code}` : ''})
        </span>
        <span>
          <UsersRound size={14} /> {t('Audience:')} {getAudienceLabel(notice, t)}
        </span>
        {notice.deadline_date && (
          <span style={{ color: '#b45309', fontWeight: 600 }}>
            <Clock size={14} /> {t("Deadline:")} {formatDate(language, notice.deadline_date)}
          </span>
        )}
        {notice.event_date && (
          <span style={{ color: '#0369a1', fontWeight: 600 }}>
            <Calendar size={14} /> {t("Event:")} {formatDate(language, notice.event_date)}
          </span>
        )}
      </div>
    </article>
  );
}
