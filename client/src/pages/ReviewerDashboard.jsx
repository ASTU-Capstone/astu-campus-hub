import React, { useState, useEffect, useCallback } from 'react';
import { Check, XCircle } from 'lucide-react';
import { apiRequest } from '../api';
import NoticeCard from '../components/NoticeCard';

export default function ReviewerDashboard({ onSelectNotice }) {
  const [statusFilter, setStatusFilter] = useState('pending');
  const [notices, setNotices] = useState([]);
  const [reviewNotes, setReviewNotes] = useState({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadQueue = useCallback(async () => {
    const data = await apiRequest(`/announcements?status=${statusFilter}`);
    setNotices(data.announcements || []);
  }, [statusFilter]);

  useEffect(() => {
    loadQueue().catch(() => {});
  }, [loadQueue]);

  const handleReview = async (id, decision) => {
    setError('');
    setMessage('');
    const note = reviewNotes[id] || '';
    try {
      await apiRequest(`/announcements/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, review_note: note }),
      });
      setMessage(
        decision === 'approve'
          ? 'Announcement approved and published as a verified official notice.'
          : 'Announcement returned to its submitter with your review note.'
      );
      await loadQueue();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Review &amp; Publish Notices</h2>
          <p>Verify pending announcements before they are published as official university notices.</p>
        </div>
      </div>

      <div className="tabs">
        {['pending', 'published', 'rejected'].map((s) => (
          <button
            key={s}
            className={`tab-btn ${statusFilter === s ? 'active' : ''}`}
            onClick={() => setStatusFilter(s)}
          >
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      {message && <div className="alert-success">{message}</div>}
      {error && <div className="alert-error">{error}</div>}

      <div className="notice-list">
        {notices.length === 0 ? (
          <div className="card" style={{ color: '#64748b', textAlign: 'center', padding: '2rem' }}>
            No {statusFilter} announcements in queue.
          </div>
        ) : (
          notices.map((n) => (
            <div key={n.id} className="card">
              <NoticeCard notice={n} onClick={onSelectNotice} showStatus />
              {n.status === 'pending' && (
                <div style={{ marginTop: '0.9rem', display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    className="input"
                    style={{ flex: '1 1 260px' }}
                    placeholder="Administrator review note (required if rejecting, optional if approving)"
                    value={reviewNotes[n.id] || ''}
                    onChange={(e) => setReviewNotes({ ...reviewNotes, [n.id]: e.target.value })}
                  />
                  <button className="btn btn-success btn-sm" onClick={() => handleReview(n.id, 'approve')}>
                    <Check size={15} /> Approve &amp; Publish
                  </button>
                  <button className="btn btn-danger btn-sm" onClick={() => handleReview(n.id, 'reject')}>
                    <XCircle size={15} /> Reject
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
