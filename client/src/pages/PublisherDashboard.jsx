import { useLanguage } from '../Language';
import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Edit3, Trash2, Clock3, FileText } from 'lucide-react';
import { apiRequest } from '../api';
import NoticeCard from '../components/NoticeCard';
import DepartmentSelect from '../components/DepartmentSelect';

export default function PublisherDashboard({ onSelectNotice, adminMode = false }) {
  const { t } = useLanguage();
  const [myNotices, setMyNotices] = useState([]);
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category_id: '',
    department_id: '',
    source_office: '',
    is_important: false,
    deadline_date: '',
    event_date: '',
  });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loadingNotices, setLoadingNotices] = useState(true);

  const loadData = useCallback(async () => {
    setLoadingNotices(true);
    try {
      const [nRes, cRes, dRes] = await Promise.all([
        apiRequest(adminMode ? '/announcements?status=all' : '/announcements?mine=true'),
        apiRequest('/categories'),
        apiRequest('/departments'),
      ]);
      setMyNotices(nRes.announcements || []);
      setCategories(cRes.categories || []);
      setDepartments(dRes.departments || []);
    } finally {
      setLoadingNotices(false);
    }
  }, [adminMode]);

  useEffect(() => {
    loadData().catch((loadError) => setError(loadError.message || t("Unable to load announcements.")));
  }, [loadData]);

  const resetForm = () => {
    setForm({
      title: '',
      description: '',
      category_id: categories[0]?.id || '',
      department_id: departments[0]?.id || '',
      source_office: '',
      is_important: false,
      deadline_date: '',
      event_date: '',
    });
    setEditingId(null);
  };

  const openCreate = () => {
    resetForm();
    setShowForm(true);
    setError('');
    setMessage('');
  };

  const openEdit = (notice, e) => {
    e.stopPropagation();
    setEditingId(notice.id);
    setForm({
      title: notice.title,
      description: notice.description,
      category_id: notice.category_id,
      department_id: notice.department_id,
      source_office: notice.source_office,
      is_important: notice.is_important === 1,
      deadline_date: notice.deadline_date ? notice.deadline_date.slice(0, 10) : '',
      event_date: notice.event_date ? notice.event_date.slice(0, 10) : '',
    });
    setShowForm(true);
    setError('');
    setMessage('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const payload = {
        ...form,
        category_id: Number(form.category_id),
        department_id: Number(form.department_id),
        deadline_date: form.deadline_date ? new Date(form.deadline_date).toISOString() : null,
        event_date: form.event_date ? new Date(form.event_date).toISOString() : null,
      };
      if (editingId) {
        await apiRequest(`/announcements/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setMessage('Announcement updated and published.');
      } else {
        await apiRequest('/announcements', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setMessage('Announcement published directly to the Official Notices feed!');
      }
      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleWithdraw = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm(t("Withdraw this announcement?"))) return;
    try {
      await apiRequest(`/announcements/${id}/withdraw`, { method: 'POST' });
      setMessage('Announcement withdrawn.');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const publishedCount = myNotices.filter((notice) => notice.status === 'published').length;
  const pendingCount = myNotices.filter((notice) => notice.status === 'pending').length;

  return (
    <div className="dashboard-page publisher-dashboard">
      <nav className="dashboard-breadcrumb" aria-label={t("Breadcrumb")}>
        <span>ASTU Pulse</span>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{adminMode ? t("Official Notices") : t("Publisher Workspace")}</span>
      </nav>
      <div className="dashboard-welcome">
        <div>
          <span className="dashboard-eyebrow">{adminMode ? t("NOTICE MANAGEMENT") : t("PUBLISHER PORTAL")}</span>
          <h1>{adminMode ? t("Publish official notices") : t("Publisher workspace")}</h1>
          <p>{adminMode
            ? t("Publish campus announcements directly and manage notices across departments.")
            : t("Publish official notices directly to students and manage your announcements.")}</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate} disabled={loadingNotices}>
          <Plus size={16} /> {t("New Announcement")}
        </button>
      </div>

      {message && <div className="alert-success">{t(message)}</div>}
      {error && <div className="alert-error">{t(error)}</div>}

      {!adminMode && (
        <section className="dashboard-metrics" aria-label={t("Announcement overview")}>
          <article className="dashboard-metric">
            <span className="dashboard-metric-icon"><Edit3 size={18} /></span>
            <div><strong>{loadingNotices ? '—' : myNotices.length}</strong><span>{t("Your announcements")}</span></div>
          </article>
          <article className="dashboard-metric">
            <span className="dashboard-metric-icon"><FileText size={18} /></span>
            <div><strong>{loadingNotices ? '—' : publishedCount}</strong><span>{t("Published")}</span></div>
          </article>
          <article className="dashboard-metric">
            <span className="dashboard-metric-icon"><Clock3 size={18} /></span>
            <div><strong>{loadingNotices ? '—' : pendingCount}</strong><span>{t("Pending review")}</span></div>
          </article>
        </section>
      )}

      {showForm && (
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <h3 style={{ marginTop: 0 }}>
            {editingId ? t("Edit Announcement") : t("Create Announcement")}
          </h3>
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label>{t("Title")}</label>
              <input
                className="input"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>{t("Category")}</label>
                <select
                  className="select"
                  value={form.category_id}
                  onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                  required
                >
                  <option value="">{t("Select Category")}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {t(c.name)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>{t("Department")}</label>
                <DepartmentSelect
                  departments={departments}
                  value={form.department_id}
                  onChange={(e) => setForm({ ...form, department_id: e.target.value })}
                  required
                  placeholder={t("Select Department")}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>{t("Issuing Office / Source (optional)")}</label>
                <input
                  className="input"
                  value={form.source_office}
                  onChange={(e) => setForm({ ...form, source_office: e.target.value })}
                  placeholder={t("Defaults to selected department name")}
                />
              </div>
              <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', paddingTop: '1.6rem' }}>
                <input
                  type="checkbox"
                  id="importantCheck"
                  checked={form.is_important}
                  onChange={(e) => setForm({ ...form, is_important: e.target.checked })}
                />
                <label htmlFor="importantCheck" style={{ margin: 0, cursor: 'pointer' }}>
                  {t("Mark as Important Priority Notice (triggers student notifications)")}
                </label>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>{t("Deadline Date (optional)")}</label>
                <input
                  type="date"
                  className="input"
                  value={form.deadline_date}
                  onChange={(e) => setForm({ ...form, deadline_date: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>{t("Event Date (optional)")}</label>
                <input
                  type="date"
                  className="input"
                  value={form.event_date}
                  onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                />
              </div>
            </div>

            <div className="form-group">
              <label>{t("Description / Full Details")}</label>
              <textarea
                className="textarea"
                rows={4}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                required
              />
            </div>

            <div style={{ display: 'flex', gap: '0.65rem' }}>
              <button className="btn btn-primary" type="submit">
                {editingId ? t("Save & Publish") : t("Publish Announcement")}
              </button>
              <button className="btn btn-outline" type="button" onClick={() => setShowForm(false)}>
                {t("Cancel")}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="notice-list">
        {loadingNotices && (
          <div className="card dashboard-empty" role="status">{t("Loading announcements...")}</div>
        )}
        {!loadingNotices && !error && myNotices.length === 0 && (
          <div className="card" style={{ color: '#64748b' }}>
            {t("You have not published any announcements yet.")}
          </div>
        )}
        {!loadingNotices && myNotices.length > 0 && myNotices.map((n) => (
          <div key={n.id} style={{ position: 'relative' }}>
            <NoticeCard notice={n} onClick={onSelectNotice} showStatus />
            {['published', 'pending', 'rejected'].includes(n.status) && (
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem', justifyContent: 'flex-end' }}>
                <button className="btn btn-outline btn-sm" onClick={(e) => openEdit(n, e)}>
                  <Edit3 size={14} /> {t("Edit")}
                </button>
                <button className="btn btn-outline btn-sm" onClick={(e) => handleWithdraw(n.id, e)}>
                  <Trash2 size={14} /> {t("Withdraw")}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
