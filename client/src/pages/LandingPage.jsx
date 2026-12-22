import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BellRing,
  Building2,
  ClipboardCheck,
  FilePlus2,
  GraduationCap,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { apiRequest } from '../api';
import astuLogo from '../assets/ASTU-logo-stacked.png';
import astuGateImg from '../assets/astu1.jpg';
import campusWalkwayImg from '../assets/Ethiopia-Student-G.webp';
import studentCollabImg from '../assets/Ethiopia-university-admissions-.webp';

export default function LandingPage({
  user,
  onNavigateFeed,
  onOpenAuth,
  onNavigateDashboard,
}) {
  const [notices, setNotices] = useState([]);
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);

  useEffect(() => {
    Promise.all([
      apiRequest('/announcements'),
      apiRequest('/categories'),
      apiRequest('/departments'),
    ])
      .then(([aRes, cRes, dRes]) => {
        setNotices(aRes.announcements || []);
        setCategories(cRes.categories || []);
        setDepartments(dRes.departments || []);
      })
      .catch(() => {});
  }, []);

  return (
    <div>
      {/* HERO SECTION WITH CAMPUS BACKDROP */}
      <section className="hero-section">
        <img
          src={campusWalkwayImg}
          alt="Students walking across the university campus"
          className="hero-bg-photo"
        />
        <div className="hero-bg-overlay" />

        <div className="hero-inner">
          <div>
            <div className="hero-pill">
              <ShieldCheck size={15} /> Adama Science &amp; Technology University • Official Portal
            </div>

            <h1 className="hero-title">
              One Verified Hub for Every{' '}
              <span className="hero-title-accent">Campus Notice &amp; Event</span>
            </h1>

            <p className="hero-subtitle">
              Say goodbye to scattered notice boards, missed deadlines, and unverified social media
              forwards. Access authentic academic announcements, exam schedules, scholarships, and
              university events — reviewed and approved before publication.
            </p>

            <div className="hero-ctas">
              <button className="btn btn-gold btn-lg" onClick={() => onNavigateFeed()}>
                Browse Official Notices <ArrowRight size={18} />
              </button>

              {user ? (
                <button className="btn btn-glass btn-lg" onClick={onNavigateDashboard}>
                  Go to My Workspace ({user.role})
                </button>
              ) : (
                <button className="btn btn-glass btn-lg" onClick={onOpenAuth}>
                  Sign In / Student Register
                </button>
              )}
            </div>

            <div className="hero-trust-row">
              <div className="hero-trust-stat">
                <strong>{notices.length || '4+'}</strong>
                <span>Verified Official Notices</span>
              </div>
              <div className="hero-trust-stat">
                <strong>{departments.length || '6'}</strong>
                <span>Campus Offices &amp; Depts</span>
              </div>
              <div className="hero-trust-stat">
                <strong>100%</strong>
                <span>Admin-Verified</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CAMPUS VISUAL SPOTLIGHT */}
      <section className="landing-section" style={{ paddingBottom: '1.5rem' }}>
        <div className="section-header">
          <span className="section-eyebrow">Campus Spotlight</span>
          <h2>Connecting ASTU Administration &amp; Student Life</h2>
          <p>
            Official announcements from university gates, academic schools, and student offices —
            delivered cleanly to every student device.
          </p>
        </div>

        <div className="campus-showcase-grid">
          <div className="campus-photo-card" onClick={() => onNavigateFeed()}>
            <img
              src={astuGateImg}
              alt="Adama Science and Technology University Main Gate"
              className="campus-photo-img"
            />
            <div className="campus-photo-scrim" />
            <div className="campus-photo-content">
              <span className="campus-photo-tag">Adama Science &amp; Technology University</span>
              <h3>Official Registrar &amp; Departmental Updates</h3>
              <p>
                Verified academic calendars, final examination schedules, and official campus
                directives published directly by authorized university offices.
              </p>
            </div>
          </div>

          <div className="campus-photo-card" onClick={() => onNavigateFeed()}>
            <img
              src={studentCollabImg}
              alt="University students reviewing academic schedules together on laptop"
              className="campus-photo-img"
            />
            <div className="campus-photo-scrim" />
            <div className="campus-photo-content">
              <span className="campus-photo-tag" style={{ background: 'rgba(229, 173, 69, 0.92)', color: '#102c26' }}>
                Student Collaboration &amp; Deadlines
              </span>
              <h3>Never Miss a Scholarship or Campus Event</h3>
              <p>
                Search across schools and departments, track upcoming registration deadlines, and
                stay informed on campus expos, workshops, and academic opportunities.
              </p>
            </div>
          </div>
        </div>

        <div className="campus-wide-banner">
          <img
            src={campusWalkwayImg}
            alt="Students walking along university academic walkway"
            className="campus-wide-img"
          />
          <div className="campus-wide-overlay" />
          <div className="campus-wide-body">
            <div className="campus-wide-brand">
              <img src={astuLogo} alt="ASTU Announcements & Events" className="campus-wide-logo" />
              <div>
                <span className="section-eyebrow" style={{ background: 'rgba(229, 173, 69, 0.2)', color: '#fde68a', marginBottom: '0.35rem' }}>
                  Verified Digital Notice Board
                </span>
                <h3>Replacing Scattered Flyers &amp; Unverified Group Chats</h3>
                <p>
                  Every published notice carries an official verification seal, issuing office badge,
                  and full review timestamp so students always know what is authentic and current.
                </p>
              </div>
            </div>
            <button className="btn btn-gold" onClick={() => onNavigateFeed()}>
              Explore All Notices <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="landing-section">
        <div className="section-header">
          <span className="section-eyebrow">Controlled Publication Workflow</span>
          <h2>Built to Eliminate Misinformation on Campus</h2>
          <p>
            Authorized department publishers publish official announcements directly so updates
            reach students immediately without delays.
          </p>
        </div>

        <div className="grid-3">
          <div className="feature-card">
            <div className="feature-icon">
              <FilePlus2 size={22} />
            </div>
            <div className="step-number">Step 01 • Direct Publishing</div>
            <h3>Authorized Department Publishing</h3>
            <p>
              Verified department publishers publish official notices directly with source
              attribution, deadlines, and event details — no approval bottleneck.
            </p>
          </div>

          <div className="feature-card">
            <div className="feature-icon" style={{ background: '#ecfdf5', color: '#059669' }}>
              <ClipboardCheck size={22} />
            </div>
            <div className="step-number" style={{ color: '#059669' }}>Step 02 • Accountability</div>
            <h3>Verified Source &amp; Audit Trail</h3>
            <p>
              Every published announcement carries its publisher identity, issuing office, and
              timestamp logged for full administrative accountability.
            </p>
          </div>

          <div className="feature-card">
            <div className="feature-icon" style={{ background: '#fffbeb', color: '#d97706' }}>
              <BellRing size={22} />
            </div>
            <div className="step-number" style={{ color: '#d97706' }}>Step 03 • Delivery</div>
            <h3>Instant Search &amp; Deadline Alerts</h3>
            <p>
              Students filter notices by department, category, or keyword and receive timely
              in-app notifications for priority announcements and approaching deadlines.
            </p>
          </div>
        </div>
      </section>

      {/* EXPLORE BY CATEGORY */}
      <section className="landing-section-alt">
        <div className="landing-section">
          <div className="section-header">
            <span className="section-eyebrow">Quick Discovery</span>
            <h2>Explore Notices by Category</h2>
            <p>
              Jump directly to verified university updates filtered by topic.
            </p>
          </div>

          <div className="category-showcase">
            {categories.map((c) => (
              <button
                key={c.id}
                className="category-tile"
                onClick={() => onNavigateFeed({ categoryId: String(c.id) })}
              >
                <span className="category-dot" style={{ background: c.color || '#28715d' }} />
                {c.name}
                <ArrowRight size={14} color="#64748b" />
              </button>
            ))}
          </div>

          <div className="grid-3">
            <div className="feature-card">
              <div className="feature-icon">
                <Search size={20} />
              </div>
              <h3>Centralized Keyword Search</h3>
              <p>
                Find exam timetables, add/drop deadlines, or scholarship calls in seconds instead of
                scrolling through dozens of chat groups.
              </p>
            </div>
            <div className="feature-card">
              <div className="feature-icon">
                <Building2 size={20} />
              </div>
              <h3>Source &amp; Validity Clarity</h3>
              <p>
                Each notice clearly displays the issuing office, publication date, administrator
                verification seal, and relevant deadlines.
              </p>
            </div>
            <div className="feature-card">
              <div className="feature-icon">
                <Lock size={20} />
              </div>
              <h3>Full Audit &amp; Accountability</h3>
              <p>
                Administrators track every submission, edit, approval, rejection, and archival
                action in an immutable activity log.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ROLE-BASED ACCESS */}
      <section className="landing-section">
        <div className="section-header">
          <span className="section-eyebrow">Three Account Types</span>
          <h2>Clear Roles Across the Campus</h2>
          <p>
            Students access verified information, publishers publish notices directly, and
            administrators manage accounts, taxonomy, and portal activity.
          </p>
        </div>

        <div className="grid-3">
          <div className="feature-card">
            <div className="feature-icon">
              <GraduationCap size={22} />
            </div>
            <h3>Students</h3>
            <p>
              Browse verified official notices, filter by department, track upcoming deadlines, and
              receive real-time priority alerts.
            </p>
          </div>

          <div className="feature-card">
            <div className="feature-icon" style={{ background: '#edf5f1', color: '#28715d' }}>
              <FilePlus2 size={22} />
            </div>
            <h3>Publishers</h3>
            <p>
              Publish official department notices directly to students, edit live updates, and
              withdraw outdated announcements anytime.
            </p>
          </div>

          <div className="feature-card">
            <div className="feature-icon" style={{ background: '#fef3c7', color: '#b45309' }}>
              <Users size={22} />
            </div>
            <h3>Administrators</h3>
            <p>
              Manage accounts and roles, configure departments and categories, archive notices,
              and monitor portal activity logs.
            </p>
          </div>
        </div>

        <div className="cta-banner" style={{ marginTop: '3.25rem' }}>
          <div>
            <h2>Ready to Explore the Verified Campus Portal?</h2>
            <p>
              Browse published notices right away or sign in using the interactive demo accounts
              for Student, Publisher, and Administrator accounts.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button className="btn btn-gold btn-lg" onClick={() => onNavigateFeed()}>
              <Sparkles size={17} /> Open Notice Feed
            </button>
            {!user && (
              <button className="btn btn-glass btn-lg" onClick={onOpenAuth}>
                Sign In / Try Demo
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
