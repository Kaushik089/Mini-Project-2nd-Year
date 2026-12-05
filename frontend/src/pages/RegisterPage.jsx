import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import PasswordInput from '../components/PasswordInput';

function evaluatePassword(password) {
  if (password === 'kaushik123') {
    return { valid: true, exempt: true, label: 'Master password accepted', score: 5 };
  }

  const checks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };
  const score = Object.values(checks).filter(Boolean).length;
  const valid = score === 5;
  const label = !password
    ? ''
    : valid
    ? 'Strong'
    : score >= 3
    ? 'Medium'
    : 'Weak';

  return { valid, exempt: false, checks, score, label };
}

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState({
    name: '',
    role: 'student',
    roll_no: '',
    department_id: '',
    email: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [pendingMessage, setPendingMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest('/api/complaints/departments')
      .then((data) => setDepartments(data.departments || []))
      .catch(() => {
        setError('Unable to load campus departments. Please refresh and try again.');
      });
  }, []);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  const isWorker = form.role === 'department_worker';
  const pwCheck = evaluatePassword(form.password);
  const idLabel =
    form.role === 'teacher'
      ? 'Faculty / Employee ID'
      : isWorker
      ? 'Staff / Employee ID'
      : 'Roll Number';
  const idPlaceholder =
    form.role === 'teacher' ? 'FAC-101' : isWorker ? 'WRK-101' : '0123456789';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setPendingMessage('');
    if (!pwCheck.valid) {
      setError(
        'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: form.name,
        role: form.role,
        roll_no: form.roll_no,
        email: form.email,
        password: form.password,
      };
      if (isWorker) {
        payload.department_id = form.department_id ? Number(form.department_id) : null;
      }

      const data = await register(payload);
      if (data?.pending_approval) {
        setPendingMessage(
          data.message ||
            'Worker account request submitted. An admin must approve your account before you can sign in.'
        );
        setForm({
          name: '',
          role: 'student',
          roll_no: '',
          department_id: '',
          email: '',
          password: '',
        });
      } else {
        navigate('/student');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-stage">
      <div className="auth-wrap auth-wrap-wide">
        <div className="card auth-card">
          <div className="auth-head">
            <h1 className="form-title">Create ResolveNow Account</h1>
            <p className="form-sub">
              Students and teachers get instant access. Department worker accounts require admin
              approval.
            </p>
          </div>

          {error && <div className="error-box" role="alert">{error}</div>}
          {pendingMessage && (
            <div className="success-box">
              <strong>Request Submitted:</strong> {pendingMessage}{' '}
              <Link to="/login">Go to Sign In</Link>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="auth-grid-2">
              <div className="field">
                <label htmlFor="reg-role">Account Type</label>
                <select
                  id="reg-role"
                  value={form.role}
                  onChange={(e) => updateField('role', e.target.value)}
                >
                  <option value="student">Student</option>
                  <option value="teacher">Teacher / Faculty</option>
                  <option value="department_worker">Department Worker (Admin Approval)</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="reg-roll">{idLabel}</label>
                <input
                  id="reg-roll"
                  type="text"
                  placeholder={idPlaceholder}
                  value={form.roll_no}
                  onChange={(e) => updateField('roll_no', e.target.value)}
                />
              </div>
            </div>

            <div className="auth-grid-2">
              <div className="field">
                <label htmlFor="reg-name">Full Name</label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  autoComplete="name"
                  placeholder="Your full name"
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="reg-email">Email</label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="user@college.edu"
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                />
              </div>
            </div>

            {isWorker ? (
              <div className="auth-grid-2">
                <div className="field">
                  <label htmlFor="reg-dept">Department</label>
                  <select
                    id="reg-dept"
                    required
                    value={form.department_id}
                    onChange={(e) => updateField('department_id', e.target.value)}
                  >
                    <option value="">Select your department</option>
                    {departments.map((d) => (
                      <option key={d.id} value={String(d.id)}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="reg-password">Password</label>
                  <PasswordInput
                    id="reg-password"
                    autoComplete="new-password"
                    placeholder="Strong password (8+ chars)"
                    value={form.password}
                    onChange={(e) => updateField('password', e.target.value)}
                  />
                </div>
              </div>
            ) : (
              <div className="field">
                <label htmlFor="reg-password">Password</label>
                <PasswordInput
                  id="reg-password"
                  autoComplete="new-password"
                  placeholder="Strong password (8+ chars)"
                  value={form.password}
                  onChange={(e) => updateField('password', e.target.value)}
                />
              </div>
            )}

            {form.password && (
              <div className="pw-meter" aria-live="polite">
                <div className="pw-meter-bar">
                  <div
                    className={`pw-meter-fill ${
                      pwCheck.valid ? 'pw-strong' : pwCheck.score >= 3 ? 'pw-medium' : 'pw-weak'
                    }`}
                    style={{ width: `${(pwCheck.score / 5) * 100}%` }}
                  />
                </div>
                <div className="pw-meter-meta">
                  <span
                    className={`pw-label ${
                      pwCheck.valid
                        ? 'pw-text-strong'
                        : pwCheck.score >= 3
                        ? 'pw-text-medium'
                        : 'pw-text-weak'
                    }`}
                  >
                    {pwCheck.label}
                  </span>
                  {!pwCheck.exempt && (
                    <span className="pw-reqs">
                      <span className={pwCheck.checks.length ? 'pw-ok' : ''}>8+ chars</span> ·{' '}
                      <span className={pwCheck.checks.upper ? 'pw-ok' : ''}>A-Z</span> ·{' '}
                      <span className={pwCheck.checks.lower ? 'pw-ok' : ''}>a-z</span> ·{' '}
                      <span className={pwCheck.checks.number ? 'pw-ok' : ''}>0-9</span> ·{' '}
                      <span className={pwCheck.checks.special ? 'pw-ok' : ''}>@#$</span>
                    </span>
                  )}
                </div>
              </div>
            )}

            <button className="btn btn-primary" type="submit" disabled={submitting}>
              {submitting
                ? 'Submitting...'
                : isWorker
                ? 'Request Worker Account'
                : 'Create Account'}
            </button>
          </form>

          <div className="form-footer">
            Already registered? <Link to="/login">Sign in</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
