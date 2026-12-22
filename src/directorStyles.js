// Shared Director Portal Styles - Executive Design System
export const directorStyles = {
  loginContainer: { height: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: '#0b0f19', fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" },
  loginBox: { background: '#ffffff', padding: '44px 40px', borderRadius: '20px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', width: '100%', maxWidth: '420px', border: '1px solid #e2e8f0' },
  dashboardContainer: { display: 'flex', height: '100vh', fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", backgroundColor: '#f8fafc', overflow: 'hidden' },
  
  // ─── Executive Modern Light Sidebar ───
  sidebar: { 
    width: '305px', 
    minWidth: '305px',
    backgroundColor: '#ffffff', 
    color: '#334155', 
    display: 'flex', 
    flexDirection: 'column', 
    borderRight: '1px solid #e2e8f0', 
    zIndex: 20, 
    boxShadow: '4px 0 24px -4px rgba(15, 23, 42, 0.05)' 
  },
  sidebarHeader: { 
    padding: '24px 22px 18px 22px', 
    borderBottom: '1px solid #f1f5f9', 
    display: 'flex', 
    flexDirection: 'column', 
    gap: '6px',
    backgroundColor: '#ffffff'
  },
  menuLabel: { 
    fontSize: '11px', 
    fontWeight: '800', 
    color: '#94a3b8', 
    letterSpacing: '1.2px', 
    padding: '20px 20px 8px 20px', 
    textTransform: 'uppercase' 
  },
  menuList: { 
    display: 'flex', 
    flexDirection: 'column', 
    padding: '0 14px 15px 14px', 
    flex: 1, 
    overflowY: 'auto', 
    gap: '5px' 
  },
  menuBtn: { 
    display: 'flex', 
    alignItems: 'center', 
    gap: '14px',
    padding: '12px 18px', 
    background: 'transparent', 
    color: '#334155', 
    border: '1px solid transparent', 
    borderRadius: '12px', 
    textAlign: 'left', 
    fontSize: '14.5px', 
    cursor: 'pointer', 
    fontWeight: '600',
    transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
  },
  menuBtnActive: { 
    display: 'flex', 
    alignItems: 'center', 
    gap: '14px',
    padding: '12px 18px', 
    background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)', 
    color: '#ffffff', 
    border: '1px solid transparent', 
    borderRadius: '12px', 
    textAlign: 'left', 
    fontSize: '14.5px', 
    cursor: 'pointer', 
    fontWeight: '800',
    boxShadow: '0 4px 14px -2px rgba(2, 132, 199, 0.35)'
  },
  menuIcon: { 
    width: '24px', 
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '18px' 
  },
  logoutBtn: { 
    margin: '16px 14px 20px 14px', 
    padding: '12px 18px', 
    backgroundColor: '#fef2f2', 
    color: '#dc2626', 
    border: '1px solid #fee2e2', 
    borderRadius: '12px', 
    cursor: 'pointer', 
    fontWeight: '700', 
    display: 'flex', 
    alignItems: 'center', 
    gap: '12px',
    fontSize: '14px',
    transition: 'all 0.2s ease'
  },
  mainContent: { 
    flex: 1, 
    padding: '24px 36px 40px 36px', 
    overflowY: 'auto',
    backgroundColor: '#f8fafc'
  },
  pageTitle: { margin: '0 0 24px 0', color: '#0f172a', fontWeight: '800', letterSpacing: '-0.5px' },
  statsGrid: { display: 'flex', gap: '20px' },
  statCard: { flex: 1, backgroundColor: '#ffffff', padding: '24px', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' },
  statTitle: { margin: '0 0 10px 0', color: '#64748b', fontSize: '13px', fontWeight: '600' },
  statValue: { margin: 0, fontSize: '32px', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.8px' },
  splitView: { display: 'flex', gap: '24px' },
  formCard: { flex: 1, backgroundColor: '#ffffff', padding: '24px', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' },
  listCard: { flex: 1.5, backgroundColor: '#ffffff', padding: '24px', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' },
  formGroup: { display: 'flex', flexDirection: 'column', gap: '14px' },
  sectionTitle: { margin: '0 0 12px 0', color: '#0284c7', borderBottom: '1px solid #f1f5f9', paddingBottom: '8px', fontSize: '16px', fontWeight: '700' },
  input: { padding: '11px 14px', border: '1px solid #cbd5e1', borderRadius: '10px', fontSize: '14px', backgroundColor: '#ffffff', color: '#0f172a', outline: 'none' },
  btnPrimary: { padding: '11px 20px', backgroundColor: '#0284c7', color: 'white', border: 'none', borderRadius: '10px', cursor: 'pointer', fontWeight: '700', fontSize: '14px', transition: 'background 0.2s' },
  btnSuccess: { padding: '11px 20px', backgroundColor: '#10b981', color: 'white', border: 'none', borderRadius: '10px', cursor: 'pointer', fontWeight: '700', fontSize: '14px', marginTop: '10px' },
  list: { padding: 0, listStyle: 'none', margin: 0 },
  listItem: { padding: '14px 0', borderBottom: '1px solid #f1f5f9' },
  subText: { fontSize: '12px', color: '#64748b' },
  tableContainer: { backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.04)', overflow: 'hidden' },
  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'left' },
  th: { padding: '14px 18px', backgroundColor: '#f8fafc', color: '#475569', fontWeight: '700', fontSize: '12.5px', borderBottom: '1px solid #e2e8f0' },
  tr: { borderBottom: '1px solid #f1f5f9' },
  td: { padding: '14px 18px', color: '#1e293b', fontSize: '13.5px' },

  // 🚨 Accordion Styles 🚨
  accordionCard: { backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', overflow: 'hidden', transition: 'all 0.3s ease', marginBottom: '16px' },
  accordionHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', cursor: 'pointer', backgroundColor: '#ffffff' },
  accIcon: { width: '36px', height: '36px', borderRadius: '10px', display: 'flex', justifyContent: 'center', alignItems: 'center', fontSize: '16px' },
  accTitle: { fontSize: '14.5px', fontWeight: '700', color: '#0f172a' },
  accordionBody: { padding: '20px', borderTop: '1px solid #f1f5f9', backgroundColor: '#f8fafc' },
  compactInput: { padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', backgroundColor: '#ffffff', color: '#0f172a', outline: 'none', width: '100%', boxSizing: 'border-box' },

  // 🚨 Executive KPI Cards 🚨
  statsGridContainer: { 
    display: 'grid', 
    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', 
    gap: '20px', 
    marginBottom: '28px' 
  },
  premiumCard: { 
    backgroundColor: '#ffffff', 
    padding: '22px 24px', 
    borderRadius: '18px', 
    boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.05), 0 1px 2px -1px rgba(0, 0, 0, 0.05)', 
    border: '1px solid #e2e8f0',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    transition: 'all 0.25s cubic-bezier(0.16, 1, 0.3, 1)', 
    cursor: 'pointer',
    position: 'relative',
    overflow: 'hidden'
  },
  cardHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' },
  cardTitle: { margin: '0 0 6px 0', color: '#64748b', fontSize: '13px', fontWeight: '700', letterSpacing: '0.2px' },
  cardValue: { margin: 0, fontSize: '32px', fontWeight: '900', color: '#0f172a', letterSpacing: '-0.8px' },
  cardIconBox: { width: '44px', height: '44px', borderRadius: '12px', display: 'flex', justifyContent: 'center', alignItems: 'center' },
  cardFooter: { marginTop: 'auto', paddingTop: '14px', borderTop: '1px dashed #f1f5f9' },
  progressBarBg: { height: '6px', backgroundColor: '#f1f5f9', borderRadius: '9999px', display: 'flex', overflow: 'hidden' },
  chartBarWrapper: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%', width: '30%' },

  // 🚨 Calendar Styles 🚨
  calNavBtn: { backgroundColor: '#ffffff', border: '1px solid #e2e8f0', width: '32px', height: '32px', borderRadius: '8px', color: '#475569', cursor: 'pointer', display: 'flex', justifyContent: 'center', alignItems: 'center', fontSize: '12px', transition: 'all 0.2s', fontWeight: 'bold' },
  calDay: { height: '38px', display: 'flex', justifyContent: 'center', alignItems: 'center', borderRadius: '10px', fontSize: '13.5px', cursor: 'pointer', transition: 'all 0.15s ease', position: 'relative', fontWeight: '600' },

  // 🚨 Frosted Top Navigation Bar 🚨
  topNavBar: { 
    display: 'flex', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    padding: '14px 24px', 
    borderRadius: '16px', 
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
    border: '1px solid #e2e8f0', 
    boxShadow: '0 4px 20px -4px rgba(0, 0, 0, 0.04)',
    marginBottom: '24px'
  },
  topSearchBar: { 
    display: 'flex', 
    alignItems: 'center', 
    backgroundColor: '#f8fafc', 
    padding: '9px 14px', 
    borderRadius: '10px', 
    width: '340px', 
    border: '1px solid #e2e8f0', 
    transition: 'all 0.2s ease' 
  },
  topSearchInput: { 
    border: 'none', 
    backgroundColor: 'transparent', 
    outline: 'none', 
    marginLeft: '10px', 
    width: '100%', 
    fontSize: '13px', 
    color: '#0f172a', 
    fontWeight: '500' 
  },
  topNavRight: { display: 'flex', alignItems: 'center', gap: '20px' },
  dateTimeBadge: { display: 'flex', alignItems: 'center', gap: '10px', paddingRight: '20px', borderRight: '1px solid #e2e8f0' },
  iconButton: { 
    position: 'relative', 
    background: '#ffffff', 
    border: '1px solid #e2e8f0', 
    width: '38px', 
    height: '38px', 
    borderRadius: '10px', 
    display: 'flex', 
    justifyContent: 'center', 
    alignItems: 'center', 
    cursor: 'pointer', 
    transition: 'all 0.2s' 
  },
  notificationDot: { 
    position: 'absolute', 
    top: '-4px', 
    right: '-4px', 
    backgroundColor: '#ef4444', 
    color: 'white', 
    fontSize: '9px', 
    fontWeight: '900', 
    width: '18px', 
    height: '18px', 
    borderRadius: '50%', 
    display: 'flex', 
    justifyContent: 'center', 
    alignItems: 'center', 
    border: '2px solid #ffffff' 
  },
  profileDropdown: { display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', padding: '4px 8px', borderRadius: '10px' },
  avatar: { 
    width: '36px', 
    height: '36px', 
    borderRadius: '10px', 
    backgroundColor: '#0284c7', 
    color: '#ffffff',
    display: 'flex', 
    justifyContent: 'center', 
    alignItems: 'center', 
    fontWeight: '800',
    fontSize: '14px' 
  },

  // 🚨 Morning Executive Pulse 🚨
  morningPulseContainer: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
    gap: '16px',
    backgroundColor: '#ffffff',
    padding: '14px 18px',
    borderRadius: '16px',
    border: '1px solid #e2e8f0',
    boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.04)',
    marginBottom: '24px'
  },
  pulseItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '8px 12px',
    borderRadius: '12px',
    backgroundColor: '#f8fafc',
    border: '1px solid #f1f5f9'
  },
  pulseIconBox: {
    width: '38px',
    height: '38px',
    borderRadius: '10px',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center'
  },
  quickDockContainer: {
    display: 'flex',
    gap: '10px',
    flexWrap: 'wrap',
    marginBottom: '24px'
  },
  quickDockBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '9px 16px',
    borderRadius: '10px',
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    color: '#1e293b',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
    boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
    transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
  },
  kpiChipPositive: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '2px 8px',
    borderRadius: '8px',
    backgroundColor: '#dcfce7',
    color: '#15803d',
    fontSize: '11px',
    fontWeight: '800'
  },
  kpiChipWarning: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '2px 8px',
    borderRadius: '8px',
    backgroundColor: '#fee2e2',
    color: '#b91c1c',
    fontSize: '11px',
    fontWeight: '800'
  },
  kpiChipNeutral: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '2px 8px',
    borderRadius: '8px',
    backgroundColor: '#f1f5f9',
    color: '#475569',
    fontSize: '11px',
    fontWeight: '700'
  }
};

export default directorStyles;
