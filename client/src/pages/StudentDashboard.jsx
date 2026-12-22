import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Bell, Building2, CalendarDays, ChevronRight, FileText, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../api';
import NoticeCard from '../components/NoticeCard';

export default function StudentDashboard({ onNavigateFeed, onNavigateProfile, onSelectNotice }) {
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
        if (active) setError(requestError.message || 'Unable to load your dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const { latestNotices, upcomingEvents } = useMemo(() => {
    const now = Date.now();
    const newestFirst = (left, right) =>
      new Date(right.publication_date || right.created_at) -
      new Date(left.publication_date || left.created_at);

    return {
      latestNotices: [...notices].sort(newestFirst).slice(0, 3),
      upcomingEvents: notices.filter(
        (notice) => notice.event_date && new Date(notice.event_date).getTime() >= now
      ),
    };
  }, [notices]);

  return (
    <div className="dashboard-page student-dashboard">
      <nav className="dashboard-breadcrumb" aria-label="Breadcrumb">
        <span>ASTU Pulse</span>
        <ChevronRight size={15} aria-hidden="true" />
        <span aria-current="page">Student Dashboard</span>
      </nav>

      <section className="dashboard-welcome">
        <div>
          <span className="dashboard-eyebrow">STUDENT PORTAL</span>
          <h1>Welcome, {user?.full_name?.split(' ')[0] || 'Student'}.</h1>
          <p>Your campus notices, events, and account details in one place.</p>
        </div>
        <button className="btn btn-primary" onClick={onNavigateProfile}>
          <UserRound size={17} /> View Profile
        </button>
      </section>

      {error && <div className="alert-error" role="alert">{error}</div>}

      <section className="dashboard-metrics" aria-label="Student portal overview">
        <article className="dashboard-metric">
          <span className="dashboard-metric-icon"><FileText size={18} /></span>
          <div>
            <strong>{loading || error ? '—' : notices.length}</strong>
            <span>Published notices</span>
          </div>
        </article>
        <article className="dashboard-metric">
          <span className="dashboard-metric-icon"><CalendarDays size={18} /></span>
          <div>
            <strong>{loading || error ? '—' : upcomingEvents.length}</strong>
            <span>Upcoming events</span>
          </div>
        </article>
        <article className="dashboard-metric">
          <span className="dashboard-metric-icon"><Bell size={18} /></span>
          <div>
            <strong>{unreadCount}</strong>
            <span>Unread notifications</span>
          </div>
        </article>
      </section>

      <div className="student-dashboard-columns">
        <section className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div>
              <span className="dashboard-eyebrow">YOUR ACCOUNT</span>
              <h2>Student profile</h2>
            </div>
            <button type="button" className="dashboard-inline-link" onClick={onNavigateProfile}>
              Settings <ArrowRight size={15} />
            </button>
          </div>
          <dl className="student-profile-details">
            <div>
              <dt>Full name</dt>
              <dd>{user?.full_name || '—'}</dd>
            </div>
            <div>
              <dt>University ID</dt>
              <dd>{user?.university_id || '—'}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{user?.email || '—'}</dd>
            </div>
            <div>
              <dt>Department</dt>
              <dd><Building2 size={15} /> {user?.department_name || 'Not set'}</dd>
            </div>
          </dl>
        </section>

        <section className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div>
              <span className="dashboard-eyebrow">GET STARTED</span>
              <h2>Quick links</h2>
            </div>
          </div>
          <div className="student-quick-links">
            <button type="button" className="student-quick-link" onClick={() => onNavigateFeed()}>
              <span className="student-quick-icon"><FileText size={18} /></span>
              <span><strong>Browse notices</strong><small>Search updates from campus</small></span>
              <ArrowRight size={17} />
            </button>
            <button
              type="button"
              className="student-quick-link"
              onClick={() => onNavigateFeed(eventsCategoryId ? { categoryId: eventsCategoryId } : {})}
            >
              <span className="student-quick-icon"><CalendarDays size={18} /></span>
              <span><strong>Campus events</strong><small>Find upcoming activities</small></span>
              <ArrowRight size={17} />
            </button>
          </div>
        </section>
      </div>

      <section className="dashboard-panel student-recent-section">
        <div className="dashboard-panel-heading">
          <div>
            <span className="dashboard-eyebrow">FROM AROUND CAMPUS</span>
            <h2>Latest notices</h2>
            <p>Recently published university updates.</p>
          </div>
          <button type="button" className="dashboard-inline-link" onClick={() => onNavigateFeed()}>
            All notices <ArrowRight size={15} />
          </button>
        </div>
        {loading ? (
          <p className="dashboard-empty" role="status">Loading the latest notices...</p>
        ) : error ? (
          <p className="dashboard-empty">Notices are temporarily unavailable.</p>
        ) : latestNotices.length === 0 ? (
          <p className="dashboard-empty">There are no published notices yet.</p>
        ) : (
          <div className="pulse-notice-grid">
            {latestNotices.map((notice) => (
              <NoticeCard key={notice.id} notice={notice} onClick={onSelectNotice} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
