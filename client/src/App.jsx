import React, { useState } from 'react';
import { useAuth } from './context/AuthContext';
import { apiRequest } from './api';
import Navbar from './components/Navbar';
import NoticeModal from './components/NoticeModal';
import AuthModal from './components/AuthModal';
import FeedPage from './pages/FeedPage';
import LandingPage from './pages/LandingPage';
import PublisherDashboard from './pages/PublisherDashboard';
import AdminDashboard from './pages/AdminDashboard';
import ProfilePage from './pages/ProfilePage';
import astuLogo from './assets/ASTU-logo-stacked.png';

export default function App() {
  const { user, loading } = useAuth();
  const [activePage, setActivePage] = useState('home');
  const [initialCategoryId, setInitialCategoryId] = useState('');
  const [selectedNotice, setSelectedNotice] = useState(null);
  const [authOpen, setAuthOpen] = useState(false);

  const handleSelectNoticeId = async (id) => {
    try {
      const data = await apiRequest(`/announcements/${id}`);
      setSelectedNotice(data.announcement);
    } catch {
      // ignore if inaccessible
    }
  };

  const handleNavigateFeed = (options = {}) => {
    setInitialCategoryId(options.categoryId || '');
    setActivePage('feed');
  };

  const handleNavigateDashboard = () => {
    setActivePage(user?.role === 'publisher' ? 'publisher' : user?.role === 'admin' ? 'admin' : 'profile');
  };

  if (loading) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', minHeight: '100vh', color: '#475569' }}>
        Loading ASTU Notice Portal...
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
      />

      <main className={activePage === 'home' ? 'home-main' : 'container'}>
        {activePage === 'home' && (
          <LandingPage
            user={user}
            onNavigateFeed={handleNavigateFeed}
            onOpenAuth={() => setAuthOpen(true)}
            onNavigateDashboard={handleNavigateDashboard}
          />
        )}
        {activePage === 'feed' && (
          <FeedPage initialCategoryId={initialCategoryId} onSelectNotice={setSelectedNotice} />
        )}
        {activePage === 'publisher' && user?.role === 'publisher' && (
          <PublisherDashboard onSelectNotice={setSelectedNotice} />
        )}
        {activePage === 'admin' && user && user.role === 'admin' && (
          <AdminDashboard onSelectNotice={setSelectedNotice} />
        )}
        {activePage === 'profile' && user && <ProfilePage />}
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div className="footer-logo-wrap">
              <img src={astuLogo} alt="ASTU Announcements & Events" className="footer-logo-img" />
            </div>
            <div>
              <div style={{ color: '#ffffff', fontWeight: 700, fontSize: '0.95rem' }}>
                ASTU Digital Campus Notice &amp; Event Aggregator
              </div>
              <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                Adama Science &amp; Technology University • Verified Information Portal
              </div>
            </div>
          </div>

          <div className="footer-links">
            <button className="footer-link" onClick={() => setActivePage('home')}>
              Home
            </button>
            <button className="footer-link" onClick={() => handleNavigateFeed()}>
              Official Notices
            </button>
            {user ? (
              <button className="footer-link" onClick={handleNavigateDashboard}>
                My Workspace
              </button>
            ) : (
              <button className="footer-link" onClick={() => setAuthOpen(true)}>
                Sign In / Register
              </button>
            )}
          </div>
        </div>
      </footer>

      <NoticeModal notice={selectedNotice} onClose={() => setSelectedNotice(null)} />
      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  );
}
