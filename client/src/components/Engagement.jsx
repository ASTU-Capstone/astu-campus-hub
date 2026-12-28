import React, { useEffect, useState } from 'react';
import { Award, Bookmark, ChevronRight, RefreshCw, Star } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../Language';
import { apiRequest } from '../api';
import { formatDate, getAudienceLabel } from './NoticeCard';
import './Engagement.css';

function useActivity(path) {
  const { user, loadNotifications } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const refresh = React.useCallback(() => setVersion(v => v + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    apiRequest('/engagement/' + path, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    window.addEventListener('activityChanged', refresh);
    return () => {
      controller.abort();
      window.removeEventListener('activityChanged', refresh);
    };
  }, [path, version, user.id, refresh]);

  async function submit(body, target = path, method = 'PUT') {
    setBusy(true);
    setError('');
    try {
      await apiRequest('/engagement/' + target, { method, body: JSON.stringify(body) });
      window.dispatchEvent(new Event('activityChanged'));
      if (target === 'preferences') loadNotifications();
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { data, error, busy, submit, refresh };
}

export function NoticeActions({ notice, onSignIn }) {
  const { user } = useAuth();
  const { t } = useLanguage();
  if (!user) return <div className="engage engage-invite">
    <Bookmark size={20} />
    <strong>{t('Sign in as a student to save notices and share feedback.')}</strong>
    <button className="btn btn-primary" onClick={onSignIn}>{t('Sign in')}</button>
  </div>;
  return user.role === 'student' && <StudentActions key={user.id} notice={notice} />;
}

function StudentActions({ notice }) {
  const { t } = useLanguage();
  const { data, busy, submit, error } = useActivity(notice.id);
  const [rating, setRating] = useState();
  const [message, setMessage] = useState('');
  if (!data) return <p role="status">{error || t('Loading...')}</p>;
  const row = data.engagement;
  const stars = rating === undefined ? row.rating : rating;
  async function feedback(e) {
    e.preventDefault();
    setMessage('');
    const comment = e.currentTarget.elements.comment.value;
    if (await submit({ action: 'feedback', rating: stars, comment })) {
      setMessage('Feedback sent');
    }
  }
  return <div className="engage">
    <div className="engage-line">
      <button className="btn btn-outline" disabled={busy} aria-pressed={!!row.saved}
        onClick={() => submit({ action: 'save', enabled: !row.saved })}>
        <Bookmark size={16} fill={row.saved ? 'currentColor' : 'none'} />{t(row.saved ? 'Saved' : 'Save notice')}
      </button>
    </div>
    <h3>{t('Your feedback')}</h3>
    {row.reply ? <Thread row={row} /> : <form onSubmit={feedback}>
      <small>{t('Only you and the publisher can see this feedback.')}</small>
      <div className="engage-line engage-stars">
        {[1,2,3,4,5].map(n => <button type="button" aria-label={n + ' / 5'} key={n}
          aria-pressed={stars === n} onClick={() => setRating(n === stars ? null : n)}>
          <Star size={23} fill={stars >= n ? '#e9a318' : 'none'} />
        </button>)}
      </div>
      <textarea className="input" name="comment" rows={3} maxLength={1500} required={!stars}
        defaultValue={row.comment_text || ''} aria-label={t('Comment')} placeholder={t('Comment')} />
      <div className="engage-line">
        <button className="btn btn-primary" disabled={busy}>{t(row.submitted_at ? 'Update feedback' : 'Send feedback')}</button>
        <span role="status">{t(message)}</span>
      </div>
    </form>}
    {error && <p role="alert">{t(error)}</p>}
  </div>;
}

function Thread({ row }) {
  const { t } = useLanguage();
  return <div className="engage-thread">
    {row.rating && <b>★ {row.rating}/5 </b>}{row.comment_text}
    {row.reply && <blockquote><strong>{t('Publisher reply')}</strong><br />{row.reply}</blockquote>}
  </div>;
}

function Panel({ title, tabs, state, tab, choose, children }) {
  const { t } = useLanguage();
  return <section className="dashboard-panel engage">
    <div className="engage-line">
      <h3>{t(title)}</h3>
      <button className="btn btn-sm btn-outline" onClick={state.refresh} aria-label={t('Refresh')}><RefreshCw size={15} /></button>
    </div>
    <div className="engage-tabs">
      {tabs.map(name => <button key={name} aria-pressed={tab === name} onClick={() => choose(name)}>{t(name)}</button>)}
    </div>
    {state.error && <p role="alert">{t(state.error)}</p>}
    {!state.data && !state.error && <p>{t('Loading...')}</p>}
    {children}
  </section>;
}

const studentTabs = ['For you', 'Saved', 'Your feedback', 'Notification preferences'];
const preferenceLabels = { reminders: 'Event reminders', important: 'Important notices', deadlines: 'Deadline alerts' };

export function StudentActivity({ onSelect }) {
  const { t, language } = useLanguage();
  const [tab, choose] = useState(studentTabs[0]);
  const state = useActivity('me');
  const { data, submit, busy } = state;
  const certificates = data?.history.filter(item => item.certificate) || [];
  const tabs = certificates.length ? [...studentTabs, 'Certificates'] : studentTabs;
  let content;
  if (tab === 'Certificates') {
    content = certificates.map(({ certificate }) => <article key={certificate.id}>
      <strong>{certificate.title}</strong>
      <small>{formatDate(language, certificate.event_date)}</small>
      <Certificate record={certificate} />
    </article>);
  } else if (data && tab === 'Notification preferences') {
    content = <div className="engage-settings">
      {Object.entries(preferenceLabels).map(([key, label]) => <label key={key}>
        <input type="checkbox" disabled={busy} checked={!!data.preferences[key]}
          onChange={e => submit({ ...data.preferences, [key]: Number(e.target.checked) }, 'preferences')} />
        {t(label)}
      </label>)}
      <small>{t('Reminders appear in your inbox the day before a registered event.')}</small>
    </div>;
  } else if (data) {
    const rows = tab === 'For you' ? data.recommended
      : data.items.filter(i => tab === 'Saved' ? i.engagement.saved : i.engagement.submitted_at);
    content = <>
      {tab === 'For you' && <small>{t('Based on your department, saved notices and ratings.')}</small>}
      {!rows.length && <p>{t('Nothing here yet.')}</p>}
      {rows.map(({ notice, engagement }) => <article key={notice.id}>
        <button className="engage-link" onClick={() => onSelect(notice)}>
          <span>{t(notice.title)}<small>{t(notice.source_office)} · {t('Audience:')} {getAudienceLabel(notice, t)} {notice.event_date && ' · ' + formatDate(language, notice.event_date)}</small></span>
          <ChevronRight size={18} />
        </button>
        {tab === 'Your feedback' && <Thread row={engagement} />}
      </article>)}
    </>;
  }
  return <Panel title="My campus" tabs={tabs} {...{ state, tab, choose }}>{content}</Panel>;
}

function Certificate({ record }) {
  const { t, language } = useLanguage();
  function download() {
    // Serialize escaped DOM text, never interpolate user-provided markup into HTML.
    const page = document.createElement('main');
    page.style.cssText = 'max-width:850px;margin:5% auto;text-align:center;border:9px double #176651;padding:5%;color:#103e39;font:20px Georgia;overflow-wrap:anywhere';
    const fields = [['h3', 'ASTU PULSE'], ['h1', t('Certificate of participation')],
      ['h2', record.full_name], ['p', record.university_id], ['h2', record.title],
      ['p', formatDate(language, record.event_date)], ['p', record.source_office],
      ['small', formatDate(language, record.issued) + ' · ' + record.id]];
    for (const [tag, value] of fields) {
      const element = document.createElement(tag);
      element.textContent = value;
      page.append(element);
    }
    const file = new Blob(['<!doctype html><meta charset="utf-8"><title>ASTU Pulse</title>', page.outerHTML], { type: 'text/html' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = 'ASTU-' + record.id + '.html';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  return <button className="btn btn-outline btn-sm" onClick={download}><Award size={16} />{t('Download certificate')}</button>;
}

export function PublisherActivity() {
  const { t } = useLanguage();
  const [tab, choose] = useState('Feedback');
  const state = useActivity('publisher');
  const { data, busy, submit } = state;
  const feedback = tab === 'Feedback';
  const rows = data?.rows.filter(r => feedback ? r.submitted_at : r.registered_at);
  return <Panel title="Student activity" tabs={['Feedback', 'Registrations']} {...{ state, tab, choose }}>
    {rows?.length === 0 && <p>{t('Nothing here yet.')}</p>}
    {rows?.map(row => {
      const target = 'publisher/' + row.announcement_id + '/' + row.student_id;
      const { eligible } = row;
      return <article key={target}>
        <strong>{t(row.title)}</strong>
        <small>{row.full_name} · {row.university_id}</small>
        {feedback ? <>
          <Thread row={row} />
          {!row.reply && <form onSubmit={e => {
            e.preventDefault();
            submit({ action: 'reply', reply: e.currentTarget.elements.reply.value, submitted_at: row.submitted_at }, target, 'POST');
          }}>
            <textarea className="input" name="reply" aria-label={t('Publisher reply')} placeholder={t('Publisher reply')} required maxLength={1500} />
            <button disabled={busy} className="btn btn-primary btn-sm">{t('Send reply')}</button>
          </form>}
        </> : row.attended_at ? <b>{t('Attendance confirmed')}</b> : eligible ?
          <button disabled={busy} className="btn btn-primary btn-sm" onClick={() => {
            if (window.confirm(t('Confirm attendance and issue a certificate?'))) submit({ action: 'attend' }, target, 'POST');
          }}>{t('Confirm attendance')}</button> : <small>{t('Attendance opens on the event day.')}</small>}
      </article>;
    })}
  </Panel>;
}
