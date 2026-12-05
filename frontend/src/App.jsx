import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import StudentPortalPage from './pages/StudentPortalPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import MedicalDashboardPage from './pages/MedicalDashboardPage';
import WorkerDashboardPage from './pages/WorkerDashboardPage';
import AboutPage from './pages/AboutPage';
import NotificationBell from './components/NotificationBell';
import ThemeToggle from './components/ThemeToggle';
import LoadingSkeleton from './components/LoadingSkeleton';

function homeRouteForRole(role) {
  if (role === 'admin') return '/admin';
  if (role === 'medical_staff') return '/medical';
  if (role === 'department_worker') return '/worker';
  return '/student';
}

function formatRole(role) {
  const map = {
    admin: 'Admin',
    medical_staff: 'Medical Staff',
    department_worker: 'Department Worker',
    teacher: 'Faculty',
    student: 'Student',
  };
  return map[role] || role;
}

function getInitials(name) {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function NavIcon({ name }) {
  const props = {
    width: 16,
    height: 16,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className: 'nav-icon',
    'aria-hidden': true,
  };

  if (name === 'admin') {
    return (
      <svg {...props}>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    );
  }
  if (name === 'medical') {
    return (
      <svg {...props}>
        <path d="M12 6v12M6 12h12" />
        <rect x="3" y="3" width="18" height="18" rx="4" />
      </svg>
    );
  }
  if (name === 'worker') {
    return (
      <svg {...props}>
        <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
        <rect x="9" y="3" width="6" height="4" rx="1" />
        <path d="M9 12h6M9 16h4" />
      </svg>
    );
  }
  if (name === 'student') {
    return (
      <svg {...props}>
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    );
  }
  if (name === 'about') {
    return (
      <svg {...props}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 16v-4M12 8h.01" />
      </svg>
    );
  }
  if (name === 'login') {
    return (
      <svg {...props}>
        <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
        <polyline points="10 17 15 12 10 7" />
        <line x1="15" y1="12" x2="3" y2="12" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M19 8v6M16 11h6" />
    </svg>
  );
}

function HeaderBar() {
  const { user, logout } = useAuth();

  return (
    <header className="app-header">
      <Link to="/" className="brand">
        <span className="brand-badge">RN</span>
        <span className="brand-name">ResolveNow</span>
      </Link>
      <div className="header-actions">
        <ThemeToggle />
        {user && (
          <>
            <NotificationBell />
            <div className="header-user-pill">
              <span className="role-tag">{formatRole(user.role)}</span>
              <span className="nav-user">{user.name}</span>
            </div>
            <button type="button" className="btn btn-outline btn-sm" onClick={logout}>
              Logout
            </button>
          </>
        )}
      </div>
    </header>
  );
}

function Sidebar() {
  const { user } = useAuth();
  const location = useLocation();
  const isLoginRoute = location.pathname === '/' || location.pathname === '/login';

  return (
    <aside className="sidebar" aria-label="Primary navigation">
      <div className="sidebar-section-label">Workspace</div>
      <nav className="nav-links">
        {user ? (
          <>
            {user.role === 'admin' && (
              <NavLink to="/admin">
                <NavIcon name="admin" />
                <span>Admin Console</span>
              </NavLink>
            )}
            {(user.role === 'medical_staff' || user.role === 'admin') && (
              <NavLink to="/medical">
                <NavIcon name="medical" />
                <span>Medical Desk</span>
              </NavLink>
            )}
            {(user.role === 'department_worker' || user.role === 'admin') && (
              <NavLink to="/worker">
                <NavIcon name="worker" />
                <span>Worker Queue</span>
              </NavLink>
            )}
            <NavLink to="/student">
              <NavIcon name="student" />
              <span>Submit / My Complaints</span>
            </NavLink>
            <NavLink to="/about">
              <NavIcon name="about" />
              <span>About</span>
            </NavLink>
          </>
        ) : (
          <>
            <NavLink to="/login" className={isLoginRoute ? 'active' : ''}>
              <NavIcon name="login" />
              <span>Sign In</span>
            </NavLink>
            <NavLink to="/register">
              <NavIcon name="register" />
              <span>Register</span>
            </NavLink>
            <NavLink to="/about">
              <NavIcon name="about" />
              <span>About</span>
            </NavLink>
          </>
        )}
      </nav>

      <div className="sidebar-bottom">
        {user && (
          <div className="sidebar-info-card">
            <div className="sidebar-avatar" aria-hidden="true">
              {getInitials(user.name)}
            </div>
            <div className="sidebar-user-details">
              <div className="sidebar-info-title">{user.name}</div>
              <div className="sidebar-info-meta">
                {formatRole(user.role)}
                {user.department_name ? ` · ${user.department_name}` : ''}
                {user.roll_no ? ` · ${user.roll_no}` : ''}
              </div>
            </div>
          </div>
        )}

        <div className="sidebar-status-card">
          <div className="sidebar-status-row">
            <span className="status-dot" aria-hidden="true" />
            <span>AI Routing Online</span>
          </div>
          <p className="sidebar-status-sub">
            Automated priority triage across 12 campus departments.
          </p>
        </div>
      </div>
    </aside>
  );
}

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="card">
        <LoadingSkeleton rows={2} />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function NotFoundPage() {
  const { user } = useAuth();
  const target = user ? homeRouteForRole(user.role) : '/login';

  return (
    <div className="auth-stage">
      <div className="auth-wrap">
        <div className="card auth-card">
          <h1 className="form-title">Page not found</h1>
          <p className="form-sub" style={{ marginBottom: '1.1rem' }}>
            The requested route does not exist or may have moved.
          </p>
          <Link to={target} className="btn btn-primary">
            {user ? 'Return to Dashboard' : 'Go to Sign In'}
          </Link>
        </div>
      </div>
    </div>
  );
}

function AppRoutes() {
  const { user } = useAuth();

  return (
    <div className="app-frame">
      <HeaderBar />
      <div className="app-shell">
        <Sidebar />
        <main className="main-area">
          <div className="container">
            <Routes>
              <Route
                path="/"
                element={user ? <Navigate to={homeRouteForRole(user.role)} replace /> : <LoginPage />}
              />
              <Route
                path="/login"
                element={user ? <Navigate to={homeRouteForRole(user.role)} replace /> : <LoginPage />}
              />
              <Route
                path="/register"
                element={user ? <Navigate to={homeRouteForRole(user.role)} replace /> : <RegisterPage />}
              />
              <Route path="/about" element={<AboutPage />} />
              <Route
                path="/student"
                element={
                  <ProtectedRoute>
                    <StudentPortalPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/medical"
                element={
                  <ProtectedRoute roles={['medical_staff', 'admin']}>
                    <MedicalDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/worker"
                element={
                  <ProtectedRoute roles={['department_worker', 'admin']}>
                    <WorkerDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </div>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
