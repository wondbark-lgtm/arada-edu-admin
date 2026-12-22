import React from 'react';
import { BrowserRouter as Router, Routes, Route, Link, Navigate } from 'react-router-dom';
import SuperAdmin from './SuperAdmin';
import DirectorPortal from './DirectorPortal';
import CashierPortal from './CashierPortal';
import HomeroomAuth from './HomeroomAuth';
import MobileCamera from './MobileCamera';

function PortalLanding() {
  return (
    <div style={landingStyles.container}>
      <div style={landingStyles.card}>
        {/* Official Logo */}
        <div style={landingStyles.logoWrapper}>
          <img 
            src="/arada_logo_transparent.svg" 
            alt="Arada Edu" 
            style={landingStyles.logoImg} 
          />
        </div>

        {/* Brand Name */}
        <h1 style={landingStyles.title}>
          Arada <span style={{ color: '#38BDF8' }}>Edu</span>
        </h1>
        <div style={landingStyles.badge}>🏛️ EXECUTIVE CAMPUS COMMAND CENTER</div>
        <p style={landingStyles.subtitle}>
          የትምህርት ቤት አስተዳደር፣ የተማሪዎች ምዝገባ እና የፋይናንስ ቁጥጥር ማዕከል
        </p>

        {/* Portal Action Buttons */}
        <div style={landingStyles.buttonGrid}>
          <Link to="/director" style={landingStyles.primaryBtn}>
            <span style={{ fontSize: '20px' }}>🏫</span>
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontWeight: '800', fontSize: '15px' }}>የዳይሬክተር መግቢያ</div>
              <div style={{ fontSize: '12px', opacity: 0.85, fontWeight: '500' }}>School Director Portal</div>
            </div>
          </Link>

          <Link to="/cashier" style={landingStyles.secondaryBtn}>
            <span style={{ fontSize: '20px' }}>💵</span>
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontWeight: '800', fontSize: '15px' }}>የካሸር ፖርታል</div>
              <div style={{ fontSize: '12px', opacity: 0.85, fontWeight: '500' }}>Finance & Fee Cashier</div>
            </div>
          </Link>

          <Link to="/homeroom-auth" style={landingStyles.secondaryBtn}>
            <span style={{ fontSize: '20px' }}>👨‍🏫</span>
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontWeight: '800', fontSize: '15px' }}>የክፍል ኃላፊ መግቢያ</div>
              <div style={{ fontSize: '12px', opacity: 0.85, fontWeight: '500' }}>Homeroom Teacher Portal</div>
            </div>
          </Link>
        </div>

        {/* Student Mobile App Link */}
        <div style={landingStyles.footer}>
          <a 
            href="https://arada-edu-tech.web.app" 
            target="_blank" 
            rel="noopener noreferrer"
            style={landingStyles.mobileAppLink}
          >
            📱 ወደ ተማሪዎች እና ወላጆች ሞባይል አፕ (PWA) እለፍ →
          </a>
        </div>

        {/* Discrete Super Admin Link */}
        <div style={{ marginTop: '20px', textAlign: 'center' }}>
          <Link to="/super-admin-secret" style={landingStyles.superAdminLink}>
            🔒 Super Admin Command
          </Link>
        </div>
      </div>
    </div>
  );
}

function App() {
  return (
    <Router>
      <Routes>
        {/* 1. የሱፐር አድሚን ሚስጥራዊ ገፅ */}
        <Route path="/super-admin-secret" element={<SuperAdmin />} />

        {/* 2. የዳይሬክተር ፖርታል */}
        <Route path="/director" element={<DirectorPortal />} />

        {/* 3. የተማሪ ፎቶ ካሜራ */}
        <Route path="/camera/:studentId" element={<MobileCamera />} />
        
        {/* 4. የክፍል ሃላፊ ፖርታል */}
        <Route path="/homeroom-auth" element={<HomeroomAuth />} />

        {/* 5. የካሸር ፖርታል */}
        <Route path="/cashier" element={<CashierPortal />} />

        {/* 6. ዋና መግቢያ ገጽ */}
        <Route path="/" element={<PortalLanding />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

const landingStyles = {
  container: {
    minHeight: '100vh',
    background: 'radial-gradient(ellipse at top, #1E293B 0%, #0F172A 60%, #080D1A 100%)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    padding: '30px 20px',
    fontFamily: "'Plus Jakarta Sans', 'Noto Sans Ethiopic', sans-serif",
  },
  card: {
    width: '100%',
    maxWidth: '520px',
    background: 'rgba(30, 41, 59, 0.75)',
    backdropFilter: 'blur(20px)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '28px',
    padding: '40px 32px',
    boxShadow: '0 25px 60px rgba(0, 0, 0, 0.5), 0 0 40px rgba(14, 165, 233, 0.12)',
    textAlign: 'center',
  },
  logoWrapper: {
    width: '90px',
    height: '90px',
    margin: '0 auto 18px',
    borderRadius: '26px',
    background: 'rgba(14, 165, 233, 0.12)',
    border: '1.5px solid rgba(56, 189, 248, 0.4)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    boxShadow: '0 12px 30px rgba(14, 165, 233, 0.3)',
  },
  logoImg: {
    width: '70px',
    height: '70px',
    objectFit: 'contain',
  },
  title: {
    margin: '0 0 8px',
    fontSize: '32px',
    fontWeight: '900',
    color: '#F8FAFC',
    letterSpacing: '-0.5px',
  },
  badge: {
    display: 'inline-block',
    background: 'rgba(56, 189, 248, 0.15)',
    border: '1px solid rgba(56, 189, 248, 0.35)',
    color: '#38BDF8',
    fontSize: '11px',
    fontWeight: '800',
    padding: '5px 14px',
    borderRadius: '20px',
    letterSpacing: '0.8px',
    marginBottom: '14px',
  },
  subtitle: {
    margin: '0 0 28px',
    fontSize: '13.5px',
    color: '#94A3B8',
    lineHeight: '1.6',
    fontWeight: '500',
  },
  buttonGrid: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    marginBottom: '26px',
  },
  primaryBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
    padding: '16px 20px',
    background: 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)',
    color: '#FFFFFF',
    textDecoration: 'none',
    borderRadius: '16px',
    boxShadow: '0 8px 24px rgba(2, 132, 199, 0.35)',
    transition: 'transform 0.2s ease, box-shadow 0.2s ease',
  },
  secondaryBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
    padding: '14px 20px',
    background: 'rgba(15, 23, 42, 0.65)',
    border: '1px solid rgba(255, 255, 255, 0.08)',
    color: '#E2E8F0',
    textDecoration: 'none',
    borderRadius: '16px',
    transition: 'background 0.2s ease',
  },
  footer: {
    paddingTop: '20px',
    borderTop: '1px solid rgba(255, 255, 255, 0.08)',
  },
  mobileAppLink: {
    color: '#38BDF8',
    fontSize: '13px',
    fontWeight: '700',
    textDecoration: 'none',
    display: 'inline-block',
  },
  superAdminLink: {
    color: '#64748B',
    fontSize: '11.5px',
    fontWeight: '600',
    textDecoration: 'none',
    opacity: 0.7,
  },
};

export default App;