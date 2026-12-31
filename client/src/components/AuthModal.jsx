
import { useLanguage } from '../Language';
import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../api';
import DepartmentSelect from './DepartmentSelect';

const STUDENT_ID_PATTERN = /^UGR\/\d{5}\/(?:1[5-9]|[2-9]\d)$/;

export default function AuthModal({ isOpen, onClose }) {
  const { t } = useLanguage();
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
        await login(identifier.trim(), password);
      } else {
        const normalizedStudentId = universityId.trim().toUpperCase();

        if (!STUDENT_ID_PATTERN.test(normalizedStudentId)) {
          setError(
            'Invalid student ID. Use the format UGR/12345/15. Admission year must be 2015 or later.'
          );
          setSubmitting(false);
          return;
        }

        await register({
          university_id: normalizedStudentId,
          full_name: fullName.trim(),
          email: email.trim(),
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

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        style={{ maxWidth: 460 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 style={{ margin: 0, fontSize: '1.25rem' }}>
            {mode === 'login'
              ? t('Sign In to ASTU Notice Portal')
              : t('Student Registration')}
          </h2>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <div className="tabs" style={{ marginBottom: '1rem' }}>
          <button
            type="button"
            className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            {t('Sign In')}
          </button>

          <button
            type="button"
            className={`tab-btn ${mode === 'register' ? 'active' : ''}`}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            {t('Student Register')}
          </button>
        </div>

        {error && <div className="alert-error">{t(error)}</div>}

        <form onSubmit={handleSubmit}>
          {mode === 'login' ? (
            <>
              <div className="form-group">
                <label>{t('University Email or ID')}</label>
                <input
                  className="input"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={t('University Email or ID')}
                  required
                />
              </div>

              <div className="form-group">
                <label>{t('Password')}</label>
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
                  <label>{t('University ID')}</label>
                  <input
                    className="input"
                    value={universityId}
                    onChange={(e) => setUniversityId(e.target.value)}
                    placeholder="UGR/12345/15"
                    pattern="\s*[Uu][Gg][Rr]/[0-9]{5}/(1[5-9]|[2-9][0-9])\s*"
                    title="Student ID must use UGR/12345/15 format. Admission year must be 2015 or later."
                    required
                  />
                </div>

                <div className="form-group">
                  <label>{t('Full Name')}</label>
                  <input
                    className="input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={t('Full Name')}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label>{t('University Email')}</label>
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
                  <label>{t('Department')}</label>
                  <DepartmentSelect
                    departments={departments}
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    placeholder={t('Select Department')}
                  />
                </div>

                <div className="form-group">
                  <label>{t('Password (min 8 chars)')}</label>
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

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={submitting}
          >
            {submitting
              ? t('Please wait...')
              : mode === 'login'
                ? t('Sign In')
                : t('Create Student Account')}
          </button>
        </form>
      </div>
    </div>
  );
}
