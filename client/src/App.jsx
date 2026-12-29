import { useLanguage } from './Language';
import React, { useEffect, useState } from 'react';
import { useAuth } from './context/AuthContext';
import { apiRequest } from './api';
import CampusAssistant from './assistant/CampusAssistant';
import Navbar from './components/Navbar';
import NoticeModal from './components/NoticeModal';
import AuthModal from './components/AuthModal';
import FeedPage from './pages/FeedPage';
import LandingPage from './pages/LandingPage';
import PublisherDashboard from './pages/PublisherDashboard';
import AdminDashboard from './pages/AdminDashboard';
import ProfilePage from './pages/ProfilePage';
import StudentDashboard from './pages/StudentDashboard';
import astuLogo from './assets/ASTU-logo-stacked.png';

export default function App() {
  const { t } = useLanguage();
  const { user, loading } = useAuth();
  const [activePage, setActivePage] = useState('home');
  const [initialFeedFilters, setInitialFeedFilters] = useState({
    q: '',
    categoryId: '',
    departmentId: '',
  });
  const [selectedNotice, setSelectedNotice] = useState(null);
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    if (loading) return;
    setSelectedNotice(null);
    if (!user) {
      setActivePage('home');
      return;
    }
    const dashboardPage = user.role === 'publisher'
      ? 'publisher'
      : user.role === 'admin'
        ? 'admin'
        : 'student';
    setActivePage(dashboardPage);
  }, [loading, user?.id, user?.role]);

  const handleSelectNoticeId = async (id) => {
    try {
      const data = await apiRequest(`/announcements/${id}`);
      setSelectedNotice(data.announcement);
    } catch {
      // ignore if inaccessible
    }
  };

  const handleNavigateFeed = (options = {}) => {
    setInitialFeedFilters({
      q: options.q || '',
      categoryId: options.categoryId || '',
      departmentId: options.departmentId || '',
    });
    setActivePage('feed');
  };

  const handleNavigateSection = (sectionId) => {
    const waitForHomeRender = activePage !== 'home';
    setActivePage('home');
    window.setTimeout(() => {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, waitForHomeRender ? 80 : 0);
  };

  const handleNavigateDashboard = () => {
    setActivePage(user?.role === 'publisher' ? 'publisher' : user?.role === 'admin' ? 'admin' : 'student');
  };

  const isWorkspacePage = ['student', 'publisher', 'admin', 'profile', 'feed'].includes(activePage);
  const workspaceMode = Boolean(user) && isWorkspacePage;

  if (loading) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', minHeight: '100vh', color: '#475569' }}>
        {t("Loading ASTU Notice Portal...")}
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Navbar
        activePage={activePage}
        setActivePage={setActivePage}
        onOpenAuth={() => setAuthOpen(true)}
        onSelectNoticeId={handleSelectNoticeId}
        onNavigateSection={handleNavigateSection}
        workspaceMode={workspaceMode}
      />

      <main className={workspaceMode ? 'workspace-main' : activePage === 'home' ? 'home-main' : 'container'}>
        {activePage === 'home' && (
          <LandingPage
            user={user}
            onNavigateFeed={handleNavigateFeed}
            onNavigateDashboard={handleNavigateDashboard}
            onSelectNotice={setSelectedNotice}
          />
        )}
        {activePage === 'feed' && (
          <FeedPage
            onCalendar={() => handleNavigateSection('events')}
            initialSearch={initialFeedFilters.q}
            initialCategoryId={initialFeedFilters.categoryId}
            initialDepartmentId={initialFeedFilters.departmentId}
            onSelectNotice={setSelectedNotice}
          />
        )}
        {activePage === 'student' && user?.role === 'student' && (
          <StudentDashboard
            onNavigateFeed={handleNavigateFeed}
            onNavigateProfile={() => setActivePage('profile')}
            onSelectNotice={setSelectedNotice}
          />
        )}
        {activePage === 'publisher' && user?.role === 'publisher' && (
          <PublisherDashboard onSelectNotice={setSelectedNotice} />
        )}
        {activePage === 'admin' && user && user.role === 'admin' && (
          <AdminDashboard onSelectNotice={setSelectedNotice} />
        )}
        {activePage === 'profile' && user && <ProfilePage />}
      </main>

      {!workspaceMode && <footer className="site-footer">
        <div className="footer-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div className="footer-logo-wrap">
              <img src={astuLogo} alt={t("ASTU Announcements & Events")} className="footer-logo-img" />
            </div>
            <div>
              <div style={{ color: '#ffffff', fontWeight: 700, fontSize: '0.95rem' }}>
                ASTU Pulse
              </div>
              <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                {t("Campus notices, department updates, and events from Adama Science and Technology University.")}
              </div>
            </div>
          </div>

          <div className="footer-links">
            <button className="footer-link" onClick={() => handleNavigateSection('notices')}>
              {t("Notices")}
            </button>
            <button className="footer-link" onClick={() => handleNavigateSection('events')}>
              {t("Events")}
            </button>
            <button className="footer-link" onClick={() => handleNavigateSection('departments')}>
              {t("Departments")}
            </button>
            <button className="footer-link" onClick={() => handleNavigateSection('about')}>
              {t("About")}
            </button>
            {user ? (
              <button className="footer-link" onClick={handleNavigateDashboard}>
                {t("My Workspace")}
              </button>
            ) : (
              <button className="footer-link" onClick={() => setAuthOpen(true)}>
                {t("Sign In / Register")}
              </button>
            )}
          </div>
        </div>
      </footer>}

      <CampusAssistant
        onSignIn={() => setAuthOpen(true)}
        key={user?.id || 'guest'}
        user={user}
        onSelectNotice={setSelectedNotice}
        onNavigateFeed={handleNavigateFeed}
      />
      <NoticeModal onSignIn={() => { setSelectedNotice(null); setAuthOpen(true); }} notice={selectedNotice} onClose={() => setSelectedNotice(null)} />
      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  );
}
