import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Building2, CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useLanguage } from '../Language';
import './CampusEvents.css';

// Compare calendar days in campus time. UTC below represents the resulting
// date only, so a visitor's device time zone can't shift a calendar square.
const campusDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Addis_Ababa' });
const fromDay = (key) => new Date(key + 'T00:00:00Z');
const keyOf = (date) => date.toISOString().slice(0, 10);
const pageSize = 3;

export default function CampusEvents({ notices, loading, error, onSelect, onBrowse, browseLabel }) {
  const { language, t } = useLanguage();
  const [today, setToday] = useState(() => campusDate.format(new Date()));
  const agenda = useRef(null);
  const [period, setPeriod] = useState(null);
  const [month, setMonth] = useState(null);
  const [selected, setSelected] = useState(null);
  const [limit, setLimit] = useState(pageSize);
  const format = (date, options) => date.toLocaleDateString(language, {
    timeZone: 'UTC', calendar: 'gregory', ...options,
  });

  useEffect(() => {
    const timer = setInterval(() => setToday(campusDate.format(new Date())), 60000);
    return () => clearInterval(timer);
  }, []);

  const { upcoming, past, days } = useMemo(() => {
    const events = notices
      .filter((item) => item.event_date && Number.isFinite(Date.parse(item.event_date)))
      .map((item) => ({ item, day: campusDate.format(new Date(item.event_date)) }))
      .sort((a, b) => a.day.localeCompare(b.day));
    return {
      upcoming: events.filter(({ day }) => day >= today),
      past: events.filter(({ day }) => day < today).reverse(),
      days: new Set(events.map(({ day }) => day)),
    };
  }, [notices, today]);

  const active = selected ? (selected < today ? 'past' : 'upcoming') : period || (upcoming.length || !past.length ? 'upcoming' : 'past');
  const list = active === 'upcoming' ? upcoming : past;
  const visible = selected ? list.filter(({ day }) => day === selected) : list;
  const anchor = fromDay(month || list[0]?.day || today);
  const at = (day, offset = 0) => new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + offset, day));
  const start = (at(1).getUTCDay() + 6) % 7;
  const length = at(0, 1).getUTCDate();
  const cells = Math.ceil((start + length) / 7) * 7;

  function switchPeriod(next) {
    setPeriod(next);
    setMonth(null);
    setSelected(null);
    setLimit(pageSize);
  }

  function pickDay(key) {
    setMonth(key);
    setSelected(selected === key ? null : key);
    if (window.matchMedia('(max-width: 750px)').matches) {
      requestAnimationFrame(() => agenda.current?.scrollIntoView({ block: 'start' }));
    }
    setPeriod(key < today ? 'past' : 'upcoming');
    setLimit(pageSize);
  }

  function stepMonth(offset) {
    setMonth(keyOf(at(1, offset)));
    setSelected(null);
    setLimit(pageSize);
  }

  return (
    <section id="events" className="pulse-section campus-events" aria-labelledby="events-heading">
      <div className="pulse-section-heading">
        <div>
          <span className="pulse-eyebrow">{t('Mark your calendar')}</span>
          <h2 id="events-heading">{t('Campus events')}</h2>
        </div>
        <button className="event-browse" onClick={onBrowse}>
          {browseLabel} <ArrowRight size={17} />
        </button>
      </div>

      <div className="event-layout">
        <div className="event-calendar">
          <div className="calendar-cover">
            <strong aria-live="polite">{format(anchor, { month: 'long', year: 'numeric' })}</strong>
            <div>
              <button aria-label={t('Previous month')} onClick={() => stepMonth(-1)}><ChevronLeft size={18} /></button>
              <button aria-label={t('Next month')} onClick={() => stepMonth(1)}><ChevronRight size={18} /></button>
            </div>
          </div>
          <div className="calendar-days">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i}>{format(new Date(Date.UTC(2024, 0, 1 + i)), { weekday: 'short' })}</span>
            ))}
            {Array.from({ length: cells }, (_, i) => {
              const number = i + 1 - start;
              const date = at(number);
              const key = keyOf(date);
              const marked = days.has(key);
              return (
                <button key={key} disabled={!marked}
                  aria-label={format(date, { dateStyle: 'full' })}
                  aria-current={key === today ? 'date' : undefined}
                  aria-pressed={marked ? key === selected : undefined}
                  className={number < 1 || number > length ? 'other-month' : ''}
                  onClick={() => pickDay(key)}>
                  {date.getUTCDate()}
                </button>
              );
            })}
          </div>
          <div className="calendar-key">
            <button onClick={() => { setMonth(today); setSelected(null); }}>{t('Today')}</button>
            <span>{t('Event days')}</span>
          </div>
        </div>

        <div className="event-agenda" ref={agenda}>
          <div className="event-periods">
            {[['upcoming', 'Upcoming', upcoming.length], ['past', 'Past events', past.length]].map(([key, label, count]) => (
              <button key={key} aria-pressed={active === key} onClick={() => switchPeriod(key)}>
                {t(label)} <span>{loading || error ? '—' : count}</span>
              </button>
            ))}
          </div>
          {selected && (
            <button className="event-day-filter" onClick={() => setSelected(null)} aria-label={t('Clear date filter')}>
              {format(fromDay(selected), { dateStyle: 'long' })} <X size={15} />
            </button>
          )}
          <div className="event-results" aria-live="polite">
            {visible.slice(0, limit).map(({ item, day }) => (
              <button className="event-row" key={item.id} onClick={() => onSelect(item)}>
                <time dateTime={day}>
                  {format(fromDay(day), { month: 'short' })}
                  <strong>{fromDay(day).getUTCDate()}</strong>
                  <small>{day.slice(0, 4)}</small>
                </time>
                <span className="event-info">
                  <span className="event-label">
                    <i style={{ background: item.category_color || '#3764ab' }} />
                    {t(item.category_name)} <span>·</span> {format(fromDay(day), { weekday: 'long' })}
                  </span>
                  <strong>{t(item.title)}</strong>
                  <span className="event-office"><Building2 size={15} /> {t(item.source_office || item.department_name)}</span>
                </span>
                <span className="event-open"><ArrowUpRight size={19} /></span>
              </button>
            ))}
            {!visible.length && (
              <div className="events-empty" role="status">
                <CalendarDays size={31} />
                <strong>{t(loading ? 'Loading portal information…' : error ? 'Portal information is temporarily unavailable.'
                  : active === 'past' ? 'No past events are listed.' : 'No upcoming events have been posted.')}</strong>
                {!loading && !error && list.length === 0 && (upcoming.length + past.length > 0) && (
                  <button className="pulse-text-link" onClick={() => switchPeriod(active === 'past' ? 'upcoming' : 'past')}>
                    {t(active === 'past' ? 'Upcoming events' : 'Past events')} <ArrowRight size={16} />
                  </button>
                )}
              </div>
            )}
          </div>
          {limit < visible.length && (
            <button className="pulse-text-link" onClick={() => setLimit(limit + pageSize)}>{t('Show more events')} <ArrowRight size={16} /></button>
          )}
        </div>
      </div>
    </section>
  );
}
