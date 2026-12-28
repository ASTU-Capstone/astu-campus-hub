import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, CalendarDays, Clock3, FileText, Landmark, MessageCircle, Minus, Send, Sparkles, Trash2, X } from 'lucide-react';
import { apiRequest } from '../api';
import { useLanguage } from '../Language';
import { translate } from '../translate';
import { getAudienceLabel } from '../components/NoticeCard';
import { chatRequest } from './history';
import './assistant.css';

const prompts = [
  [CalendarDays, 'Upcoming events'],
  [FileText, 'Latest notices'],
  [Clock3, 'Upcoming deadlines'],
  [Landmark, 'Campus services'],
  [Sparkles, 'Recommend events for me'],
];

function Answer({ reply, locale, onNotice, onOffice }) {
  const t = (text) => translate(text, locale);
  const format = (value) => new Date(value).toLocaleDateString(locale, {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Addis_Ababa',
  });
  const first = reply.notices?.[0];
  const date = reply.answerDate && first?.[reply.answerDate];
  const summary = date
    ? t(reply.answerDate === 'deadline_date' ? 'The deadline for {title} is {date}.' : '{title} is scheduled for {date}.')
      .replace('{date}', format(date)).replace('{title}', () => t(first.title))
    : t(reply.message);

  return (
    <div className="assistant-answer" lang={locale}>
      <p>{summary}</p>
      {reply.offices?.map((office) => (
        <button className="assistant-source" key={office.id} onClick={() => onOffice(office)}>
          <strong>{t(office.name)} <ArrowUpRight size={16} /></strong>
          {office.description && <span>{t(office.description)}</span>}
          <small>{t('Browse notices')}</small>
        </button>
      ))}
      {reply.notices?.map((notice, index) => (
        <button className="assistant-source" key={notice.id} onClick={() => onNotice(notice)}>
          <strong>{t(notice.title)} <ArrowUpRight size={16} /></strong>
          {notice.event_date && <span>{t('Event:')} {format(notice.event_date)}</span>}
          {notice.deadline_date && <span>{t('Deadline:')} {format(notice.deadline_date)}</span>}
          {reply.detail && index === 0 && notice.description && (
            <span className="assistant-quote">{t(notice.description)}</span>
          )}
          <small>{t(notice.source_office || notice.department_name)} · {t('Audience:')} {getAudienceLabel(notice, t)}{notice.publication_date && ' · ' + format(notice.publication_date)}</small>
        </button>
      ))}
    </div>
  );
}

