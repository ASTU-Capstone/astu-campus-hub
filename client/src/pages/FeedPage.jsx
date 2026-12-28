import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowRight, ArrowUpRight, ArrowDownWideNarrow, Building2, CalendarDays,
  CalendarClock, Clock3, FileText, Layers, Pin, RotateCcw, Search, SearchX, UsersRound,
} from 'lucide-react';
import { useLanguage } from '../Language';
import { apiRequest } from '../api';
import DepartmentSelect from '../components/DepartmentSelect';
import { getAudienceLabel } from '../components/NoticeCard';
import './FeedPage.css';

const campusDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Addis_Ababa' });
function dayOf(value) {
  return value && Number.isFinite(Date.parse(value)) ? campusDay.format(new Date(value)) : '';
}

function displayDate(value, language, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Date(value).toLocaleDateString(language, { ...options, timeZone: 'Africa/Addis_Ababa' });
}

function buildSchedule(notices, today) {
  return notices.flatMap((notice) => {
    const deadline = dayOf(notice.deadline_date);
    const event = dayOf(notice.event_date);
    const dates = [];
    if (deadline >= today) dates.push({ notice, day: deadline, label: deadline === event ? 'Deadline & event' : 'Deadline:' });
    if (event >= today && event !== deadline) dates.push({ notice, day: event, label: 'Event:' });
    return dates;
  }).sort((a, b) => a.day.localeCompare(b.day));
}

function CampusSchedule({ schedule, today, loading, error, onSelect, onCalendar }) {
  const { t, language } = useLanguage();
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(today);
    date.setUTCDate(date.getUTCDate() + i);
    return dayOf(date);
  });

  return (
    <aside className="feed-schedule">
      <div className="schedule-heading">
        <span className="feed-kicker">{t('Across campus')}</span>
        <h2>{t('Upcoming Deadlines & Events')}</h2>
      </div>
      <div className="schedule-week">
        {days.map((day) => (
          <time key={day} dateTime={day} aria-current={day === today ? 'date' : undefined}
            title={displayDate(day, language)} className={schedule.some((item) => item.day === day) ? 'has-date' : ''}>
            {displayDate(day, language, { weekday: 'narrow' })}
            <strong>{Number(day.slice(-2))}</strong>
          </time>
        ))}
      </div>
      {loading || error || !schedule.length ? (
        <p>{t(loading ? 'Loading announcements...' : error ? 'Notices are temporarily unavailable.' : 'No upcoming deadlines or events found.')}</p>
      ) : schedule.slice(0, 6).map(({ notice, day, label }) => (
        <button className="schedule-entry" key={notice.id + day} onClick={() => onSelect(notice)}>
          <span><CalendarClock size={15} /> {t(label)} {day === today ? t('Today') : day === days[1] ? t('Tomorrow') : displayDate(day, language)}</span>
          <strong>{t(notice.title)}</strong>
          <span>{t('Audience:')} {getAudienceLabel(notice, t)}</span>
        </button>
      ))}
      <button className="feed-calendar-link" onClick={onCalendar}>
        <CalendarDays size={16} /> {t('Campus events')} <ArrowRight size={16} />
      </button>
    </aside>
  );
}

function FeedNotice({ notice, onSelect }) {
  const { language, t } = useLanguage();
  const Icon = notice.event_date ? CalendarDays : FileText;
  return (
    <button className="feed-notice" onClick={() => onSelect(notice)}
      style={{ '--topic': notice.category_color || '#365fa4' }}>
      <span className="feed-notice-top">
        <span className="feed-topic"><Icon size={15} /> {t(notice.category_name)}</span>
        {Boolean(notice.is_important) && <span className="feed-priority"><Pin size={14} /> {t('Important')}</span>}
        <span className="feed-published">{t('Published')} {displayDate(notice.publication_date || notice.created_at, language)}</span>
      </span>
      <strong>{t(notice.title)} <ArrowUpRight size={21} /></strong>
      <span className="feed-excerpt">{t(notice.description)}</span>
      <span className="feed-details">
        <span><Building2 size={15} /> {t(notice.source_office || notice.department_name)} {notice.department_code && '(' + notice.department_code + ')'}</span>
        <span><UsersRound size={15} /> {t('Audience:')} {getAudienceLabel(notice, t)}</span>
        {notice.deadline_date && <span><Clock3 size={15} /> {t('Deadline:')} {displayDate(notice.deadline_date, language)}</span>}
        {notice.event_date && <span><CalendarDays size={15} /> {t('Event:')} {displayDate(notice.event_date, language)}</span>}
      </span>
    </button>
  );
}

