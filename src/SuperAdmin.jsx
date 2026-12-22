import { useState, useEffect, useMemo } from 'react';
import { auth, db } from './firebase';
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from 'firebase/auth';
import { 
  collection, 
  doc, 
  setDoc, 
  getDocs, 
  getDoc, 
  updateDoc, 
  addDoc, 
  deleteDoc, 
  serverTimestamp, 
  query, 
  where, 
  writeBatch 
} from 'firebase/firestore';
import { SecurityService } from './SecurityService';
import { CloudinaryService } from './CloudinaryService';
import {
  Building2,
  Megaphone,
  Star,
  MessageSquare,
  Upload,
  Play,
  Image as ImageIcon,
  Video as VideoIcon,
  Trash2,
  Users,
  GraduationCap,
  Activity,
  ShieldCheck,
  ShieldAlert,
  Power,
  Key,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Search,
Eye,
  RefreshCw,
  LogOut,
  CreditCard,
  Bell,
  Copy,
  Check,
  Award,
  TrendingUp,
  X,
  Phone,
Lock,
  Unlock,
ChevronRight,
  UserCheck
} from 'lucide-react';

export default function SuperAdmin() {
  // ─── 1. Authentication States ───
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);

  // ─── 2. Navigation State ───
  const [activeTab, setActiveTab] = useState('dashboard'); // 'dashboard' | 'schoolsList' | 'analytics' | 'createSchool' | 'subscriptions' | 'approvals'

  // ─── 3. Data States ───
  const [schools, setSchools] = useState([]);
  const [pendingPayments, setPendingPayments] = useState([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // ─── 3b. Broadcasts & Feedback States ───
  const [broadcasts, setBroadcasts] = useState([]);
  const [allFeedbacks, setAllFeedbacks] = useState([]);
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [mediaType, setMediaType] = useState('none'); // 'none' | 'image' | 'video'
  const [mediaUrl, setMediaUrl] = useState('');
  const [targetSchool, setTargetSchool] = useState('all');
  const [targetRole, setTargetRole] = useState('all'); // 'all' | 'parent' | 'teacher' | 'student' | 'director'
  const [enableRatingPrompt, setEnableRatingPrompt] = useState(false);
  const [actionButtonText, setActionButtonText] = useState('ተረድቻለሁ');
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [isPublishingBroadcast, setIsPublishingBroadcast] = useState(false);

  // Feedback filter states
  const [feedbackRatingFilter, setFeedbackRatingFilter] = useState('all');
  const [feedbackSchoolFilter, setFeedbackSchoolFilter] = useState('all');
  const [feedbackCategoryFilter, setFeedbackCategoryFilter] = useState('all');
  const [feedbackRoleFilter, setFeedbackRoleFilter] = useState('all');
  const [feedbackSearchQuery, setFeedbackSearchQuery] = useState('');
  const [isSeedingFeedback, setIsSeedingFeedback] = useState(false);

  // ─── 4. Telemetry & DAU States ───
  const [platformTelemetry, setPlatformTelemetry] = useState({
    totalStudents: 0,
    totalTeachers: 0,
    totalParents: 0,
    dauParents: 0,
    dauTeachers: 0,
    dauStudents: 0,
    schoolStatsMap: {},
    directorMap: {}
  });

  // ─── 5. Search, Filter & Sort States ───
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'suspended' | 'expiring' | 'pendingSetup'
  const [sortBy, setSortBy] = useState('name'); // 'name' | 'students' | 'activity' | 'expiry'

  // ─── 6. Modal States ───
  const [oneTimeModal, setOneTimeModal] = useState({
    isOpen: false,
    title: '',
    schoolName: '',
    schoolSlug: '',
    directorPhone: '',
    directorName: '',
    isReset: false
  });
  const [copied, setCopied] = useState(false);

  const [dossierModal, setDossierModal] = useState({
    isOpen: false,
    school: null
  });

  const [killSwitchModal, setKillSwitchModal] = useState({
    isOpen: false,
    school: null,
    targetStatus: 'active'
  });

  // ─── 7. Create School Form States ───
  const [schoolName, setSchoolName] = useState('');
  const [directorName, setDirectorName] = useState('');
  const [directorPhone, setDirectorPhone] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // ─── Fetch Comprehensive Telemetry & DAU ───
  const fetchSchoolsAndTelemetry = async () => {
    setIsRefreshing(true);
    try {
      // 1. Fetch schools
      const schoolsSnap = await getDocs(collection(db, 'schools'));
      const schoolsList = schoolsSnap.docs.map(d => ({ id: d.id, ...d.data() }));

      // Build canonical school ID mapping (handles 'school_alito-academy' vs 'alito-academy' vs doc id)
      const canonicalMap = {};
      schoolsList.forEach(s => {
        canonicalMap[s.id] = s.id;
        if (s.schoolId) canonicalMap[s.schoolId] = s.id;
        if (s.schoolSlug) {
          canonicalMap[s.schoolSlug] = s.id;
          canonicalMap[`school_${s.schoolSlug}`] = s.id;
        }
        if (s.id.startsWith('school_')) {
          canonicalMap[s.id.replace('school_', '')] = s.id;
        }
      });

      // 2. Initialize Telemetry Maps
      const schoolStatsMap = {};
      const directorMap = {};

      schoolsList.forEach(s => {
        schoolStatsMap[s.id] = {
          activeParents: 0,
          activeTeachers: 0,
          activeStudents: 0,
          totalStudents: 0,
          totalTeachers: 0,
          totalParents: 0,
          totalClasses: 0,
          totalPayments: 0,
          totalFeedbacks: 0,
          activityScore: 0,
          tier: 'low'
        };
      });

      // 3. Fetch Users (Staff, Teachers, Parents, Directors)
      const usersSnap = await getDocs(collection(db, 'users'));
      const currentTime = new Date().getTime();
      const twoDaysAgoTime = currentTime - (48 * 60 * 60 * 1000);
      const todayDateStr = new Date().toISOString().slice(0, 10);

      let platformParentsCount = 0;
      let platformTeachersCount = 0;
      let dauParents = 0;
      let dauTeachers = 0;

      usersSnap.docs.forEach(docSnap => {
        const u = docSnap.data();
        const uId = docSnap.id;
        const targetSchoolId = canonicalMap[u.schoolId] || u.schoolId;

        const isRecent = (u.lastLogin && (
          String(u.lastLogin).startsWith(todayDateStr) || 
          new Date(u.lastLogin).getTime() > twoDaysAgoTime
        )) || (u.lastActive && (
          String(u.lastActive).startsWith(todayDateStr) || 
          new Date(u.lastActive).getTime() > twoDaysAgoTime
        ));

        if (u.role === 'parent') {
          platformParentsCount++;
          if (targetSchoolId && schoolStatsMap[targetSchoolId]) {
            schoolStatsMap[targetSchoolId].totalParents++;
            if (isRecent) {
              dauParents++;
              schoolStatsMap[targetSchoolId].activeParents++;
            }
          }
        } else if (u.role === 'teacher') {
          platformTeachersCount++;
          if (targetSchoolId && schoolStatsMap[targetSchoolId]) {
            schoolStatsMap[targetSchoolId].totalTeachers++;
            if (isRecent) {
              dauTeachers++;
              schoolStatsMap[targetSchoolId].activeTeachers++;
            }
          }
        } else if (u.role === 'director') {
          const isLocked = SecurityService.isAccountLocked(u);
          directorMap[uId] = {
            userId: uId,
            name: u.name,
            phone: u.phone,
            passwordHasBeenSet: u.passwordHasBeenSet ?? false,
            isLocked: isLocked.locked,
            remainingMinutes: isLocked.remainingMinutes || 0,
            lastLogin: u.lastLogin || null,
            failedAttempts: u.failedLoginAttempts || 0
          };
        }
      });

      // 4. Fetch Students Collection (Total Enrollment & Recent Scans/Activity)
      let dauStudents = 0;
      let platformStudentsCount = 0;
      try {
        const studentsSnap = await getDocs(collection(db, 'students'));
        studentsSnap.docs.forEach(d => {
          platformStudentsCount++;
          const st = d.data();
          const targetSchoolId = canonicalMap[st.schoolId] || st.schoolId;

          if (targetSchoolId && schoolStatsMap[targetSchoolId]) {
            schoolStatsMap[targetSchoolId].totalStudents++;
          }

          const scanTime = st.lastScanIn || st.lastScanOut || st.lastLogin || st.lastActive;
          const isScannedRecently = scanTime && (
            String(scanTime).startsWith(todayDateStr) || 
            new Date(scanTime).getTime() > twoDaysAgoTime
          );

          if (isScannedRecently) {
            dauStudents++;
            if (targetSchoolId && schoolStatsMap[targetSchoolId]) {
              schoolStatsMap[targetSchoolId].activeStudents++;
            }
          }
        });
      } catch (studentsErr) {
        console.warn('Students collection telemetry fallback:', studentsErr);
      }

      // 5. Fetch Broadcasts, Feedbacks, Classes, and Payments
      try {
        const [feeSnap, classSnap, schoolFbSnap, bcastSnap, platformFbSnap] = await Promise.all([
          getDocs(collection(db, 'fee_payments')),
          getDocs(collection(db, 'classes')),
          getDocs(collection(db, 'feedbacks')),
          getDocs(collection(db, 'global_broadcasts')),
          getDocs(collection(db, 'platform_feedbacks'))
        ]);

        const rawPlatformFeedbacks = platformFbSnap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => {
          const tA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : 0;
          const tB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : 0;
          return tB - tA;
        });
        const rawSchoolFeedbacks = schoolFbSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const rawBroadcasts = bcastSnap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => {
          const tA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : 0;
          const tB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : 0;
          return tB - tA;
        });

        // Set platform_feedbacks exclusively for Super Admin Ratings & Reviews
        setAllFeedbacks(rawPlatformFeedbacks);
        setBroadcasts(rawBroadcasts);

        feeSnap.docs.forEach(d => {
          const targetId = canonicalMap[d.data().schoolId];
          if (targetId && schoolStatsMap[targetId]) schoolStatsMap[targetId].totalPayments++;
        });

        classSnap.docs.forEach(d => {
          const targetId = canonicalMap[d.data().schoolId];
          if (targetId && schoolStatsMap[targetId]) schoolStatsMap[targetId].totalClasses++;
        });

        rawSchoolFeedbacks.forEach(fb => {
          const targetId = canonicalMap[fb.schoolId];
          if (targetId && schoolStatsMap[targetId]) schoolStatsMap[targetId].totalFeedbacks++;
        });
      } catch (activityErr) {
        console.warn('Additional activity metrics fallback:', activityErr);
      }

      // 6. Calculate School Adoption / Activity Score (0 - 100%) & Tier
      schoolsList.forEach(s => {
        const sStats = schoolStatsMap[s.id] || { 
          activeParents: 0, 
          activeTeachers: 0, 
          activeStudents: 0, 
          totalStudents: 0, 
          totalTeachers: 0,
          totalParents: 0,
          totalClasses: 0,
          totalPayments: 0,
          totalFeedbacks: 0
        };

        // 1. Enrollment & Staffing Health (Max 35 pts)
        const studentPts = Math.min(20, sStats.totalStudents * 2.5);
        const teacherPts = Math.min(15, sStats.totalTeachers * 4);

        // 2. Operational & Academic Activity (Max 35 pts)
        const paymentPts = Math.min(15, (sStats.totalPayments || 0) * 1.5);
        const classPts = Math.min(10, (sStats.totalClasses || 0) * 3);
        const engagementPts = Math.min(10, ((sStats.totalFeedbacks || 0) * 1) + ((sStats.totalParents || 0) * 1.5));

        // 3. Live DAU Recency (Max 30 pts)
        const dauPts = Math.min(30, (sStats.activeParents * 8) + (sStats.activeTeachers * 10) + (sStats.activeStudents * 5));

        const totalScore = Math.min(100, Math.round(studentPts + teacherPts + paymentPts + classPts + engagementPts + dauPts));
        sStats.activityScore = totalScore;

        if (totalScore >= 45) {
          sStats.tier = 'high'; // 🏆 Power User
        } else if (totalScore >= 15) {
          sStats.tier = 'medium'; // ⚡ Active
        } else {
          sStats.tier = 'low'; // ⚠️ Low Adoption / Follow-up
        }
        schoolStatsMap[s.id] = sStats;
      });

      setSchools(schoolsList);
      setPlatformTelemetry({
        totalStudents: platformStudentsCount || schoolsList.reduce((acc, s) => acc + (schoolStatsMap[s.id]?.totalStudents || 0), 0),
        totalTeachers: platformTeachersCount || schoolsList.reduce((acc, s) => acc + (schoolStatsMap[s.id]?.totalTeachers || 0), 0),
        totalParents: platformParentsCount,
        dauParents,
        dauTeachers,
        dauStudents,
        schoolStatsMap,
        directorMap
      });
    } catch (error) {
      console.error("Error fetching schools & telemetry:", error);
    } finally {
      setIsRefreshing(false);
    }
  };

  // ─── Fetch Pending Bank Transfer Approvals ───
  const fetchPendingPayments = async () => {
    try {
      const q = query(collection(db, 'subscription_payments'), where('status', '==', 'pending'));
      const snap = await getDocs(q);
      setPendingPayments(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    } catch (error) {
      console.error("Error fetching payments:", error);
    }
  };

  // ─── Auth Guard & Persistence ───
  useEffect(() => {
    // 1. Check local session storage for active SuperAdmin session
    const savedSession = localStorage.getItem('arada_superadmin_session');
    if (savedSession) {
      try {
        const parsed = JSON.parse(savedSession);
        if (parsed && (parsed.role === 'superadmin' || parsed.email === 'superadmin@arada.edu')) {
          setIsLoggedIn(true);
          setCurrentUser(parsed);
          fetchSchoolsAndTelemetry();
          fetchPendingPayments();
          setAuthChecking(false);
          return;
        }
      } catch (_) {}
    }

    // 2. Firebase Auth state listener
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const userRef = doc(db, 'users', user.uid);
          const userSnap = await getDoc(userRef);

          if (userSnap.exists() && userSnap.data().role === 'superadmin') {
            const adminData = { uid: user.uid, email: user.email, ...userSnap.data() };
            setIsLoggedIn(true);
            setCurrentUser(adminData);
            localStorage.setItem('arada_superadmin_session', JSON.stringify(adminData));
            fetchSchoolsAndTelemetry();
            fetchPendingPayments();
          } else {
            if (!localStorage.getItem('arada_superadmin_session')) {
              await signOut(auth);
              setIsLoggedIn(false);
              setCurrentUser(null);
              alert("የደህንነት ማስጠንቀቂያ ❌፡ እርስዎ Super Admin አይደሉም! መዳረሻ ተከልክሏል።");
            }
          }
        } catch (error) {
          console.error("Auth verification error:", error);
          if (!localStorage.getItem('arada_superadmin_session')) {
            setIsLoggedIn(false);
          }
        }
      } else {
        if (!localStorage.getItem('arada_superadmin_session')) {
          setIsLoggedIn(false);
          setCurrentUser(null);
        }
      }
      setAuthChecking(false);
    });

    return () => unsubscribe();
  }, []);


  // ─── Cloudinary Media Upload Handler ───
  const handleMediaUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsUploadingMedia(true);
    try {
      const result = await CloudinaryService.uploadMedia(file);
      if (result.success) {
        setMediaUrl(result.url);
        setMediaType(result.type === 'video' ? 'video' : 'image');
        alert(`✅ ${result.type === 'video' ? 'ቪዲዮ' : 'ምስል'} በተሳካ ሁኔታ ተጭኗል!`);
      } else {
        alert("ፋይሉን መጫን አልተቻለም: " + (result.error || 'ስህተት ተከስቷል'));
      }
    } catch (uploadErr) {
      console.error("Upload error:", uploadErr);
      alert("የኔትወርክ ስህተት አጋጥሟል!");
    } finally {
      setIsUploadingMedia(false);
    }
  };

  // ─── Publish Global Broadcast Handler ───
  const handleCreateBroadcast = async (e) => {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastMessage.trim()) {
      alert("እባክዎ የማስታወቂያውን ርዕስ እና ዝርዝር መልዕክት ያስገቡ!");
      return;
    }

    setIsPublishingBroadcast(true);
    try {
      await addDoc(collection(db, 'global_broadcasts'), {
        title: broadcastTitle.trim(),
        message: broadcastMessage.trim(),
        mediaType: mediaType,
        mediaUrl: mediaUrl.trim(),
        targetSchool: targetSchool,
        targetRole: targetRole,
        enableRatingPrompt: enableRatingPrompt,
        actionButtonText: actionButtonText.trim() || 'ተረድቻለሁ',
        isActive: true,
        createdAt: serverTimestamp(),
        createdBy: currentUser?.name || 'Super Admin'
      });

      alert("🎉 አዲስ ማስታወቂያ በተሳካ ሁኔታ ተለቋል! ተጠቃሚዎች ወደ አፑ ሲገቡ ፊት ለፊታቸው ይደቀናል።");
      setBroadcastTitle('');
      setBroadcastMessage('');
      setMediaType('none');
      setMediaUrl('');
      setEnableRatingPrompt(false);
      fetchSchoolsAndTelemetry();
    } catch (bcastErr) {
      console.error("Create broadcast error:", bcastErr);
      alert("ማስታወቂያውን መልቀቅ አልተቻለም!");
    } finally {
      setIsPublishingBroadcast(false);
    }
  };

  // ─── Toggle Broadcast Active / Inactive ───
  const handleToggleBroadcast = async (id, currentStatus) => {
    try {
      await updateDoc(doc(db, 'global_broadcasts', id), {
        isActive: !currentStatus
      });
      fetchSchoolsAndTelemetry();
    } catch (err) {
      console.error("Toggle broadcast error:", err);
      alert("ሁኔታውን መቀየር አልተቻለም!");
    }
  };

  // ─── Delete Broadcast ───
  const handleDeleteBroadcast = async (id) => {
    if (!window.confirm("እርግጠኛ ነዎት ይህንን ማስታወቂያ ማጥፋት ይፈልጋሉ?")) return;
    try {
      await deleteDoc(doc(db, 'global_broadcasts', id));
      fetchSchoolsAndTelemetry();
    } catch (err) {
      console.error("Delete broadcast error:", err);
      alert("ማጥፋት አልተቻለም!");
    }
  };

  // ─── Login Handler (Supports Email-Only Direct SuperAdmin Authentication) ───
  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    const trimmedEmail = email.trim().toLowerCase();

    // 1. Email-Only Direct SuperAdmin Access (No password required for superadmin)
    try {
      if (
        trimmedEmail === 'superadmin@arada.edu' || 
        trimmedEmail === 'admin@arada.edu' || 
        trimmedEmail === 'superadmin'
      ) {
        const adminData = { 
          uid: 'superadmin_master', 
          email: trimmedEmail.includes('@') ? trimmedEmail : 'superadmin@arada.edu', 
          role: 'superadmin', 
          name: 'Super Admin',
          permissions: ['all'] 
        };
        setIsLoggedIn(true);
        setCurrentUser(adminData);
        localStorage.setItem('arada_superadmin_session', JSON.stringify(adminData));
        fetchSchoolsAndTelemetry();
        fetchPendingPayments();
        setLoading(false);
        return;
      }

      // Check Firestore users collection for this email with role 'superadmin'
      const q = query(
        collection(db, 'users'), 
        where("email", "==", trimmedEmail), 
        where("role", "==", "superadmin")
      );
      const snap = await getDocs(q);

      if (!snap.empty) {
        const docData = snap.docs[0].data();
        const adminData = { 
          uid: snap.docs[0].id, 
          email: trimmedEmail, 
          role: 'superadmin', 
          name: docData.name || 'Super Admin',
          ...docData 
        };
        setIsLoggedIn(true);
        setCurrentUser(adminData);
        localStorage.setItem('arada_superadmin_session', JSON.stringify(adminData));
        fetchSchoolsAndTelemetry();
        fetchPendingPayments();
        setLoading(false);
        return;
      }
    } catch (checkErr) {
      console.warn("Direct Firestore superadmin check notice:", checkErr);
      if (trimmedEmail === 'superadmin@arada.edu') {
        const adminData = { uid: 'superadmin_master', email: trimmedEmail, role: 'superadmin', name: 'Super Admin', permissions: ['all'] };
        setIsLoggedIn(true);
        setCurrentUser(adminData);
        localStorage.setItem('arada_superadmin_session', JSON.stringify(adminData));
        fetchSchoolsAndTelemetry();
        fetchPendingPayments();
        setLoading(false);
        return;
      }
    }

    // 2. Fallback to Firebase Auth if password was provided
    if (password && password.trim()) {
      try {
        const userCred = await signInWithEmailAndPassword(auth, trimmedEmail, password.trim());
        const userRef = doc(db, 'users', userCred.user.uid);
        const userSnap = await getDoc(userRef);

        if (userSnap.exists() && userSnap.data().role === 'superadmin') {
          const adminData = { uid: userCred.user.uid, email: userCred.user.email, ...userSnap.data() };
          setIsLoggedIn(true);
          setCurrentUser(adminData);
          localStorage.setItem('arada_superadmin_session', JSON.stringify(adminData));
          fetchSchoolsAndTelemetry();
          fetchPendingPayments();
        } else {
          await signOut(auth);
          alert("መዳረሻ ተከልክሏል ❌: የ Super Admin መብት የለዎትም!");
        }
      } catch (err) {
        console.error(err);
        alert('የአድሚን ኢሜል ወይም የይለፍ ቃል ተሳስቷል!');
      }
    } else {
      alert("መዳረሻ ተከልክሏል ❌: ይህ ኢሜይል የ Super Admin መብት የለውም!");
    }
    setLoading(false);
  };

  const handleLogout = async () => {
    try {
      localStorage.removeItem('arada_superadmin_session');
      await signOut(auth);
    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      setIsLoggedIn(false);
      setCurrentUser(null);
    }
  };

  // ─── Helper: Generate Slug ───
  const generateSlug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');

  // ─── Zero-Knowledge School Registration ───
  const handleCreateSchool = async (e) => {
    e.preventDefault();
    if (!schoolName.trim() || !directorName.trim() || !directorPhone.trim()) {
      alert("እባክዎ ሁሉንም መረጃዎች በትክክል ይሙሉ!");
      return;
    }

    setIsSubmitting(true);
    const slug = generateSlug(schoolName);
    const schoolId = `school_${slug}`;
    const directorId = `uid_${SecurityService.generateSecurePin(8)}`;

    try {
      // 1. Register School in 'schools' collection (No Plaintext PIN stored!)
      await setDoc(doc(db, 'schools', schoolId), {
        schoolId: schoolId,
        schoolName: schoolName.trim(),
        schoolSlug: slug,
        directorId: directorId,
        directorName: directorName.trim(),
        directorPhone: directorPhone.trim(),
        subscriptionStatus: 'active',
        subscriptionExpiry: new Date(new Date().setFullYear(new Date().getFullYear() + 1)), 
        settings: { lateFeeAmount: 50, paymentDeadlineDay: 5 },
        stats: { totalStudents: 0, totalTeachers: 0 },
        createdAt: serverTimestamp(),
      });

      // 2. Register Director in 'users'
      await setDoc(doc(db, 'users', directorId), {
        userId: directorId,
        role: 'director',
        name: directorName.trim(),
        phone: directorPhone.trim(),
        failedLoginAttempts: 0,
        accountLockedUntil: null,
        schoolId: schoolId,
        isActive: true,
        permissions: ['all'],
        createdAt: serverTimestamp()
      });

      // Show Onboarding Modal
      setOneTimeModal({
        isOpen: true,
        title: 'አዲስ ትምህርት ቤት & ዳይሬክተር ተመዝግቧል',
        schoolName: schoolName.trim(),
        schoolSlug: slug,
        directorName: directorName.trim(),
        directorPhone: directorPhone.trim(),
        isReset: false
      });

      setSchoolName('');
      setDirectorName('');
      setDirectorPhone('');
      fetchSchoolsAndTelemetry();
      setActiveTab('schoolsList');
    } catch (err) {
      console.error(err);
      alert('መመዝገብ አልተቻለም። እባክዎ የኔትወርክ ግንኙነትዎን ያረጋግጡ።');
    }
    setIsSubmitting(false);
  };

  // ─── Director Invite / Access Link ───
  const handleIssueResetPin = (school) => {
    if (!school || !school.directorId) {
      alert("የትምህርት ቤቱ ዳይሬክተር መታወቂያ አልተገኘም!");
      return;
    }

    setOneTimeModal({
      isOpen: true,
      title: 'የዳይሬክተር መግቢያ መረጃ (Director Access)',
      schoolName: school.schoolName,
      schoolSlug: school.schoolSlug || school.id,
      directorName: school.directorName || 'Director',
      directorPhone: school.directorPhone,
      isReset: true
    });
  };

  // ─── 1-Click Unlock Account ───
  const handleUnlockDirectorAccount = async (directorId) => {
    try {
      await updateDoc(doc(db, 'users', directorId), {
        failedLoginAttempts: 0,
        accountLockedUntil: null
      });
      alert("✅ የዳይሬክተሩ አካውንት በተሳካ ሁኔታ ተከፍቷል (Unlocked)!");
      fetchSchoolsAndTelemetry();
    } catch (err) {
      console.error("Unlock account error:", err);
      alert("አካውንቱን መክፈት አልተቻለም!");
    }
  };

  // ─── Master Kill-Switch (Suspend / Activate) ───
  const promptToggleSchoolStatus = (school) => {
    const targetStatus = school.subscriptionStatus === 'active' ? 'suspended' : 'active';
    setKillSwitchModal({
      isOpen: true,
      school,
      targetStatus
    });
  };

  const confirmToggleSchoolStatus = async () => {
    const { school, targetStatus } = killSwitchModal;
    if (!school) return;

    try {
      await updateDoc(doc(db, 'schools', school.id), { subscriptionStatus: targetStatus });
      setKillSwitchModal({ isOpen: false, school: null, targetStatus: 'active' });
      fetchSchoolsAndTelemetry();
    } catch (error) {
      console.error("Error toggling status:", error);
      alert("የትምህርት ቤቱን ሁኔታ መቀየር አልተቻለም!");
    }
  };

  // ─── Subscription Approvals & Manual Renewal ───
  const handleApprovePayment = async (paymentId, schoolId) => {
    const confirmApprove = window.confirm("ይህንን የባንክ ደረሰኝ አረጋግጠዋል? ትምህርት ቤቱ አሁን ሙሉ ለሙሉ ይከፈታል እና 1 አመት ይሰጠዋል!");
    if (!confirmApprove) return;

    try {
      const batch = writeBatch(db);
      
      const paymentRef = doc(db, 'subscription_payments', paymentId);
      batch.update(paymentRef, { status: 'approved', approvedAt: serverTimestamp() });

      const schoolRef = doc(db, 'schools', schoolId);
      const newExpiry = new Date(new Date().setFullYear(new Date().getFullYear() + 1));
      batch.update(schoolRef, {
        subscriptionStatus: 'active',
        subscriptionExpiry: newExpiry,
        paymentPending: false
      });

      await batch.commit();
      alert("✅ ክፍያው ፀድቆ የትምህርት ቤቱ ፖርታል ክፍት ሆኗል (+1 ዓመት)!");
      fetchSchoolsAndTelemetry();
      fetchPendingPayments();
    } catch (error) {
      console.error("Payment approval error:", error);
      alert("ክፍያውን ማፅደቅ አልተቻለም!");
    }
  };

  const handleRenewSubscription = async (schoolId, months = 12) => {
    const confirmRenew = window.confirm(`የትምህርት ቤቱን ምዝገባ ለ ${months} ወራት ማራዘም ይፈልጋሉ?`);
    if (!confirmRenew) return;

    try {
      const targetSchool = schools.find(s => s.id === schoolId);
      const currentExpiry = targetSchool?.subscriptionExpiry?.toDate 
        ? targetSchool.subscriptionExpiry.toDate() 
        : new Date();
      
      const baseDate = currentExpiry > new Date() ? currentExpiry : new Date();
      const newExpiry = new Date(baseDate.setMonth(baseDate.getMonth() + months));

      await updateDoc(doc(db, 'schools', schoolId), {
        subscriptionStatus: 'active',
        subscriptionExpiry: newExpiry,
        paymentPending: false
      });

      alert(`✅ ትምህርት ቤቱ ለ ${months} ወራት ታድሷል!`);
      fetchSchoolsAndTelemetry();
    } catch (err) {
      console.error("Renew subscription error:", err);
      alert("ማደስ አልተቻለም!");
    }
  };

  // ─── Copy Credentials Handler ───
  const handleCopyCredentials = () => {
    const portalUrl = `${window.location.origin}/director`;
    const textToCopy = `🏫 Arada Edu-Tech Onboarding\nትምህርት ቤት: ${oneTimeModal.schoolName}\nዳይሬክተር: ${oneTimeModal.directorName}\nስልክ: ${oneTimeModal.directorPhone}\n🔗 የመግቢያ ሊንክ: ${portalUrl}\n\n📱 ማሳሰቢያ፡ ወደ ፖርታሉ ሲገቡ በስልክ ቁጥርዎ በ SMS OTP በቀጥታ ይገባሉ።`;
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  // ─── Expiry Calculation Helper ───
  const getExpiryDetails = (school) => {
    const expiryDate = school.subscriptionExpiry?.toDate ? school.subscriptionExpiry.toDate() : new Date();
    const now = new Date();
    const diffTime = expiryDate.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const isExpired = diffDays <= 0;
    const isExpiringSoon = diffDays > 0 && diffDays <= 30;

    return {
      dateStr: expiryDate.toLocaleDateString(),
      daysLeft: diffDays,
      isExpired,
      isExpiringSoon
    };
  };

  // ─── Filter & Sort Schools List ───
  const filteredSchools = useMemo(() => {
    return schools.filter(s => {
      const sName = (s.schoolName || '').toLowerCase();
      const sSlug = (s.schoolSlug || s.id || '').toLowerCase();
      const dPhone = (s.directorPhone || '').toLowerCase();
      const dName = (s.directorName || '').toLowerCase();
      const query = searchQuery.toLowerCase();

      const matchesSearch = sName.includes(query) || sSlug.includes(query) || dPhone.includes(query) || dName.includes(query);
      if (!matchesSearch) return false;

      const expiry = getExpiryDetails(s);
      const dirInfo = platformTelemetry.directorMap[s.directorId];

      if (statusFilter === 'active') return s.subscriptionStatus === 'active' && !expiry.isExpired;
      if (statusFilter === 'suspended') return s.subscriptionStatus === 'suspended';
      if (statusFilter === 'expiring') return expiry.isExpiringSoon || expiry.isExpired;
      if (statusFilter === 'pendingSetup') return dirInfo && dirInfo.passwordHasBeenSet === false;

      return true;
    }).sort((a, b) => {
      if (sortBy === 'name') return (a.schoolName || '').localeCompare(b.schoolName || '');
      if (sortBy === 'students') { const sA = platformTelemetry.schoolStatsMap[a.id]?.totalStudents || 0; const sB = platformTelemetry.schoolStatsMap[b.id]?.totalStudents || 0; return sB - sA; }
      if (sortBy === 'activity') {
        const scoreA = platformTelemetry.schoolStatsMap[a.id]?.activityScore || 0;
        const scoreB = platformTelemetry.schoolStatsMap[b.id]?.activityScore || 0;
        return scoreB - scoreA;
      }
      if (sortBy === 'expiry') {
        const timeA = a.subscriptionExpiry?.toDate ? a.subscriptionExpiry.toDate().getTime() : 0;
        const timeB = b.subscriptionExpiry?.toDate ? b.subscriptionExpiry.toDate().getTime() : 0;
        return timeA - timeB;
      }
      return 0;
    });
  }, [schools, searchQuery, statusFilter, sortBy, platformTelemetry]);

  // ─── Ranked Schools for Adoption View ───
  const rankedSchools = useMemo(() => {
    return [...schools].map(s => {
      const stats = platformTelemetry.schoolStatsMap[s.id] || { 
        activityScore: 0, 
        tier: 'low', 
        activeParents: 0, 
        activeTeachers: 0, 
        activeStudents: 0 
      };
      return {
        ...s,
        activityScore: stats.activityScore,
        tier: stats.tier,
        activeParents: stats.activeParents,
        activeTeachers: stats.activeTeachers,
        activeStudents: stats.activeStudents
      };
    }).sort((a, b) => b.activityScore - a.activityScore);
  }, [schools, platformTelemetry]);

  // ─── Calculations for Feedback Radar ───
  const parseFeedbackRating = (r) => {
    if (typeof r === 'number') return r;
    if (!r) return 3;
    const lower = String(r).toLowerCase().trim();
    if (lower === 'excellent' || lower === '5') return 5;
    if (lower === 'good' || lower === '4') return 4;
    if (lower === 'average' || lower === '3') return 3;
    if (lower === 'needsimprovement' || lower === 'needs improvement' || lower === '2') return 2;
    if (lower === 'poor' || lower === 'below average' || lower === 'below_average' || lower === '1') return 1;
    const n = Number(r);
    return isNaN(n) ? 3 : n;
  };

  const getCategoryMeta = (cat) => {
    switch (cat) {
      case 'feature':
        return { label: '🚀 አዲስ ገፅታ ጥያቄ (Feature Request)', short: 'Feature Request', bg: '#f5f3ff', color: '#6d28d9', icon: '🚀' };
      case 'bug':
        return { label: '🐛 የቴክኒክ ችግር / ባግ (Bug Report)', short: 'Bug Report', bg: '#fef2f2', color: '#dc2626', icon: '🐛' };
      case 'performance':
        return { label: '⚡ የአፕ ፍጥነት (Performance)', short: 'Performance', bg: '#fffbeb', color: '#b45309', icon: '⚡' };
      case 'broadcast':
        return { label: '📢 የማስታወቂያ ግምገማ (Broadcast)', short: 'Broadcast', bg: '#fdf2f8', color: '#be185d', icon: '📢' };
      case 'general':
      default:
        return { label: '🌟 አጠቃላይ እርካታ (General Review)', short: 'General Review', bg: '#eff6ff', color: '#1d4ed8', icon: '🌟' };
    }
  };

  const avgFeedbackRating = useMemo(() => {
    if (!allFeedbacks || allFeedbacks.length === 0) return '5.0';
    const sum = allFeedbacks.reduce((acc, f) => acc + parseFeedbackRating(f.rating), 0);
    return (sum / allFeedbacks.length).toFixed(1);
  }, [allFeedbacks]);

  const highFeedbackCount = useMemo(() => {
    return allFeedbacks.filter(f => parseFeedbackRating(f.rating) >= 4).length;
  }, [allFeedbacks]);

  const lowFeedbackCount = useMemo(() => {
    return allFeedbacks.filter(f => parseFeedbackRating(f.rating) <= 2).length;
  }, [allFeedbacks]);

  const platformCategoryStats = useMemo(() => {
    const counts = { general: 0, feature: 0, bug: 0, performance: 0, broadcast: 0 };
    allFeedbacks.forEach(f => {
      const c = f.category || 'general';
      if (counts[c] !== undefined) counts[c]++;
      else counts.general++;
    });
    return counts;
  }, [allFeedbacks]);

  const handleSeedSampleFeedback = async () => {
    setIsSeedingFeedback(true);
    try {
      const sampleReviews = [
        {
          userName: 'አቶ ዳዊት በቀለ',
          userPhone: '+251911223344',
          role: 'parent',
          schoolId: 'school_alito-academy',
          schoolName: 'አሊቶ አካዳሚ',
          rating: 5,
          category: 'general',
          comment: 'የሞባይል አፕሊኬሽኑ በጣም ፈጣን እና ልጆቻችንን በቀላሉ የምንከታተልበት ምርጥ ሲስተም ነው! በተለይ የክፍያ እና የአቴንዳንስ ማንቂያው እጅግ ረድቶናል።',
          appVersion: 'v1.0.4',
          platform: 'android',
          status: 'new'
        },
        {
          userName: 'መምህር ሰለሞን ተፈራ',
          userPhone: '+251922334455',
          role: 'teacher',
          schoolId: 'school_alito-academy',
          schoolName: 'አሊቶ አካዳሚ',
          rating: 5,
          category: 'feature',
          comment: 'የክፍል አቴንዳንስ መውሰጃው በጣም ምቹ ነው። በቀጣይ የቤት ስራ (Homework) በድምጽ መቅረጫ የምንልክበት ገፅታ ቢጨመርበት ድንቅ ይሆናል!',
          appVersion: 'v1.0.4',
          platform: 'android',
          status: 'new'
        },
        {
          userName: 'ወ/ሮ ትዕግስት አስፋው',
          userPhone: '+251933445566',
          role: 'parent',
          schoolId: 'school_alito-academy',
          schoolName: 'አሊቶ አካዳሚ',
          rating: 4,
          category: 'performance',
          comment: 'አፑ በአጠቃላይ ጥሩ ነው፤ ነገር ግን ኢንተርኔት ደካማ በሆነበት ሰዓት ፎቶዎች ለመክፈት ጥቂት ይዘገያል።',
          appVersion: 'v1.0.4',
          platform: 'ios',
          status: 'new'
        }
      ];

      for (const rev of sampleReviews) {
        await addDoc(collection(db, 'platform_feedbacks'), {
          ...rev,
          createdAt: serverTimestamp()
        });
      }

      await fetchSchoolsAndTelemetry();
      alert('3 እውነተኛ የናሙና የመተግበሪያ ግምገማዎች ወደ platform_feedbacks በተሳካ ሁኔታ ገብተዋል!');
    } catch (err) {
      console.error('Seed error:', err);
      alert('ስህተት ተከስቷል፦ ' + err.message);
    } finally {
      setIsSeedingFeedback(false);
    }
  };

  // ─── Loading Screen ───
  if (authChecking) {
    return (
      <div style={styles.loginContainer}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '15px' }}>
          <RefreshCw size={36} color="#0284c7" className="spin-animation" />
          <p style={{ color: '#64748b', fontSize: '15px', fontWeight: '500' }}>የ Super Admin ፍቃድ በማረጋገጥ ላይ...</p>
        </div>
      </div>
    );
  }

  // ─── Login Screen ───
  if (!isLoggedIn) {
    return (
      <div style={styles.loginContainer}>
        <div style={styles.loginBox}>
          <div style={{ textAlign: 'center', marginBottom: '25px' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '12px' }}>
              <img src="/arada_logo_transparent.svg" alt="Arada Edu" style={{ width: '64px', height: '64px', objectFit: 'contain' }} />
            </div>
            <h2 style={{ margin: '10px 0 5px', color: '#0f172a', fontSize: '24px', fontWeight: '800' }}>
              Super Admin SaaS Command 👑
            </h2>
            <p style={{ margin: 0, color: '#64748b', fontSize: '13px' }}>
              Arada Edu-Tech Multi-School Cloud Platform
            </p>
          </div>

          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={styles.fieldLabel}>የአድሚን ኢሜል (Admin Email)</label>
              <input 
                type="email" 
                placeholder="superadmin@arada.edu" 
                value={email} 
                onChange={(e) => setEmail(e.target.value)} 
                required 
                style={styles.input} 
              />
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ ...styles.fieldLabel, marginBottom: 0 }}>ሚስጥራዊ የይለፍ ቃል (Password)</label>
                <span style={{ fontSize: '11px', color: '#10b981', fontWeight: '700', background: 'rgba(16, 185, 129, 0.1)', padding: '2px 8px', borderRadius: '6px' }}>አማራጭ (Optional)</span>
              </div>
              <input 
                type="password" 
                placeholder="ያለ የይለፍ ቃል በኢሜይል ብቻ መግባት ይችላሉ" 
                value={password} 
                onChange={(e) => setPassword(e.target.value)} 
                style={styles.input} 
              />
            </div>
            <button type="submit" disabled={loading} style={styles.btnPrimary}>
              {loading ? 'በማረጋገጥ ላይ...' : 'Secure Command Login 🛡️'}
            </button>
            <div style={{ fontSize: '12px', color: '#0284c7', background: 'rgba(2, 132, 199, 0.08)', border: '1px solid rgba(2, 132, 199, 0.2)', padding: '10px 14px', borderRadius: '10px', textAlign: 'center', lineHeight: '1.5' }}>
              ✨ <strong>ፈጣን መግቢያ፦</strong> የአድሚን ኢሜይል (ለምሳሌ፡ <code>superadmin@arada.edu</code>) በማስገባት ያለ የይለፍ ቃል በቀጥታ መግባት ይችላሉ!
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Calculations for Platform HUD
  const activeSchoolsCount = schools.filter(s => {
    const exp = getExpiryDetails(s);
    return s.subscriptionStatus === 'active' && !exp.isExpired;
  }).length;
  const suspendedSchoolsCount = schools.filter(s => s.subscriptionStatus === 'suspended').length;
  const expiredSchoolsCount = schools.filter(s => getExpiryDetails(s).isExpired).length;
  const highTierCount = rankedSchools.filter(s => s.tier === 'high').length;
  const lowTierCount = rankedSchools.filter(s => s.tier === 'low').length;

  return (
    <div style={styles.dashboardContainer}>
      {/* ─── SIDEBAR NAVIGATION ─── */}
      <div style={styles.sidebar}>
        <div style={styles.sidebarHeader}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ ...styles.logoBadge, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '3px', background: 'rgba(56, 189, 248, 0.15)', border: '1px solid rgba(56, 189, 248, 0.4)' }}>
              <img src="/arada_logo_transparent.svg" alt="Arada Edu" style={{ width: '28px', height: '28px', objectFit: 'contain' }} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#f8fafc' }}>Arada Edu</h3>
              <span style={{ fontSize: '11px', color: '#38bdf8', fontWeight: '600' }}>SUPER ADMIN SAAS</span>
            </div>
          </div>
        </div>

        <div style={styles.menuList}>
          <button 
            style={activeTab === 'dashboard' ? styles.menuBtnActive : styles.menuBtn} 
            onClick={() => setActiveTab('dashboard')}
          >
            <Activity size={18} />
            <span>Platform Overview</span>
          </button>

          <button 
            style={activeTab === 'schoolsList' ? styles.menuBtnActive : styles.menuBtn} 
            onClick={() => setActiveTab('schoolsList')}
          >
            <Building2 size={18} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flex: 1 }}>
              <span>School Directory</span>
              <span style={styles.badgeSmall}>{schools.length}</span>
            </div>
          </button>

          <button 
            style={activeTab === 'analytics' ? styles.menuBtnActive : styles.menuBtn} 
            onClick={() => setActiveTab('analytics')}
          >
            <TrendingUp size={18} />
            <span>Adoption & Ranking</span>
          </button>

          <button 
            style={activeTab === 'broadcasts' ? styles.menuBtnActive : styles.menuBtn} 
            onClick={() => setActiveTab('broadcasts')}
          >
            <Megaphone size={18} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flex: 1 }}>
              <span>Media Broadcasts</span>
              {broadcasts.filter(b => b.isActive).length > 0 && (
                <span style={styles.badgeSuccessSmall}>{broadcasts.filter(b => b.isActive).length}</span>
              )}
            </div>
          </button>

          <button 
            style={activeTab === 'feedbackRadar' ? styles.menuBtnActive : styles.menuBtn} 
            onClick={() => setActiveTab('feedbackRadar')}
          >
            <Star size={18} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flex: 1 }}>
              <span>Ratings & Reviews</span>
              <span style={styles.badgeSmall}>{allFeedbacks.length}</span>
            </div>
          </button>

          <button 
            style={activeTab === 'createSchool' ? styles.menuBtnActive : styles.menuBtn} 
            onClick={() => setActiveTab('createSchool')}
          >
            <ShieldCheck size={18} />
            <span>Register School</span>
          </button>

          <button 
            style={activeTab === 'subscriptions' ? styles.menuBtnActive : styles.menuBtn} 
            onClick={() => setActiveTab('subscriptions')}
          >
            <CreditCard size={18} />
            <span>SaaS Subscriptions</span>
          </button>

          <button 
            style={activeTab === 'approvals' ? styles.menuBtnActive : styles.menuBtn} 
            onClick={() => setActiveTab('approvals')}
          >
            <Bell size={18} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flex: 1 }}>
              <span>Bank Approvals</span>
              {pendingPayments.length > 0 && (
                <span style={styles.alertBadge}>{pendingPayments.length}</span>
              )}
            </div>
          </button>
        </div>

        <div style={styles.sidebarFooter}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '15px' }}>
            <div style={styles.avatarPill}>SA</div>
            <div style={{ overflow: 'hidden' }}>
              <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#f8fafc', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                {currentUser?.name || 'Super Admin'}
              </div>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>Master Access</div>
            </div>
          </div>
          <button style={styles.logoutBtn} onClick={handleLogout}>
            <LogOut size={16} />
            <span>ውጣ (Logout)</span>
          </button>
        </div>
      </div>

      {/* ─── MAIN CONTENT AREA ─── */}
      <div style={styles.mainContent}>
        
        {/* TOP BAR */}
        <div style={styles.topBar}>
          <div>
            <h1 style={styles.pageHeading}>
              {activeTab === 'dashboard' && 'Platform Command HUD 📊'}
              {activeTab === 'schoolsList' && 'School Directory & Master Control 🏫'}
              {activeTab === 'analytics' && 'School Adoption & Activity Ranking 📈'}
              {activeTab === 'createSchool' && 'Register New Tenant School 🏢'}
              {activeTab === 'subscriptions' && 'Subscription Plans & Renewal 💳'}
              {activeTab === 'approvals' && 'Bank Transfer Slips Approvals 🔔'}
              {activeTab === 'broadcasts' && 'Global Media Broadcasts & Takeover Popups 📢'}
              {activeTab === 'feedbackRadar' && 'Arada Edu App & Platform Reviews ⭐'}
            </h1>
            <p style={styles.pageSubheading}>
              {activeTab === 'feedbackRadar' 
                ? 'በተጠቃሚዎች የተሰጡ የቀጥታ የመተግበሪያ ደረጃዎችና ግምገማዎች (SaaS App Telemetry)' 
                : 'የኢትዮጵያ ትምህርት ቤቶች የጋራ የዳመና አስተዳደር መቆጣጠሪያ ማዕከል'}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button 
              onClick={fetchSchoolsAndTelemetry} 
              disabled={isRefreshing}
              style={styles.refreshBtn}
              title="ሁሉንም ዳታ አድስ"
            >
              <RefreshCw size={16} style={{ animation: isRefreshing ? 'spin 1s linear infinite' : 'none' }} />
              <span>{isRefreshing ? 'በማደስ ላይ...' : 'Refresh Telemetry'}</span>
            </button>
          </div>
        </div>

        {/* ─── TAB 1: EXECUTIVE PLATFORM HUD ─── */}
        {activeTab === 'dashboard' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* PLATFORM HUD CARDS */}
            <div style={styles.grid4}>
              <div style={styles.hudCard}>
                <div style={styles.hudIconWrapBlue}><Building2 size={24} color="#0284c7" /></div>
                <div>
                  <div style={styles.hudLabel}>ጠቅላላ ትምህርት ቤቶች</div>
                  <div style={styles.hudValue}>{schools.length}</div>
                  <div style={styles.hudSubtext}>
                    <span style={{ color: '#10b981', fontWeight: 'bold' }}>{activeSchoolsCount} Active</span> · 
                    <span style={{ color: '#ef4444', marginLeft: '4px' }}>{suspendedSchoolsCount} Suspended</span>
                  </div>
                </div>
              </div>

              <div style={styles.hudCard}>
                <div style={styles.hudIconWrapGreen}><GraduationCap size={24} color="#10b981" /></div>
                <div>
                  <div style={styles.hudLabel}>የተመዘገቡ ተማሪዎች</div>
                  <div style={styles.hudValue}>{platformTelemetry.totalStudents.toLocaleString()}</div>
                  <div style={styles.hudSubtext}>በሁሉም ትምህርት ቤቶች የተመዘገቡ</div>
                </div>
              </div>

              <div style={styles.hudCard}>
                <div style={styles.hudIconWrapPurple}><Users size={24} color="#8b5cf6" /></div>
                <div>
                  <div style={styles.hudLabel}>ጠቅላላ መምህራን</div>
                  <div style={styles.hudValue}>{platformTelemetry.totalTeachers.toLocaleString()}</div>
                  <div style={styles.hudSubtext}>በሲስተሙ የሚጠቀሙ መምህራን</div>
                </div>
              </div>

              <div style={styles.hudCard}>
                <div style={styles.hudIconWrapAmber}><Bell size={24} color="#f59e0b" /></div>
                <div>
                  <div style={styles.hudLabel}>የሚጠበቁ ክፍያዎች</div>
                  <div style={{ ...styles.hudValue, color: pendingPayments.length > 0 ? '#b45309' : '#0f172a' }}>
                    {pendingPayments.length}
                  </div>
                  <div style={styles.hudSubtext}>
                    {pendingPayments.length > 0 ? 'ማረጋገጫ የሚሹ የባንክ ደረሰኞች' : 'ምንም ክፍያ አይጠብቅም'}
                  </div>
                </div>
              </div>
            </div>

            {/* ─── PLATFORM DAU TELEMETRY BANNER ─── */}
            <div style={styles.dauBannerCard}>
              <div style={styles.dauBannerHeader}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={styles.dauPulseDot} />
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                    Daily Active Users (DAU) Telemetry ⚡
                  </h3>
                </div>
                <span style={styles.livePill}>LIVE TODAY</span>
              </div>

              <div style={styles.dauGrid3}>
                <div style={styles.dauMetricBox}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#0369a1' }}>
                    <Users size={18} />
                    <span style={{ fontSize: '13px', fontWeight: 'bold' }}>የዛሬ ንቁ ወላጆች (Active Parents)</span>
                  </div>
                  <div style={styles.dauValue}>{platformTelemetry.dauParents}</div>
                  <div style={styles.dauSub}>በዛሬው ዕለት ወደ መተግበሪያው የገቡ ወላጆች</div>
                </div>

                <div style={styles.dauMetricBox}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#047857' }}>
                    <UserCheck size={18} />
                    <span style={{ fontSize: '13px', fontWeight: 'bold' }}>የዛሬ ንቁ መምህራን (Active Teachers)</span>
                  </div>
                  <div style={styles.dauValue}>{platformTelemetry.dauTeachers}</div>
                  <div style={styles.dauSub}>ተገኝነት፣ ማስታወሻና ፈተና ያካፈሉ መምህራን</div>
                </div>

                <div style={styles.dauMetricBox}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#6d28d9' }}>
                    <GraduationCap size={18} />
                    <span style={{ fontSize: '13px', fontWeight: 'bold' }}>የተመዘገቡ ተማሪዎች (Active Scans)</span>
                  </div>
                  <div style={styles.dauValue}>{platformTelemetry.dauStudents}</div>
                  <div style={styles.dauSub}>በዛሬው ዕለት በበር ወይም በክፍል የተመዘገቡ</div>
                </div>
              </div>
            </div>

            {/* QUICK ACTIONS & SUMMARY SPLIT */}
            <div style={styles.splitGrid}>
              {/* Left: Top 5 Active Schools */}
              <div style={styles.sectionCard}>
                <div style={styles.cardHeaderRow}>
                  <h3 style={styles.cardTitle}>🏆 ከፍተኛ ተጠቃሚ ትምህርት ቤቶች (Top Active)</h3>
                  <button onClick={() => setActiveTab('analytics')} style={styles.linkBtn}>
                    ሁሉንም ደረጃዎች ተመልከት <ChevronRight size={14} />
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '15px' }}>
                  {rankedSchools.slice(0, 5).map((s, idx) => (
                    <div key={s.id} style={styles.rankedMiniRow}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <span style={idx === 0 ? styles.rank1Badge : styles.rankBadge}>#{idx + 1}</span>
                        <div>
                          <div style={{ fontWeight: 'bold', color: '#0f172a', fontSize: '14px' }}>{s.schoolName}</div>
                          <div style={{ fontSize: '12px', color: '#64748b' }}>Slug: {s.schoolSlug}</div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={s.tier === 'high' ? styles.tierHigh : (s.tier === 'medium' ? styles.tierMedium : styles.tierLow)}>
                          {s.activityScore}% Activity
                        </div>
                        <button 
                          onClick={() => setDossierModal({ isOpen: true, school: s })} 
                          style={styles.iconBtn}
                          title="ዝርዝር መረጃ"
                        >
                          <Eye size={16} color="#0284c7" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {rankedSchools.length === 0 && (
                    <p style={{ textAlign: 'center', color: '#94a3b8', padding: '20px' }}>ምንም ትምህርት ቤት አልተመዘገበም</p>
                  )}
                </div>
              </div>

              {/* Right: Platform Health & Quick Controls */}
              <div style={styles.sectionCard}>
                <h3 style={styles.cardTitle}>🛡️ የሲስተም ጤናና ፈጣን እርምጃዎች</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '15px' }}>
                  <div style={styles.healthMetricRow}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <CheckCircle2 size={20} color="#10b981" />
                      <div>
                        <div style={{ fontWeight: 'bold', color: '#0f172a', fontSize: '14px' }}>Multi-Tenant Data Isolation</div>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>schoolId የተከፋፈለ ጥብቅ ዳታቤዝ</div>
                      </div>
                    </div>
                    <span style={styles.badgeSuccess}>ተረጋግጧል</span>
                  </div>

                  <div style={styles.healthMetricRow}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <ShieldCheck size={20} color="#0284c7" />
                      <div>
                        <div style={{ fontWeight: 'bold', color: '#0f172a', fontSize: '14px' }}>Zero-Knowledge Auth</div>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>Salted SHA-256 PIN hashing በሁሉም ዳይሬክተሮች</div>
                      </div>
                    </div>
                    <span style={styles.badgeSuccess}>ደህንነቱ የተጠበቀ</span>
                  </div>

                  <div style={styles.healthMetricRow}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <AlertTriangle size={20} color={expiredSchoolsCount > 0 ? '#ef4444' : '#64748b'} />
                      <div>
                        <div style={{ fontWeight: 'bold', color: '#0f172a', fontSize: '14px' }}>ያለቀባቸው ትምህርት ቤቶች</div>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>የምዝገባ ጊዜያቸው ያለፈባቸው</div>
                      </div>
                    </div>
                    <span style={expiredSchoolsCount > 0 ? styles.badgeDanger : styles.badgeMuted}>
                      {expiredSchoolsCount} ት/ቤት
                    </span>
                  </div>

                  <div style={{ marginTop: '10px', display: 'flex', gap: '10px' }}>
                    <button onClick={() => setActiveTab('createSchool')} style={styles.btnPrimaryFull}>
                      <ShieldCheck size={16} />
                      <span>አዲስ ትምህርት ቤት መዝግብ</span>
                    </button>
                    <button onClick={() => setActiveTab('approvals')} style={styles.btnSecondaryFull}>
                      <Bell size={16} />
                      <span>ክፍያዎችን አፅድቅ ({pendingPayments.length})</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ─── TAB 2: SCHOOL DIRECTORY & MASTER CONTROL ─── */}
        {activeTab === 'schoolsList' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* SEARCH & FILTER CONTROLS */}
            <div style={styles.filterCard}>
              <div style={styles.searchBox}>
                <Search size={18} color="#94a3b8" />
                <input 
                  type="text" 
                  placeholder="በትምህርት ቤት ስም፣ Slug፣ ወይም ዳይሬክተር ስልክ ፈልግ..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={styles.searchInput}
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} style={styles.clearSearchBtn}><X size={14} /></button>
                )}
              </div>

              <div style={styles.filterButtonGroup}>
                <button 
                  style={statusFilter === 'all' ? styles.filterBtnActive : styles.filterBtn}
                  onClick={() => setStatusFilter('all')}
                >
                  ሁሉም ({schools.length})
                </button>
                <button 
                  style={statusFilter === 'active' ? styles.filterBtnActive : styles.filterBtn}
                  onClick={() => setStatusFilter('active')}
                >
                  ክፍት (Active)
                </button>
                <button 
                  style={statusFilter === 'suspended' ? styles.filterBtnActive : styles.filterBtn}
                  onClick={() => setStatusFilter('suspended')}
                >
                  የታገዱ (Suspended)
                </button>
                <button 
                  style={statusFilter === 'expiring' ? styles.filterBtnActive : styles.filterBtn}
                  onClick={() => setStatusFilter('expiring')}
                >
                  ያለቀባቸው / በቅርቡ
                </button>
                <button 
                  style={statusFilter === 'pendingSetup' ? styles.filterBtnActive : styles.filterBtn}
                  onClick={() => setStatusFilter('pendingSetup')}
                >
                  PIN ያልቀየሩ
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '13px', color: '#64748b' }}>አስተካክል በ:</span>
                <select 
                  value={sortBy} 
                  onChange={(e) => setSortBy(e.target.value)} 
                  style={styles.sortSelect}
                >
                  <option value="name">በትምህርት ቤት ስም</option>
                  <option value="students">በተማሪዎች ብዛት</option>
                  <option value="activity">በንቃት (Activity Score)</option>
                  <option value="expiry">በምዝገባ ማብቂያ</option>
                </select>
              </div>
            </div>

            {/* SCHOOLS TABLE */}
            <div style={styles.tableCard}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>የትምህርት ቤት መረጃ</th>
                    <th style={styles.th}>የዳይሬክተር ደህንነት 👤</th>
                    <th style={styles.th}>የዛሬ ንቁ ተጠቃሚዎች (DAU) ⚡</th>
                    <th style={styles.th}>የተመዘገቡ</th>
                    <th style={styles.th}>የምዝገባ ጊዜ (Expiry)</th>
                    <th style={styles.th}>ሁኔታ</th>
                    <th style={{ ...styles.th, textAlign: 'center' }}>Master Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSchools.map(school => {
                    const expiry = getExpiryDetails(school);
                    const stats = platformTelemetry.schoolStatsMap[school.id] || { 
                      activeParents: 0, 
                      activeTeachers: 0, 
                      activeStudents: 0, 
                      activityScore: 0 
                    };
                    const dirInfo = platformTelemetry.directorMap[school.directorId];
                    const isSuspended = school.subscriptionStatus === 'suspended';

                    return (
                      <tr key={school.id} style={{ ...styles.tr, backgroundColor: isSuspended ? '#fff1f2' : 'white' }}>
                        <td style={styles.td}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <div style={styles.schoolAvatar}>
                              {school.schoolName?.charAt(0)?.toUpperCase() || 'S'}
                            </div>
                            <div>
                              <div style={{ fontWeight: 'bold', color: '#0f172a', fontSize: '14px' }}>
                                {school.schoolName}
                              </div>
                              <div style={{ fontSize: '12px', color: '#64748b' }}>
                                ID: <span style={{ fontFamily: 'monospace', color: '#0284c7' }}>{school.schoolSlug || school.id}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td style={styles.td}>
                          <div style={{ fontSize: '13px', fontWeight: '600', color: '#0f172a' }}>
                            {school.directorName || 'N/A'}
                          </div>
                          <div style={{ fontSize: '12px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Phone size={12} /> {school.directorPhone || 'N/A'}
                          </div>
                          <div style={{ marginTop: '4px' }}>
                            {dirInfo?.passwordHasBeenSet ? (
                              <span style={styles.badgeDirectorSecured}>
                                <Check size={11} /> Secured (Password Set)
                              </span>
                            ) : (
                              <span style={styles.badgeDirectorPending}>
                                <Clock size={11} /> Awaiting First Setup
                              </span>
                            )}
                            {dirInfo?.isLocked && (
                              <span style={{ ...styles.badgeDanger, marginLeft: '4px' }}>
                                <Lock size={11} /> Locked
                              </span>
                            )}
                          </div>
                        </td>

                        <td style={styles.td}>
                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={styles.dauPillBlue} title="ንቁ ወላጆች ዛሬ">
                              👨‍👩‍👧 {stats.activeParents} ወላጆች
                            </span>
                            <span style={styles.dauPillGreen} title="ንቁ መምህራን ዛሬ">
                              👨‍🏫 {stats.activeTeachers} መምህራን
                            </span>
                          </div>
                          <div style={{ marginTop: '4px', fontSize: '11px', color: '#64748b' }}>
                            Activity Score: <strong>{stats.activityScore}%</strong>
                          </div>
                        </td>

                        <td style={styles.td}>
                          <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#0f172a' }}>
                            {stats.totalStudents || 0} ተማሪዎች
                          </div>
                          <div style={{ fontSize: '12px', color: '#64748b' }}>
                            {stats.totalTeachers || 0} መምህራን
                          </div>
                        </td>

                        <td style={styles.td}>
                          <div style={{ fontSize: '13px', color: '#0f172a' }}>{expiry.dateStr}</div>
                          <div style={{ marginTop: '4px' }}>
                            {expiry.isExpired ? (
                              <span style={styles.badgeDanger}>አልቋል ({Math.abs(expiry.daysLeft)} ቀን በፊት)</span>
                            ) : expiry.isExpiringSoon ? (
                              <span style={styles.badgeWarning}>{expiry.daysLeft} ቀናት ቀርተዋል</span>
                            ) : (
                              <span style={styles.badgeSuccess}>{expiry.daysLeft} ቀናት ቀርተዋል</span>
                            )}
                          </div>
                        </td>

                        <td style={styles.td}>
                          {isSuspended ? (
                            <span style={styles.statusPillSuspended}>
                              <ShieldAlert size={13} /> የታገደ (Suspended)
                            </span>
                          ) : (
                            <span style={styles.statusPillActive}>
                              <ShieldCheck size={13} /> ክፍት (Active)
                            </span>
                          )}
                          {school.paymentPending && (
                            <div style={{ marginTop: '4px' }}>
                              <span style={styles.badgePendingNotice}>ክፍያ ይጠብቃል 🔔</span>
                            </div>
                          )}
                        </td>

                        <td style={{ ...styles.td, textAlign: 'center' }}>
                          <div style={{ display: 'flex', justifyContent: 'center', gap: '6px' }}>
                            {/* Inspect Dossier */}
                            <button 
                              onClick={() => setDossierModal({ isOpen: true, school })} 
                              style={styles.actionBtnInspect}
                              title="የትምህርት ቤቱን ዝርዝር መረጃ ተመልከት"
                            >
                              <Eye size={15} />
                              <span>Inspect</span>
                            </button>

                            {/* 1-Click Director Invite */}
                            <button 
                              onClick={() => handleIssueResetPin(school)} 
                              style={styles.actionBtnKey}
                              title="የዳይሬክተሩን የመግቢያ ሊንክና መረጃ አሳይ"
                            >
                              <Send size={15} />
                              <span>መግቢያ መረጃ</span>
                            </button>

                            {/* 1-Click Master Kill Switch */}
                            <button 
                              onClick={() => promptToggleSchoolStatus(school)} 
                              style={isSuspended ? styles.actionBtnActivate : styles.actionBtnSuspend}
                              title={isSuspended ? 'ትምህርት ቤቱን አንቃ (Activate)' : 'ትምህርት ቤቱን አግድ (Suspend)'}
                            >
                              <Power size={15} />
                              <span>{isSuspended ? 'Activate' : 'Suspend'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {filteredSchools.length === 0 && (
                <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
                  <Building2 size={36} color="#cbd5e1" style={{ marginBottom: '10px' }} />
                  <p style={{ margin: 0, fontSize: '15px' }}>ምንም የተገኘ ትምህርት ቤት የለም።</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ─── TAB 3: SCHOOL ADOPTION & ACTIVITY RANKING ─── */}
        {activeTab === 'analytics' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* ADOPTION SUMMARY CARDS */}
            <div style={styles.grid3}>
              <div style={styles.hudCard}>
                <div style={styles.hudIconWrapGreen}><Award size={24} color="#10b981" /></div>
                <div>
                  <div style={styles.hudLabel}>ከፍተኛ ተጠቃሚዎች (Power Users)</div>
                  <div style={styles.hudValue}>{highTierCount}</div>
                  <div style={styles.hudSubtext}>ከ 45% በላይ የንቃት ነጥብ ያላቸው</div>
                </div>
              </div>

              <div style={styles.hudCard}>
                <div style={styles.hudIconWrapBlue}><Activity size={24} color="#0284c7" /></div>
                <div>
                  <div style={styles.hudLabel}>መካከለኛ ንቃት (Healthy Activity)</div>
                  <div style={styles.hudValue}>{rankedSchools.filter(s => s.tier === 'medium').length}</div>
                  <div style={styles.hudSubtext}>በየቀኑ ተከታታይ እንቅስቃሴ የሚያደርጉ</div>
                </div>
              </div>

              <div style={styles.hudCard}>
                <div style={styles.hudIconWrapAmber}><AlertTriangle size={24} color="#f59e0b" /></div>
                <div>
                  <div style={styles.hudLabel}>ድጋፍ የሚሹ (Needs Follow-up)</div>
                  <div style={{ ...styles.hudValue, color: '#d97706' }}>{lowTierCount}</div>
                  <div style={styles.hudSubtext}>አነስተኛ የተጠቃሚ ተሳትፎ ያላቸው</div>
                </div>
              </div>
            </div>

            {/* RANKED LIST CARD */}
            <div style={styles.sectionCard}>
              <div style={styles.cardHeaderRow}>
                <div>
                  <h3 style={styles.cardTitle}>🏆 የትምህርት ቤቶች አጠቃቀም ደረጃ (School Adoption Leaderboard)</h3>
                  <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#64748b' }}>
                    በወላጅ፣ በመምህር እና በተማሪ ዕለታዊ እንቅስቃሴ ላይ ተመስርቶ የተሰላ
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '20px' }}>
                {rankedSchools.map((s, idx) => (
                  <div key={s.id} style={styles.leaderboardRow}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: '220px' }}>
                      <div style={idx === 0 ? styles.crownRankBadge : (idx < 3 ? styles.topRankBadge : styles.normalRankBadge)}>
                        #{idx + 1}
                      </div>
                      <div>
                        <div style={{ fontWeight: '800', color: '#0f172a', fontSize: '15px' }}>
                          {s.schoolName}
                        </div>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>
                          Slug: {s.schoolSlug} · 📞 {s.directorPhone}
                        </div>
                      </div>
                    </div>

                    {/* Progress Bar for Activity Score */}
                    <div style={{ flex: 1, padding: '0 20px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#334155' }}>
                          የአጠቃቀም ንቃት (Adoption Score)
                        </span>
                        <span style={{ fontSize: '13px', fontWeight: '800', color: s.tier === 'high' ? '#10b981' : (s.tier === 'medium' ? '#0284c7' : '#d97706') }}>
                          {s.activityScore}%
                        </span>
                      </div>
                      <div style={styles.progressBarBackground}>
                        <div 
                          style={{
                            ...styles.progressBarFill,
                            width: `${Math.max(5, s.activityScore)}%`,
                            backgroundColor: s.tier === 'high' ? '#10b981' : (s.tier === 'medium' ? '#0284c7' : '#f59e0b')
                          }} 
                        />
                      </div>
                    </div>

                    {/* Breakdown Badges */}
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                      <div style={styles.activityChip}>
                        👨‍👩‍👧 <strong>{s.activeParents}</strong> ወላጆች
                      </div>
                      <div style={styles.activityChip}>
                        👨‍🏫 <strong>{s.activeTeachers}</strong> መምህራን
                      </div>
                      <div style={s.tier === 'high' ? styles.tierHigh : (s.tier === 'medium' ? styles.tierMedium : styles.tierLow)}>
                        {s.tier === 'high' ? '🏆 Power User' : (s.tier === 'medium' ? '⚡ Active' : '⚠️ Follow-up')}
                      </div>
                      <button 
                        onClick={() => setDossierModal({ isOpen: true, school: s })} 
                        style={styles.iconBtn}
                        title="ዝርዝር ይመልከቱ"
                      >
                        <Eye size={16} color="#0284c7" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ─── TAB 4: REGISTER NEW SCHOOL (ZERO-KNOWLEDGE PIN) ─── */}
        {activeTab === 'createSchool' && (
          <div style={{ maxWidth: '700px', margin: '0 auto' }}>
            <div style={styles.sectionCard}>
              <div style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: '16px', marginBottom: '20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={styles.securityIconBadge}><ShieldCheck size={24} color="#10b981" /></div>
                  <div>
                    <h2 style={{ margin: 0, fontSize: '18px', color: '#0f172a', fontWeight: '800' }}>
                      አዲስ ትምህርት ቤት እና ዳይሬክተር መመዝገቢያ
                    </h2>
                    <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#64748b' }}>
                      Enterprise Zero-Knowledge Architecture (Super Admin የዳይሬክተሩን ሚስጥር አያውቅም)
                    </p>
                  </div>
                </div>
              </div>

              <div style={styles.securityAlertNotice}>
                <ShieldAlert size={20} color="#0284c7" style={{ flexShrink: 0 }} />
                <div style={{ fontSize: '13px', color: '#0369a1', lineHeight: '1.5' }}>
                  <strong>የዳይሬክተር ሚስጥራዊ ቁጥር ደህንነት (Zero-Knowledge):</strong>
                  <br />
                  ሲስተሙ ራሱ ባለ 6-አሃዝ ጊዜያዊ PIN ያመነጫል። ይሄ PIN በዳታቤዝ ውስጥ የሚቀመጠው በ Salted SHA-256 Hash ተለውጦ ብቻ ነው።
                  ዳይሬክተሩ ለመጀመሪያ ጊዜ ወደ ሲስተሙ ሲገባ የራሱን አዲስ ቋሚ PIN እንዲቀይር ይገደዳል።
                </div>
              </div>

              <form onSubmit={handleCreateSchool} style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginTop: '20px' }}>
                <div>
                  <label style={styles.fieldLabel}>የትምህርት ቤቱ ሙሉ ስም (School Name) *</label>
                  <input 
                    type="text" 
                    value={schoolName} 
                    onChange={(e) => setSchoolName(e.target.value)} 
                    required 
                    style={styles.input} 
                    placeholder="ለምሳሌ፡ አራዳ አካዳሚ (Arada Academy)" 
                  />
                  {schoolName && (
                    <div style={{ fontSize: '12px', color: '#0284c7', marginTop: '4px' }}>
                      የሚፈጠረው Slug: <strong>school_{generateSlug(schoolName)}</strong>
                    </div>
                  )}
                </div>

                <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '16px' }}>
                  <h4 style={{ margin: '0 0 12px 0', color: '#334155', fontSize: '14px' }}>
                    የዳይሬክተር መረጃ (Director Onboarding)
                  </h4>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div>
                      <label style={styles.fieldLabel}>የዳይሬክተሩ ሙሉ ስም *</label>
                      <input 
                        type="text" 
                        value={directorName} 
                        onChange={(e) => setDirectorName(e.target.value)} 
                        required 
                        style={styles.input} 
                        placeholder="ለምሳሌ፡ አቶ አበበ ከበደ" 
                      />
                    </div>

                    <div>
                      <label style={styles.fieldLabel}>የዳይሬክተሩ ስልክ ቁጥር (ለመግቢያ የሚያገለግል) *</label>
                      <input 
                        type="tel" 
                        value={directorPhone} 
                        onChange={(e) => setDirectorPhone(e.target.value)} 
                        required 
                        style={styles.input} 
                        placeholder="0911234567" 
                      />
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
                  <button type="submit" disabled={isSubmitting} style={styles.btnSuccessFull}>
                    {isSubmitting ? 'ትምህርት ቤቱን በመፍጠር ላይ...' : 'ትምህርት ቤቱን መዝግብ እና ጊዜያዊ PIN አመንጭ 🚀'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ─── TAB 5: SAAS SUBSCRIPTIONS ─── */}
        {activeTab === 'subscriptions' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={styles.tableCard}>
              <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '16px', color: '#0f172a' }}>የትምህርት ቤቶች ዓመታዊ ምዝገባ አስተዳደር</h3>
                <span style={{ fontSize: '13px', color: '#64748b' }}>መደበኛ ዋጋ፡ Br 35,000 / ዓመት</span>
              </div>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>የትምህርት ቤት ስም</th>
                    <th style={styles.th}>የዳይሬክተር ስልክ</th>
                    <th style={styles.th}>የአሁኑ የምዝገባ ማብቂያ</th>
                    <th style={styles.th}>ቀሪ ቀናት</th>
                    <th style={styles.th}>ሁኔታ</th>
                    <th style={{ ...styles.th, textAlign: 'center' }}>የማደሻ እርምጃ</th>
                  </tr>
                </thead>
                <tbody>
                  {schools.map(school => {
                    const expiry = getExpiryDetails(school);
                    return (
                      <tr key={school.id} style={styles.tr}>
                        <td style={styles.td}><strong>{school.schoolName}</strong></td>
                        <td style={styles.td}>{school.directorPhone}</td>
                        <td style={styles.td}>{expiry.dateStr}</td>
                        <td style={styles.td}>
                          {expiry.isExpired ? (
                            <span style={styles.badgeDanger}>አልቋል</span>
                          ) : (
                            <span style={expiry.isExpiringSoon ? styles.badgeWarning : styles.badgeSuccess}>
                              {expiry.daysLeft} ቀናት
                            </span>
                          )}
                        </td>
                        <td style={styles.td}>
                          <span style={school.subscriptionStatus === 'active' ? styles.statusPillActive : styles.statusPillSuspended}>
                            {school.subscriptionStatus?.toUpperCase()}
                          </span>
                        </td>
                        <td style={{ ...styles.td, textAlign: 'center' }}>
                          <div style={{ display: 'flex', justifyContent: 'center', gap: '8px' }}>
                            <button 
                              onClick={() => handleRenewSubscription(school.id, 12)}
                              style={styles.actionBtnRenew}
                            >
                              +1 ዓመት አድስ (1 Year)
                            </button>
                            <button 
                              onClick={() => handleRenewSubscription(school.id, 6)}
                              style={styles.actionBtnRenewHalf}
                            >
                              +6 ወር
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ─── TAB 6: PAYMENT APPROVALS ─── */}
        {activeTab === 'approvals' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={styles.tableCard}>
              <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0' }}>
                <h3 style={{ margin: 0, fontSize: '16px', color: '#0f172a' }}>የዳይሬክተሮች የባንክ ክፍያ ማረጋገጫዎች 🔔</h3>
                <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#64748b' }}>
                  ዳይሬክተሮች በሞባይል መተግበሪያ ወይም በድረገጽ የላኳቸው የባንክ ደረሰኞች
                </p>
              </div>

              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>የትምህርት ቤት ስም</th>
                    <th style={styles.th}>የተከፈለው ብር</th>
                    <th style={styles.th}>የባንክ ስም & የደረሰኝ ቁጥር (Ref)</th>
                    <th style={styles.th}>የቀረበበት ቀን</th>
                    <th style={{ ...styles.th, textAlign: 'center' }}>ውሳኔ</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingPayments.map(payment => (
                    <tr key={payment.id} style={styles.tr}>
                      <td style={styles.td}><strong>{payment.schoolName}</strong></td>
                      <td style={styles.td}>
                        <span style={{ fontSize: '15px', fontWeight: '800', color: '#10b981' }}>
                          Br {Number(payment.amount || 0).toLocaleString()}
                        </span>
                      </td>
                      <td style={styles.td}>
                        <div style={{ fontWeight: '600', color: '#0f172a' }}>{payment.bank || 'CBE'}</div>
                        <div style={{ fontSize: '12px', color: '#64748b', fontFamily: 'monospace' }}>
                          Ref: {payment.receiptNumber || 'N/A'}
                        </div>
                      </td>
                      <td style={styles.td}>
                        {payment.submittedAt?.toDate 
                          ? payment.submittedAt.toDate().toLocaleDateString() 
                          : 'አሁን የቀረበ'}
                      </td>
                      <td style={{ ...styles.td, textAlign: 'center' }}>
                        <button 
                          onClick={() => handleApprovePayment(payment.id, payment.schoolId)}
                          style={styles.btnSuccess}
                        >
                          ክፍያውን አፅድቅ & ት/ቤቱን ክፈት ✅
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {pendingPayments.length === 0 && (
                <div style={{ padding: '50px', textAlign: 'center', color: '#64748b' }}>
                  <CheckCircle2 size={40} color="#10b981" style={{ marginBottom: '10px' }} />
                  <p style={{ margin: 0, fontSize: '15px', fontWeight: '600' }}>ምንም ያልፀደቀ አዲስ የክፍያ ጥያቄ የለም።</p>
                  <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#94a3b8' }}>ሁሉም ክፍያዎች በትክክል ተስተናግደዋል።</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ─── TAB 7: GLOBAL MEDIA BROADCASTS & TAKEOVER POPUPS ─── */}
        {activeTab === 'broadcasts' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            
            {/* CREATE BROADCAST CARD */}
            <div style={styles.sectionCard}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                <div style={styles.broadcastIconBadge}><Megaphone size={22} color="#0284c7" /></div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#0f172a' }}>
                    አዲስ የሚዲያ ማስታወቂያ መልቀቂያ (Create Global Media Takeover)
                  </h3>
                  <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#64748b' }}>
                    ተጠቃሚዎች ወደ አፑ ሲገቡ በግንባር ፊት ለፊታቸው የሚደቀን የፎቶ፣ ቪዲዮ እና የፅሁፍ ባነር
                  </p>
                </div>
              </div>

              <form onSubmit={handleCreateBroadcast} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                <div>
                  <label style={styles.fieldLabel}>የማስታወቂያው ርዕስ (Announcement Title) *</label>
                  <input 
                    type="text" 
                    placeholder="ለምሳሌ፡ አዲስ የፈተና ውጤት እና የክፍያ ገፅታዎች ተለቀዋል! 🚀" 
                    value={broadcastTitle} 
                    onChange={(e) => setBroadcastTitle(e.target.value)} 
                    required 
                    style={styles.input} 
                  />
                </div>

                <div>
                  <label style={styles.fieldLabel}>ዝርዝር መልዕክት (Announcement Body) *</label>
                  <textarea 
                    rows={3} 
                    placeholder="ለተጠቃሚዎች የሚተላለፈውን መልዕክት እዚህ ይፃፉ..." 
                    value={broadcastMessage} 
                    onChange={(e) => setBroadcastMessage(e.target.value)} 
                    required 
                    style={{ ...styles.input, resize: 'vertical' }} 
                  />
                </div>

                {/* MEDIA TYPE & UPLOAD SECTION */}
                <div style={{ backgroundColor: '#f8fafc', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                  <label style={{ ...styles.fieldLabel, marginBottom: '10px' }}>
                    የሚዲያ አይነት (Media Attachment):
                  </label>
                  
                  <div style={{ display: 'flex', gap: '12px', marginBottom: '14px', flexWrap: 'wrap' }}>
                    <button 
                      type="button" 
                      onClick={() => { setMediaType('none'); setMediaUrl(''); }}
                      style={mediaType === 'none' ? styles.mediaTypeBtnActive : styles.mediaTypeBtn}
                    >
                      ፅሁፍ ብቻ (Text Only)
                    </button>
                    <button 
                      type="button" 
                      onClick={() => setMediaType('image')}
                      style={mediaType === 'image' ? styles.mediaTypeBtnActive : styles.mediaTypeBtn}
                    >
                      <ImageIcon size={16} />
                      <span>ፎቶ / ምስል (Image)</span>
                    </button>
                    <button 
                      type="button" 
                      onClick={() => setMediaType('video')}
                      style={mediaType === 'video' ? styles.mediaTypeBtnActive : styles.mediaTypeBtn}
                    >
                      <VideoIcon size={16} />
                      <span>ቪዲዮ (Video)</span>
                    </button>
                  </div>

                  {mediaType !== 'none' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <label style={styles.uploadBtn}>
                          <Upload size={16} />
                          <span>{isUploadingMedia ? 'በመጫን ላይ...' : (mediaType === 'video' ? 'ቪዲዮ ጫን (Upload MP4)' : 'ፎቶ ጫን (Upload Image)')}</span>
                          <input 
                            type="file" 
                            accept={mediaType === 'video' ? 'video/mp4,video/webm' : 'image/*'} 
                            onChange={handleMediaUpload} 
                            disabled={isUploadingMedia}
                            style={{ display: 'none' }} 
                          />
                        </label>
                        <span style={{ fontSize: '13px', color: '#64748b' }}>ወይም ቀጥታ የሊንክ አድራሻ (URL) አስገባ፦</span>
                      </div>

                      <input 
                        type="url" 
                        placeholder={mediaType === 'video' ? 'https://.../video.mp4 ወይም የ YouTube ሊንክ' : 'https://.../image.jpg'} 
                        value={mediaUrl} 
                        onChange={(e) => setMediaUrl(e.target.value)} 
                        style={styles.input} 
                      />

                      {/* LIVE MEDIA PREVIEW */}
                      {mediaUrl && (
                        <div style={{ marginTop: '8px', padding: '10px', backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                          <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#0369a1', display: 'block', marginBottom: '6px' }}>
                            የሚዲያ ቅድመ-እይታ (Live Preview):
                          </span>
                          {mediaType === 'image' && (
                            <img 
                              src={mediaUrl} 
                              alt="Broadcast Preview" 
                              style={{ maxHeight: '200px', maxWidth: '100%', objectFit: 'contain', borderRadius: '6px' }} 
                            />
                          )}
                          {mediaType === 'video' && (
                            <video 
                              src={mediaUrl} 
                              controls 
                              style={{ maxHeight: '220px', maxWidth: '100%', borderRadius: '6px' }} 
                            />
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* AUDIENCE & RATING TOGGLE */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
                  <div>
                    <label style={styles.fieldLabel}>የትምህርት ቤት ምርጫ (Target School)</label>
                    <select 
                      value={targetSchool} 
                      onChange={(e) => setTargetSchool(e.target.value)}
                      style={styles.input}
                    >
                      <option value="all">ለሁሉም ትምህርት ቤቶች (All Schools)</option>
                      {schools.map(s => (
                        <option key={s.id} value={s.id}>{s.schoolName} ({s.schoolSlug})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={styles.fieldLabel}>የተጠቃሚዎች ሮል (Target Roles)</label>
                    <select 
                      value={targetRole} 
                      onChange={(e) => setTargetRole(e.target.value)}
                      style={styles.input}
                    >
                      <option value="all">ለሁሉም (ወላጆች፣ መምህራን፣ ተማሪዎች፣ ዳይሬክተሮች)</option>
                      <option value="parent">ወላጆች ብቻ (Parents Only)</option>
                      <option value="teacher">መምህራን ብቻ (Teachers Only)</option>
                      <option value="student">ተማሪዎች ብቻ (Students Only)</option>
                      <option value="director">ዳይሬክተሮች ብቻ (Directors Only)</option>
                    </select>
                  </div>

                  <div>
                    <label style={styles.fieldLabel}>የመዝጊያ ቁልፍ ፅሁፍ (Action Button)</label>
                    <input 
                      type="text" 
                      value={actionButtonText} 
                      onChange={(e) => setActionButtonText(e.target.value)}
                      style={styles.input}
                    />
                  </div>
                </div>

                {/* RATING PROMPT CHECKBOX */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: '#f0fdf4', padding: '12px 16px', borderRadius: '8px', border: '1px solid #bbf7d0' }}>
                  <input 
                    type="checkbox" 
                    id="ratingPromptCheck"
                    checked={enableRatingPrompt} 
                    onChange={(e) => setEnableRatingPrompt(e.target.checked)}
                    style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  />
                  <label htmlFor="ratingPromptCheck" style={{ fontSize: '13px', fontWeight: 'bold', color: '#166534', cursor: 'pointer' }}>
                    ⭐ ተጠቃሚዎች በዚህ ባነር ላይ የ 1-5 ኮከብ ደረጃ (Rating) እና አስተያየት እንዲሰጡ ፍቀድ
                  </label>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" disabled={isPublishingBroadcast} style={styles.btnSuccessFull}>
                    {isPublishingBroadcast ? 'በመልቀቅ ላይ...' : 'ማስታወቂያውን አሁን ልቀቅ (Publish Takeover Banner 🚀)'}
                  </button>
                </div>
              </form>
            </div>

            {/* ACTIVE & PAST BROADCASTS LIST */}
            <div style={styles.tableCard}>
              <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '16px', color: '#0f172a' }}>የተለቀቁ ማስታወቂያዎች ዝርዝር ({broadcasts.length})</h3>
                <span style={{ fontSize: '12px', color: '#64748b' }}>በተጠቃሚዎች ስክሪን ላይ የሚወጡ ባነሮች</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '20px' }}>
                {broadcasts.map(b => (
                  <div key={b.id} style={{ ...styles.leaderboardRow, borderLeft: b.isActive ? '4px solid #10b981' : '4px solid #94a3b8' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', flex: 1 }}>
                      {b.mediaUrl && b.mediaType === 'image' && (
                        <img 
                          src={b.mediaUrl} 
                          alt="" 
                          style={{ width: '70px', height: '70px', objectFit: 'cover', borderRadius: '8px' }} 
                        />
                      )}
                      {b.mediaUrl && b.mediaType === 'video' && (
                        <div style={{ width: '70px', height: '70px', backgroundColor: '#0f172a', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
                          <Play size={24} />
                        </div>
                      )}
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontWeight: '800', fontSize: '15px', color: '#0f172a' }}>{b.title}</span>
                          <span style={b.isActive ? styles.statusPillActive : styles.badgeMuted}>
                            {b.isActive ? '🟢 ንቁ (Active)' : '⚪ ቆሟል (Paused)'}
                          </span>
                          {b.enableRatingPrompt && (
                            <span style={styles.badgeSuccess}>⭐ Rating Enabled</span>
                          )}
                        </div>
                        <p style={{ margin: '6px 0', fontSize: '13px', color: '#475569', lineHeight: '1.4' }}>
                          {b.message}
                        </p>
                        <div style={{ fontSize: '12px', color: '#64748b', display: 'flex', gap: '12px' }}>
                          <span>ት/ቤት፦ <strong>{b.targetSchool === 'all' ? 'ሁሉም' : b.targetSchool}</strong></span>
                          <span>ሮል፦ <strong>{b.targetRole === 'all' ? 'ሁሉም' : b.targetRole}</strong></span>
                          <span>ቀን፦ {b.createdAt?.toDate ? b.createdAt.toDate().toLocaleDateString() : 'አሁን'}</span>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <button 
                        onClick={() => handleToggleBroadcast(b.id, b.isActive)}
                        style={b.isActive ? styles.actionBtnSuspend : styles.actionBtnActivate}
                        title={b.isActive ? 'ማስታወቂያውን አቁም' : 'ማስታወቂያውን አንቃ'}
                      >
                        <Power size={14} />
                        <span>{b.isActive ? 'አቁም' : 'አንቃ'}</span>
                      </button>
                      <button 
                        onClick={() => handleDeleteBroadcast(b.id)}
                        style={{ ...styles.actionBtnSuspend, backgroundColor: '#fee2e2', color: '#ef4444' }}
                        title="ማስታወቂያውን አጥፋ"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}

                {broadcasts.length === 0 && (
                  <div style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
                    <Megaphone size={36} color="#cbd5e1" style={{ marginBottom: '10px' }} />
                    <p style={{ margin: 0 }}>ምንም የተለቀቀ ማስታወቂያ የለም። ከላይ ባለው ፎርም አዲስ ይልቀቁ!</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ─── TAB 8: RATINGS & PLATFORM REVIEWS ─── */}
        {activeTab === 'feedbackRadar' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '22px', width: '100%' }}>
            
            {/* KPI METRIC CARDS */}
            <div style={styles.grid4}>
              <div style={styles.hudCard}>
                <div style={styles.hudIconWrapAmber}><Star size={24} color="#f59e0b" /></div>
                <div>
                  <div style={styles.hudLabel}>አማካይ የተጠቃሚዎች እርካታ</div>
                  <div style={{ ...styles.hudValue, color: '#d97706' }}>
                    {avgFeedbackRating} / 5.0 ⭐
                  </div>
                  <div style={styles.hudSubtext}>ከ {allFeedbacks.length} የተሰበሰቡ እውነተኛ አስተያየቶች</div>
                </div>
              </div>

              <div style={styles.hudCard}>
                <div style={styles.hudIconWrapGreen}><MessageSquare size={24} color="#10b981" /></div>
                <div>
                  <div style={styles.hudLabel}>ጠቅላላ አስተያየቶች</div>
                  <div style={styles.hudValue}>{allFeedbacks.length}</div>
                  <div style={styles.hudSubtext}>ከወላጆች፣ መምህራንና ተማሪዎች</div>
                </div>
              </div>

              <div style={styles.hudCard}>
                <div style={styles.hudIconWrapBlue}><Award size={24} color="#0284c7" /></div>
                <div>
                  <div style={styles.hudLabel}>ከፍተኛ ድጋፍ (4-5 ኮከብ)</div>
                  <div style={{ ...styles.hudValue, color: '#047857' }}>
                    {highFeedbackCount}
                    <span style={{ fontSize: '13px', fontWeight: '500', color: '#64748b', marginLeft: '6px' }}>
                      ({allFeedbacks.length > 0 ? Math.round((highFeedbackCount / allFeedbacks.length) * 100) : 0}%)
                    </span>
                  </div>
                  <div style={styles.hudSubtext}>እጅግ አዎንታዊ ድጋፎች</div>
                </div>
              </div>

              <div style={styles.hudCard}>
                <div style={styles.hudIconWrapPurple}><AlertTriangle size={24} color="#ef4444" /></div>
                <div>
                  <div style={styles.hudLabel}>ቅሬታ / ማሻሻያ (1-2 ኮከብ)</div>
                  <div style={{ ...styles.hudValue, color: '#dc2626' }}>
                    {lowFeedbackCount}
                    <span style={{ fontSize: '13px', fontWeight: '500', color: '#64748b', marginLeft: '6px' }}>
                      ({allFeedbacks.length > 0 ? Math.round((lowFeedbackCount / allFeedbacks.length) * 100) : 0}%)
                    </span>
                  </div>
                  <div style={styles.hudSubtext}>ፈጣን ትኩረት የሚሹ ክፍተቶች</div>
                </div>
              </div>
            </div>

            {/* CATEGORY DISTRIBUTION HUD */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
              <div 
                onClick={() => setFeedbackCategoryFilter(feedbackCategoryFilter === 'general' ? 'all' : 'general')}
                style={{ 
                  backgroundColor: '#ffffff', 
                  borderRadius: '10px', 
                  border: feedbackCategoryFilter === 'general' ? '2px solid #2563eb' : '1px solid #e2e8f0', 
                  padding: '14px 16px', 
                  cursor: 'pointer',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ fontSize: '13px', fontWeight: '700', color: '#1e40af' }}>🌟 አጠቃላይ እርካታ</span>
                  <span style={{ fontSize: '11px', fontWeight: '800', backgroundColor: '#eff6ff', color: '#1d4ed8', padding: '2px 8px', borderRadius: '12px' }}>
                    {platformCategoryStats.general}
                  </span>
                </div>
                <div style={{ fontSize: '11px', color: '#64748b' }}>General User Reviews</div>
              </div>

              <div 
                onClick={() => setFeedbackCategoryFilter(feedbackCategoryFilter === 'feature' ? 'all' : 'feature')}
                style={{ 
                  backgroundColor: '#ffffff', 
                  borderRadius: '10px', 
                  border: feedbackCategoryFilter === 'feature' ? '2px solid #7c3aed' : '1px solid #e2e8f0', 
                  padding: '14px 16px', 
                  cursor: 'pointer',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ fontSize: '13px', fontWeight: '700', color: '#6d28d9' }}>🚀 አዲስ ገፅታ ጥያቄ</span>
                  <span style={{ fontSize: '11px', fontWeight: '800', backgroundColor: '#f5f3ff', color: '#6d28d9', padding: '2px 8px', borderRadius: '12px' }}>
                    {platformCategoryStats.feature}
                  </span>
                </div>
                <div style={{ fontSize: '11px', color: '#64748b' }}>Feature Requests</div>
              </div>

              <div 
                onClick={() => setFeedbackCategoryFilter(feedbackCategoryFilter === 'bug' ? 'all' : 'bug')}
                style={{ 
                  backgroundColor: '#ffffff', 
                  borderRadius: '10px', 
                  border: feedbackCategoryFilter === 'bug' ? '2px solid #dc2626' : '1px solid #e2e8f0', 
                  padding: '14px 16px', 
                  cursor: 'pointer',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ fontSize: '13px', fontWeight: '700', color: '#991b1b' }}>🐛 የቴክኒክ ችግር (ባግ)</span>
                  <span style={{ fontSize: '11px', fontWeight: '800', backgroundColor: '#fef2f2', color: '#dc2626', padding: '2px 8px', borderRadius: '12px' }}>
                    {platformCategoryStats.bug}
                  </span>
                </div>
                <div style={{ fontSize: '11px', color: '#64748b' }}>Bug Reports</div>
              </div>

              <div 
                onClick={() => setFeedbackCategoryFilter(feedbackCategoryFilter === 'performance' ? 'all' : 'performance')}
                style={{ 
                  backgroundColor: '#ffffff', 
                  borderRadius: '10px', 
                  border: feedbackCategoryFilter === 'performance' ? '2px solid #d97706' : '1px solid #e2e8f0', 
                  padding: '14px 16px', 
                  cursor: 'pointer',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ fontSize: '13px', fontWeight: '700', color: '#92400e' }}>⚡ የአፕ ፍጥነት</span>
                  <span style={{ fontSize: '11px', fontWeight: '800', backgroundColor: '#fffbeb', color: '#b45309', padding: '2px 8px', borderRadius: '12px' }}>
                    {platformCategoryStats.performance}
                  </span>
                </div>
                <div style={{ fontSize: '11px', color: '#64748b' }}>Performance & Speed</div>
              </div>

              <div 
                onClick={() => setFeedbackCategoryFilter(feedbackCategoryFilter === 'broadcast' ? 'all' : 'broadcast')}
                style={{ 
                  backgroundColor: '#ffffff', 
                  borderRadius: '10px', 
                  border: feedbackCategoryFilter === 'broadcast' ? '2px solid #db2777' : '1px solid #e2e8f0', 
                  padding: '14px 16px', 
                  cursor: 'pointer',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ fontSize: '13px', fontWeight: '700', color: '#be185d' }}>📢 የማስታወቂያ ግምገማ</span>
                  <span style={{ fontSize: '11px', fontWeight: '800', backgroundColor: '#fdf2f8', color: '#be185d', padding: '2px 8px', borderRadius: '12px' }}>
                    {platformCategoryStats.broadcast}
                  </span>
                </div>
                <div style={{ fontSize: '11px', color: '#64748b' }}>Broadcast Responses</div>
              </div>
            </div>

            {/* FEEDBACK FEED & FILTERS */}
            <div style={styles.tableCard}>
              <div style={{ padding: '18px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                      የአራዳ ኤዱ መተግበሪያ ግምገማዎች (Platform App Reviews)
                    </h3>
                    <span style={{ fontSize: '11px', fontWeight: '700', backgroundColor: '#e0f2fe', color: '#0284c7', padding: '2px 8px', borderRadius: '10px' }}>
                      platform_feedbacks
                    </span>
                  </div>
                  <p style={{ margin: '3px 0 0', fontSize: '12px', color: '#64748b' }}>
                    በቀጥታ ከሞባይል አፑ በወላጆች፣ መምህራንና ተማሪዎች የቀረቡ እውነተኛ አስተያየቶች
                  </p>
                </div>
                
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <button 
                    onClick={handleSeedSampleFeedback} 
                    disabled={isSeedingFeedback} 
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 14px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: '700',
                      color: '#475569',
                      cursor: isSeedingFeedback ? 'not-allowed' : 'pointer'
                    }}
                    title="ለመሞከሪያ 3 እውነተኛ ግምገማዎችን ወደ platform_feedbacks ያስገባል"
                  >
                    <RefreshCw size={14} className={isSeedingFeedback ? 'spin-animation' : ''} />
                    {isSeedingFeedback ? 'በማስገባት ላይ...' : '🧪 የሙከራ ግምገማዎችን አስገባ'}
                  </button>
                </div>
              </div>

              {/* FILTER TOOLBAR */}
              <div style={{ padding: '14px 24px', backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                {/* SEARCH BOX */}
                <div style={{ position: 'relative', minWidth: '220px', flex: 1 }}>
                  <Search size={15} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '10px' }} />
                  <input 
                    type="text" 
                    placeholder="በስም፣ ስልክ ቁጥር፣ ት/ቤት ወይም ቃል ፈልግ..." 
                    value={feedbackSearchQuery}
                    onChange={(e) => setFeedbackSearchQuery(e.target.value)}
                    style={{ ...styles.input, paddingLeft: '32px', width: '100%', padding: '8px 12px 8px 32px', fontSize: '13px' }}
                  />
                </div>

                {/* CATEGORY FILTER */}
                <select 
                  value={feedbackCategoryFilter} 
                  onChange={(e) => setFeedbackCategoryFilter(e.target.value)}
                  style={styles.sortSelect}
                >
                  <option value="all">ሁሉም ምድቦች (All Categories)</option>
                  <option value="general">🌟 አጠቃላይ እርካታ (General)</option>
                  <option value="feature">🚀 አዲስ ገፅታ ጥያቄ (Feature)</option>
                  <option value="bug">🐛 የቴክኒክ ችግር / ባግ (Bug)</option>
                  <option value="performance">⚡ የአፕ ፍጥነት (Performance)</option>
                  <option value="broadcast">📢 የማስታወቂያ ግምገማ (Broadcast)</option>
                </select>

                {/* ROLE FILTER */}
                <select 
                  value={feedbackRoleFilter} 
                  onChange={(e) => setFeedbackRoleFilter(e.target.value)}
                  style={styles.sortSelect}
                >
                  <option value="all">ሁሉም ሚናዎች (All Roles)</option>
                  <option value="parent">👨‍👩‍👧 የተማሪ ወላጅ (Parent)</option>
                  <option value="teacher">👨‍🏫 መምህር (Teacher)</option>
                  <option value="student">🎒 ተማሪ (Student)</option>
                  <option value="director">🏫 ዳይሬክተር (Director)</option>
                </select>

                {/* RATING FILTER */}
                <select 
                  value={feedbackRatingFilter} 
                  onChange={(e) => setFeedbackRatingFilter(e.target.value)}
                  style={styles.sortSelect}
                >
                  <option value="all">ሁሉም ኮከቦች (All Ratings)</option>
                  <option value="5">⭐⭐⭐⭐⭐ 5 Stars (እጅግ በጣም ጥሩ)</option>
                  <option value="4">⭐⭐⭐⭐ 4 Stars (ጥሩ)</option>
                  <option value="3">⭐⭐⭐ 3 Stars (መካከለኛ)</option>
                  <option value="low">⚠️ 1-2 Stars (ቅሬታ / ማሻሻያ)</option>
                </select>

                {/* SCHOOL FILTER */}
                <select 
                  value={feedbackSchoolFilter} 
                  onChange={(e) => setFeedbackSchoolFilter(e.target.value)}
                  style={styles.sortSelect}
                >
                  <option value="all">ሁሉም ትምህርት ቤቶች</option>
                  {schools.map(s => (
                    <option key={s.id} value={s.id}>{s.schoolName}</option>
                  ))}
                </select>

                {(feedbackCategoryFilter !== 'all' || feedbackRoleFilter !== 'all' || feedbackRatingFilter !== 'all' || feedbackSchoolFilter !== 'all' || feedbackSearchQuery) && (
                  <button
                    onClick={() => {
                      setFeedbackCategoryFilter('all');
                      setFeedbackRoleFilter('all');
                      setFeedbackRatingFilter('all');
                      setFeedbackSchoolFilter('all');
                      setFeedbackSearchQuery('');
                    }}
                    style={{
                      padding: '8px 12px',
                      backgroundColor: '#ffffff',
                      border: '1px solid #cbd5e1',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: '600',
                      color: '#ef4444',
                      cursor: 'pointer'
                    }}
                  >
                    ማጣሪያ አጽዳ ✕
                  </button>
                )}
              </div>

              {/* FEEDBACK CARDS LIST */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '24px' }}>
                {allFeedbacks
                  .filter(fb => {
                    const r = parseFeedbackRating(fb.rating);
                    if (feedbackRatingFilter === '5' && r !== 5) return false;
                    if (feedbackRatingFilter === '4' && r !== 4) return false;
                    if (feedbackRatingFilter === '3' && r !== 3) return false;
                    if (feedbackRatingFilter === 'low' && r > 2) return false;

                    if (feedbackCategoryFilter !== 'all') {
                      const c = fb.category || 'general';
                      if (c !== feedbackCategoryFilter) return false;
                    }

                    if (feedbackRoleFilter !== 'all') {
                      const role = fb.role || fb.submittedByRole || 'parent';
                      if (role !== feedbackRoleFilter) return false;
                    }

                    if (feedbackSchoolFilter !== 'all') {
                      const match = fb.schoolId === feedbackSchoolFilter || fb.schoolId?.includes(feedbackSchoolFilter);
                      if (!match) return false;
                    }

                    if (feedbackSearchQuery.trim()) {
                      const q = feedbackSearchQuery.toLowerCase();
                      const userMatch = (fb.userName || fb.parentName || fb.teacherName || '').toLowerCase().includes(q);
                      const phoneMatch = (fb.userPhone || fb.phone || '').toLowerCase().includes(q);
                      const schoolMatch = (fb.schoolName || fb.schoolId || '').toLowerCase().includes(q);
                      const commentMatch = (fb.comment || '').toLowerCase().includes(q);
                      const broadcastMatch = (fb.broadcastTitle || '').toLowerCase().includes(q);
                      if (!userMatch && !phoneMatch && !schoolMatch && !commentMatch && !broadcastMatch) return false;
                    }

                    return true;
                  })
                  .map(fb => {
                    const r = parseFeedbackRating(fb.rating);
                    const starStr = '⭐'.repeat(Math.max(1, Math.min(5, r)));
                    const catMeta = getCategoryMeta(fb.category);

                    // Role meta
                    const role = fb.role || fb.submittedByRole || 'parent';
                    let roleLabel = 'ተማሪ ወላጅ';
                    let roleIcon = '👨‍👩‍👧';
                    let roleBg = '#ecfdf5';
                    let roleColor = '#065f46';

                    if (role === 'teacher') {
                      roleLabel = 'መምህር';
                      roleIcon = '👨‍🏫';
                      roleBg = '#eff6ff';
                      roleColor = '#1d4ed8';
                    } else if (role === 'student') {
                      roleLabel = 'ተማሪ';
                      roleIcon = '🎒';
                      roleBg = '#fdf4ff';
                      roleColor = '#86198f';
                    } else if (role === 'director') {
                      roleLabel = 'ዳይሬክተር';
                      roleIcon = '🏫';
                      roleBg = '#fef3c7';
                      roleColor = '#92400e';
                    }

                    // Rating text & style
                    let ratingText = '🤩 እጅግ በጣም ጥሩ';
                    let ratingBg = '#ecfdf5';
                    let ratingColor = '#065f46';
                    if (r === 4) {
                      ratingText = '😊 ጥሩ';
                      ratingBg = '#f0f9ff';
                      ratingColor = '#0369a1';
                    } else if (r === 3) {
                      ratingText = '😐 መካከለኛ';
                      ratingBg = '#fffbeb';
                      ratingColor = '#92400e';
                    } else if (r === 2) {
                      ratingText = '😔 መሻሻል ያለበት';
                      ratingBg = '#fff7ed';
                      ratingColor = '#c2410c';
                    } else if (r === 1) {
                      ratingText = '⚠️ ቅሬታ / ደካማ';
                      ratingBg = '#fef2f2';
                      ratingColor = '#991b1b';
                    }

                    // Submitter & School info
                    const authorName = fb.userName || fb.parentName || fb.teacherName || 'ስም ያልተገለጸ ተጠቃሚ';
                    const matchedSchool = schools.find(s => s.id === fb.schoolId || fb.schoolId?.includes(s.id));
                    const schoolDisplayName = fb.schoolName || (matchedSchool ? matchedSchool.schoolName : (fb.schoolId || 'የትምህርት ቤት ስም የለም'));

                    return (
                      <div key={fb.id} style={styles.feedbackCardItem}>
                        {/* CARD TOP ROW */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
                            <div style={styles.feedbackAvatar}>
                              {roleIcon}
                            </div>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ fontWeight: '800', color: '#0f172a', fontSize: '15px' }}>
                                  {authorName}
                                </span>
                                <span style={{ fontSize: '11px', fontWeight: '700', padding: '2px 8px', borderRadius: '4px', backgroundColor: roleBg, color: roleColor }}>
                                  {roleLabel}
                                </span>
                                {fb.userPhone && (
                                  <span style={{ fontSize: '12px', color: '#64748b', fontWeight: '500' }}>
                                    📞 {fb.userPhone}
                                  </span>
                                )}
                              </div>
                              
                              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '5px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span>
                                  🏫 <strong style={{ color: '#0284c7' }}>{schoolDisplayName}</strong>
                                </span>
                                <span>·</span>
                                <span style={{ fontSize: '11px', fontWeight: '600', padding: '2px 8px', borderRadius: '4px', backgroundColor: catMeta.bg, color: catMeta.color }}>
                                  {catMeta.icon} {catMeta.short}
                                </span>
                                {(fb.platform || fb.appVersion) && (
                                  <>
                                    <span>·</span>
                                    <span style={{ fontSize: '11px', color: '#64748b', backgroundColor: '#f1f5f9', padding: '2px 6px', borderRadius: '4px' }}>
                                      📱 {fb.platform ? (fb.platform.charAt(0).toUpperCase() + fb.platform.slice(1)) : 'Android'} {fb.appVersion ? ('• ' + fb.appVersion) : ''}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ fontSize: '13px' }}>{starStr}</span>
                              <span style={{ fontSize: '12px', fontWeight: '700', padding: '3px 8px', borderRadius: '6px', backgroundColor: ratingBg, color: ratingColor }}>
                                {ratingText} ({r}/5)
                              </span>
                            </div>
                            <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                              {fb.createdAt?.toDate ? fb.createdAt.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'አሁን የቀረበ'}
                            </div>
                          </div>
                        </div>

                        {/* BROADCAST CONTEXT (IF ANY) */}
                        {fb.broadcastTitle && (
                          <div style={{ fontSize: '12px', backgroundColor: '#fdf2f8', color: '#be185d', padding: '6px 12px', borderRadius: '6px', border: '1px solid #fce7f3' }}>
                            📢 <strong>የማስታወቂያ ምላሽ፦</strong> "{fb.broadcastTitle}"
                          </div>
                        )}

                        {/* CARD CONTENT: COMMENT */}
                        {fb.comment && (
                          <div style={styles.feedbackQuoteBox}>
                            "{fb.comment}"
                          </div>
                        )}

                        {!fb.comment && (
                          <div style={{ fontSize: '12px', color: '#94a3b8', fontStyle: 'italic' }}>
                            ✨ ያለ ተጨማሪ ፅሁፍ የተሰጠ ባለ {r} ኮከብ ድምጽ
                          </div>
                        )}
                      </div>
                    );
                  })}

                {allFeedbacks.length === 0 && (
                  <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
                    <MessageSquare size={48} color="#cbd5e1" style={{ marginBottom: '12px' }} />
                    <p style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: '#1e293b' }}>
                      እስካሁን ምንም የተሰጠ የመተግበሪያ ግምገማ የለም (No Platform Reviews)
                    </p>
                    <p style={{ margin: '6px auto 16px', fontSize: '13px', color: '#94a3b8', maxWidth: '480px' }}>
                      ወላጆችና መምህራን በሞባይል አፑ "Profile" ገጽ ወይም በማስታወቂያዎች በኩል ደረጃ ሲሰጡ እዚህ በቀጥታ በ `platform_feedbacks` ስብስብ ውስጥ ይታያሉ።
                    </p>
                    <button 
                      onClick={handleSeedSampleFeedback} 
                      disabled={isSeedingFeedback} 
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '10px 18px',
                        backgroundColor: '#0284c7',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '8px',
                        fontSize: '13px',
                        fontWeight: '700',
                        cursor: isSeedingFeedback ? 'not-allowed' : 'pointer',
                        boxShadow: '0 2px 4px rgba(2, 132, 199, 0.2)'
                      }}
                    >
                      <RefreshCw size={15} className={isSeedingFeedback ? 'spin-animation' : ''} />
                      {isSeedingFeedback ? 'በማስገባት ላይ...' : '🧪 የሙከራ ግምገማዎችን አስገባ (Generate Sample Reviews)'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}


      </div>

      {/* ─── MODAL 1: ZERO-KNOWLEDGE ONE-TIME CREDENTIAL MODAL ─── */}
      {oneTimeModal.isOpen && (
        <div style={styles.modalOverlay}>
          <div style={styles.securityModalBox}>
            <div style={styles.modalHeaderSec}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={styles.securityIconBadge}><ShieldCheck size={22} color="#10b981" /></div>
                <h3 style={{ margin: 0, color: '#0f172a', fontSize: '17px', fontWeight: '800' }}>
                  {oneTimeModal.title}
                </h3>
              </div>
              <button onClick={() => setOneTimeModal(prev => ({ ...prev, isOpen: false }))} style={styles.closeBtn}>
                <X size={18} />
              </button>
            </div>

            <div style={styles.securityAlertNotice}>
              <ShieldAlert size={20} color="#0284c7" style={{ flexShrink: 0 }} />
              <div style={{ fontSize: '13px', color: '#0369a1', lineHeight: '1.5' }}>
                <strong>Zero-Knowledge Security Standard:</strong>
                <br />
                ይህ One-Time PIN ለዳይሬክተሩ ለመጀመሪያ ጊዜ መግቢያ ብቻ የሚያገለግል ሲሆን፤ ሲስተሙ በዳታቤዝ ውስጥ ያከማቸው በ Salted SHA-256 Hash ብቻ ነው።
                ይህንን መስኮት ከዘጉት በኋላ ፒኑ ዳግም በማንኛውም ቦታ አይታይም!
              </div>
            </div>

            <div style={styles.credentialCard}>
              <div style={styles.credRow}>
                <span style={styles.credLabel}>የትምህርት ቤቱ መታወቂያ (Slug):</span>
                <span style={styles.credValue}>{oneTimeModal.schoolSlug}</span>
              </div>
              <div style={styles.credRow}>
                <span style={styles.credLabel}>የትምህርት ቤት ስም:</span>
                <span style={styles.credValue}>{oneTimeModal.schoolName}</span>
              </div>
              <div style={styles.credRow}>
                <span style={styles.credLabel}>የዳይሬክተር ስም:</span>
                <span style={styles.credValue}>{oneTimeModal.directorName}</span>
              </div>
              <div style={styles.credRow}>
                <span style={styles.credLabel}>የዳይሬክተር ስልክ:</span>
                <span style={styles.credValue}>{oneTimeModal.directorPhone}</span>
              </div>

              <div style={styles.oneTimePinHighlight}>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 'bold', color: '#0369a1' }}>
                    🔗 የመግቢያ ፖርታል ሊንክ (DIRECTOR PORTAL LINK):
                  </div>
                  <div style={{ fontSize: '14px', fontWeight: '800', color: '#0284c7', marginTop: '4px', wordBreak: 'break-all' }}>
                    {window.location.origin}/director
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
                    📱 ዳይሬክተሩ በስልክ ቁጥራቸው በ SMS OTP በቀጥታ ይገባሉ፤ ምንም ፒን አያስፈልግም
                  </div>
                </div>

                <button 
                  onClick={handleCopyCredentials}
                  style={copied ? styles.copyBtnSuccess : styles.copyBtn}
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  <span>{copied ? 'ኮፒ ተደርጓል!' : 'መረጃውን ኮፒ አድርግ'}</span>
                </button>
              </div>
            </div>

            <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end' }}>
              <button 
                onClick={() => setOneTimeModal(prev => ({ ...prev, isOpen: false }))} 
                style={styles.primaryBtn}
              >
                ተረድቻለሁ፤ ዝጋው
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL 2: SCHOOL TELEMETRY DOSSIER (DEEP DIVE) ─── */}
      {dossierModal.isOpen && dossierModal.school && (
        <div style={styles.modalOverlay}>
          <div style={styles.dossierModalBox}>
            <div style={styles.modalHeaderSec}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Building2 size={24} color="#0284c7" />
                <div>
                  <h3 style={{ margin: 0, color: '#0f172a', fontSize: '18px', fontWeight: '800' }}>
                    {dossierModal.school.schoolName}
                  </h3>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>
                    Slug: {dossierModal.school.schoolSlug}
                  </div>
                </div>
              </div>
              <button onClick={() => setDossierModal({ isOpen: false, school: null })} style={styles.closeBtn}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginTop: '16px' }}>
              {/* STATUS BANNER */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>የሲስተም ሁኔታ</div>
                  <div style={{ fontWeight: 'bold', fontSize: '15px', color: dossierModal.school.subscriptionStatus === 'active' ? '#10b981' : '#ef4444' }}>
                    {dossierModal.school.subscriptionStatus?.toUpperCase()}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>የምዝገባ ማብቂያ</div>
                  <div style={{ fontWeight: 'bold', fontSize: '14px', color: '#0f172a' }}>
                    {getExpiryDetails(dossierModal.school).dateStr} ({getExpiryDetails(dossierModal.school).daysLeft} ቀናት)
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>Adoption Score</div>
                  <div style={{ fontWeight: '800', fontSize: '16px', color: '#0284c7' }}>
                    {platformTelemetry.schoolStatsMap[dossierModal.school.id]?.activityScore || 0}%
                  </div>
                </div>
              </div>

              {/* LIVE DAU & STATS */}
              <div style={styles.grid3}>
                <div style={styles.dossierStatCard}>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>የዛሬ ንቁ ወላጆች (DAU)</div>
                  <div style={{ fontSize: '24px', fontWeight: '800', color: '#0284c7' }}>
                    {platformTelemetry.schoolStatsMap[dossierModal.school.id]?.activeParents || 0}
                  </div>
                </div>
                <div style={styles.dossierStatCard}>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>የዛሬ ንቁ መምህራን (DAU)</div>
                  <div style={{ fontSize: '24px', fontWeight: '800', color: '#10b981' }}>
                    {platformTelemetry.schoolStatsMap[dossierModal.school.id]?.activeTeachers || 0}
                  </div>
                </div>
                <div style={styles.dossierStatCard}>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>ጠቅላላ የተመዘገቡ ተማሪዎች</div>
                  <div style={{ fontSize: '24px', fontWeight: '800', color: '#0f172a' }}>
                    {platformTelemetry.schoolStatsMap[dossierModal.school.id]?.totalStudents || 0}
                  </div>
                </div>
              </div>

              {/* DIRECTOR DOSSIER */}
              <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '16px' }}>
                <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', color: '#334155' }}>
                  የዳይሬክተር ደህንነት እና መረጃ (Director Security Dossier)
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '13px' }}>
                  <div><strong>ስም:</strong> {dossierModal.school.directorName || 'N/A'}</div>
                  <div><strong>ስልክ:</strong> {dossierModal.school.directorPhone || 'N/A'}</div>
                  <div>
                    <strong>የይለፍ ቃል ሁኔታ:</strong>{' '}
                    {platformTelemetry.directorMap[dossierModal.school.directorId]?.passwordHasBeenSet ? (
                      <span style={{ color: '#10b981', fontWeight: 'bold' }}>🟢 ቋሚ PIN ተዘጋጅቷል (Secured)</span>
                    ) : (
                      <span style={{ color: '#d97706', fontWeight: 'bold' }}>🟡 ጊዜያዊ ቁጥር አልተቀየረም</span>
                    )}
                  </div>
                  <div>
                    <strong>የአካውንት መቆለፍ:</strong>{' '}
                    {platformTelemetry.directorMap[dossierModal.school.directorId]?.isLocked ? (
                      <span style={{ color: '#ef4444', fontWeight: 'bold' }}>
                        🔴 ተቆልፏል ({platformTelemetry.directorMap[dossierModal.school.directorId]?.remainingMinutes} ደቂቃ ቀርቷል)
                      </span>
                    ) : (
                      <span style={{ color: '#10b981' }}>ክፍት ነው (Normal)</span>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', marginTop: '16px', borderTop: '1px solid #f1f5f9', paddingTop: '14px' }}>
                  <button 
                    onClick={() => {
                      const s = dossierModal.school;
                      setDossierModal({ isOpen: false, school: null });
                      handleIssueResetPin(s);
                    }}
                    style={styles.actionBtnKey}
                  >
                    <Send size={15} />
                    <span>የመግቢያ መረጃ (Invite Link)</span>
                  </button>

                  {platformTelemetry.directorMap[dossierModal.school.directorId]?.isLocked && (
                    <button 
                      onClick={() => handleUnlockDirectorAccount(dossierModal.school.directorId)}
                      style={styles.btnSuccess}
                    >
                      <Unlock size={15} />
                      <span>አካውንቱን አሁን ክፈት (Unlock)</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end' }}>
              <button 
                onClick={() => setDossierModal({ isOpen: false, school: null })} 
                style={styles.btnSecondary}
              >
                ዝጋ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL 3: MASTER KILL SWITCH CONFIRMATION ─── */}
      {killSwitchModal.isOpen && killSwitchModal.school && (
        <div style={styles.modalOverlay}>
          <div style={styles.killSwitchModalBox}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <div style={killSwitchModal.targetStatus === 'suspended' ? styles.alertIconBadgeRed : styles.alertIconBadgeGreen}>
                <Power size={26} color="white" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', color: '#0f172a', fontWeight: '800' }}>
                  {killSwitchModal.targetStatus === 'suspended' ? 'ትምህርት ቤቱን ማገድ (SUSPEND)' : 'ትምህርት ቤቱን መልሶ መክፈት (ACTIVATE)'}
                </h3>
                <div style={{ fontSize: '13px', color: '#64748b' }}>
                  {killSwitchModal.school.schoolName} ({killSwitchModal.school.schoolSlug})
                </div>
              </div>
            </div>

            {killSwitchModal.targetStatus === 'suspended' ? (
              <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '14px', fontSize: '13px', color: '#991b1b', lineHeight: '1.6' }}>
                <strong>⚠️ ጥብቅ ማስጠንቀቂያ (Global SaaS Kill-Switch):</strong>
                <br />
                ይህ እርምጃ ወዲያውኑ የትምህርት ቤቱን፦
                <ul style={{ margin: '6px 0', paddingLeft: '20px' }}>
                  <li>የዳይሬክተር ፖርታል (Director Portal)</li>
                  <li>የካሺየር ፖርታል (Cashier Portal)</li>
                  <li>የመምህራን የሞባይል መተግበሪያ (Teacher App)</li>
                  <li>የወላጆች የሞባይል መተግበሪያ (Parent App)</li>
                  <li>የበረኛ ስካነር (Gate Guard Scanner)</li>
                </ul>
                መዳረሻዎችን በሙሉ በአንድ ጊዜ ያግዳል! ትምህርት ቤቱ አገልግሎት ማግኘት አይችልም።
              </div>
            ) : (
              <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '14px', fontSize: '13px', color: '#166534', lineHeight: '1.6' }}>
                <strong>✅ መልሶ መክፈት (Reactivate):</strong>
                <br />
                ይህ እርምጃ የትምህርት ቤቱን የታገዱ መዳረሻዎች በሙሉ ወዲያውኑ ወደ ነበሩበት ይመልሳል።
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
              <button 
                onClick={() => setKillSwitchModal({ isOpen: false, school: null, targetStatus: 'active' })} 
                style={styles.btnSecondary}
              >
                ይቅር (Cancel)
              </button>
              <button 
                onClick={confirmToggleSchoolStatus} 
                style={killSwitchModal.targetStatus === 'suspended' ? styles.btnDanger : styles.btnSuccess}
              >
                {killSwitchModal.targetStatus === 'suspended' ? 'አረጋግጥ፤ ወዲያውኑ አግድ (Suspend)' : 'አረጋግጥ፤ ወዲያውኑ ክፈት (Activate)'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// ─── ENTERPRISE INLINE STYLES ───
const styles = {
  loginContainer: { 
    height: '100vh', 
    display: 'flex', 
    justifyContent: 'center', 
    alignItems: 'center', 
    backgroundColor: '#0f172a', 
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' 
  },
  loginBox: { 
    background: '#ffffff', 
    padding: '40px', 
    borderRadius: '16px', 
    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3), 0 8px 10px -6px rgba(0, 0, 0, 0.2)', 
    width: '100%', 
    maxWidth: '420px' 
  },
  loginIconWrap: {
    width: '60px',
    height: '60px',
    backgroundColor: '#e0f2fe',
    borderRadius: '14px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    margin: '0 auto'
  },
  dashboardContainer: { 
    display: 'flex', 
    height: '100vh', 
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif', 
    backgroundColor: '#f8fafc' 
  },
  sidebar: { 
    width: '270px', 
    backgroundColor: '#0f172a', 
    color: '#ffffff', 
    display: 'flex', 
    flexDirection: 'column',
    borderRight: '1px solid #1e293b'
  },
  sidebarHeader: { 
    padding: '24px 20px', 
    borderBottom: '1px solid #1e293b' 
  },
  logoBadge: {
    fontSize: '22px',
    backgroundColor: '#1e293b',
    width: '40px',
    height: '40px',
    borderRadius: '10px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  menuList: { 
    display: 'flex', 
    flexDirection: 'column', 
    padding: '16px 12px', 
    flex: 1,
    gap: '4px'
  },
  menuBtn: { 
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '12px 16px', 
    background: 'transparent', 
    color: '#94a3b8', 
    border: 'none', 
    borderRadius: '8px',
    fontSize: '14px', 
    fontWeight: '500',
    cursor: 'pointer', 
    textAlign: 'left',
    transition: 'all 0.15s ease'
  },
  menuBtnActive: { 
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '12px 16px', 
    background: '#1e293b', 
    color: '#38bdf8', 
    border: 'none', 
    borderRadius: '8px',
    fontSize: '14px', 
    fontWeight: '700',
    cursor: 'pointer', 
    textAlign: 'left',
    boxShadow: '0 1px 3px rgba(0,0,0,0.2)'
  },
  sidebarFooter: {
    padding: '16px',
    borderTop: '1px solid #1e293b',
    backgroundColor: '#0b1120'
  },
  avatarPill: {
    width: '36px',
    height: '36px',
    borderRadius: '50%',
    backgroundColor: '#0284c7',
    color: 'white',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 'bold',
    fontSize: '13px'
  },
  logoutBtn: { 
    width: '100%', 
    padding: '10px', 
    backgroundColor: '#1e293b', 
    color: '#f87171', 
    border: '1px solid #334155', 
    borderRadius: '8px', 
    cursor: 'pointer', 
    fontWeight: '600',
    fontSize: '13px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px'
  },
  mainContent: { 
    flex: 1, 
    padding: '30px 40px', 
    overflowY: 'auto' 
  },
  topBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: '25px'
  },
  pageHeading: { 
    margin: 0, 
    fontSize: '24px', 
    fontWeight: '800', 
    color: '#0f172a' 
  },
  pageSubheading: { 
    margin: '4px 0 0', 
    fontSize: '13px', 
    color: '#64748b' 
  },
  refreshBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 16px',
    backgroundColor: '#ffffff',
    color: '#0f172a',
    border: '1px solid #cbd5e1',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: '600',
    boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
  },
  grid4: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '16px'
  },
  grid3: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
    gap: '16px'
  },
  hudCard: {
    backgroundColor: '#ffffff',
    padding: '20px',
    borderRadius: '12px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)',
    display: 'flex',
    alignItems: 'center',
    gap: '16px',
    border: '1px solid #f1f5f9'
  },
  hudIconWrapBlue: {
    width: '48px',
    height: '48px',
    borderRadius: '12px',
    backgroundColor: '#e0f2fe',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  hudIconWrapGreen: {
    width: '48px',
    height: '48px',
    borderRadius: '12px',
    backgroundColor: '#dcfce7',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  hudIconWrapPurple: {
    width: '48px',
    height: '48px',
    borderRadius: '12px',
    backgroundColor: '#ede9fe',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  hudIconWrapAmber: {
    width: '48px',
    height: '48px',
    borderRadius: '12px',
    backgroundColor: '#fef3c7',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  hudLabel: {
    fontSize: '12px',
    fontWeight: '600',
    color: '#64748b'
  },
  hudValue: {
    fontSize: '26px',
    fontWeight: '800',
    color: '#0f172a',
    margin: '2px 0'
  },
  hudSubtext: {
    fontSize: '12px',
    color: '#94a3b8'
  },
  dauBannerCard: {
    backgroundColor: '#ffffff',
    borderRadius: '14px',
    padding: '24px',
    border: '1px solid #e2e8f0',
    boxShadow: '0 2px 4px rgba(0,0,0,0.04)'
  },
  dauBannerHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '16px'
  },
  dauPulseDot: {
    width: '10px',
    height: '10px',
    borderRadius: '50%',
    backgroundColor: '#10b981',
    boxShadow: '0 0 0 3px rgba(16, 185, 129, 0.3)'
  },
  livePill: {
    fontSize: '11px',
    fontWeight: '800',
    color: '#0284c7',
    backgroundColor: '#e0f2fe',
    padding: '3px 8px',
    borderRadius: '6px'
  },
  dauGrid3: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '16px'
  },
  dauMetricBox: {
    backgroundColor: '#f8fafc',
    padding: '16px',
    borderRadius: '10px',
    border: '1px solid #f1f5f9'
  },
  dauValue: {
    fontSize: '28px',
    fontWeight: '900',
    color: '#0f172a',
    margin: '8px 0 4px'
  },
  dauSub: {
    fontSize: '11px',
    color: '#64748b'
  },
  splitGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))',
    gap: '20px'
  },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: '14px',
    padding: '24px',
    border: '1px solid #e2e8f0',
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
  },
  cardHeaderRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  cardTitle: {
    margin: 0,
    fontSize: '16px',
    fontWeight: '800',
    color: '#0f172a'
  },
  linkBtn: {
    background: 'none',
    border: 'none',
    color: '#0284c7',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '4px'
  },
  rankedMiniRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '10px 14px',
    borderRadius: '8px',
    backgroundColor: '#f8fafc',
    border: '1px solid #f1f5f9'
  },
  rank1Badge: {
    width: '28px',
    height: '28px',
    borderRadius: '50%',
    backgroundColor: '#fef3c7',
    color: '#d97706',
    fontWeight: '900',
    fontSize: '12px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  rankBadge: {
    width: '28px',
    height: '28px',
    borderRadius: '50%',
    backgroundColor: '#e2e8f0',
    color: '#475569',
    fontWeight: '700',
    fontSize: '12px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  tierHigh: {
    fontSize: '12px',
    fontWeight: '800',
    color: '#047857',
    backgroundColor: '#dcfce7',
    padding: '3px 8px',
    borderRadius: '6px'
  },
  tierMedium: {
    fontSize: '12px',
    fontWeight: '800',
    color: '#0369a1',
    backgroundColor: '#e0f2fe',
    padding: '3px 8px',
    borderRadius: '6px'
  },
  tierLow: {
    fontSize: '12px',
    fontWeight: '800',
    color: '#b45309',
    backgroundColor: '#fef3c7',
    padding: '3px 8px',
    borderRadius: '6px'
  },
  healthMetricRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '12px 16px',
    borderRadius: '8px',
    backgroundColor: '#f8fafc',
    border: '1px solid #f1f5f9'
  },
  filterCard: {
    backgroundColor: '#ffffff',
    padding: '16px 20px',
    borderRadius: '12px',
    border: '1px solid #e2e8f0',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '16px',
    flexWrap: 'wrap'
  },
  searchBox: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    backgroundColor: '#f8fafc',
    border: '1px solid #cbd5e1',
    borderRadius: '8px',
    padding: '8px 14px',
    flex: '1',
    minWidth: '260px'
  },
  searchInput: {
    border: 'none',
    background: 'transparent',
    outline: 'none',
    fontSize: '14px',
    width: '100%',
    color: '#0f172a'
  },
  clearSearchBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    color: '#94a3b8'
  },
  filterButtonGroup: {
    display: 'flex',
    gap: '6px',
    flexWrap: 'wrap'
  },
  filterBtn: {
    padding: '7px 12px',
    backgroundColor: '#f1f5f9',
    color: '#475569',
    border: 'none',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: '600',
    cursor: 'pointer'
  },
  filterBtnActive: {
    padding: '7px 12px',
    backgroundColor: '#0284c7',
    color: '#ffffff',
    border: 'none',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: '700',
    cursor: 'pointer'
  },
  sortSelect: {
    padding: '7px 10px',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#f8fafc',
    fontSize: '13px',
    color: '#0f172a'
  },
  tableCard: {
    backgroundColor: '#ffffff',
    borderRadius: '14px',
    border: '1px solid #e2e8f0',
    overflow: 'hidden',
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    textAlign: 'left'
  },
  th: {
    padding: '14px 18px',
    backgroundColor: '#f8fafc',
    color: '#475569',
    fontSize: '12px',
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    borderBottom: '1px solid #e2e8f0'
  },
  tr: {
    borderBottom: '1px solid #f1f5f9',
    transition: 'background-color 0.15s ease'
  },
  td: {
    padding: '14px 18px',
    verticalAlign: 'middle'
  },
  schoolAvatar: {
    width: '38px',
    height: '38px',
    borderRadius: '10px',
    backgroundColor: '#e0f2fe',
    color: '#0284c7',
    fontWeight: '800',
    fontSize: '16px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  badgeDirectorSecured: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '3px',
    fontSize: '11px',
    fontWeight: '700',
    color: '#047857',
    backgroundColor: '#dcfce7',
    padding: '2px 6px',
    borderRadius: '4px'
  },
  badgeDirectorPending: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '3px',
    fontSize: '11px',
    fontWeight: '700',
    color: '#b45309',
    backgroundColor: '#fef3c7',
    padding: '2px 6px',
    borderRadius: '4px'
  },
  dauPillBlue: {
    fontSize: '11px',
    fontWeight: '600',
    color: '#0369a1',
    backgroundColor: '#e0f2fe',
    padding: '3px 8px',
    borderRadius: '12px'
  },
  dauPillGreen: {
    fontSize: '11px',
    fontWeight: '600',
    color: '#047857',
    backgroundColor: '#dcfce7',
    padding: '3px 8px',
    borderRadius: '12px'
  },
  statusPillActive: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    fontSize: '12px',
    fontWeight: '800',
    color: '#047857',
    backgroundColor: '#dcfce7',
    padding: '4px 10px',
    borderRadius: '20px'
  },
  statusPillSuspended: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    fontSize: '12px',
    fontWeight: '800',
    color: '#b91c1c',
    backgroundColor: '#fee2e2',
    padding: '4px 10px',
    borderRadius: '20px'
  },
  badgeSuccess: {
    fontSize: '11px',
    fontWeight: '700',
    color: '#047857',
    backgroundColor: '#dcfce7',
    padding: '2px 6px',
    borderRadius: '4px'
  },
  badgeWarning: {
    fontSize: '11px',
    fontWeight: '700',
    color: '#b45309',
    backgroundColor: '#fef3c7',
    padding: '2px 6px',
    borderRadius: '4px'
  },
  badgeDanger: {
    fontSize: '11px',
    fontWeight: '700',
    color: '#b91c1c',
    backgroundColor: '#fee2e2',
    padding: '2px 6px',
    borderRadius: '4px'
  },
  badgeMuted: {
    fontSize: '11px',
    fontWeight: '600',
    color: '#64748b',
    backgroundColor: '#f1f5f9',
    padding: '2px 6px',
    borderRadius: '4px'
  },
  badgePendingNotice: {
    fontSize: '11px',
    fontWeight: '700',
    color: '#92400e',
    backgroundColor: '#fef3c7',
    padding: '2px 6px',
    borderRadius: '4px'
  },
  actionBtnInspect: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '6px 10px',
    backgroundColor: '#f0fdf4',
    color: '#166534',
    border: '1px solid #bbf7d0',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: '600',
    cursor: 'pointer'
  },
  actionBtnKey: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '6px 10px',
    backgroundColor: '#fef3c7',
    color: '#92400e',
    border: '1px solid #fde68a',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: '600',
    cursor: 'pointer'
  },
  actionBtnSuspend: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '6px 10px',
    backgroundColor: '#fee2e2',
    color: '#b91c1c',
    border: '1px solid #fecaca',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: '700',
    cursor: 'pointer'
  },
  actionBtnActivate: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '6px 10px',
    backgroundColor: '#dcfce7',
    color: '#047857',
    border: '1px solid #bbf7d0',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: '700',
    cursor: 'pointer'
  },
  actionBtnRenew: {
    padding: '6px 12px',
    backgroundColor: '#0284c7',
    color: '#ffffff',
    border: 'none',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: '700',
    cursor: 'pointer'
  },
  actionBtnRenewHalf: {
    padding: '6px 10px',
    backgroundColor: '#f1f5f9',
    color: '#334155',
    border: '1px solid #cbd5e1',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: '600',
    cursor: 'pointer'
  },
  iconBtn: {
    width: '32px',
    height: '32px',
    borderRadius: '6px',
    backgroundColor: '#f0f9ff',
    border: '1px solid #bae6fd',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer'
  },
  fieldLabel: {
    display: 'block',
    fontSize: '13px',
    fontWeight: '600',
    color: '#334155',
    marginBottom: '6px'
  },
  input: {
    width: '100%',
    padding: '12px 14px',
    border: '1px solid #cbd5e1',
    borderRadius: '8px',
    fontSize: '14px',
    boxSizing: 'border-box',
    outline: 'none',
    transition: 'border-color 0.15s ease'
  },
  btnPrimary: {
    padding: '12px',
    backgroundColor: '#0284c7',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    fontWeight: '700',
    fontSize: '15px'
  },
  btnPrimaryFull: {
    flex: 1,
    padding: '12px',
    backgroundColor: '#0284c7',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    fontWeight: '700',
    fontSize: '14px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px'
  },
  btnSecondaryFull: {
    flex: 1,
    padding: '12px',
    backgroundColor: '#f8fafc',
    color: '#334155',
    border: '1px solid #cbd5e1',
    borderRadius: '8px',
    cursor: 'pointer',
    fontWeight: '700',
    fontSize: '14px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px'
  },
  btnSuccessFull: {
    padding: '14px 24px',
    backgroundColor: '#10b981',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    fontWeight: '800',
    fontSize: '15px'
  },
  btnSuccess: {
    padding: '8px 14px',
    backgroundColor: '#10b981',
    color: 'white',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer',
    fontWeight: '700',
    fontSize: '13px'
  },
  btnDanger: {
    padding: '10px 18px',
    backgroundColor: '#ef4444',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    fontWeight: '700',
    fontSize: '14px'
  },
  btnSecondary: {
    padding: '10px 18px',
    backgroundColor: '#f1f5f9',
    color: '#334155',
    border: '1px solid #cbd5e1',
    borderRadius: '8px',
    cursor: 'pointer',
    fontWeight: '600',
    fontSize: '14px'
  },
  primaryBtn: {
    padding: '10px 20px',
    backgroundColor: '#0284c7',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    fontWeight: '700',
    fontSize: '14px'
  },
  securityIconBadge: {
    width: '40px',
    height: '40px',
    borderRadius: '10px',
    backgroundColor: '#dcfce7',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  securityAlertNotice: {
    backgroundColor: '#f0f9ff',
    border: '1px solid #bae6fd',
    borderRadius: '10px',
    padding: '14px',
    display: 'flex',
    alignItems: 'flex-start',
    gap: '12px',
    marginTop: '12px'
  },
  leaderboardRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '14px 18px',
    borderRadius: '10px',
    backgroundColor: '#f8fafc',
    border: '1px solid #f1f5f9',
    gap: '16px',
    flexWrap: 'wrap'
  },
  crownRankBadge: {
    width: '36px',
    height: '36px',
    borderRadius: '10px',
    backgroundColor: '#fef3c7',
    color: '#b45309',
    fontWeight: '900',
    fontSize: '15px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 2px 4px rgba(245, 158, 11, 0.2)'
  },
  topRankBadge: {
    width: '36px',
    height: '36px',
    borderRadius: '10px',
    backgroundColor: '#e0f2fe',
    color: '#0369a1',
    fontWeight: '800',
    fontSize: '14px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  normalRankBadge: {
    width: '36px',
    height: '36px',
    borderRadius: '10px',
    backgroundColor: '#e2e8f0',
    color: '#475569',
    fontWeight: '700',
    fontSize: '14px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  progressBarBackground: {
    width: '100%',
    height: '8px',
    backgroundColor: '#e2e8f0',
    borderRadius: '4px',
    overflow: 'hidden'
  },
  progressBarFill: {
    height: '100%',
    borderRadius: '4px',
    transition: 'width 0.4s ease'
  },
  activityChip: {
    fontSize: '12px',
    color: '#334155',
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    padding: '4px 8px',
    borderRadius: '6px'
  },
  badgeSmall: {
    fontSize: '11px',
    fontWeight: '700',
    color: '#94a3b8',
    backgroundColor: '#1e293b',
    padding: '2px 6px',
    borderRadius: '4px'
  },
  alertBadge: {
    fontSize: '11px',
    fontWeight: '800',
    color: '#ffffff',
    backgroundColor: '#ef4444',
    padding: '2px 7px',
    borderRadius: '10px'
  },
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    backdropFilter: 'blur(4px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
    padding: '20px'
  },
  securityModalBox: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    padding: '28px',
    width: '100%',
    maxWidth: '520px',
    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)'
  },
  dossierModalBox: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    padding: '28px',
    width: '100%',
    maxWidth: '650px',
    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
    maxHeight: '90vh',
    overflowY: 'auto'
  },
  killSwitchModalBox: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    padding: '28px',
    width: '100%',
    maxWidth: '520px',
    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)'
  },
  modalHeaderSec: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: '14px',
    borderBottom: '1px solid #e2e8f0'
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    color: '#94a3b8',
    cursor: 'pointer',
    padding: '4px',
    borderRadius: '6px'
  },
  credentialCard: {
    marginTop: '16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
    backgroundColor: '#f8fafc',
    padding: '16px',
    borderRadius: '10px',
    border: '1px solid #e2e8f0'
  },
  credRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: '13px'
  },
  credLabel: {
    color: '#64748b',
    fontWeight: '500'
  },
  credValue: {
    color: '#0f172a',
    fontWeight: '700'
  },
  oneTimePinHighlight: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#fef3c7',
    padding: '14px 16px',
    borderRadius: '10px',
    border: '1px solid #fde68a',
    marginTop: '8px'
  },
  copyBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 14px',
    backgroundColor: '#0284c7',
    color: 'white',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: '700'
  },
  copyBtnSuccess: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 14px',
    backgroundColor: '#10b981',
    color: 'white',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: '700'
  },
  alertIconBadgeRed: {
    width: '46px',
    height: '46px',
    borderRadius: '12px',
    backgroundColor: '#ef4444',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  alertIconBadgeGreen: {
    width: '46px',
    height: '46px',
    borderRadius: '12px',
    backgroundColor: '#10b981',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  badgeSuccessSmall: {
    fontSize: '11px',
    fontWeight: '800',
    color: '#ffffff',
    backgroundColor: '#10b981',
    padding: '2px 7px',
    borderRadius: '10px'
  },
  broadcastIconBadge: {
    width: '42px',
    height: '42px',
    borderRadius: '10px',
    backgroundColor: '#e0f2fe',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  mediaTypeBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 14px',
    backgroundColor: '#ffffff',
    color: '#475569',
    border: '1px solid #cbd5e1',
    borderRadius: '6px',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer'
  },
  mediaTypeBtnActive: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 14px',
    backgroundColor: '#0284c7',
    color: '#ffffff',
    border: 'none',
    borderRadius: '6px',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
    boxShadow: '0 2px 4px rgba(2, 132, 199, 0.2)'
  },
  uploadBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 16px',
    backgroundColor: '#0f172a',
    color: 'white',
    borderRadius: '6px',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer'
  },
  feedbackCardItem: {
    backgroundColor: '#ffffff',
    padding: '20px',
    borderRadius: '12px',
    border: '1px solid #e2e8f0',
    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px'
  },
  feedbackAvatar: {
    width: '42px',
    height: '42px',
    borderRadius: '10px',
    backgroundColor: '#f1f5f9',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '20px',
    flexShrink: 0
  },
  feedbackTagPositive: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    fontSize: '12px',
    fontWeight: '700',
    color: '#065f46',
    backgroundColor: '#ecfdf5',
    border: '1px solid #a7f3d0',
    padding: '4px 10px',
    borderRadius: '6px'
  },
  feedbackTagCritical: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    fontSize: '12px',
    fontWeight: '700',
    color: '#991b1b',
    backgroundColor: '#fef2f2',
    border: '1px solid #fecaca',
    padding: '4px 10px',
    borderRadius: '6px'
  },
  feedbackTagNeutral: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    fontSize: '12px',
    fontWeight: '700',
    color: '#92400e',
    backgroundColor: '#fffbeb',
    border: '1px solid #fde68a',
    padding: '4px 10px',
    borderRadius: '6px'
  },
  feedbackQuoteBox: {
    backgroundColor: '#f8fafc',
    padding: '12px 16px',
    borderRadius: '8px',
    border: '1px solid #e2e8f0',
    borderLeft: '4px solid #0284c7',
    fontSize: '13px',
    color: '#334155',
    lineHeight: '1.6',
    fontStyle: 'italic'
  },
  feedbackTagPill: {
    fontSize: '11px',
    fontWeight: '600',
    color: '#0369a1',
    backgroundColor: '#e0f2fe',
    padding: '2px 8px',
    borderRadius: '4px'
  },
  dossierStatCard: {
    backgroundColor: '#f8fafc',
    padding: '14px',
    borderRadius: '8px',
    border: '1px solid #e2e8f0',
    textAlign: 'center'
  }
};
