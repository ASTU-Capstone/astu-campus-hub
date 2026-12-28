import { useLanguage } from '../Language';
import React, { useState, useEffect, useCallback } from 'react';
import { Search, CalendarClock, Filter, RotateCcw } from 'lucide-react';
import { apiRequest } from '../api';
import NoticeCard, { formatDate } from '../components/NoticeCard';
import DepartmentSelect from '../components/DepartmentSelect';

function getDaysBadge(iso, t) {
  if (!iso) return null;
  const diffDays = Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
  if (diffDays < 0) return null;
  if (diffDays === 0) return t("Today");
  if (diffDays === 1) return t("Tomorrow");
  return t('In {count} days').replace('{count}', diffDays);
}

export default function FeedPage({
  onSelectNotice,
  initialSearch = '',
  initialCategoryId = '',
  initialDepartmentId = '',
}) {
  const { t, language } = useLanguage();
  const [announcements, setAnnouncements] = useState([]);
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [q, setQ] = useState(initialSearch);
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [departmentId, setDepartmentId] = useState(initialDepartmentId);
  const [upcomingOnly, setUpcomingOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setQ(initialSearch);
    setCategoryId(initialCategoryId);
    setDepartmentId(initialDepartmentId);
  }, [initialSearch, initialCategoryId, initialDepartmentId]);

  useEffect(() => {
    Promise.all([apiRequest('/categories'), apiRequest('/departments')])
      .then(([cRes, dRes]) => {
        setCategories(cRes.categories || []);
        setDepartments(dRes.departments || []);
      })
      .catch(() => {});
  }, []);

  const fetchNotices = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (categoryId) params.set('categoryId', categoryId);
      if (departmentId) params.set('departmentId', departmentId);
      if (upcomingOnly) params.set('upcomingOnly', 'true');

      const data = await apiRequest(`/announcements?${params.toString()}`);
      setAnnouncements(data.announcements || []);
    } catch {
      setAnnouncements([]);
    } finally {
      setLoading(false);
    }
  }, [q, categoryId, departmentId, upcomingOnly]);

  useEffect(() => {
    const timer = setTimeout(fetchNotices, 180);
    return () => clearTimeout(timer);
  }, [fetchNotices]);

  const upcomingItems = announcements
    .filter((a) => a.deadline_date || a.event_date)
    .slice(0, 6);

  const hasFilters = q.trim() || categoryId || departmentId || upcomingOnly;

  const clearFilters = () => {
    setQ('');
    setCategoryId('');
    setDepartmentId('');
    setUpcomingOnly(false);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>{t("Published Notices & Campus Events")}</h2>
          <p>
            {t("Find announcements published by authorized university and department accounts.")}
          </p>
        </div>
        <span className="badge badge-published" style={{ padding: '0.45rem 0.9rem', fontSize: '0.82rem' }}>
          {announcements.length} {announcements.length === 1 ? t("Published notice") : t("Published notices")}
        </span>
      </div>

      <div className="search-panel">
        <div className="filter-bar">
          <div style={{ position: 'relative' }}>
            <Search
              size={16}
              style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#64748b' }}
            />
            <input
              className="input"
              style={{ paddingLeft: '2.35rem' }}
              placeholder={t("Search notices by keyword, title, or issuing office...")}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>

          <DepartmentSelect
            departments={departments}
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            placeholder={t("All Departments & Offices")}
          />

          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              className={`btn ${upcomingOnly ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setUpcomingOnly((v) => !v)}
            >
              <Filter size={15} /> {t("Upcoming")}
            </button>
            {hasFilters && (
              <button className="btn btn-outline" onClick={clearFilters} title={t("Clear all filters")}>
                <RotateCcw size={15} />
              </button>
            )}
          </div>
        </div>

        <div className="chip-row">
          <button
            className={`chip ${categoryId === '' ? 'active' : ''}`}
            onClick={() => setCategoryId('')}
          >
            {t("All Categories")}
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              className={`chip ${String(categoryId) === String(c.id) ? 'active' : ''}`}
              onClick={() => setCategoryId(String(c.id))}
            >
              <span
                className="category-dot"
                style={{ background: String(categoryId) === String(c.id) ? '#fde68a' : c.color || '#1d4ed8' }}
              />
              {t(c.name)}
            </button>
          ))}
        </div>
      </div>

      <div className="feed-layout">
        <div className="notice-list">
          {loading ? (
            <div className="card" style={{ color: '#64748b', textAlign: 'center', padding: '2.5rem' }}>
              {t("Loading published notices...")}
            </div>
          ) : announcements.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', color: '#64748b', padding: '3rem 1.5rem' }}>
              <p style={{ margin: '0 0 0.85rem', fontWeight: 600 }}>
                {t("No published notices match your current search or filter criteria.")}
              </p>
              {hasFilters && (
                <button className="btn btn-outline btn-sm" onClick={clearFilters}>
                  {t("Reset Filters")}
                </button>
              )}
            </div>
          ) : (
            announcements.map((a) => (
              <NoticeCard key={a.id} notice={a} onClick={onSelectNotice} />
            ))
          )}
        </div>

        <aside className="card sidebar-card">
          <h3 style={{ margin: '0 0 0.85rem', fontSize: '1.02rem', display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#0b1f3a' }}>
            <CalendarClock size={18} color="#1d4ed8" /> {t("Upcoming Deadlines & Events")}
          </h3>
          {upcomingItems.length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.86rem', margin: 0 }}>
              {t("No upcoming deadlines or events found.")}
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
              {upcomingItems.map((item) => {
                const badgeText = getDaysBadge(item.deadline_date || item.event_date, t);
                return (
                  <div
                    key={item.id}
                    className="upcoming-item"
                    onClick={() => onSelectNotice(item)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.4rem', marginBottom: '0.25rem' }}>
                      <div style={{ fontWeight: 600, fontSize: '0.86rem', color: '#0f172a' }}>
                        {t(item.title)}
                      </div>
                      {badgeText && (
                        <span
                          className="badge"
                          style={{
                            background: '#fffbeb',
                            color: '#b45309',
                            border: '1px solid #fde68a',
                            fontSize: '0.68rem',
                            padding: '0.12rem 0.45rem',
                            flexShrink: 0,
                          }}
                        >
                          {badgeText}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.77rem', color: '#475569' }}>
                      {item.deadline_date && <div>{t("Deadline:")} {formatDate(language, item.deadline_date)}</div>}
                      {item.event_date && <div>{t("Event:")} {formatDate(language, item.event_date)}</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
