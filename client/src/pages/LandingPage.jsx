import Bulletin from '../components/Bulletin';
import { useLanguage } from '../Language';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BellRing,
  ChevronLeft,
  ChevronRight,
  Layers,
  Building2,
  CalendarDays,
  FileText,
  Search,
} from 'lucide-react';
import { apiRequest } from '../api';
import { formatDate } from '../components/NoticeCard';
import DepartmentSelect from '../components/DepartmentSelect';
import astuGateImg from '../assets/astu1.jpg';
import campusWalkwayImg from '../assets/Ethiopia-Student-G.webp';
import studentCollabImg from '../assets/Ethiopia-university-admissions-.webp';

const photos = [campusWalkwayImg, studentCollabImg, astuGateImg];

function SectionHeading({ eyebrow, title, description, action }) {
  const { t } = useLanguage();
  return (
    <div className="pulse-section-heading">
      <div>
        <span className="pulse-eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

function EmptySection({ loading, error, emptyText }) {
  const { t } = useLanguage();
  if (loading) {
    return <p className="pulse-empty" role="status">{t("Loading portal information…")}</p>;
  }
  if (error) {
    return <p className="pulse-empty" role="status">{t("Portal information is temporarily unavailable.")}</p>;
  }
  return <p className="pulse-empty">{emptyText}</p>;
}

export default function LandingPage({
  user,
  onNavigateFeed,

  onNavigateDashboard,
  onSelectNotice,
}) {
  const { t, language } = useLanguage();
  const [photo, setPhoto] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [notices, setNotices] = useState([]);
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchText, setSearchText] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [departmentId, setDepartmentId] = useState('');

  useEffect(() => {
    let active = true;

    Promise.all([
      apiRequest('/announcements'),
      apiRequest('/categories'),
      apiRequest('/departments'),
    ])
      .then(([noticeResponse, categoryResponse, departmentResponse]) => {
        if (!active) return;
        setNotices(noticeResponse.announcements || []);
        setCategories(categoryResponse.categories || []);
        setDepartments(departmentResponse.departments || []);
        setLoadError('');
      })
      .catch(() => {
        if (active) setLoadError('Unable to load portal information.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const { importantNotices, latestNotices, upcomingEvents } = useMemo(() => {
    const newestFirst = (left, right) =>
      new Date(right.publication_date || right.created_at) -
      new Date(left.publication_date || left.created_at);
    const now = Date.now();

    return {
      importantNotices: notices
        .filter((notice) => notice.is_important === 1 || notice.is_important === true)
        .sort(newestFirst)
        .slice(0, 3),
      latestNotices: notices.filter((notice) => !notice.is_important).sort(newestFirst).slice(0, 3),
      upcomingEvents: notices
        .filter((notice) => notice.event_date && new Date(notice.event_date).getTime() >= now)
        .sort((left, right) => new Date(left.event_date) - new Date(right.event_date))
        .slice(0, 4),
    };
  }, [notices]);
  const eventsCategory = categories.find((category) => category.slug === 'campus-events');

  const handleSearch = (event) => {
    event.preventDefault();
    onNavigateFeed({
      q: searchText.trim(),
      categoryId,
      departmentId,
    });
  };

  const portalError = Boolean(loadError);

  return (
    <div className="pulse-home">
      <section className="pulse-hero" aria-labelledby="pulse-hero-title">
        <div className="pulse-landscape" aria-hidden="true">
          <img key={photo} className={`pulse-hero-image scene-${photo}`} src={photos[photo]} alt="" />
        </div>
        <div className="pulse-hero-overlay" />
        <div className="pulse-hero-inner">
          <div className="pulse-hero-copy">
            <span className="pulse-hero-kicker">
              <svg width="42" height="24" viewBox="0 0 42 24" fill="none" aria-hidden="true">
                <path d="M1 13h10l4-8 6 17 6-20 4 11h10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {t("Adama Science and Technology University")}
            </span>
            <h1 id="pulse-hero-title">
              {t("Campus updates,")}
              <span> {t("all in one place.")}</span>
            </h1>
            <p>
              {t("Stay up to date with official announcements, academic deadlines, and events across campus.")}
            </p>
            <div className="pulse-hero-actions">
              <button className="btn btn-gold btn-lg" onClick={() => onNavigateFeed()}>
                {t("Browse notices")} <ArrowRight size={17} />
              </button>
              {user ? (
                <button className="btn btn-glass btn-lg" onClick={onNavigateDashboard}>
                  {t("Open my workspace")}
                </button>
              ) : (
                <a className="btn btn-glass btn-lg" href="#events">
                  <CalendarDays size={18} /> {t("Upcoming events")}
                </a>
              )}
            </div>
          </div>

          <div className="scene-controls">
            <span aria-live="polite">0{photo + 1}</span>
            <i><b style={{ width: ((photo + 1) / photos.length) * 100 + '%' }} /></i>
            <span>0{photos.length}</span>
            <button aria-label={t("Previous photo")} onClick={() => setPhoto((photo + photos.length - 1) % photos.length)}><ChevronLeft /></button>
            <button aria-label={t("Next photo")} onClick={() => setPhoto((photo + 1) % photos.length)}><ChevronRight /></button>
          </div>
          <form className="pulse-search" onSubmit={handleSearch} role="search">
            <label className="pulse-search-field">
              <span className="pulse-sr-only">{t("Search notices")}</span>
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder={t("Search notices, deadlines, or offices")}
              />
            </label>
            <label className="pulse-sr-only" htmlFor="home-department-filter">{t("Filter by department")}</label>
            <div className="search-filter">
              <Building2 size={19} />
              <DepartmentSelect
                id="home-department-filter"
                departments={departments}
                value={departmentId}
                onChange={(event) => setDepartmentId(event.target.value)}
                placeholder={t("All departments")}
              />
            </div>
            <div className="search-filter">
              <Layers size={19} />
              <label className="pulse-sr-only" htmlFor="home-category-filter">{t("Filter by category")}</label>
              <select
                id="home-category-filter"
                className="select"
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
              >
                <option value="">{t("All categories")}</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{t(category.name)}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn btn-primary pulse-search-button">
              {t("Search")} <ArrowRight size={18} />
            </button>
          </form>
        </div>
      </section>

      <div id="notices">
        {[
          { items: importantNotices, eyebrow: "Priority updates", title: "Important announcements" },
          { items: latestNotices, eyebrow: "Latest from ASTU", title: "Latest notices" },
        ].map(({ items, eyebrow, title }, index) => {
          if (!items.length && (index || latestNotices.length)) return null;
          return (
            <section className={index ? "pulse-band" : undefined} key={title}>
              <div className="pulse-section">
                <SectionHeading
                  eyebrow={t(eyebrow)}
                  title={t(title)}
                  action={(
                    <button className="pulse-text-link" onClick={() => onNavigateFeed()}>
                      {t("All notices")} <ArrowRight size={16} />
                    </button>
                  )}
                />
                {items.length ? (
                  <div className="pulse-notice-grid">
                    {items.map((notice) => (
                      <Bulletin key={notice.id} notice={notice} onSelect={onSelectNotice} />
                    ))}
                  </div>
                ) : (
                  <EmptySection loading={loading} error={portalError} emptyText={t("No published notices are available yet.")} />
                )}
              </div>
            </section>
          );
        })}
      </div>
      <section className="pulse-section" id="events">
        <SectionHeading
          eyebrow={t("Mark your calendar")}
          title={t("Upcoming events")}

          action={(
            <button
              className="pulse-text-link"
              onClick={() => onNavigateFeed(eventsCategory ? { categoryId: String(eventsCategory.id) } : {})}
            >
              {eventsCategory ? t("Browse event notices") : t("Browse all notices")} <ArrowRight size={16} />
            </button>
          )}
        />
        {upcomingEvents.length > 0 ? (
          <div className="pulse-events-grid">
            {upcomingEvents.map((event) => (
              <button
                type="button"
                className="pulse-event-card"
                key={event.id}
                onClick={() => onSelectNotice(event)}
                aria-label={`${t('View event')}: ${t(event.title)}`}
              >
                <span className="pulse-event-date">
                  <CalendarDays size={18} aria-hidden="true" />
                  {formatDate(language, event.event_date)}
                </span>
                <span className="pulse-event-copy">
                  <strong>{t(event.title)}</strong>
                  <span>{t(event.department_name || event.source_office)}</span>
                </span>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            ))}
          </div>
        ) : (
          <EmptySection loading={loading} error={portalError} emptyText={t("No upcoming events have been posted.")} />
        )}
      </section>

      <section className="pulse-campus-showcase" aria-labelledby="pulse-campus-title">
        <div className="pulse-campus-story">
          <div className="pulse-campus-copy">
            <span className="pulse-eyebrow">{t("Life at ASTU")}</span>
            <h2 id="pulse-campus-title">{t("Stay connected to campus.")}</h2>
            <p>
              {t("From department updates to the moments that bring students together, find useful information for every part of university life.")}
            </p>
            <button className="btn btn-gold" onClick={() => onNavigateFeed()}>
              {t("Explore campus notices")} <ArrowRight size={16} />
            </button>
            <div className="pulse-stats-panel" aria-label={t("Current portal statistics")}>
              <span className="pulse-stats-label">{t("Campus at a glance")}</span>
              <div className="pulse-stats-grid">
                <div className="pulse-stat">
                  <FileText size={18} aria-hidden="true" />
                  <strong>{loading || portalError ? '—' : notices.length}</strong>
                  <span>{t("Published notices")}</span>
                </div>
                <div className="pulse-stat">
                  <Building2 size={18} aria-hidden="true" />
                  <strong>{loading || portalError ? '—' : departments.length}</strong>
                  <span>{t("Departments")}</span>
                </div>
                <div className="pulse-stat">
                  <BellRing size={18} aria-hidden="true" />
                  <strong>{loading || portalError ? '—' : categories.length}</strong>
                  <span>{t("Notice categories")}</span>
                </div>
              </div>
              <span className="pulse-stats-footnote">
                {portalError ? t("Live data could not be loaded.") : t("Counts update from the portal.")}
              </span>
            </div>
          </div>
          <div className="pulse-campus-gallery">
            <figure className="pulse-campus-photo pulse-campus-photo--gate">
              <img src={astuGateImg} alt={t("A view of the Adama Science and Technology University campus entrance")} loading="lazy" />
              <figcaption>
                <span>{t("Our university")}</span>
                <strong>{t("Adama Science and Technology University")}</strong>
              </figcaption>
            </figure>
            <figure className="pulse-campus-photo pulse-campus-photo--students">
              <img src={studentCollabImg} alt={t("ASTU students working together on campus")} loading="lazy" />
              <figcaption>
                <span>{t("Campus community")}</span>
                <strong>{t("Learning, sharing, and growing together")}</strong>
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      <section className="pulse-band" id="departments">
        <div className="pulse-section">
          <SectionHeading
            eyebrow={t("Find your campus updates")}
            title={t("Explore departments and categories")}
            description={t("Choose a department or topic to find relevant published notices.")}
          />
          {departments.length > 0 || categories.length > 0 ? (
            <div className="pulse-explore-grid">
              <div>
                <h3 className="pulse-list-title"><Building2 size={18} /> {t("Departments")}</h3>
                <div className="pulse-department-grid">
                  {(expanded ? departments : departments.slice(0, 6)).map((department) => (
                    <button
                      type="button"
                      className="pulse-department-link"
                      key={department.id}
                      onClick={() => onNavigateFeed({ departmentId: String(department.id) })}
                    >
                      <span>
                        <strong>{t(department.name)}</strong>
                        {department.college_name && <small>{t(department.college_name)}</small>}
                      </span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  ))}
                </div>
                {departments.length > 6 && (
                  <button className="pulse-text-link" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                    {expanded ? t("Show fewer") : t("All departments")} ({departments.length})
                  </button>
                )}
              </div>
              <div id="categories">
                <h3 className="pulse-list-title"><FileText size={18} /> {t("Notice categories")}</h3>
                <div className="pulse-category-list">
                  {categories.map((category) => (
                    <button
                      type="button"
                      className="pulse-category-link"
                      key={category.id}
                      onClick={() => onNavigateFeed({ categoryId: String(category.id) })}
                    >
                      <span className="pulse-category-dot" style={{ backgroundColor: category.color || '#28715d' }} />
                      {t(category.name)}
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <EmptySection loading={loading} error={portalError} emptyText={t("Departments and categories will appear here when available.")} />
          )}
        </div>
      </section>

      <section className="pulse-section" id="about">
        <SectionHeading
          eyebrow={t("How it works")}
          title={t("Information made easier to follow")}
          description={t("A simple way for the ASTU community to find and share campus updates.")}
        />
        <div className="pulse-steps">
          <article className="pulse-step">
            <span>01</span>
            <h3>{t("Browse published updates")}</h3>
            <p>{t("Explore notices from authorized publisher and administrator accounts.")}</p>
          </article>
          <article className="pulse-step">
            <span>02</span>
            <h3>{t("Find what matters")}</h3>
            <p>{t("Search by keyword and narrow results by department or notice category.")}</p>
          </article>
          <article className="pulse-step">
            <span>03</span>
            <h3>{t("Keep track")}</h3>
            <p>{t("Check dates in notice details and receive in-app notifications for priority updates.")}</p>
          </article>
        </div>
      </section>
    </div>
  );
}
