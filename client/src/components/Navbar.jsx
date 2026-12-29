import { languages, useLanguage } from '../Language';
import React, { useState } from 'react';
import {
  Bell,
  ChevronDown,
  Globe,
  Building2,
  CalendarDays,
  FilePlus2,
  Info,
  LayoutDashboard,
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
  workspaceMode = false,
}) {
  const { t, language, setLanguage } = useLanguage();
  const { user, logout, notifications, loadNotifications, unreadCount, markNotificationRead, markAllRead } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  function notificationText(text) {
    if (language === 'en' || !text) return text;
    if (text.startsWith('Event reminder')) return t('Event reminder') + text.slice(14);
    if (text.startsWith('Published by ') && !text.endsWith('soon.')) {
      const [office, deadline] = text.slice(13).split(' • Deadline: ');
      return [t('Published By:'), t(office), deadline && '•', deadline && t('Deadline:'), deadline]
        .filter(Boolean).join(' ');
    }
    const separator = text.indexOf(': ');
    if (separator < 0) return t(text);
    return t(text.slice(0, separator)) + ': ' + t(text.slice(separator + 2));
  }

  const navigate = (page) => {
    setActivePage(page);
    setMobileOpen(false);
  };

  const navigateToSection = (sectionId) => {
    onNavigateSection(sectionId);
    setMobileOpen(false);
  };

  const workspaceTitle = user?.role === 'publisher'
    ? t("Publisher Workspace")
    : user?.role === 'admin'
      ? t("Administrator Workspace")
      : t("Student Dashboard");
  const dashboardPage = user?.role === 'publisher'
    ? 'publisher'
    : user?.role === 'admin'
      ? 'admin'
      : 'student';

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
    <header className={`navbar ${workspaceMode ? 'navbar-workspace navbar-home' : 'navbar-home'}`}>
      <div className="navbar-inner">
        <button
          type="button"
          className="brand brand-button"
          onClick={() => {
            navigate(workspaceMode && user ? dashboardPage : 'home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          aria-label={t("ASTU Pulse home")}
        >
          <div className="brand-seal">
            <img src={astuLogo} alt="" className="brand-logo-img" />
          </div>
          <div className="brand-text">
            <h1>ASTU <b>Pulse</b></h1>
            <span>{workspaceMode ? workspaceTitle : t('Digital Campus Notice & Event Aggregator')}</span>
          </div>
        </button>

        {workspaceMode ? (
          <nav className="workspace-nav" aria-label={t("Workspace navigation")}>
            <button
              className={`nav-btn ${activePage === dashboardPage ? 'active' : ''}`}
              aria-label={t("Dashboard")}
              onClick={() => navigate(dashboardPage)}
            >
              <LayoutDashboard size={16} />
              <span className="workspace-browse-label">{t("Dashboard")}</span>
            </button>
            <button
              className={activePage === 'feed' ? 'nav-btn active' : 'nav-btn'}
              onClick={() => navigate('feed')}
              aria-label={t("Browse notices")}
            >
              <Newspaper size={16} />
              <span className="workspace-browse-label">{t("Browse notices")}</span>
            </button>
          </nav>
        ) : (
          <nav
            className={`nav-links ${mobileOpen ? 'mobile-open' : ''}`}
            id="primary-navigation"
            aria-label={t("Primary navigation")}
          >
            <button className="nav-btn" onClick={() => navigateToSection('notices')}>
              <Newspaper size={16} /> {t("Notices")}
            </button>
            <button className="nav-btn" onClick={() => navigateToSection('events')}>
              <CalendarDays size={16} /> {t("Events")}
            </button>
            <button className="nav-btn" onClick={() => navigateToSection('departments')}>
              <Building2 size={16} /> {t("Departments")}
            </button>
            <button className="nav-btn" onClick={() => navigateToSection('about')}>
              <Info size={16} /> {t("About")}
            </button>
            {user?.role === 'publisher' && (
              <button
                className={`nav-btn ${activePage === 'publisher' ? 'active' : ''}`}
                onClick={() => navigate('publisher')}
              >
                <FilePlus2 size={16} /> {t("Publisher Workspace")}
              </button>
            )}
            {user?.role === 'admin' && (
              <button
                className={`nav-btn ${activePage === 'admin' ? 'active' : ''}`}
                onClick={() => navigate('admin')}
              >
                <ShieldCheck size={16} /> {t("Admin Workspace")}
              </button>
            )}
          </nav>
        )}

        <div className="nav-actions">
          {user ? (
            <>
              <div className="notif-wrapper">
                <button
                  className="nav-btn"
                  aria-label={t("Notifications")}
                  onClick={() => {
                    if (!notifOpen) loadNotifications();
                    setNotifOpen((o) => !o);
                  }}
                >
                  <Bell size={18} />
                  {unreadCount > 0 && <span className="notif-badge">{unreadCount}</span>}
                </button>
                {notifOpen && (
                  <div className="notif-dropdown">
                    <div className="notif-header">
                      <span>{t("Notifications (")}{unreadCount} {t("unread)")}</span>
                      {unreadCount > 0 && (
                        <button className="btn btn-outline btn-sm" onClick={markAllRead}>
                          {t("Mark all read")}
                        </button>
                      )}
                    </div>
                    <div className="notif-list">
                      {notifications.length === 0 ? (
                        <div style={{ padding: '1rem', color: '#64748b', fontSize: '0.85rem' }}>
                          {t("No notifications yet.")}
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`notif-item ${!n.is_read ? 'unread' : ''}`}
                            onClick={() => handleNotifClick(n)}
                          >
                            <div className="notif-item-title">{notificationText(n.title)}</div>
                            <div className="notif-item-msg">{n.type === 'feedback_reply' ? n.message : notificationText(n.message)}</div>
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
                aria-label={t("My profile")}
              >
                <User size={16} />
                <span className="profile-name">{user.full_name.split(' ')[0]}</span>
                <span className="role-pill">{t(user.role)}</span>
              </button>

              <button
                className="nav-btn"
                aria-label={t("Sign out")}
                onClick={async () => {
                  try {
                    await logout();
                    navigate('home');
                  } catch {
                    window.alert(t('Could not sign out. Check your connection and try again.'));
                  }
                }}
              >
                <LogOut size={16} />
              </button>
            </>
          ) : (
            <button className="btn btn-gold btn-sm" aria-label={t("Sign In / Register")} onClick={onOpenAuth}>
              <LogIn size={15} /> <span>{t("Sign In / Register")}</span>
            </button>
          )}

          {!workspaceMode && (
            <button
              className="mobile-menu-btn"
              aria-label={mobileOpen ? t("Close navigation menu") : t("Open navigation menu")}
              aria-expanded={mobileOpen}
              aria-controls="primary-navigation"
              onClick={() => setMobileOpen((o) => !o)}
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          )}
          <label className="language-picker">
            <Globe size={17} aria-hidden="true" />
            <span>{languages[language]}</span>
            <ChevronDown size={14} aria-hidden="true" />
            <select
              aria-label={t("Language")}
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
            >
              {Object.entries(languages).map(([code, name]) => (
                <option key={code} value={code} lang={code}>{name}</option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </header>
  );
}
