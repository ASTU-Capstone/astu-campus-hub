import React, { useState } from 'react';
import {
  Bell,
  Building2,
  CalendarDays,
  FilePlus2,
  Info,
  LogIn,
  LogOut,
  Menu,
  Newspaper,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import astuLogo from '../assets/ASTU-logo-stacked.png';

export default function Navbar({
  activePage,
  setActivePage,
  onOpenAuth,
  onSelectNoticeId,
  onNavigateSection,
}) {
  const { user, logout, notifications, unreadCount, markNotificationRead, markAllRead } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const navigate = (page) => {
    setActivePage(page);
    setMobileOpen(false);
  };

  const navigateToSection = (sectionId) => {
    onNavigateSection(sectionId);
    setMobileOpen(false);
  };

  const handleNotifClick = async (n) => {
    if (!n.is_read) {
      await markNotificationRead(n.id);
    }
    setNotifOpen(false);
    if (onSelectNoticeId) {
      onSelectNoticeId(n.announcement_id);
    }
  };

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <button
          type="button"
          className="brand brand-button"
          onClick={() => {
            navigate('home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          aria-label="ASTU Pulse home"
        >
          <div className="brand-seal">
            <img src={astuLogo} alt="" className="brand-logo-img" />
          </div>
          <div className="brand-text">
            <h1>ASTU Pulse</h1>
            <span>Digital Campus Notice &amp; Event Aggregator</span>
          </div>
        </button>

        <nav
          className={`nav-links ${mobileOpen ? 'mobile-open' : ''}`}
          id="primary-navigation"
          aria-label="Primary navigation"
        >
          <button
            className="nav-btn"
            onClick={() => navigateToSection('notices')}
          >
            <Newspaper size={16} /> Notices
          </button>
          <button
            className="nav-btn"
            onClick={() => navigateToSection('events')}
          >
            <CalendarDays size={16} /> Events
          </button>
          <button
            className="nav-btn"
            onClick={() => navigateToSection('departments')}
          >
            <Building2 size={16} /> Departments
          </button>
          <button
            className="nav-btn"
            onClick={() => navigateToSection('about')}
          >
            <Info size={16} /> About
          </button>

          {user?.role === 'publisher' && (
            <button
              className={`nav-btn ${activePage === 'publisher' ? 'active' : ''}`}
              onClick={() => navigate('publisher')}
            >
              <FilePlus2 size={16} /> Publisher Workspace
            </button>
          )}

          {user && user.role === 'admin' && (
            <button
              className={`nav-btn ${activePage === 'admin' ? 'active' : ''}`}
              onClick={() => navigate('admin')}
            >
              <ShieldCheck size={16} /> Admin Workspace
            </button>
          )}
        </nav>

        <div className="nav-actions">
          {user ? (
            <>
              <div className="notif-wrapper">
                <button
                  className="nav-btn"
                  aria-label="Notifications"
                  onClick={() => setNotifOpen((o) => !o)}
                >
                  <Bell size={18} />
                  {unreadCount > 0 && <span className="notif-badge">{unreadCount}</span>}
                </button>
                {notifOpen && (
                  <div className="notif-dropdown">
                    <div className="notif-header">
                      <span>Notifications ({unreadCount} unread)</span>
                      {unreadCount > 0 && (
                        <button className="btn btn-outline btn-sm" onClick={markAllRead}>
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="notif-list">
                      {notifications.length === 0 ? (
                        <div style={{ padding: '1rem', color: '#64748b', fontSize: '0.85rem' }}>
                          No notifications yet.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`notif-item ${!n.is_read ? 'unread' : ''}`}
                            onClick={() => handleNotifClick(n)}
                          >
                            <div className="notif-item-title">{n.title}</div>
                            <div className="notif-item-msg">{n.message}</div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                className={`nav-btn ${activePage === 'profile' ? 'active' : ''}`}
                onClick={() => navigate('profile')}
              >
                <User size={16} />
                <span>{user.full_name.split(' ')[0]}</span>
                <span className="role-pill">{user.role}</span>
              </button>

              <button
                className="nav-btn"
                onClick={() => {
                  logout();
                  navigate('home');
                }}
              >
                <LogOut size={16} />
              </button>
            </>
          ) : (
            <button className="btn btn-gold btn-sm" onClick={onOpenAuth}>
              <LogIn size={15} /> Sign In / Register
            </button>
          )}

          <button
            className="mobile-menu-btn"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            aria-controls="primary-navigation"
            onClick={() => setMobileOpen((o) => !o)}
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>
    </header>
  );
}
