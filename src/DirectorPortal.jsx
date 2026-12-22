import React, { useState, useEffect } from 'react';
import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  updateDoc, 
  query, 
  where, 
  serverTimestamp, 
  limit, 
  startAfter, 
  orderBy, 
  addDoc 
} from 'firebase/firestore';
import { 
  LayoutDashboard, 
  GraduationCap, 
  Users, 
  UserCheck, 
  Shield, 
  DoorOpen, 
  CreditCard, 
  Bus, 
  FileSpreadsheet, 
  BookMarked, 
  Bell, 
  LogOut, 
  Search, 
  Clock, 
  Calendar, 
  ChevronDown, 
  Sparkles,
  School,
  Activity,
  Sliders
} from 'lucide-react';
import { db } from './firebase';
import { SecurityService } from './SecurityService';
import { directorStyles as styles } from './directorStyles';
import { 
  sendSmsOtp, 
  verifySmsOtp, 
  isValidEthiopianPhone, 
  normalizeEthiopianPhone, 
  formatDisplayPhone, 
  maskPhoneNumber 
} from './smsAuthService';

// Domain Modular Components
import DirectorAuthFlow from './DirectorAuthFlow';
import DirectorDashboardView from './DirectorDashboardView';
import DirectorFinanceManager from './DirectorFinanceManager';
import DirectorParentsManager from './DirectorParentsManager';
import DirectorGuardsManager from './DirectorGuardsManager';
import SchoolSettingsManager from './SchoolSettingsManager';

// Existing Managers
import ClassManager from './ClassManager';
import StaffManager from './StaffManager';
import StudentManager from './StudentManager';
import AttendanceManager from './AttendanceManager';
import TransportManager from './TransportManager';
import DirectorRosterView from './DirectorRosterView';
import LibraryManager from './LibraryManager';
import NewsManager from './NewsManager';

