import ModerationActions from '../components/ModerationActions';
import DashboardBanner, { Metric } from '../components/DashboardBanner';
import { useLanguage } from '../Language';
import React, { useState, useEffect, useCallback } from 'react';
import { Archive, Plus, LayoutGrid, Send, Files, Users, Building2, CircleX, Activity } from 'lucide-react';
import { apiRequest } from '../api';
import { formatDate } from '../components/NoticeCard';
import PublisherDashboard from './PublisherDashboard';
import DepartmentSelect from '../components/DepartmentSelect';

export default function AdminDashboard({ onSelectNotice }) {
  const { t, language } = useLanguage();
  const [tab, setTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [logs, setLogs] = useState([]);
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Quick forms
  const [newDept, setNewDept] = useState({ name: '', code: '', description: '', college_id: '' });
  const [newCat, setNewCat] = useState({ name: '', color: '#2563eb' });
  const [newUser, setNewUser] = useState({
    university_id: '',
    full_name: '',
    email: '',
    password: '',
    role: 'student',
    department_id: '',
  });

  function handleModeration(updated) {
    setErr('');
    setMsg(updated.status === 'rejected' ? 'Announcement rejected.' : 'Announcement withdrawn.');
    loadAll().catch(error => setErr(error.message));
  }

  const loadAll = useCallback(async () => {
    const [actRes, usrRes, deptRes, catRes, annRes] = await Promise.all([
      apiRequest('/activity'),
      apiRequest('/users'),
      apiRequest('/departments'),
      apiRequest('/categories'),
      apiRequest('/announcements?status=all'),
    ]);
    setStats(actRes.stats);
    setLogs(actRes.logs || []);
    setUsers(usrRes.users || []);
    setDepartments(deptRes.departments || []);
    setCategories(catRes.categories || []);
    setAnnouncements(annRes.announcements || []);
  }, []);

  useEffect(() => {
    if (tab !== 'publish') {
      loadAll().catch((e) => setErr(e.message));
    }
  }, [loadAll, tab]);

  const handleRoleChange = async (userId, role) => {
    setErr('');
    setMsg('');
    try {
      await apiRequest(`/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      setMsg('User role updated.');
      await loadAll();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleToggleActive = async (user) => {
    setErr('');
    setMsg('');
    try {
      await apiRequest(`/users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !user.is_active }),
      });
      setMsg(user.is_active ? 'User deactivated.' : 'User activated.');
      await loadAll();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiRequest('/users', {
        method: 'POST',
        body: JSON.stringify({
          ...newUser,
          department_id: newUser.department_id ? Number(newUser.department_id) : null,
        }),
      });
      setNewUser({ university_id: '', full_name: '', email: '', password: '', role: 'student', department_id: '' });
      setMsg('User account created.');
      await loadAll();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleCreateDept = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiRequest('/departments', { method: 'POST', body: JSON.stringify(newDept) });
      setNewDept({ name: '', code: '', description: '', college_id: '' });
      setMsg('Department added.');
      await loadAll();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleCreateCat = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiRequest('/categories', { method: 'POST', body: JSON.stringify(newCat) });
      setNewCat({ name: '', color: '#2563eb' });
      setMsg('Category added.');
      await loadAll();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleArchive = async (id) => {
    setErr('');
    setMsg('');
    try {
      await apiRequest(`/announcements/${id}/archive`, { method: 'POST' });
      setMsg('Announcement archived.');
      await loadAll();
    } catch (e) {
      setErr(e.message);
    }
  };

  return (
    <div className="dashboard-page admin-dashboard">
      <DashboardBanner
        label={t("PORTAL ADMINISTRATION")}
        title={t("Administrator workspace")}
        description={t("Manage campus notices, accounts, departments, and portal activity.")}
      >
        <button className="btn btn-gold" onClick={() => setTab('publish')}>
          <Send size={16} /> {t("Publish Notices")}
        </button>
      </DashboardBanner>

      {msg && <div className="alert-success">{t(msg)}</div>}
      {err && <div className="alert-error">{t(err)}</div>}

      <div className="tabs">
        {[
          ['overview', t("Overview & Logs"), LayoutGrid],
          ['publish', t("Publish Notices"), Send],
          ['announcements', t("All Announcements"), Files],
          ['users', t("Users & Roles"), Users],
          ['taxonomy', t("Departments & Categories"), Building2],
        ].map(([key, label, Icon]) => (
          <button
            key={key}
            className={`tab-btn ${tab === key ? 'active' : ''}`}
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      {tab === 'publish' && <PublisherDashboard adminMode onSelectNotice={onSelectNotice} />}

      {tab === 'overview' && stats && (
        <>
          <div className="dashboard-metrics admin-metrics">
            <Metric icon={Files} count={stats.announcements.published} label={t("Published Notices")} onClick={() => setTab('announcements')} />
            <Metric icon={CircleX} count={stats.announcements.rejected} label={t("Rejected")} />
            <Metric icon={Users} count={stats.activeUsers} label={t("Active Users")} onClick={() => setTab('users')} />
            <Metric icon={Building2} count={stats.departments} label={t("Departments")} onClick={() => setTab('taxonomy')} />
          </div>

          <div className="card activity-panel">
            <h3><Activity size={20} /> {t("Recent Activity & Audit Logs")}</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{t("Time")}</th>
                    <th>{t("Actor")}</th>
                    <th>{t("Action")}</th>
                    <th>{t("Details")}</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td>{new Date(l.created_at).toLocaleString(language)}</td>
                      <td>{l.actor_name ? `${l.actor_name} (${t(l.actor_role)})` : t("System")}</td>
                      <td><code>{l.action}</code></td>
                      <td>{l.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === 'announcements' && (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("Title")}</th>
                  <th>{t("Source")}</th>
                  <th>{t("Status")}</th>
                  <th>{t("Date")}</th>
                  <th>{t("Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {announcements.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <button
                        className="btn btn-outline btn-sm"
                        style={{ border: 'none', padding: 0, textAlign: 'left', color: '#1e3a8a' }}
                        onClick={() => onSelectNotice(a)}
                      >
                        {t(a.title)}
                      </button>
                    </td>
                    <td>{t(a.source_office)}</td>
                    <td><span className={`badge badge-${a.status}`}>{t(a.status)}</span></td>
                    <td>{formatDate(language, a.publication_date || a.created_at)}</td>
                    <td>
                      <div className="moderation-buttons">
                        <ModerationActions notice={a} onComplete={handleModeration} />
                        {a.status !== 'archived' && (
                          <button className="btn btn-outline btn-sm" onClick={() => handleArchive(a.id)}>
                            <Archive size={14} /> {t("Archive")}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div style={{ display: 'grid', gap: '1.25rem' }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>{t("Create User Account")}</h3>
            <form onSubmit={handleCreateUser} className="form-row">
              <input
                className="input"
                placeholder={t("University ID (e.g. STF/2001/16)")}
                value={newUser.university_id}
                onChange={(e) => setNewUser({ ...newUser, university_id: e.target.value })}
                required
              />
              <input
                className="input"
                placeholder={t("Full Name")}
                value={newUser.full_name}
                onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })}
                required
              />
              <input
                type="email"
                className="input"
                placeholder={t("Email")}
                value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                required
              />
              <input
                type="password"
                className="input"
                placeholder={t("Initial Password")}
                value={newUser.password}
                onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                required
              />
              <select
                className="select"
                value={newUser.role}
                onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
              >
                <option value="student">{t("Student")}</option>
                <option value="publisher">{t("Publisher")}</option>
                <option value="admin">{t("Admin")}</option>
              </select>
              <DepartmentSelect
                departments={departments}
                value={newUser.department_id}
                onChange={(e) => setNewUser({ ...newUser, department_id: e.target.value })}
                placeholder={t("No Department")}
              />
              <button className="btn btn-primary" type="submit">
                <Plus size={15} /> {t("Create User")}
              </button>
            </form>
          </div>

          <div className="card table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("ID")}</th>
                  <th>{t("Name")}</th>
                  <th>{t("Email")}</th>
                  <th>{t("Role")}</th>
                  <th>{t("Status")}</th>
                  <th>{t("Action")}</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.university_id}</td>
                    <td>{u.full_name}</td>
                    <td>{u.email}</td>
                    <td>
                      <select
                        className="select"
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                      >
                        <option value="student">{t("student")}</option>
                        <option value="publisher">{t("publisher")}</option>
                        <option value="admin">{t("admin")}</option>
                      </select>
                    </td>
                    <td>{u.is_active ? t("Active") : t("Inactive")}</td>
                    <td>
                      <button className="btn btn-outline btn-sm" onClick={() => handleToggleActive(u)}>
                        {u.is_active ? t("Deactivate") : t("Activate")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'taxonomy' && (
        <div className="form-row">
          <div className="card">
            <h3 style={{ marginTop: 0 }}>{t("Departments")}</h3>
            <form onSubmit={handleCreateDept} style={{ display: 'grid', gap: '0.5rem', marginBottom: '1rem' }}>
              <input
                className="input"
                placeholder={t("Department Name")}
                value={newDept.name}
                onChange={(e) => setNewDept({ ...newDept, name: e.target.value })}
                required
              />
              <input
                className="input"
                placeholder={t("Code (e.g. ECE)")}
                value={newDept.code}
                onChange={(e) => setNewDept({ ...newDept, code: e.target.value })}
                required
              />
              <select
                className="select"
                value={newDept.college_id}
                onChange={(e) => setNewDept({ ...newDept, college_id: e.target.value })}
              >
                <option value="">{t("University office / no college")}</option>
                {[...new Map(departments.filter((d) => d.college_id).map((d) => [d.college_id, { id: d.college_id, name: d.college_name }])).values()].map((college) => (
                  <option key={college.id} value={college.id}>{t(college.name)}</option>
                ))}
              </select>
              <button className="btn btn-primary btn-sm" type="submit">
                <Plus size={14} /> {t("Add Department")}
              </button>
            </form>
            <ul style={{ paddingLeft: '1.1rem', margin: 0 }}>
              {departments.map((d) => (
                <li key={d.id} style={{ marginBottom: '0.35rem' }}>
                  {d.college_name && <span>{t(d.college_name)} / </span>}
                  <strong>{d.code}</strong> — {t(d.name)}
                  {d.parent_department_name && <span> {t("(program under")} {t(d.parent_department_name)})</span>}
                </li>
              ))}
            </ul>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>{t("Categories")}</h3>
            <form onSubmit={handleCreateCat} style={{ display: 'grid', gap: '0.5rem', marginBottom: '1rem' }}>
              <input
                className="input"
                placeholder={t("Category Name")}
                value={newCat.name}
                onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
                required
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <label style={{ fontSize: '0.85rem' }}>{t("Badge Color:")}</label>
                <input
                  type="color"
                  value={newCat.color}
                  onChange={(e) => setNewCat({ ...newCat, color: e.target.value })}
                />
              </div>
              <button className="btn btn-primary btn-sm" type="submit">
                <Plus size={14} /> {t("Add Category")}
              </button>
            </form>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {categories.map((c) => (
                <span
                  key={c.id}
                  className="badge"
                  style={{ background: `${c.color}18`, color: c.color }}
                >
                  {t(c.name)}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