function Chat({ open, minimize, close, user, onSelectNotice, onNavigateFeed }) {
  const { language, t } = useLanguage();
  const [turns, setTurns] = useState([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const scrollAnchor = useRef(null);
  const input = useRef(null);
  const log = useRef(null);
  const request = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError('');
    chatRequest(user, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setTurns(data.turns);
        setHasMore(data.hasMore);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Could not load chat history.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [reload, user?.id]);

  async function loadEarlier() {
    setBusy(true);
    setError('');
    try {
      const data = await chatRequest(user, {}, turns[0].id);
      scrollAnchor.current = log.current.scrollHeight - log.current.scrollTop;
      setTurns((current) => [...data.turns, ...current]);
      setHasMore(data.hasMore);
    } catch {
      setError('Could not load chat history.');
    } finally {
      setBusy(false);
    }
  }

  async function clearHistory() {
    if (!window.confirm(t('Delete all saved messages in this chat?'))) return;
    setBusy(true);
    setError('');
    try {
      await chatRequest(user, { method: 'DELETE' });
      setTurns([]);
      setHasMore(false);
    } catch {
      setError('Could not delete chat history.');
    } finally {
      setBusy(false);
    }
  }

  async function showNotice(notice) {
    setError('');
    try {
      const data = await apiRequest('/announcements/' + notice.id);
      if (data.announcement?.status !== 'published') throw new Error();
      minimize();
      onSelectNotice(data.announcement);
    } catch {
      setError('This notice is unavailable.');
    }
  }
  useEffect(() => {
    if (open && !window.matchMedia("(pointer: coarse)").matches) input.current?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const list = log.current;
    if (scrollAnchor.current !== null) {
      list.scrollTop = list.scrollHeight - scrollAnchor.current;
      scrollAnchor.current = null;
      return;
    }
    const lastTurn = list.lastElementChild;
    list.scrollTop = Math.max(0, lastTurn.offsetTop - 12);
  }, [turns, open]);

  async function ask(value, fromPrompt = false) {
    const question = value.trim();
    if (!question || busy || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    const detected = /[\u1200-\u137f]/u.test(question) ? 'am'
      : /\b(akkam|taatee\w*|beeksis\w*|qorma\w*|waajjir\w*|naaf|tajaajil\w*|guyyaa\w*|xumuraa|yoom|maal|eessa\w*|barnootaa|dhufan)\b/i.test(question) ? 'om'
      : /\b(what|how|when|where|events?|notices?|announcements?|recommend|services?|deadlines?)\b/i.test(question) ? 'en' : language;
    const turn = { question, language: fromPrompt ? language : detected };
    setError('');
    if (!fromPrompt) setDraft('');
    setBusy(true);
    setTurns((items) => [...items, turn]);
    if (!fromPrompt) input.current?.focus();
    try {
      const saved = await chatRequest(user, {
        method: 'POST', signal: controller.signal, keepalive: true,
        body: JSON.stringify({ ...turn, fromPrompt }),
      });
      setTurns((items) => [...items.slice(0, -1), saved]);
    } catch {
      setTurns((items) => items.slice(0, -1));
      setDraft(question);
      setError('Could not confirm that your message was saved.');
    } finally {
      clearTimeout(timeout);
      request.current = null;
      setBusy(false);
    }
  }

  return (
    <section
      className="assistant-panel" id="campus-chat" hidden={!open}
      aria-label={t('Campus assistant')} role="dialog"
      onKeyDown={(e) => { if (e.key === 'Escape') minimize(); }}
    >
      <header>
        <i><Sparkles size={22} /></i>
        <div><strong>Pulse AI</strong><span>{t('Campus assistant')}</span></div>
        {turns.length > 0 && (
          <button disabled={busy} onClick={clearHistory} aria-label={t('Delete history')} title={t('Delete history')}><Trash2 size={17} /></button>
        )}
        <button onClick={minimize} aria-label={t('Minimize chat')} title={t('Minimize chat')}><Minus size={19} /></button>
        <button onClick={close} aria-label={t('Close chat')} title={t('Close chat')}><X size={19} /></button>
      </header>
      <div className="assistant-log" ref={log} role="log" aria-live="polite" aria-busy={busy}>
        <div className="assistant-intro">
          <strong>{user ? t('Welcome,') + ' ' + user.full_name.split(' ')[0] + '!' : t('How can I help?')}</strong>
          <p>{t('Ask me about events, deadlines, announcements or university services. Tell me what you like for event suggestions.')}</p>
        </div>
        {hasMore && <button className="assistant-retry" disabled={busy} onClick={loadEarlier}>{t('Load earlier messages')}</button>}
        {busy && !turns.length && <p role="status">{t('Checking campus records…')}</p>}
        {turns.map(({ id, question, reply, created_at, language: locale }) => (
          <div className="assistant-turn" key={id || "pending"}>
            {created_at && <time dateTime={created_at}>{new Date(created_at).toLocaleString(language, {
              dateStyle: 'medium', timeStyle: 'short',
            })}</time>}
            <p className="assistant-question">{question}</p>
            {reply ? (
              <Answer reply={reply} locale={locale} onNotice={showNotice}
                onOffice={(office) => { minimize(); onNavigateFeed({ departmentId: String(office.id) }); }} />
            ) : <div className="assistant-busy" role="status">{t('Checking campus records…')}</div>}
          </div>
        ))}
      </div>
      {error && <div role="alert" className="chat-error">
        {t(error)}
        {error === 'Could not load chat history.' && <button onClick={() => setReload((n) => n + 1)}>{t('Try again')}</button>}
      </div>}
      <div className="assistant-prompts">
        {prompts.filter(([, label]) => user.role === 'student' || label !== 'Recommend events for me').map(([Icon, label]) => (
          <button key={label} disabled={busy} onClick={() => ask(t(label), true)}>
            <Icon size={14} /> {t(label)}
          </button>
        ))}
      </div>
      <form onSubmit={(event) => { event.preventDefault(); ask(draft); }}>
        <input ref={input} value={draft} maxLength={500} autoComplete="off"
          placeholder={t('Ask about campus…')} aria-label={t('Ask about campus…')}
          onChange={(event) => setDraft(event.target.value)} />
        <button type="submit" disabled={!draft.trim() || busy} aria-label={t('Send message')}><Send size={17} /></button>
      </form>
      <small className="assistant-note">{t('Chat history is saved to your account.')}</small>
    </section>
  );
}

export default function CampusAssistant(props) {
  const { t } = useLanguage();
  const [state, setState] = useState('closed');
  const launcher = useRef(null);
  function hide(next) {
    setState(next);
    requestAnimationFrame(() => launcher.current?.focus({ preventScroll: true }));
  }
  return (
    <div className="campus-assistant">
      {state !== 'closed' && (
        <Chat {...props} open={state === 'open'} minimize={() => hide('minimized')} close={() => hide('closed')} />
      )}
      {state !== 'open' && (
        <button ref={launcher} className="assistant-launch" onClick={() => props.user ? setState('open') : props.onSignIn()}
          aria-haspopup="dialog" aria-label={t('Open campus assistant')} title={t('Open campus assistant')}>
          <MessageCircle size={27} /><Sparkles size={16} />
          {state === 'minimized' && <span />}
        </button>
      )}
    </div>
  );
}