export default function DirectorPortal() {
  // ─── 1. Authentication & Session States ───
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [schoolId, setSchoolId] = useState('');
  const [schoolName, setSchoolName] = useState('Smart Academy');
  const [directorId, setDirectorId] = useState('');
  const [directorName, setDirectorName] = useState('Director');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isFetchingData, setIsFetchingData] = useState(false);

  // SMS OTP Login States
  const [loginStep, setLoginStep] = useState('phone'); // 'phone' | 'otp'
  const [directorPhoneInput, setDirectorPhoneInput] = useState('');
  const [directorOtpInput, setDirectorOtpInput] = useState('');
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpCountdown, setOtpCountdown] = useState(0);
  const [pendingDirectorData, setPendingDirectorData] = useState(null);

  // OTP Countdown timer
  useEffect(() => {
    let timer;
    if (otpCountdown > 0) {
      timer = setTimeout(() => setOtpCountdown(prev => prev - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [otpCountdown]);

  // Subscription & Network States
  const [isSubscriptionActive, setIsSubscriptionActive] = useState(true);
  const [paymentPending, setPaymentPending] = useState(false);
  const [schoolData, setSchoolData] = useState(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [sessionError, setSessionError] = useState('');

  // ─── 2. Data States ───
  const [classes, setClasses] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [parents, setParents] = useState([]);
  const [students, setStudents] = useState([]);
  const [guards, setGuards] = useState([]);
  const [paymentsHistory, setPaymentsHistory] = useState([]);
  const [schoolEvents, setSchoolEvents] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);

  // Parents Backend Pagination
  const [parentsSearchTerm, setParentsSearchTerm] = useState('');
  const [lastParentDoc, setLastParentDoc] = useState(null);
  const [isLoadingParents, setIsLoadingParents] = useState(false);

  // Clock & Date for Top Bar
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formattedDate = currentTime.toLocaleDateString('am-ET', { 
    weekday: 'long', 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric' 
  });
  const formattedTime = currentTime.toLocaleTimeString('en-US', { 
    hour: '2-digit', 
    minute: '2-digit' 
  });

  // ─── 3. Auth Persistence & Session Check ───
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const checkSession = async () => {
      try {
        const storedSession = localStorage.getItem('directorSession');
        if (storedSession) {
          const parsed = JSON.parse(storedSession);
          if (parsed._sig && !SecurityService.verifySession(parsed)) {
            console.warn("🚨 Tampered director session detected! Logging out.");
            localStorage.removeItem('directorSession');
            setIsCheckingAuth(false);
            return;
          }
          if (parsed.role !== 'director') {
            localStorage.removeItem('directorSession');
            setIsCheckingAuth(false);
            return;
          }

          if (!navigator.onLine) {
            setSessionError("የኢንተርኔት ግንኙነት የለም! እባክዎ ኔትወርክዎን ያረጋግጡ።");
            setIsCheckingAuth(false);
            return;
          }

          const schoolRef = doc(db, 'schools', parsed.schoolId);
          const schoolSnap = await getDoc(schoolRef);
          
          if (schoolSnap.exists() && schoolSnap.data().subscriptionStatus === 'suspended') {
            alert("ሲስተሙ ታግዷል! መግባት አይችሉም።");
            localStorage.removeItem('directorSession');
            setIsCheckingAuth(false);
            return;
          }

          if (schoolSnap.exists()) {
            setSchoolData(schoolSnap.data());
          }

          setSchoolId(parsed.schoolId);
          setDirectorId(parsed.userId || '');
          setDirectorName(parsed.name || 'Director');
          setIsLoggedIn(true);
        }
      } catch (error) {
        console.error("Session Check Error:", error);
        setSessionError("ከዳታቤዝ ጋር መገናኘት አልተቻለም! ኢንተርኔትዎ ደካማ ሊሆን ይችላል።");
      } finally {
        setIsCheckingAuth(false);
      }
    };
    checkSession();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // ─── 4. SMS OTP Login Logic ───
  // Step 1: Send OTP to Director
  const handleSendDirectorOtp = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const cleanPhone = directorPhoneInput.trim();
    if (!isValidEthiopianPhone(cleanPhone)) {
      alert("እባክዎ ትክክለኛ የኢትዮጵያ ስልክ ቁጥር (09... ወይም 07...) ያስገቡ!");
      return;
    }

    setIsSendingOtp(true);
    try {
      const normalized = normalizeEthiopianPhone(cleanPhone);
      const localPhone = formatDisplayPhone(normalized);

      // Find director in 'users' collection (check both local 09... and international 2519... format)
      let q = query(
        collection(db, 'users'), 
        where("phone", "==", localPhone), 
        where("role", "==", "director")
      );
      let snap = await getDocs(q);

      if (snap.empty) {
        q = query(
          collection(db, 'users'), 
          where("phone", "==", normalized), 
          where("role", "==", "director")
        );
        snap = await getDocs(q);
      }

      if (snap.empty) {
        alert("❌ ይህ ስልክ ቁጥር በዳይሬክተርነት አልተመዘገበም!\n\nእባክዎ ትምህርት ቤትዎ በሱፐር አድሚን መመዝገቡን ያረጋግጡ።");
        setIsSendingOtp(false);
        return;
      }

      const userData = snap.docs[0].data();
      const userDocId = snap.docs[0].id;

      if (userData.accountLockedUntil) {
        const lockUntil = new Date(userData.accountLockedUntil).getTime();
        if (Date.now() < lockUntil) {
          const remainingMins = Math.ceil((lockUntil - Date.now()) / 60000);
          alert(`⚠️ የደህንነት ስጋት! አካውንቱ ተቆልፏል። እባክዎ ከ ${remainingMins} ደቂቃ በኋላ ይሞክሩ።`);
          setIsSendingOtp(false);
          return;
        }
      }

      if (userData.isActive === false) {
        alert("ይህ የዳይሬክተር አካውንት ታግዷል (Suspended)።");
        setIsSendingOtp(false);
        return;
      }

      // Send SMS OTP via gateway
      const otpRes = await sendSmsOtp(normalized);
      if (otpRes.success) {
        setPendingDirectorData({ id: userDocId, ...userData, normalizedPhone: normalized });
        setLoginStep('otp');
        setOtpCountdown(60);
      } else {
        alert(otpRes.message || "የማረጋገጫ ኮድ መላክ አልተቻለም።");
      }
    } catch (err) {
      console.error("Error sending director OTP:", err);
      alert("የኔትወርክ ችግር አጋጥሟል። እባክዎ እንደገና ይሞክሩ።");
    } finally {
      setIsSendingOtp(false);
    }
  };

  // Step 2: Verify OTP and log in
  const handleVerifyDirectorOtp = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!pendingDirectorData) return;
    const cleanOtp = directorOtpInput.trim();
    if (cleanOtp.length !== 6) {
      alert("እባክዎ ባለ 6-አሃዝ የማረጋገጫ ኮድ ያስገቡ!");
      return;
    }

    setIsVerifyingOtp(true);
    try {
      const verifyRes = await verifySmsOtp(pendingDirectorData.normalizedPhone || pendingDirectorData.phone, cleanOtp);
      if (!verifyRes.success) {
        alert(verifyRes.message || "የተሳሳተ የማረጋገጫ ኮድ ነው ወይም ጊዜው አልፏል!");
        setIsVerifyingOtp(false);
        return;
      }

      // Check school subscription status
      const schoolRef = doc(db, 'schools', pendingDirectorData.schoolId);
      const schoolSnap = await getDoc(schoolRef);
      if (schoolSnap.exists()) {
        const sData = schoolSnap.data();
        setSchoolData(sData);
        if (sData.subscriptionStatus === 'suspended') {
          alert("የትምህርት ቤታችሁ ሲስተም በሱፐር አድሚን ታግዷል!");
          setIsVerifyingOtp(false);
          return;
        }
      }

      // Update lastLogin and reset failed login attempts
      await updateDoc(doc(db, 'users', pendingDirectorData.id), {
        failedLoginAttempts: 0,
        accountLockedUntil: null,
        lastLogin: new Date().toISOString()
      });

      // Sign session and store
      const sessionData = { 
        userId: pendingDirectorData.id, 
        schoolId: pendingDirectorData.schoolId, 
        role: pendingDirectorData.role, 
        name: pendingDirectorData.name,
        timestamp: Date.now()
      };
      const signedSession = SecurityService.signSession(sessionData);
      localStorage.setItem('directorSession', JSON.stringify(signedSession));

      setSchoolId(pendingDirectorData.schoolId);
      setDirectorId(pendingDirectorData.id);
      setDirectorName(pendingDirectorData.name || 'Director');
      setIsLoggedIn(true);
      setLoginStep('phone');
      setDirectorPhoneInput('');
      setDirectorOtpInput('');
      setPendingDirectorData(null);
    } catch (err) {
      console.error("Error verifying director OTP:", err);
      alert("ማረጋገጥ አልተቻለም። እባክዎ እንደገና ይሞክሩ።");
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  // ─── 6. Logout ───
  const handleLogout = () => {
    localStorage.removeItem('directorSession');
    setIsLoggedIn(false);
    setSchoolId('');
  };

  // ─── 7. Subscription Payment Receipt Submission ───
  const handleSubscriptionPayment = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const amount = e.target.amount.value;
      const bank = e.target.bank.value;
      const receipt = e.target.receipt.value;

      await addDoc(collection(db, 'subscription_payments'), {
        schoolId: schoolId,
        schoolName: schoolData?.schoolName || schoolName || 'Unknown',
        amount: amount,
        bank: bank,
        receiptNumber: receipt,
        status: 'pending',
        submittedAt: serverTimestamp()
      });

      await updateDoc(doc(db, 'schools', schoolId), {
        paymentPending: true
      });

      setPaymentPending(true);
      alert("✅ የክፍያ ማረጋገጫዎ በተሳካ ሁኔታ ተልኳል! ሱፐር አድሚኑ (Arada Edu-Tech) ሲያረጋግጥ ፖርታሉ ይከፈታል።");
    } catch (error) {
      alert("ማረጋገጫውን መላክ አልተቻለም! የኢንተርኔት ግንኙነትዎን ያረጋግጡ።");
    }
    setIsSubmitting(false);
  };

  // ─── 8. Ultra-Fast Parallel Data Synchronization (fetchAllData) ───
  const fetchAllData = async () => {
    if (!schoolId) return;
    setIsFetchingData(true); 
    try {
      const schoolRef = doc(db, 'schools', schoolId);
      const fbQuery = query(collection(db, 'feedbacks'), where('schoolId', '==', schoolId));
      const qPayments = query(collection(db, 'fee_payments'), where("schoolId", "==", schoolId));
      const qEvents = query(collection(db, 'schools', schoolId, 'events'));
      const qClasses = query(collection(db, 'classes'), where("schoolId", "==", schoolId));
      const qUsers = query(collection(db, 'users'), where("schoolId", "==", schoolId));
      const qStudents = query(collection(db, 'students'), where("schoolId", "==", schoolId));

      const [
        schoolRes,
        fbRes,
        paymentsRes,
        eventsRes,
        classesRes,
        usersRes,
        studentsRes
      ] = await Promise.allSettled([
        getDoc(schoolRef),
        getDocs(fbQuery),
        getDocs(qPayments),
        getDocs(qEvents),
        getDocs(qClasses),
        getDocs(qUsers),
        getDocs(qStudents)
      ]);

      if (schoolRes.status === 'fulfilled' && schoolRes.value.exists()) {
        const sData = schoolRes.value.data();
        setSchoolData(sData);
        setSchoolName(sData.schoolName || sData.name || schoolName);
      }

      if (fbRes.status === 'fulfilled') {
        setFeedbacks(fbRes.value.docs.map(d => ({ id: d.id, ...d.data() })));
      }

      if (paymentsRes.status === 'fulfilled') {
        setPaymentsHistory(paymentsRes.value.docs.map(d => ({ id: d.id, ...d.data() })));
      }

      if (eventsRes.status === 'fulfilled') {
        setSchoolEvents(eventsRes.value.docs.map(d => ({ id: d.id, ...d.data() })));
      }

      if (classesRes.status === 'fulfilled') {
        setClasses(classesRes.value.docs.map(d => ({ id: d.id, ...d.data() })));
      }

      if (usersRes.status === 'fulfilled') {
        const allUsers = usersRes.value.docs.map(d => ({ id: d.id, ...d.data() }));
        setTeachers(allUsers.filter(u => u.role === 'teacher'));
        setGuards(allUsers.filter(u => u.role === 'guard'));
      }

      if (studentsRes.status === 'fulfilled') {
        setStudents(studentsRes.value.docs.map(d => ({ id: d.id, ...d.data() })));
      }
    } catch (error) {
      console.error("ዳታ በማምጣት ላይ ስህተት:", error);
    } finally {
      setIsFetchingData(false); 
    }
  };

  useEffect(() => {
    if (isLoggedIn && schoolId) {
      fetchAllData();
    }
  }, [isLoggedIn, schoolId]);

  // ─── 9. Backend Pagination for Parents ───
  const fetchParentsBackend = async (reset = false) => {
    setIsLoadingParents(true);
    try {
      let q;
      if (parentsSearchTerm.trim() !== '') {
        q = query(
          collection(db, 'users'), 
          where("schoolId", "==", schoolId), 
          where("role", "==", "parent"), 
          where("phone", "==", parentsSearchTerm.trim()), 
          limit(10)
        );
      } else {
        if (reset || !lastParentDoc) {
          q = query(
            collection(db, 'users'), 
            where("schoolId", "==", schoolId), 
            where("role", "==", "parent"), 
            orderBy("createdAt", "desc"), 
            limit(10)
          );
        } else {
          q = query(
            collection(db, 'users'), 
            where("schoolId", "==", schoolId), 
            where("role", "==", "parent"), 
            orderBy("createdAt", "desc"), 
            startAfter(lastParentDoc), 
            limit(10)
          );
        }
      }

      const snap = await getDocs(q);
      if (!snap.empty) {
        const fetchedParents = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setParents(reset ? fetchedParents : [...parents, ...fetchedParents]);
        setLastParentDoc(snap.docs[snap.docs.length - 1]);
      } else {
        if (reset) setParents([]);
      }
    } catch (error) {
      console.error(error);
    }
    setIsLoadingParents(false);
  };

  useEffect(() => {
    if (activeTab === 'parents' && schoolId) {
      fetchParentsBackend(true);
    }
  }, [activeTab, schoolId]);

  // ─── 10. Add User Handler (Teachers, Parents, Guards) ───
  const handleAddUser = async (e, role) => {
    e.preventDefault();
    const fullName = e.target.fullName.value.trim();
    const phone = e.target.phone.value.trim();

    const nameRegex = /^[a-zA-Z\u1200-\u137F\s]{2,50}$/; 
    if (!nameRegex.test(fullName)) {
      alert(`ስህተት: የ${role === 'parent' ? 'ወላጅ' : 'ጥበቃ'} ስም ቁጥር ወይም ልዩ ምልክቶችን መያዝ አይችልም!`);
      return;
    }

    setIsSubmitting(true);
    const uid = `uid_${role}_${Math.random().toString(36).substr(2, 9)}`;

    let userData = {
      userId: uid,
      id: uid, 
      schoolId: schoolId,
      role: role,
      name: fullName,
      phone: phone,
      failedLoginAttempts: 0,
      accountLockedUntil: null,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    if (role === 'teacher') {
      const emailInput = e.target.email?.value;
      userData = {
        ...userData,
        email: emailInput || `teacher_${Math.floor(Math.random()*1000)}@aradaacademy.edu`,
        avatarUrl: "",
        lastLogin: null,
        permissions: ["attendance", "points", "grades", "messaging"],
        teachingAssignments: [],
        homeroomClassId: "",
        performanceMetrics: { punctualityScore: 100, gradeEntrySpeed: 0, parentResponseRate: 100 }
      };
    } else if (role === 'parent') {
      userData = {
        ...userData,
        childrenIds: [], 
        preferredLanguage: "Amharic",
        lastLogin: null
      };
    } else if (role === 'guard') {
      userData = {
        ...userData,
        assignedGate: e.target.gate?.value || "Main Gate", 
        permissions: ["scan_qr", "verify_payment", "record_entry"],
        lastLogin: null
      };
    }

    try {
      await setDoc(doc(db, 'users', uid), userData);
      e.target.reset(); 

      if (role === 'teacher') setTeachers(prev => [userData, ...prev]);
      else if (role === 'parent') setParents(prev => [userData, ...prev]);
      else if (role === 'guard') setGuards(prev => [userData, ...prev]);
      
      setIsSubmitting(false); 
      const loginUrl = `${window.location.origin}/portal`;
      alert(`✅ ${role} በትክክል ተመዝግቧል!\n\n📱 የመግቢያ ስልክ: ${userData.phone}\n\n🔗 የመግቢያ ሊንክ:\n${loginUrl}`);
    } catch (error) {
      console.error(error);
      alert("ተጠቃሚውን መመዝገብ አልተቻለም።");
      setIsSubmitting(false);
    }
  };

  // ─── 11. Financial Totals ───
  const validPayments = paymentsHistory.filter(p => p.status !== 'voided');
  const totalSchoolRevenue = validPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
  const totalVoidedAmount = paymentsHistory.filter(p => p.status === 'voided').reduce((sum, p) => sum + (p.amount || 0), 0);

  // ─── 12. Screen Gate / Auth Flow Verification ───
  const authFlowElement = DirectorAuthFlow({
    sessionError,
    setSessionError,
    setIsCheckingAuth,
    isCheckingAuth,
    isLoggedIn,
    loginStep,
    setLoginStep,
    directorPhoneInput,
    setDirectorPhoneInput,
    directorOtpInput,
    setDirectorOtpInput,
    handleSendDirectorOtp,
    handleVerifyDirectorOtp,
    isSendingOtp,
    isVerifyingOtp,
    otpCountdown,
    pendingDirectorData,
    maskPhoneNumber,
    isSubscriptionActive,
    paymentPending,
    handleSubscriptionPayment,
    handleLogout,
    styles
  });

  if (authFlowElement) {
    return authFlowElement;
  }

  // ─── 13. Main Dashboard Layout Shell ───
  return (
    <div style={styles.dashboardContainer}>
      <style>
        {`
          .sidebar-btn { transition: all 0.3s ease; margin-bottom: 6px; }
          .sidebar-btn:hover { transform: translateX(8px); background-color: #f1f5f9; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
          .sidebar-btn-active { transform: translateX(8px); background-color: #ecfdf5; box-shadow: 0 4px 6px -1px rgba(16,185,129,0.1); }
          
          .premium-hover-card { transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1); }
          .premium-hover-card:hover { transform: translateY(-8px); box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04); }
          
          .sticky-top-nav {
            position: sticky;
            top: 0;
            z-index: 100;
            background-color: rgba(255, 255, 255, 0.95);
            backdrop-filter: blur(10px);
          }
        `}
      </style>

      {isOffline && (
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: '#ef4444', color: 'white', textAlign: 'center', padding: '12px', fontWeight: 'bold', zIndex: 9999, boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
          ⚠️ ኢንተርኔት ተቋርጧል (Offline Mode)! እባክዎ የኔትወርክ ግንኙነትዎን ያረጋግጡ።
        </div>
      )}

      {/* ─── Modern Light Executive Sidebar Navigation ─── */}
      <div style={styles.sidebar}>
        <div style={styles.sidebarHeader}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ 
              width: '44px', 
              height: '44px', 
              borderRadius: '14px', 
              background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)', 
              display: 'flex', 
              justifyContent: 'center', 
              alignItems: 'center', 
              boxShadow: '0 4px 14px -2px rgba(2, 132, 199, 0.4)',
              overflow: 'hidden'
            }}>
              {schoolData?.logoUrl ? (
                <img src={schoolData.logoUrl} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <img src="/arada_logo_transparent.svg" alt="Arada Edu" style={{ width: '85%', height: '85%', objectFit: 'contain' }} />
              )}
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '20px', color: '#0f172a', fontWeight: '900', letterSpacing: '-0.5px' }}>
                Arada<span style={{ color: '#0284c7' }}> Edu</span>
              </h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                <span className="live-pulse-dot" style={{ width: '6px', height: '6px' }}></span>
                <span style={{ fontSize: '11px', color: '#059669', fontWeight: '800', letterSpacing: '0.4px' }}>
                  CAMPUS ACTIVE
                </span>
              </div>
            </div>
          </div>
          <div style={{ marginTop: '12px', padding: '6px 12px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '10.5px', color: '#64748b', fontWeight: '800', letterSpacing: '0.5px' }}>CAMPUS ID:</span>{' '}
            <span style={{ fontSize: '11px', color: '#0284c7', fontWeight: '800', fontFamily: 'monospace' }}>{schoolId || 'campus_alto_01'}</span>
          </div>
        </div>

        <div style={styles.menuLabel}>ዋና ዋና ሞጁሎች (Modules)</div>

        <div className="custom-sidebar-scroll" style={styles.menuList}>
          <button 
            className={`executive-sidebar-btn ${activeTab === 'dashboard' ? 'executive-sidebar-btn-active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <LayoutDashboard size={21} color={activeTab === 'dashboard' ? '#ffffff' : '#64748b'} />
            <span>ዳሽቦርድ (Dashboard)</span>
          </button>
          
          <button 
            className={`executive-sidebar-btn ${activeTab === 'classes' ? 'executive-sidebar-btn-active' : ''}`}
            onClick={() => setActiveTab('classes')}
          >
            <GraduationCap size={21} color={activeTab === 'classes' ? '#ffffff' : '#64748b'} />
            <span>ክፍሎች (Classes)</span>
          </button>
          
          <button 
            className={`executive-sidebar-btn ${activeTab === 'teachers' ? 'executive-sidebar-btn-active' : ''}`}
            onClick={() => setActiveTab('teachers')}
          >
            <Users size={21} color={activeTab === 'teachers' ? '#ffffff' : '#64748b'} />
            <span>መምህራን (Staff / Teachers)</span>
          </button>
          
          <button 
            className={`executive-sidebar-btn ${activeTab === 'parents' ? 'executive-sidebar-btn-active' : ''}`}
            onClick={() => setActiveTab('parents')}
          >
            <UserCheck size={21} color={activeTab === 'parents' ? '#ffffff' : '#64748b'} />
            <span>ወላጆች (Parents)</span>
          </button>
          
          <button 
            className={`executive-sidebar-btn ${activeTab === 'students' ? 'executive-sidebar-btn-active' : ''}`}
            onClick={() => setActiveTab('students')}
          >
            <Users size={21} color={activeTab === 'students' ? '#ffffff' : '#64748b'} />
            <span>ተማሪዎች (Students)</span>
          </button>
          
          <button 
            className={`executive-sidebar-btn ${activeTab === 'guards' ? 'executive-sidebar-btn-active' : ''}`}
            onClick={() => setActiveTab('guards')}
          >
            <Shield size={21} color={activeTab === 'guards' ? '#ffffff' : '#64748b'} />
            <span>በረኞች (Guards / Security)</span>
          </button>
          
          <button 
            className={`executive-sidebar-btn ${activeTab === 'attendance' ? 'executive-sidebar-btn-active' : ''}`}
            onClick={() => setActiveTab('attendance')}
          >
            <DoorOpen size={21} color={activeTab === 'attendance' ? '#ffffff' : '#64748b'} />
            <span>አቴንዳንስና በር (Gate & Attendance)</span>
          </button>
          
          <button 
            className={`executive-sidebar-btn ${activeTab === 'finance' ? 'executive-sidebar-btn-active' : ''}`}
            onClick={() => setActiveTab('finance')}
          >
            <CreditCard size={21} color={activeTab === 'finance' ? '#ffffff' : '#64748b'} />
            <span>ፋይናንስና ክፍያ (Fee & Finance)</span>
          </button>
          
          <button 
            className={`executive-sidebar-btn ${activeTab === 'transport' ? 'executive-sidebar-btn-active' : ''}`}
            onClick={() => setActiveTab('transport')}
          >
            <Bus size={21} color={activeTab === 'transport' ? '#ffffff' : '#64748b'} />
            <span>የትራንስፖርት ሰርቪስ (Transport)</span>
          </button>
          
          <button 
            className={`executive-sidebar-btn ${activeTab === 'exams' ? 'executive-sidebar-btn-active' : ''}`}
            onClick={() => setActiveTab('exams')}
          >
            <FileSpreadsheet size={21} color={activeTab === 'exams' ? '#ffffff' : '#64748b'} />
            <span>የውጤት መዝገብ (Master Roster)</span>
          </button>
          
          <button 
            className={`executive-sidebar-btn ${activeTab === 'library' ? 'executive-sidebar-btn-active' : ''}`}
            onClick={() => setActiveTab('library')}
          >
            <BookMarked size={21} color={activeTab === 'library' ? '#ffffff' : '#64748b'} />
            <span>ቤተ-መጽሐፍት (Library)</span>
          </button>
          
          <button 
            className={`executive-sidebar-btn ${activeTab === 'news' ? 'executive-sidebar-btn-active' : ''}`}
            onClick={() => setActiveTab('news')}
          >
            <Bell size={21} color={activeTab === 'news' ? '#ffffff' : '#64748b'} />
            <span>ዜናና ማስታወቂያ (News & Notice)</span>
          </button>

          <button 
            className={`executive-sidebar-btn ${activeTab === 'settings' ? 'executive-sidebar-btn-active' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            <Sliders size={21} color={activeTab === 'settings' ? '#ffffff' : '#64748b'} />
            <span>ቅንብሮች (Settings & Rules)</span>
          </button>
        </div>
        
        <button 
          className="executive-sidebar-btn" 
          style={styles.logoutBtn} 
          onClick={handleLogout}
        >
          <LogOut size={18} color="#dc2626" />
          <span style={{ fontWeight: '800', color: '#dc2626' }}>ስርዓቱን ዝጋ (Logout)</span>
        </button>
      </div>

      {/* ─── Main Content Area ─── */}
      <div style={styles.mainContent}>
        {/* Frosted Sticky Top Navigation Bar */}
        <div style={styles.topNavBar}>
          <div style={styles.topSearchBar}>
            <Search size={16} color="#94a3b8" />
            <input 
              type="text" 
              placeholder="ተማሪ፣ መምህር ወይም መረጃ ይፈልጉ..." 
              style={styles.topSearchInput} 
            />
            <span style={{ fontSize: '10px', backgroundColor: '#e2e8f0', color: '#64748b', padding: '2px 6px', borderRadius: '4px', fontWeight: '800', letterSpacing: '0.5px' }}>
              ⌘K
            </span>
          </div>

          <div style={styles.topNavRight}>
            <div style={styles.dateTimeBadge}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: '#475569', fontWeight: '600' }}>
                <Calendar size={15} color="#64748b" />
                <span>{formattedDate}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: '#0284c7', fontWeight: '800', backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', padding: '4px 10px', borderRadius: '8px' }}>
                <Clock size={14} color="#0284c7" />
                <span>{formattedTime}</span>
              </div>
            </div>

            <button style={styles.iconButton} title="Notifications">
              <Bell size={18} color="#475569" />
              <span style={styles.notificationDot}>3</span>
            </button>

            <div style={styles.profileDropdown}>
              <div style={styles.avatar}>
                {directorName.charAt(0) || 'D'}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '13.5px', fontWeight: '800', color: '#0f172a', lineHeight: '1' }}>
                    {directorName}
                  </span>
                  <span className="live-pulse-dot" style={{ width: '6px', height: '6px' }}></span>
                </div>
                <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '600', marginTop: '3px' }}>Campus Director</span>
              </div>
            </div>
          </div>
        </div>

        {isFetchingData && (
          <div style={{ backgroundColor: '#e0f2fe', color: '#0284c7', padding: '12px', borderRadius: '8px', marginBottom: '20px', textAlign: 'center', fontWeight: 'bold', border: '1px solid #bae6fd' }}>
            ⏳ የትምህርት ቤቱን መረጃዎች ከዳታቤዝ በማምጣት ላይ ነው... እባክዎ ይጠብቁ!
          </div>
        )}
        
        {/* 1. Dashboard View */}
        {activeTab === 'dashboard' && (
          <DirectorDashboardView
            schoolId={schoolId}
            schoolName={schoolName}
            schoolData={schoolData}
            students={students}
            teachers={teachers}
            classes={classes}
            parents={parents}
            feedbacks={feedbacks}
            totalSchoolRevenue={totalSchoolRevenue}
            paymentsHistory={paymentsHistory}
            schoolEvents={schoolEvents}
            setSchoolEvents={setSchoolEvents}
            fetchAllData={fetchAllData}
            setActiveTab={setActiveTab}
            styles={styles}
          />
        )}
        
        {/* 2. Classes Manager */}
        {activeTab === 'classes' && (
          <ClassManager 
            schoolId={schoolId} 
            classes={classes} 
            teachers={teachers} 
            students={students}
            fetchAllData={fetchAllData} 
            schoolData={schoolData}
            schoolName={schoolName}
          />
        )}

        {/* 3. Teachers / Staff Manager */}
        {activeTab === 'teachers' && (
          <StaffManager 
            schoolId={schoolId} 
            schoolName={schoolName} 
            schoolData={schoolData}
            teachers={teachers} 
            students={students}
            fetchAllData={fetchAllData} 
            feedbacks={feedbacks} 
            classes={classes}
            directorId={directorId}
            directorName={directorName}
          />
        )}

        {/* 4. Parents Manager */}
        {activeTab === 'parents' && (
          <DirectorParentsManager
            parents={parents}
            schoolId={schoolId}
            parentsSearchTerm={parentsSearchTerm}
            setParentsSearchTerm={setParentsSearchTerm}
            lastParentDoc={lastParentDoc}
            isLoadingParents={isLoadingParents}
            fetchParentsBackend={fetchParentsBackend}
            handleAddUser={handleAddUser}
            isSubmitting={isSubmitting}
            students={students}
            classes={classes}
            directorId={directorId}
            directorName={directorName}
            schoolName={schoolName}
            schoolData={schoolData}
            fetchAllData={fetchAllData}
            styles={styles}
          />
        )}

        {/* 4.5 Guards Manager */}
        {activeTab === 'guards' && (
          <DirectorGuardsManager
            guards={guards}
            handleAddUser={handleAddUser}
            isSubmitting={isSubmitting}
            styles={styles}
          />
        )}

        {/* 5. Students Manager */}
        {activeTab === 'students' && (
          <StudentManager 
            schoolId={schoolId} 
            classes={classes} 
            parents={parents} 
            students={students} 
            fetchAllData={fetchAllData} 
            schoolData={schoolData}
            schoolName={schoolName}
          />
        )}

        {/* 6. Finance & Audit Control Center */}
        {activeTab === 'finance' && (
          <DirectorFinanceManager
            schoolId={schoolId}
            directorId={directorId}
            directorName={directorName}
            students={students}
            paymentsHistory={paymentsHistory}
            totalSchoolRevenue={totalSchoolRevenue}
            totalVoidedAmount={totalVoidedAmount}
            validPayments={validPayments}
            fetchAllData={fetchAllData}
            schoolData={schoolData}
            styles={styles}
          />
        )}

        {/* 7. News & Notice */}
        {activeTab === 'news' && (
          <NewsManager 
            schoolId={schoolId} 
            authorId={directorId || tempUserDoc?.id || 'director_id'}
            authorName={schoolName}
          />
        )}

        {/* 8. Gate & Attendance */}
        {activeTab === 'attendance' && (
          <AttendanceManager 
            schoolId={schoolId}
            classes={classes}
            students={students}
            fetchAllData={fetchAllData}
          />
        )}

        {/* 9. Transport & Buses */}
        {activeTab === 'transport' && (
          <TransportManager 
            schoolId={schoolId}
            students={students}
          />
        )}

        {/* 10. Library Manager */}
        {activeTab === 'library' && (
          <LibraryManager 
            schoolId={schoolId}
            students={students}
          />
        )}

        {/* 11. Master Roster / Exams */}
        {activeTab === 'exams' && (
          <DirectorRosterView 
            schoolId={schoolId}
            classes={classes}
          />
        )}

        {/* 12. School Settings & Controls Center */}
        {activeTab === 'settings' && (
          <SchoolSettingsManager
            schoolId={schoolId}
            schoolData={schoolData}
            schoolName={schoolName}
            fetchAllData={fetchAllData}
            students={students}
            classes={classes}
            styles={styles}
          />
        )}
      </div>
    </div>
  );
}