export default function FeedPage({
  onSelectNotice, onCalendar, initialSearch = '', initialCategoryId = '', initialDepartmentId = '',
}) {
  const { t } = useLanguage();
  const [announcements, setAnnouncements] = useState([]);
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [q, setQ] = useState(initialSearch);
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [departmentId, setDepartmentId] = useState(initialDepartmentId);
  const [upcomingOnly, setUpcomingOnly] = useState(false);
  const [sort, setSort] = useState('priority');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [today, setToday] = useState(() => campusDay.format(new Date()));

  useEffect(() => {
    setQ(initialSearch);
    setCategoryId(initialCategoryId);
    setDepartmentId(initialDepartmentId);
    setUpcomingOnly(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [initialSearch, initialCategoryId, initialDepartmentId]);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    setLoading(true);
    setError(false);
    Promise.all([
      apiRequest('/announcements', options),
      apiRequest('/categories', options),
      apiRequest('/departments', options),
    ]).then(([a, c, d]) => {
      setAnnouncements(a.announcements || []);
      setCategories(c.categories || []);
      setDepartments(d.departments || []);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    const timer = setInterval(() => setToday(campusDay.format(new Date())), 60000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [retry]);

  const schedule = useMemo(() => buildSchedule(announcements, today), [announcements, today]);
  const query = q.trim().toLowerCase();
  const scheduled = new Set(schedule.map(({ notice }) => notice.id));
  const results = announcements.filter((notice) => {
    if (upcomingOnly && !scheduled.has(notice.id)) return false;
    if (departmentId && String(notice.department_id) !== String(departmentId)) return false;
    if (categoryId && String(notice.category_id) !== String(categoryId)) return false;
    return !query || [notice.title, notice.description, notice.department_name, notice.source_office, notice.category_name, notice.deadline_date, notice.event_date]
      .some((value) => value && (value.toLowerCase().includes(query) || t(value).toLowerCase().includes(query)));
  });
  if (sort !== 'priority') {
    const published = (notice) => Date.parse(notice.publication_date || notice.created_at);
    results.sort((a, b) => (sort === 'newest' ? 1 : -1) * (published(b) - published(a)));
  }
  const hasFilters = Boolean(query || categoryId || departmentId || upcomingOnly);
  function clearFilters() {
    setQ('');
    setCategoryId('');
    setDepartmentId('');
    setUpcomingOnly(false);
  }

  return (
    <div className="notice-feed">
      <header className="feed-banner">
        <span className="feed-kicker"><Activity size={20} /> ASTU Pulse</span>
        <h1>{t('Published Notices & Campus Events')}</h1>
        <p>{t('Find announcements published by authorized university and department accounts.')}</p>
      </header>

      <section className="feed-tools" aria-label={t('Search notices')}>
        <div className="feed-controls">
          <label className="feed-field">
            <Search size={19} />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)}
              aria-label={t('Search notices')} placeholder={t('Search notices, deadlines, or offices')} />
          </label>
          <label className="feed-field">
            <Building2 size={18} />
            <span className="pulse-sr-only">{t('Filter by department')}</span>
            <DepartmentSelect departments={departments} value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)} placeholder={t('All Departments & Offices')} />
          </label>
          <label className="feed-field feed-category-select">
            <Layers size={18} />
            <span className="pulse-sr-only">{t('Filter by category')}</span>
            <select className="select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">{t('All Categories')}</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{t(category.name)}</option>)}
            </select>
          </label>
          <div className="feed-actions">
            <button aria-pressed={upcomingOnly} onClick={() => setUpcomingOnly(!upcomingOnly)}>
              <CalendarClock size={17} /> {t('Upcoming')}
            </button>
            <button aria-label={t('Clear all filters')} title={t('Clear all filters')} disabled={!hasFilters} onClick={clearFilters}>
              <RotateCcw size={17} />
            </button>
          </div>
        </div>
        <div className="feed-topics" role="group" aria-label={t('Filter by category')}>
          <button aria-pressed={!categoryId} onClick={() => setCategoryId('')}><Layers size={15} /> {t('All Categories')}</button>
          {categories.map((category) => (
            <button key={category.id} aria-pressed={String(categoryId) === String(category.id)}
              onClick={() => setCategoryId(String(category.id))}>
              <i style={{ background: category.color }} /> {t(category.name)}
            </button>
          ))}
        </div>
      </section>

      <div className="feed-columns">
        <section className="feed-results" aria-busy={loading}>
          <div className="feed-summary">
            <h2 aria-live="polite">{t(results.length === 1 ? 'Published notice' : 'Published notices')}
              <span>{loading || error ? '—' : results.length}</span>
            </h2>
            <label>
              <ArrowDownWideNarrow size={17} />
              <select aria-label={t('Sort notices')} value={sort} onChange={(event) => setSort(event.target.value)}>
                <option value="priority">{t('Important first')}</option>
                <option value="newest">{t('Newest first')}</option>
                <option value="oldest">{t('Oldest first')}</option>
              </select>
            </label>
          </div>
          {loading || error || !results.length ? (
            <div className="feed-empty" role="status">
              {loading ? <FileText size={30} /> : <SearchX size={30} />}
              <p>{t(loading ? 'Loading published notices...' : error ? 'Unable to load announcements.' : 'No published notices match your current search or filter criteria.')}</p>
              {error ? <button className="btn btn-primary" onClick={() => setRetry(retry + 1)}>{t('Try again')}</button>
                : !loading && hasFilters && <button className="btn btn-outline" onClick={clearFilters}>{t('Reset Filters')}</button>}
            </div>
          ) : results.map((notice) => <FeedNotice key={notice.id} notice={notice} onSelect={onSelectNotice} />)}
        </section>
        <CampusSchedule schedule={schedule} today={today} loading={loading} error={error}
          onSelect={onSelectNotice} onCalendar={onCalendar} />
      </div>
    </div>
  );
}
