import { StudentActivity } from '../components/Engagement';
import DashboardBanner, { Metric } from '../components/DashboardBanner';
import { useLanguage } from '../Language';
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Bell, Building2, CalendarDays, ChevronRight, FileText, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../api';
import Bulletin from '../components/Bulletin';
import { getAudienceLabel } from '../components/NoticeCard';

export default function StudentDashboard({ onNavigateFeed, onNavigateProfile, onSelectNotice }) {
  const { t, language } = useLanguage();
  const { user, unreadCount } = useAuth();
  const [notices, setNotices] = useState([]);
  const [eventsCategoryId, setEventsCategoryId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    Promise.all([apiRequest('/announcements'), apiRequest('/categories')])
      .then(([noticeResponse, categoryResponse]) => {
        if (!active) return;
        setNotices(noticeResponse.announcements || []);
        const eventCategory = (categoryResponse.categories || [])
          .find((category) => category.slug === 'campus-events');
        setEventsCategoryId(eventCategory ? String(eventCategory.id) : '');
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || t("Unable to load your dashboard."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const { latestNotices, upcomingEvents, schedule } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const schedule = notices.flatMap((notice) =>
      ['deadline_date', 'event_date'].flatMap((field) => {
        if (!notice[field]) return [];
        const date = new Date(notice[field]);
        return date >= today ? [{ notice, date, field }] : [];
      })
    ).sort((a, b) => a.date - b.date);
    const newestFirst = (left, right) =>
      new Date(right.publication_date || right.created_at) -
      new Date(left.publication_date || left.created_at);

    return {
      latestNotices: [...notices].sort(newestFirst).slice(0, 3),
      upcomingEvents: schedule.filter(({ field }) => field === 'event_date'),
      schedule: schedule.slice(0, 4),
    };
  }, [notices]);

  return (
    <div className="dashboard-page student-dashboard">
      <DashboardBanner
        label={t("STUDENT PORTAL")}
        title={<> {t("Welcome,")} <em>{user?.full_name?.split(' ')[0] || t("Student")}.</em></>}
        description={t("Your campus notices, events, and account details in one place.")}
      >
        <button className="btn btn-gold" onClick={onNavigateProfile}>
          <UserRound size={17} /> {t("View Profile")}
        </button>
      </DashboardBanner>

      {error && <div className="alert-error" role="alert">{t(error)}</div>}

      <section className="dashboard-metrics" aria-label={t("Student portal overview")}>
        <Metric icon={FileText} count={loading || error ? '—' : notices.length} label={t("Published notices")} onClick={() => onNavigateFeed()} />
        <Metric icon={CalendarDays} count={loading || error ? '—' : upcomingEvents.length} label={t("Upcoming events")} />
        <Metric icon={Bell} count={unreadCount} label={t("Unread notifications")} />
      </section>

      <StudentActivity onSelect={onSelectNotice} />

      <div className="student-dashboard-columns">
        <section className="dashboard-panel student-recent-section">
          <div className="dashboard-panel-heading">
            <div>
              <span className="dashboard-eyebrow">{t("FROM AROUND CAMPUS")}</span>
              <h2>{t("Latest notices")}</h2>
            </div>
            <button type="button" className="dashboard-inline-link" onClick={() => onNavigateFeed()}>
              {t("All notices")} <ArrowRight size={15} />
            </button>
          </div>
          {loading ? (
            <p className="dashboard-empty" role="status">{t("Loading the latest notices...")}</p>
          ) : error ? (
            <p className="dashboard-empty">{t("Notices are temporarily unavailable.")}</p>
          ) : latestNotices.length === 0 ? (
            <p className="dashboard-empty">{t("There are no published notices yet.")}</p>
          ) : (
            <div className="student-bulletins">
              {latestNotices.map((notice) => (
                <Bulletin key={notice.id} notice={notice} onSelect={onSelectNotice} />
              ))}
            </div>
          )}
        </section>
        <section className="dashboard-panel agenda">
          <div className="dashboard-panel-heading">
            <div>
              <span className="dashboard-eyebrow">{t("Mark your calendar")}</span>
              <h2>{t("Upcoming Deadlines & Events")}</h2>
            </div>
          </div>
          {schedule.map(({ notice, field, date }) => (
            <button key={notice.id + field} onClick={() => onSelectNotice(notice)}>
              <time dateTime={date.toISOString()}>
                {date.toLocaleDateString(language, { month: 'short' })}
                <strong>{date.getDate()}</strong>
              </time>
              <span>
                <small>{field === 'event_date' ? t("Event:") : t("Deadline:")} {t(notice.category_name)}</small>
                {t(notice.title)}
                <small>{t("Audience:")} {getAudienceLabel(notice, t)}</small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
          {!schedule.length && <p className="dashboard-empty">{loading ? t("Loading announcements...") : error ? t("Notices are temporarily unavailable.") : t("No upcoming deadlines or events found.")}</p>}
        </section>
      </div>

      <div className="student-dashboard-columns">
        <section className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div>
              <span className="dashboard-eyebrow">{t("YOUR ACCOUNT")}</span>
              <h2>{t("Student profile")}</h2>
            </div>
            <button type="button" className="dashboard-inline-link" onClick={onNavigateProfile}>
              {t("Settings")} <ArrowRight size={15} />
            </button>
          </div>
          <dl className="student-profile-details">
            <div>
              <dt>{t("Full name")}</dt>
              <dd>{user?.full_name || '—'}</dd>
            </div>
            <div>
              <dt>{t("University ID")}</dt>
              <dd>{user?.university_id || '—'}</dd>
            </div>
            <div>
              <dt>{t("Email")}</dt>
              <dd>{user?.email || '—'}</dd>
            </div>
            <div>
              <dt>{t("Department")}</dt>
              <dd><Building2 size={15} /> {t(user?.department_name) || t("Not set")}</dd>
            </div>
          </dl>
        </section>

        <section className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div>
              <span className="dashboard-eyebrow">{t("GET STARTED")}</span>
              <h2>{t("Quick links")}</h2>
            </div>
          </div>
          <div className="student-quick-links">
            <button type="button" className="student-quick-link" onClick={() => onNavigateFeed()}>
              <span className="student-quick-icon"><FileText size={18} /></span>
              <span><strong>{t("Browse notices")}</strong><small>{t("Search updates from campus")}</small></span>
              <ArrowRight size={17} />
            </button>
            <button
              type="button"
              className="student-quick-link"
              onClick={() => onNavigateFeed(eventsCategoryId ? { categoryId: eventsCategoryId } : {})}
            >
              <span className="student-quick-icon"><CalendarDays size={18} /></span>
              <span><strong>{t("Campus events")}</strong><small>{t("Find upcoming activities")}</small></span>
              <ArrowRight size={17} />
            </button>
          </div>
        </section>
      </div>

    </div>
  );
}
