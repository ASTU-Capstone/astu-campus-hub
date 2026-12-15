import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Edit3, Trash2 } from 'lucide-react';
import { apiRequest } from '../api';
import NoticeCard from '../components/NoticeCard';
import DepartmentSelect from '../components/DepartmentSelect';

export default function PublisherDashboard({ onSelectNotice, adminMode = false }) {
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

  const loadData = useCallback(async () => {
    const [nRes, cRes, dRes] = await Promise.all([
      apiRequest(adminMode ? '/announcements?status=all' : '/announcements?mine=true'),
      apiRequest('/categories'),
      apiRequest('/departments'),
    ]);
    setMyNotices(nRes.announcements || []);
    setCategories(cRes.categories || []);
    setDepartments(dRes.departments || []);
  }, [adminMode]);

  useEffect(() => {
    loadData().catch(() => {});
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
        setMessage('Announcement updated and returned to the review queue.');
      } else {
        await apiRequest('/announcements', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setMessage('Announcement submitted and is pending administrator approval.');
      }
      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleWithdraw = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm('Withdraw this announcement?')) return;
    try {
      await apiRequest(`/announcements/${id}/withdraw`, { method: 'POST' });
      setMessage('Announcement withdrawn.');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>{adminMode ? 'Publish Official Notices' : 'Publisher Workspace'}</h2>
          <p>{adminMode
            ? 'Create campus announcements and manage notices submitted by administrators.'
            : 'Submit official notices for administrator review and manage your submissions.'}</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> New Announcement
        </button>
      </div>

      {message && <div className="alert-success">{message}</div>}
      {error && <div className="alert-error">{error}</div>}

      {showForm && (
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <h3 style={{ marginTop: 0 }}>
            {editingId ? 'Edit Announcement' : 'Create Announcement'}
          </h3>
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Title</label>
              <input
                className="input"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Category</label>
                <select
                  className="select"
                  value={form.category_id}
                  onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                  required
                >
                  <option value="">Select Category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Department</label>
                <DepartmentSelect
                  departments={departments}
                  value={form.department_id}
                  onChange={(e) => setForm({ ...form, department_id: e.target.value })}
                  required
                  placeholder="Select Department"
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Issuing Office / Source (optional)</label>
                <input
                  className="input"
                  value={form.source_office}
                  onChange={(e) => setForm({ ...form, source_office: e.target.value })}
                  placeholder="Defaults to selected department name"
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
                  Mark as Important Priority Notice (triggers student notifications)
                </label>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Deadline Date (optional)</label>
                <input
                  type="date"
                  className="input"
                  value={form.deadline_date}
                  onChange={(e) => setForm({ ...form, deadline_date: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Event Date (optional)</label>
                <input
                  type="date"
                  className="input"
                  value={form.event_date}
                  onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                />
              </div>
            </div>

            <div className="form-group">
              <label>Description / Full Details</label>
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
                {editingId ? 'Save Changes' : 'Submit for Approval'}
              </button>
              <button className="btn btn-outline" type="button" onClick={() => setShowForm(false)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="notice-list">
        {myNotices.length === 0 ? (
          <div className="card" style={{ color: '#64748b' }}>
            You have not submitted any announcements yet.
          </div>
        ) : (
          myNotices.map((n) => (
            <div key={n.id} style={{ position: 'relative' }}>
              <NoticeCard notice={n} onClick={onSelectNotice} showStatus />
              {['pending', 'rejected'].includes(n.status) && (
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem', justifyContent: 'flex-end' }}>
                  <button className="btn btn-outline btn-sm" onClick={(e) => openEdit(n, e)}>
                    <Edit3 size={14} /> Edit &amp; Resubmit
                  </button>
                  <button className="btn btn-outline btn-sm" onClick={(e) => handleWithdraw(n.id, e)}>
                    <Trash2 size={14} /> Withdraw
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
