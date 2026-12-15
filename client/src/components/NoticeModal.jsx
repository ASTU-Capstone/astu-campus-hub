import React from 'react';
import { X, ShieldCheck, Building2, Calendar, Clock, UserCheck, AlertTriangle } from 'lucide-react';
import { formatDate } from './NoticeCard';

export default function NoticeModal({ notice, onClose }) {
  if (!notice) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="badge-group">
            {notice.status === 'published' ? (
              <span className="badge badge-verified">
                <ShieldCheck size={14} /> Verified Official Notice
              </span>
            ) : (
              <span className={`badge badge-${notice.status}`}>
                {notice.status.toUpperCase()}
              </span>
            )}
            {notice.is_important === 1 && (
              <span className="badge badge-important">
                <AlertTriangle size={14} /> Important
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
          <button className="btn btn-outline btn-sm" onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>

        <h2 style={{ margin: '0 0 0.75rem', fontSize: '1.35rem' }}>{notice.title}</h2>

        <div
          className="card"
          style={{
            background: '#f8fafc',
            marginBottom: '1rem',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '0.65rem',
            fontSize: '0.85rem',
          }}
        >
          <div>
            <strong><Building2 size={14} style={{ verticalAlign: 'text-bottom' }} /> Official Source:</strong>
            <div>{notice.source_office} ({notice.department_name}{notice.college_name ? `, ${notice.college_name}` : ''})</div>
          </div>
          <div>
            <strong><UserCheck size={14} style={{ verticalAlign: 'text-bottom' }} /> Published By:</strong>
            <div>{notice.author_name} ({notice.author_university_id})</div>
          </div>
          {notice.publication_date && (
            <div>
              <strong><Calendar size={14} style={{ verticalAlign: 'text-bottom' }} /> Publication Date:</strong>
              <div>{formatDate(notice.publication_date)}</div>
            </div>
          )}
          {notice.reviewer_name && (
            <div>
              <strong><ShieldCheck size={14} style={{ verticalAlign: 'text-bottom' }} /> Verified By:</strong>
              <div>{notice.reviewer_name}</div>
            </div>
          )}
          {notice.deadline_date && (
            <div style={{ color: '#b45309' }}>
              <strong><Clock size={14} style={{ verticalAlign: 'text-bottom' }} /> Deadline:</strong>
              <div>{formatDate(notice.deadline_date)}</div>
            </div>
          )}
          {notice.event_date && (
            <div style={{ color: '#0369a1' }}>
              <strong><Calendar size={14} style={{ verticalAlign: 'text-bottom' }} /> Event Date:</strong>
              <div>{formatDate(notice.event_date)}</div>
            </div>
          )}
        </div>

        <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65, fontSize: '0.97rem' }}>
          {notice.description}
        </div>

        {notice.review_note && (
          <div
            style={{
              marginTop: '1rem',
              padding: '0.75rem',
              borderRadius: '8px',
              background: notice.status === 'rejected' ? '#fef2f2' : '#ecfdf5',
              fontSize: '0.85rem',
            }}
          >
            <strong>Administrator Review Note:</strong> {notice.review_note}
          </div>
        )}
      </div>
    </div>
  );
}
