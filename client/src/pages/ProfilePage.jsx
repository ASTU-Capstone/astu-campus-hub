import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../api';
import DepartmentSelect from '../components/DepartmentSelect';

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [departmentId, setDepartmentId] = useState(user?.department_id || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [departments, setDepartments] = useState([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    apiRequest('/departments')
      .then((d) => setDepartments(d.departments || []))
      .catch(() => {});
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      const payload = {
        full_name: fullName,
        department_id: departmentId ? Number(departmentId) : null,
      };
      if (newPassword) {
        payload.current_password = currentPassword;
        payload.new_password = newPassword;
      }
      const data = await apiRequest('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setUser(data.user);
      setCurrentPassword('');
      setNewPassword('');
      setMsg('Profile updated successfully.');
    } catch (error) {
      setErr(error.message);
    }
  };

  return (
    <div className="profile-page">
      <div className="page-header">
        <div>
          <h2>My Profile</h2>
          <p>
            {user?.role === 'student'
              ? 'Update your personal details, department, and account password.'
              : `${user?.university_id} • ${user?.email} • Role: ${user?.role?.toUpperCase()}`}
          </p>
        </div>
      </div>

      <div className="card">
        {msg && <div className="alert-success">{msg}</div>}
        {err && <div className="alert-error">{err}</div>}

        <form onSubmit={handleSave}>
          <div className="form-group">
            <label>Full Name</label>
            <input
              className="input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label>Department</label>
            <DepartmentSelect
              departments={departments}
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              placeholder="None"
            />
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '1rem 0' }} />

          <div className="form-group">
            <label>Current Password (only if changing password)</label>
            <input
              type="password"
              className="input"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label>New Password (min 8 chars)</label>
            <input
              type="password"
              className="input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={8}
            />
          </div>

          <button className="btn btn-primary" type="submit">
            Save Profile Changes
          </button>
        </form>
      </div>
    </div>
  );
}
