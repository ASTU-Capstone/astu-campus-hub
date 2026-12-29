import React, { useRef, useState } from 'react';
import { useLanguage } from '../Language';
import { apiRequest } from '../api';

export default function ModerationActions({ notice, onComplete }) {
  const { t } = useLanguage();
  const dialog = useRef(null);
  const [action, setAction] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  if (!['published', 'pending'].includes(notice.status)) return null;

  function open(value) {
    setAction(value);
    setReason('');
    setError('');
    dialog.current.showModal();
  }

  async function submit(event) {
    event.preventDefault();
    if (!reason.trim() || saving) return;
    setSaving(true);
    try {
      const route = action === 'reject' ? 'review' : 'withdraw';
      const { announcement } = await apiRequest(`/announcements/${notice.id}/${route}`, {
        method: 'POST',
        body: JSON.stringify({ decision: action, reason: reason.trim() }),
      });
      dialog.current.close();
      onComplete(announcement);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button className="btn btn-outline btn-sm" onClick={() => open('withdraw')}>{t('Withdraw')}</button>
      <button className="btn btn-outline btn-sm" onClick={() => open('reject')}>{t('Reject')}</button>
      <dialog ref={dialog} className="moderation-dialog" aria-label={t('Announcement review')}
        onCancel={event => { if (saving) event.preventDefault(); }}>
        <form onSubmit={submit}>
          <h3>{t(action === 'reject' ? 'Reject announcement' : 'Withdraw announcement')}</h3>
          <p>{notice.title}</p>
          <label>
            {t('Reason for the publisher')}
            <textarea required autoFocus rows={4} value={reason} disabled={saving}
              onChange={event => setReason(event.target.value)} />
          </label>
          {error && <div role="alert" className="alert-error">{t(error)}</div>}
          <div className="moderation-buttons">
            <button type="button" className="btn btn-outline" disabled={saving}
              onClick={() => dialog.current.close()}>{t('Cancel')}</button>
            <button type="submit" className="btn btn-primary" disabled={saving || !reason.trim()}>
              {t(action === 'reject' ? 'Reject' : 'Withdraw')}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
