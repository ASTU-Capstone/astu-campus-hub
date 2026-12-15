import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../api';
import DepartmentSelect from './DepartmentSelect';

export default function AuthModal({ isOpen, onClose }) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [universityId, setUniversityId] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [departments, setDepartments] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      apiRequest('/departments')
        .then((d) => setDepartments(d.departments || []))
        .catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(identifier, password);
      } else {
        await register({
          university_id: universityId,
          full_name: fullName,
          email,
          password,
          department_id: departmentId ? Number(departmentId) : null,
        });
      }
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (demoEmail) => {
    setMode('login');
    setIdentifier(demoEmail);
    setPassword('Password123!');
    setError('');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 style={{ margin: 0, fontSize: '1.25rem' }}>
            {mode === 'login' ? 'Sign In to ASTU Notice Portal' : 'Student Registration'}
          </h2>
          <button className="btn btn-outline btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="tabs" style={{ marginBottom: '1rem' }}>
          <button
            className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Sign In
          </button>
          <button
            className={`tab-btn ${mode === 'register' ? 'active' : ''}`}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            Student Register
          </button>
        </div>

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          {mode === 'login' ? (
            <>
              <div className="form-group">
                <label>University Email or ID</label>
                <input
                  className="input"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. student@astu.edu.et or UGR/30645/15"
                  required
                />
              </div>
              <div className="form-group">
                <label>Password</label>
                <input
                  type="password"
                  className="input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            </>
          ) : (
            <>
              <div className="form-row">
                <div className="form-group">
                  <label>University ID</label>
                  <input
                    className="input"
                    value={universityId}
                    onChange={(e) => setUniversityId(e.target.value)}
                    placeholder="UGR/12345/16"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Full Name</label>
                  <input
                    className="input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full Name"
                    required
                  />
                </div>
              </div>
              <div className="form-group">
                <label>University Email</label>
                <input
                  type="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@astu.edu.et"
                  required
                />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Department</label>
                  <DepartmentSelect
                    departments={departments}
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    placeholder="Select Department"
                  />
                </div>
                <div className="form-group">
                  <label>Password (min 8 chars)</label>
                  <input
                    type="password"
                    className="input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={8}
                    required
                  />
                </div>
              </div>
            </>
          )}

          <button className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Student Account'}
          </button>
        </form>

        <div className="demo-accounts">
          <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>
            Quick-fill Demo Accounts (Password: Password123!):
          </div>
          <div className="demo-grid">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => quickFill('student@astu.edu.et')}>
              Student
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => quickFill('publisher@astu.edu.et')}>
              Publisher
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => quickFill('admin@astu.edu.et')}>
              Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
