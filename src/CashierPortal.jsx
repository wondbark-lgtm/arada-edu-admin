import React, { useState, useEffect, useMemo } from 'react';
import { auth, db } from './firebase';
import { signOut } from 'firebase/auth';
import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  updateDoc, 
  query, 
  where, 
  addDoc, 
  serverTimestamp, 
  increment,
  writeBatch
} from 'firebase/firestore';
import { QRCodeSVG } from 'qrcode.react';
import * as XLSX from 'xlsx';
import { 
  Search, DollarSign, CreditCard, Calendar, CheckCircle, XCircle, 
  AlertCircle, AlertTriangle, Printer, Download, Eye, ZoomIn, ZoomOut, 
  Smartphone, Bell, ChevronLeft, ChevronRight, Filter, FileSpreadsheet, 
  Lock, Shield, ArrowRight, RefreshCw, X, Check, BookOpen, UserCheck
} from 'lucide-react';
import { SecurityService } from './SecurityService';
import { NotificationSender } from './NotificationSender';
import { 
  getEthiopianDate, 
  ETHIOPIAN_ACADEMIC_MONTHS, 
  getCurrentEthMonthName, 
  getCurrentEthDay, 
  formatEthDate 
} from './ethiopianDateUtils';

export default function CashierPortal() {
  // ─── 1. Auth & Security States ───
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [requirePasswordChange, setRequirePasswordChange] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [tempUserDoc, setTempUserDoc] = useState(null);

  // ─── 2. Core Operational States ───
  const [schoolId, setSchoolId] = useState('');
  const [cashierName, setCashierName] = useState('');
  const [activeTab, setActiveTab] = useState('dashboard'); // dashboard, recordPayment, dailyReport, debtList, onlineApprovals
  const [schoolSettings, setSchoolSettings] = useState({ penaltyDeadlineDay: 15, lateFeeAmount: 50 });
  const [schoolInfo, setSchoolInfo] = useState({ name: 'Arada Academy', logoUrl: '' });

  // ─── 3. Financial Data States ───
  const [students, setStudents] = useState([]);
  const [todayPayments, setTodayPayments] = useState([]);
  const [pendingPayments, setPendingPayments] = useState([]);
  const [isFetchingData, setIsFetchingData] = useState(false);

  // ─── 4. Record Payment Form States ───
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [feeCategory, setFeeCategory] = useState('Tuition (የትምህርት ክፍያ)');
  const [targetPaymentMonth, setTargetPaymentMonth] = useState(getCurrentEthMonthName() || 'መስከረም');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingPaymentId, setPendingPaymentId] = useState(null);

  // ─── 5. Receipt Modal State (Print / Reprint) ───
  const [receiptData, setReceiptData] = useState(null);

  // ─── 6. Online Approvals States ───
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [selectedPending, setSelectedPending] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [isZoomed, setIsZoomed] = useState(false);

  // ─── 7. Student Ledger Modal ───
  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const [studentLedger, setStudentLedger] = useState([]);
  const [loadingLedger, setLoadingLedger] = useState(false);

  // ─── 8. Day-End Drawer Reconciliation (Z-Report) ───
  const [showDayEndModal, setShowDayEndModal] = useState(false);
  const [cashDrawerCount, setCashDrawerCount] = useState('');
  const [drawerNotes, setDrawerNotes] = useState('');
  const [isSavingReconciliation, setIsSavingReconciliation] = useState(false);

  // ─── 9. Daily Report Search & Filters ───
  const [reportSearch, setReportSearch] = useState('');
  const [reportMethodFilter, setReportMethodFilter] = useState('all');
  const [reportCategoryFilter, setReportCategoryFilter] = useState('all');

  // ─── 10. Debt List Filter & Pagination ───
  const [debtSearch, setDebtSearch] = useState('');
  const [debtGradeFilter, setDebtGradeFilter] = useState('all');
  const [debtSectionFilter, setDebtSectionFilter] = useState('all');
  const [debtCurrentPage, setDebtCurrentPage] = useState(1);
  const [debtItemsPerPage, setDebtItemsPerPage] = useState(15);

  // Dynamic penalty rule
  const LATE_FEE_AMOUNT = Number(schoolSettings.lateFeeAmount || 50);
  const isPastDeadline = getCurrentEthDay() > Number(schoolSettings.penaltyDeadlineDay || 15);

  // ══════════════════════════════════════════════════════════════
  // AUTHENTICATION & SECURITY SERVICE
  // ══════════════════════════════════════════════════════════════

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const q = query(collection(db, 'users'), where("role", "==", "cashier"), where("phone", "==", phone.trim()));
      const snap = await getDocs(q);

      if (!snap.empty) {
        const userData = snap.docs[0].data();
        const userDocId = snap.docs[0].id;
        const userRef = doc(db, 'users', userDocId);

        // Account Lockout check
        if (userData.accountLockedUntil && new Date(userData.accountLockedUntil) > new Date()) {
          const remainingMins = Math.ceil((new Date(userData.accountLockedUntil) - new Date()) / 60000);
          setError(`⚠️ የደህንነት ስጋት! በተደጋጋሚ የተሳሳተ ፓስወርድ ስለገባ አካውንቱ ተቆልፏል። እባክዎ ከ ${remainingMins} ደቂቃ በኋላ ይሞክሩ።`);
          setLoading(false);
          return;
        }

        // Salted Hash Pin Verification
        const verification = SecurityService.verifyPin(password, userData.pinHash, userData.pin, userDocId);

        if (verification.valid) {
          const updatePayload = {
            failedLoginAttempts: 0,
            accountLockedUntil: null,
            lastLogin: new Date().toISOString()
          };
          if (verification.isLegacy || !userData.pinHash || userData.pin) {
            updatePayload.pinHash = SecurityService.hashPin(password, userDocId);
            updatePayload.pin = null;
          }
          await updateDoc(userRef, updatePayload);

          if (userData.passwordHasBeenSet === false) {
            setTempUserDoc({ id: userDocId, ...userData });
            setRequirePasswordChange(true);
            setLoading(false);
            return;
          }

          const schoolRef = doc(db, 'schools', userData.schoolId);
          const schoolSnap = await getDoc(schoolRef);
          if (schoolSnap.exists()) {
            const sData = schoolSnap.data();
            if (sData.subscriptionStatus === 'suspended') {
              setError("የትምህርት ቤታችሁ ሲስተም በሱፐር አድሚን ታግዷል (Suspended)!");
              setLoading(false);
              return;
            }
          }

          const sessionData = {
            userId: userDocId,
            schoolId: userData.schoolId,
            role: userData.role,
            name: userData.name,
            timestamp: Date.now()
          };
          const signedSession = SecurityService.signSession(sessionData);
          sessionStorage.setItem('cashierSession', JSON.stringify(signedSession));
          setSchoolId(userData.schoolId);
          setCashierName(userData.name || 'ገንዘብ ያዥ');
          setIsLoggedIn(true);
        } else {
          const newFailedAttempts = (userData.failedLoginAttempts || 0) + 1;
          let lockUntil = null;

          if (newFailedAttempts >= 5) {
            lockUntil = new Date(new Date().getTime() + 30 * 60000).toISOString();
            setError("⚠️ 5 ጊዜ ተሳስተዋል! ለደህንነት ሲባል አካውንቱ ለ 30 ደቂቃ ተቆልፏል።");
          } else if (newFailedAttempts >= 3) {
            lockUntil = new Date(new Date().getTime() + 5 * 60000).toISOString();
            setError("⚠️ 3 ጊዜ ተሳስተዋል! ለደህንነት ሲባል አካውንቱ ለ 5 ደቂቃ ተቆልፏል።");
          } else {
            setError(`❌ የተሳሳተ ፓስወርድ! (ቀሪ ሙከራ: ${3 - newFailedAttempts})`);
          }

          await updateDoc(userRef, { failedLoginAttempts: newFailedAttempts, accountLockedUntil: lockUntil });
        }
      } else {
        setError("❌ ይህ ስልክ ቁጥር የካሸር ፍቃድ የለውም!");
      }
    } catch (err) {
      console.error(err);
      setError('የኔትወርክ ችግር አጋጥሟል!');
    }
    setLoading(false);
  };

  const handleSetNewPassword = async (e) => {
    e.preventDefault();
    const cleanPwd = String(newPassword || '').trim();
    if (cleanPwd.length < 6) {
      setError("ፓስወርዱ ቢያንስ 6 አሃዝ ወይም ፊደል መሆን አለበት!");
      return;
    }

    setIsSubmitting(true);
    try {
      await updateDoc(doc(db, 'users', tempUserDoc.id), {
        pinHash: SecurityService.hashPin(cleanPwd, tempUserDoc.id),
        pin: null,
        passwordHasBeenSet: true
      });
      alert("✅ ጥብቅ ፓስወርድዎ በተሳካ ሁኔታ ተፈጥሯል! አሁን በአዲሱ ፓስወርድ ይግቡ።");
      setRequirePasswordChange(false);
      setTempUserDoc(null);
      setNewPassword('');
      setPassword('');
    } catch (error) {
      setError("ፓስወርድ መቀየር አልተቻለም!");
    }
    setIsSubmitting(false);
  };

  // Session restore
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('cashierSession');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed._sig && !SecurityService.verifySession(parsed)) {
          console.warn("Tampered cashier session detected!");
          sessionStorage.removeItem('cashierSession');
          return;
        }
        if (parsed.role === 'cashier' && parsed.schoolId) {
          setSchoolId(parsed.schoolId);
          setCashierName(parsed.name || 'ገንዘብ ያዥ');
          setIsLoggedIn(true);
        }
      }
    } catch (e) {
      console.error("Session restore error", e);
    }
  }, []);

  // 10-min Inactivity Auto-Logout
  useEffect(() => {
    let inactivityTimer;
    const resetTimer = () => {
      clearTimeout(inactivityTimer);
      if (isLoggedIn) {
        inactivityTimer = setTimeout(() => {
          alert("⚠️ ለ 10 ደቂቃ ስራ ፈት ስለነበሩ ለደህንነት ሲባል ሲስተሙ ተዘግቷል። ዳግም ይግቡ!");
          handleLogout();
        }, 600000);
      }
    };

    window.addEventListener('mousemove', resetTimer);
    window.addEventListener('keypress', resetTimer);
    resetTimer();

    return () => {
      window.removeEventListener('mousemove', resetTimer);
      window.removeEventListener('keypress', resetTimer);
      clearTimeout(inactivityTimer);
    };
  }, [isLoggedIn]);

  const handleLogout = () => {
    sessionStorage.removeItem('cashierSession');
    signOut(auth);
    setIsLoggedIn(false);
  };

  // ══════════════════════════════════════════════════════════════
  // FINANCIAL DATA FETCHING
  // ══════════════════════════════════════════════════════════════

  useEffect(() => {
    if (isLoggedIn && schoolId) {
      fetchFinancialData();
    }
  }, [isLoggedIn, schoolId]);

  const fetchFinancialData = async () => {
    setIsFetchingData(true);
    try {
      // 0. School settings
      const schoolDoc = await getDoc(doc(db, 'schools', schoolId));
      if (schoolDoc.exists()) {
        const sData = schoolDoc.data();
        setSchoolSettings({
          penaltyDeadlineDay: sData.penaltyDeadlineDay || 15,
          lateFeeAmount: sData.lateFeeAmount || 50
        });
        setSchoolInfo({
          name: sData.schoolName || sData.name || 'Arada Academy',
          logoUrl: sData.logoUrl || ''
        });
      }

      // 1. Students
      const qStudents = query(collection(db, 'students'), where("schoolId", "==", schoolId));
      const snapStudents = await getDocs(qStudents);
      const allStudents = snapStudents.docs.map(d => ({ id: d.id, ...d.data() }));
      setStudents(allStudents);

      // 2. Today payments
      const todayStr = new Date().toISOString().split('T')[0];
      const qPayments = query(
        collection(db, 'fee_payments'),
        where("schoolId", "==", schoolId),
        where("date", "==", todayStr)
      );
      const snapPayments = await getDocs(qPayments);
      const todaysPaymentsData = snapPayments.docs.map(d => ({ id: d.id, ...d.data() }));
      setTodayPayments(todaysPaymentsData);

      // 3. Online Pending Payments
      const qPending = query(
        collection(db, 'fee_payments'),
        where("schoolId", "==", schoolId),
        where("status", "==", "pending")
      );
      const snapPending = await getDocs(qPending);
      setPendingPayments(snapPending.docs.map(d => ({ id: d.id, ...d.data() })));

    } catch (error) {
      console.error("ዳታ በማምጣት ላይ ስህተት ተፈጥሯል:", error);
    } finally {
      setIsFetchingData(false);
    }
  };

  // ══════════════════════════════════════════════════════════════
  // CALCULATIONS & METRICS
  // ══════════════════════════════════════════════════════════════

  const validTodayPayments = useMemo(() => todayPayments.filter(p => p.status !== 'voided'), [todayPayments]);
  const totalCollectedToday = useMemo(() => validTodayPayments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0), [validTodayPayments]);

  const debtors = useMemo(() => students.filter(s => (parseFloat(s.fees?.totalDebt) || 0) > 0), [students]);
  const clearedStudents = useMemo(() => students.filter(s => (parseFloat(s.fees?.totalDebt) || 0) <= 0), [students]);
  const paidPercentage = students.length > 0 ? Math.round((clearedStudents.length / students.length) * 100) : 0;

  // Search filter for Record Payment
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    return students.filter(s => 
      (s.id && s.id.toLowerCase().includes(q)) || 
      (s.fullName && s.fullName.toLowerCase().includes(q)) ||
      (s.parentPhone && s.parentPhone.includes(q)) ||
      (s.parentName && s.parentName.toLowerCase().includes(q))
    ).slice(0, 8);
  }, [students, searchQuery]);

  // Unique Grades and Sections for Debt List
  const availableGrades = useMemo(() => {
    const setG = new Set(students.map(s => s.currentGrade).filter(Boolean));
    return Array.from(setG).sort((a, b) => Number(a) - Number(b));
  }, [students]);

  const availableSections = useMemo(() => {
    const setS = new Set(students.map(s => s.currentSection).filter(Boolean));
    return Array.from(setS).sort();
  }, [students]);

  // Filtered Debt List
  const filteredDebtors = useMemo(() => {
    return debtors.filter(s => {
      const q = debtSearch.toLowerCase().trim();
      const matchSearch = !q || 
        (s.fullName && s.fullName.toLowerCase().includes(q)) ||
        (s.id && s.id.toLowerCase().includes(q)) ||
        (s.parentPhone && s.parentPhone.includes(q)) ||
        (s.parentName && s.parentName.toLowerCase().includes(q));

      const matchGrade = debtGradeFilter === 'all' || String(s.currentGrade) === String(debtGradeFilter);
      const matchSection = debtSectionFilter === 'all' || String(s.currentSection) === String(debtSectionFilter);

      return matchSearch && matchGrade && matchSection;
    });
  }, [debtors, debtSearch, debtGradeFilter, debtSectionFilter]);

  const totalDebtPages = useMemo(() => {
    if (debtItemsPerPage === -1) return 1;
    return Math.max(1, Math.ceil(filteredDebtors.length / debtItemsPerPage));
  }, [filteredDebtors.length, debtItemsPerPage]);

  const paginatedDebtors = useMemo(() => {
    if (debtItemsPerPage === -1) return filteredDebtors;
    const start = (debtCurrentPage - 1) * debtItemsPerPage;
    return filteredDebtors.slice(start, start + debtItemsPerPage);
  }, [filteredDebtors, debtCurrentPage, debtItemsPerPage]);

  // Filtered Daily Report
  const filteredDailyReport = useMemo(() => {
    return todayPayments.filter(p => {
      const q = reportSearch.toLowerCase().trim();
      const matchSearch = !q ||
        (p.studentName && p.studentName.toLowerCase().includes(q)) ||
        (p.studentId && p.studentId.toLowerCase().includes(q)) ||
        (p.receiptNumber && p.receiptNumber.toLowerCase().includes(q)) ||
        (p.paymentId && p.paymentId.toLowerCase().includes(q));

      const matchMethod = reportMethodFilter === 'all' || p.method === reportMethodFilter;
      const matchCategory = reportCategoryFilter === 'all' || (p.category && p.category.includes(reportCategoryFilter));

      return matchSearch && matchMethod && matchCategory;
    }).sort((a, b) => new Date(b.createdAt?.toDate?.() || b.date || 0) - new Date(a.createdAt?.toDate?.() || a.date || 0));
  }, [todayPayments, reportSearch, reportMethodFilter, reportCategoryFilter]);

  // ══════════════════════════════════════════════════════════════
  // RECORD PAYMENT (POS CHECKOUT)
  // ══════════════════════════════════════════════════════════════

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!selectedStudent) return alert("እባክዎ መጀመሪያ ተማሪ ይምረጡ!");
    if (!paymentAmount || parseFloat(paymentAmount) <= 0) return alert("እባክዎ ትክክለኛ የክፍያ መጠን ያስገቡ!");

    setIsSubmitting(true);
    const paymentId = pendingPaymentId || `pay_${Math.random().toString(36).substr(2, 9)}`;
    const amountNum = parseFloat(paymentAmount);
    const today = new Date().toISOString().split('T')[0];

    try {
      const studentRef = doc(db, 'students', selectedStudent.id);
      let currentDebt = parseFloat(selectedStudent.fees?.totalDebt || 0);
      let appliedPenalty = 0;

      if (isPastDeadline && currentDebt > 0) {
        appliedPenalty = LATE_FEE_AMOUNT;
        currentDebt += appliedPenalty;
      }

      let amountToDebt = 0;
      let newAdvance = 0;

      if (amountNum > currentDebt) {
        amountToDebt = currentDebt;
        newAdvance = amountNum - currentDebt;
      } else {
        amountToDebt = amountNum;
      }

      const finalDebt = Math.max(0, currentDebt - amountToDebt);
      const paymentStatus = finalDebt <= 0 ? "paid" : "partial";

      const ethToday = getEthiopianDate();
      const generatedReceiptNo = receiptNumber.trim() || `REC-${Date.now().toString().slice(-6)}`;

      const paymentRecord = {
        paymentId: paymentId,
        date: today,
        ethDate: ethToday.formatted,
        ethYear: ethToday.year,
        month: targetPaymentMonth,
        targetMonth: targetPaymentMonth,
        amount: amountNum,
        amountToDebt: amountToDebt,
        advanceAdded: newAdvance,
        lateFeeIncluded: appliedPenalty,
        method: paymentMethod,
        receiptNumber: generatedReceiptNo,
        recordedBy: cashierName,
        type: "school_fee",
        category: feeCategory,
        status: "active",
        schoolId: schoolId,
        studentId: selectedStudent.id,
        studentName: selectedStudent.fullName,
        studentGrade: selectedStudent.currentGrade || '',
        studentSection: selectedStudent.currentSection || ''
      };

      if (pendingPaymentId) {
        await updateDoc(doc(db, 'fee_payments', pendingPaymentId), {
          ...paymentRecord,
          status: 'active',
          approvedBy: cashierName,
          approvedAt: new Date().toISOString()
        });
        setPendingPaymentId(null);
      } else {
        await setDoc(doc(db, 'fee_payments', paymentId), {
          ...paymentRecord,
          id: paymentId,
          createdAt: serverTimestamp()
        });
      }

      const existingHistory = selectedStudent.fees?.recentPayments || selectedStudent.fees?.paymentHistory || [];
      const updatedRecentPayments = [paymentRecord, ...existingHistory.filter(p => (p.paymentId || p.id) !== paymentId)].slice(0, 6);

      const updateData = {
        "fees.totalPaid": increment(amountNum),
        "fees.totalDebt": finalDebt,
        "fees.paymentStatus": paymentStatus,
        "fees.lastPaymentDate": today,
        "fees.lastPaymentAmount": amountNum,
        "fees.recentPayments": updatedRecentPayments,
        "fees.paymentHistory": updatedRecentPayments
      };

      if (newAdvance > 0) updateData["fees.advancePayment"] = increment(newAdvance);
      await updateDoc(studentRef, updateData);

      // 🚨 Universal Mobile Push via NotificationSender 🚨
      const exactSchoolName = schoolInfo.name || "የትምህርት ቤቱ አስተዳደር";
      await NotificationSender.sendNotification({
        title: `${exactSchoolName} • ✅ የክፍያ ደረሰኝ ማረጋገጫ`,
        body: `ውድ ወላጅ፣ የልጅዎ ${selectedStudent.fullName} የ ${feeCategory} ክፍያ (Br ${amountNum}) ዛሬ በካሸር ${cashierName} ተመዝግቧል።\n\n👉 ዝርዝር ደረሰኙን ለማየት እዚህ ይጫኑ! 👆`,
        data: { route: 'FinanceReceipt', paymentId: paymentId, studentId: selectedStudent.id, type: 'payment_receipt' },
        recipientIds: [selectedStudent.id, selectedStudent.parentId].filter(Boolean)
      });

      // Show generated receipt in modal
      setReceiptData({
        ...paymentRecord,
        currentDebt: finalDebt,
        advance: newAdvance,
        lateFee: appliedPenalty,
        parentName: selectedStudent.parentName || '',
        parentPhone: selectedStudent.parentPhone || ''
      });

      // Reset form
      setPaymentAmount('');
      setReceiptNumber('');
      setSelectedStudent(null);
      setSearchQuery('');
      fetchFinancialData();

    } catch (error) {
      console.error("Payment error:", error);
      alert("ክፍያውን መመዝገብ አልተቻለም!");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ══════════════════════════════════════════════════════════════
  // VOID PAYMENT ACTION
  // ══════════════════════════════════════════════════════════════

  const handleVoidPayment = async (payment) => {
    if (payment.status === 'voided') return alert("ይህ ክፍያ አስቀድሞ ተሰርዟል!");

    const reason = window.prompt("ክፍያውን የሚያሰርዙበትን ምክንያት ያስገቡ (ለምሳሌ፡ የብር መጠን ተሳስቶ ነው)፦");
    if (!reason || reason.trim() === "") return alert("ምክንያት ማስገባት ግዴታ ነው!");

    const confirmVoid = window.confirm(`በእርግጠኝነት የ ${payment.studentName}ን Br ${payment.amount} ክፍያ ማሰረዝ ይፈልጋሉ?`);
    if (!confirmVoid) return;

    setIsSubmitting(true);
    try {
      await updateDoc(doc(db, 'fee_payments', payment.id), {
        status: 'voided',
        voidReason: reason,
        voidedAt: new Date().toISOString(),
        voidedBy: cashierName
      });

      const studentRef = doc(db, 'students', payment.studentId);
      const studentSnap = await getDoc(studentRef);

      if (studentSnap.exists()) {
        const sData = studentSnap.data();
        let currentPaid = parseFloat(sData.fees?.totalPaid || 0);
        let currentDebt = parseFloat(sData.fees?.totalDebt || 0);
        let currentAdvance = parseFloat(sData.fees?.advancePayment || 0);

        let newPaid = Math.max(0, currentPaid - (payment.amount || 0));
        let newDebt = currentDebt + (payment.amountToDebt || 0);
        let newAdvance = Math.max(0, currentAdvance - (payment.advanceAdded || 0));

        const existingHistory = sData.fees?.recentPayments || sData.fees?.paymentHistory || [];
        const updatedHistory = existingHistory.map(p =>
          (p.paymentId === payment.id || p.id === payment.id) ? { ...p, status: 'voided', voidReason: reason } : p
        );

        await updateDoc(studentRef, {
          "fees.totalPaid": newPaid,
          "fees.totalDebt": newDebt,
          "fees.advancePayment": newAdvance,
          "fees.recentPayments": updatedHistory,
          "fees.paymentHistory": updatedHistory
        });
      }

      alert("✅ ክፍያው በትክክል ተሰርዟል (Voided)! የተማሪው ዕዳ ወደነበረበት ተመልሷል።");
      fetchFinancialData();
    } catch (error) {
      console.error(error);
      alert("ማሰረዝ አልተቻለም! የኢንተርኔት ግንኙነትዎን ያረጋግጡ።");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ══════════════════════════════════════════════════════════════
  // ONLINE PAYMENTS APPROVAL & REJECTION
  // ══════════════════════════════════════════════════════════════

  const handleApprovePending = async (pendingObj = null) => {
    const target = pendingObj || selectedPending;
    if (!target) return;

    const confirmApprove = window.confirm(`ለተማሪ ${target.studentName} የገባውን የ Br ${target.amount} የባንክ ክፍያ ማፅደቅ ይፈልጋሉ?`);
    if (!confirmApprove) return;

    setIsSubmitting(true);
    try {
      const studentRef = doc(db, 'students', target.studentId);
      const studentSnap = await getDoc(studentRef);

      if (studentSnap.exists()) {
        const sData = studentSnap.data();
        let currentDebt = parseFloat(sData.fees?.totalDebt || 0);
        let amountNum = parseFloat(target.amount || 0);

        let amountToDebt = amountNum > currentDebt ? currentDebt : amountNum;
        let newAdvance = amountNum > currentDebt ? amountNum - currentDebt : 0;
        const finalDebt = Math.max(0, currentDebt - amountToDebt);
        const paymentStatus = finalDebt <= 0 ? "paid" : "partial";

        await updateDoc(doc(db, 'fee_payments', target.id), {
          status: 'active',
          amountToDebt: amountToDebt,
          advanceAdded: newAdvance,
          approvedBy: cashierName,
          approvedAt: new Date().toISOString()
        });

        const activeRecord = { ...target, status: 'active', approvedBy: cashierName };
        const existingHistory = sData.fees?.recentPayments || sData.fees?.paymentHistory || [];
        const updatedRecentPayments = [activeRecord, ...existingHistory.filter(p => (p.paymentId || p.id) !== target.id)].slice(0, 6);

        const updateData = {
          "fees.totalPaid": increment(amountNum),
          "fees.totalDebt": finalDebt,
          "fees.paymentStatus": paymentStatus,
          "fees.lastPaymentDate": target.date || new Date().toISOString().split('T')[0],
          "fees.lastPaymentAmount": amountNum,
          "fees.recentPayments": updatedRecentPayments,
          "fees.paymentHistory": updatedRecentPayments
        };
        if (newAdvance > 0) updateData["fees.advancePayment"] = increment(newAdvance);
        await updateDoc(studentRef, updateData);

        const exactSchoolName = schoolInfo.name || "የትምህርት ቤቱ አስተዳደር";
        await NotificationSender.sendNotification({
          title: `${exactSchoolName} • ✅ የኦንላይን ክፍያዎ ፀድቋል`,
          body: `ውድ ወላጅ፣ ለ${target.studentName} በ${target.method} ያስገቡት የ Br ${amountNum} ክፍያ በካሸር ${cashierName} ተረጋግጦ ፀድቋል።`,
          data: { route: 'FinanceReceipt', paymentId: target.id, studentId: target.studentId, type: 'payment_approval' },
          recipientIds: [target.studentId, sData.parentId].filter(Boolean)
        });

        alert("✅ የኦንላይን ክፍያው በተሳካ ሁኔታ ፀድቋል! የተማሪው ዕዳ ተቀንሷል።");
        setShowApprovalModal(false);
        setSelectedPending(null);
        fetchFinancialData();
      }
    } catch (error) {
      console.error("Approve error:", error);
      alert("ማፅደቅ አልተቻለም!");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReviewPending = () => {
    if (!selectedPending) return;
    const studentObj = students.find(s => s.id === selectedPending.studentId);
    setSelectedStudent(studentObj || null);
    setSearchQuery(selectedPending.studentId);
    setPaymentAmount(selectedPending.amount.toString());
    setPaymentMethod(selectedPending.method || 'CBE');
    setReceiptNumber(selectedPending.receiptNumber || '');
    setFeeCategory(selectedPending.category || 'Tuition (የትምህርት ክፍያ)');
    setPendingPaymentId(selectedPending.id);

    setShowApprovalModal(false);
    setActiveTab('recordPayment');
  };

  const handleRejectPending = async () => {
    if (!selectedPending || !rejectReason.trim()) return alert("እባክዎ ውድቅ የተደረገበትን ምክንያት ይፃፉ!");
    setIsSubmitting(true);
    try {
      await updateDoc(doc(db, 'fee_payments', selectedPending.id), {
        status: 'rejected',
        rejectReason: rejectReason,
        rejectedBy: cashierName,
        rejectedAt: new Date().toISOString()
      });

      const studentSnap = await getDoc(doc(db, 'students', selectedPending.studentId));
      const sData = studentSnap.exists() ? studentSnap.data() : {};

      const exactSchoolName = schoolInfo.name || "የትምህርት ቤቱ አስተዳደር";
      await NotificationSender.sendNotification({
        title: `${exactSchoolName} • ❌ የክፍያ ማረጋገጫ ውድቅ ተደርጓል`,
        body: `ውድ ወላጅ፣ ለ${selectedPending.studentName} የላኩት የ Br ${selectedPending.amount} ክፍያ ውድቅ ተደርጓል።\nምክንያት፦ "${rejectReason}"። እባክዎ አስተካክለው ዳግም ይላኩ።`,
        data: { route: 'FeeManagement', paymentId: selectedPending.id, studentId: selectedPending.studentId, type: 'payment_rejection' },
        recipientIds: [selectedPending.studentId, sData.parentId].filter(Boolean)
      });

      alert("❌ ክፍያው ውድቅ ተደርጓል! ለወላጁም ማሳወቂያ ተልኳል።");
      setShowApprovalModal(false);
      setSelectedPending(null);
      setRejectReason('');
      fetchFinancialData();
    } catch (error) {
      console.error(error);
      alert("ማስተካከል አልተቻለም!");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ══════════════════════════════════════════════════════════════
  // STUDENT LIFETIME LEDGER MODAL
  // ══════════════════════════════════════════════════════════════

  const handleOpenLedger = async (student) => {
    setSelectedStudent(student);
    setShowLedgerModal(true);
    setLoadingLedger(true);
    try {
      const qLedger = query(
        collection(db, 'fee_payments'),
        where("studentId", "==", student.id)
      );
      const snap = await getDocs(qLedger);
      const records = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      records.sort((a, b) => new Date(b.date || b.createdAt?.toDate?.() || 0) - new Date(a.date || a.createdAt?.toDate?.() || 0));
      setStudentLedger(records);
    } catch (err) {
      console.error("Ledger fetch error:", err);
      setStudentLedger(student.fees?.recentPayments || student.fees?.paymentHistory || []);
    } finally {
      setLoadingLedger(false);
    }
  };

  // ══════════════════════════════════════════════════════════════
  // EXCEL EXPORTS (Today's Transactions & Debtors)
  // ══════════════════════════════════════════════════════════════

  const handleExportTodayToExcel = () => {
    if (filteredDailyReport.length === 0) return alert("ምንም የዛሬ ክፍያ ዳታ የለም!");

    const rows = filteredDailyReport.map((p, idx) => ({
      "ተ.ቁ": idx + 1,
      "ቀን (EC)": p.ethDate || p.date,
      "ደረሰኝ ቁጥር": p.receiptNumber || p.paymentId,
      "የተማሪ ስም": p.studentName,
      "የተማሪ መታወቂያ": p.studentId,
      "ክፍል / ሴክሽን": `Grade ${p.studentGrade || '-'} ${p.studentSection || ''}`,
      "የክፍያ አይነት": p.category || 'Tuition',
      "የተከፈለበት ወር": p.targetMonth || p.month || '-',
      "የብር መጠን (ETB)": p.amount,
      "የክፍያ መንገድ": p.method,
      "ሁኔታ": p.status === 'voided' ? 'የተሰረዘ (Voided)' : 'ትክክለኛ (Valid)',
      "የመዘገበው ካሸር": p.recordedBy || cashierName
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Daily_Transactions");
    XLSX.writeFile(workbook, `Cashier_Daily_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleExportDebtorsToExcel = () => {
    if (filteredDebtors.length === 0) return alert("ምንም የባለዕዳ ዳታ የለም!");

    const rows = filteredDebtors.map((s, idx) => ({
      "ተ.ቁ": idx + 1,
      "የተማሪ ስም": s.fullName,
      "መታወቂያ (ID)": s.id,
      "ክፍል": `Grade ${s.currentGrade || '-'}`,
      "ሴክሽን": s.currentSection || '-',
      "ወርሃዊ ክፍያ (ETB)": s.fees?.monthlyFee || 0,
      "ቀሪ ዕዳ (ETB)": s.fees?.totalDebt || 0,
      "ቅድመ-ክፍያ (ETB)": s.fees?.advancePayment || 0,
      "የወላጅ ስም": s.parentName || '-',
      "የወላጅ ስልክ": s.parentPhone || '-'
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Student_Debts");
    XLSX.writeFile(workbook, `Debtors_List_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // ══════════════════════════════════════════════════════════════
  // SAVE DAILY RECONCILIATION TO FIRESTORE
  // ══════════════════════════════════════════════════════════════

  const handleSaveDailyReconciliation = async (cashTotal, countedCash, discrepancy, digitalTotal) => {
    setIsSavingReconciliation(true);
    try {
      const todayStr = new Date().toISOString().split('T')[0];
      const ethToday = getEthiopianDate();
      const recId = `rec_${todayStr}_${schoolId}`;

      await setDoc(doc(db, 'daily_reconciliations', recId), {
        id: recId,
        date: todayStr,
        ethDate: ethToday.formatted,
        schoolId: schoolId,
        cashierName: cashierName,
        expectedCash: cashTotal,
        countedCash: countedCash,
        discrepancy: discrepancy,
        digitalTotal: digitalTotal,
        totalCollected: totalCollectedToday,
        transactionCount: validTodayPayments.length,
        notes: drawerNotes,
        status: Math.abs(discrepancy) < 0.01 ? 'balanced' : discrepancy > 0 ? 'surplus' : 'shortage',
        savedAt: serverTimestamp()
      });

      alert("✅ የዕለቱ ሂሳብ ማወራረጃ ሪፖርት በቋሚነት ዳታቤዝ ውስጥ ተመዝግቧል!");
    } catch (e) {
      console.error(e);
      alert("ማወራረጃውን ማስቀመጥ አልተቻለም!");
    } finally {
      setIsSavingReconciliation(false);
    }
  };

  // ══════════════════════════════════════════════════════════════
  // 1-CLICK DEBT PUSH REMINDER
  // ══════════════════════════════════════════════════════════════

  const handleSendSingleDebtReminder = async (student) => {
    const debt = student.fees?.totalDebt || 0;
    if (debt <= 0) return alert("ይህ ተማሪ ምንም አይነት ቀሪ ዕዳ የለበትም!");

    const parentName = student.parentName || 'ወላጅ';
    const confirmSend = window.confirm(`ለተማሪ ${student.fullName} ወላጅ (${parentName}) የ Br ${debt} ቀሪ ዕዳ ማሳሰቢያ በሞባይል ፑሽ መላክ ይፈልጋሉ?`);
    if (!confirmSend) return;

    try {
      const exactSchoolName = schoolInfo.name || "የትምህርት ቤቱ አስተዳደር";
      await NotificationSender.sendNotification({
        title: `${exactSchoolName} • 💰 የክፍያ ማሳሰቢያ ⚠️`,
        body: `ውድ ${parentName}፣ የልጅዎ ${student.fullName} ቀሪ የትምህርት ክፍያ ዕዳ (Br ${debt}) የመክፈያ ጊዜው ደርሷል።\n\n👉 ቀሪ ሂሳብዎን ለማየት እዚህ ይጫኑ! 👆`,
        data: { route: 'FeeManagement', studentId: student.id, type: 'fee_reminder' },
        recipientIds: [student.id, student.parentId].filter(Boolean)
      });
      alert(`✅ ማሳሰቢያው ለ ${student.fullName} ወላጅ በተሳካ ሁኔታ ተልኳል!`);
    } catch (err) {
      console.error(err);
      alert("ማሳሰቢያ መላክ አልተቻለም!");
    }
  };

  // ──────────────────────────────────────────────────────────────
  // UI CONDITIONAL: PASSWORD CHANGE
  // ──────────────────────────────────────────────────────────────
  if (requirePasswordChange) {
    return (
      <div style={styles.loginContainer}>
        <div style={styles.loginBox}>
          <div style={{ textAlign: 'center', marginBottom: '20px' }}>
            <div style={{ width: '50px', height: '50px', borderRadius: '50%', backgroundColor: '#ecfdf5', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
              <Lock size={24} color="#10b981" />
            </div>
            <h2 style={{ margin: 0, color: '#0f172a', fontSize: '20px', fontWeight: '800' }}>ጥብቅ ፓስወርድ ይፍጠሩ 🔒</h2>
            <p style={{ margin: '8px 0 0', color: '#64748b', fontSize: '13px' }}>ለመጀመሪያ ጊዜ ሲገቡ ደህንነቱ የተጠበቀ አዲስ ፓስወርድ መፍጠር አለብዎት።</p>
          </div>
          <form onSubmit={handleSetNewPassword} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            {error && <div style={styles.errorAlert}>{error}</div>}
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>አዲስ ፓስወርድ (ቢያንስ 6 አሃዝ/ፊደል)</label>
              <input 
                type="text" 
                placeholder="ምሳሌ: C@shier2026" 
                value={newPassword} 
                onChange={(e) => setNewPassword(e.target.value)} 
                style={styles.inputField} 
                required 
              />
            </div>
            <button type="submit" disabled={isSubmitting} style={styles.primaryBtn}>
              {isSubmitting ? 'በማስቀመጥ ላይ...' : 'አረጋግጥ እና ቀጥል'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ──────────────────────────────────────────────────────────────
  // UI CONDITIONAL: LOGIN FORM
  // ──────────────────────────────────────────────────────────────
  if (!isLoggedIn) {
    return (
      <div style={styles.loginContainer}>
        <div style={styles.loginBox}>
          <div style={{ textAlign: 'center', marginBottom: '24px' }}>
            <div style={{ width: '56px', height: '56px', borderRadius: '16px', backgroundColor: '#f0f9ff', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px', border: '1px solid #bae6fd' }}>
              <DollarSign size={28} color="#0284c7" />
            </div>
            <h2 style={{ margin: 0, color: '#0f172a', fontSize: '22px', fontWeight: '900' }}>Cashier Secure POS 🏦</h2>
            <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '13px' }}>የገንዘብ ያዥ ፖርታል መግቢያ (Enter Phone & PIN)</p>
          </div>
          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {error && <div style={styles.errorAlert}>{error}</div>}
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>ስልክ ቁጥር (Phone)</label>
              <input 
                type="tel" 
                placeholder="ምሳሌ: +251911..." 
                value={phone} 
                onChange={(e) => setPhone(e.target.value)} 
                style={styles.inputField} 
                required 
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>ሚስጥር ቁጥር (PIN / Password)</label>
              <input 
                type="password" 
                placeholder="የይለፍ ቃልዎን ያስገቡ" 
                value={password} 
                onChange={(e) => setPassword(e.target.value)} 
                style={styles.inputField} 
                required 
              />
            </div>
            <button type="submit" disabled={loading} style={styles.primaryBtn}>
              {loading ? 'በማረጋገጥ ላይ...' : 'ደህንነቱ የተጠበቀ መግቢያ 🔒'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ──────────────────────────────────────────────────────────────
  // MAIN CASHIER PORTAL UI
  // ──────────────────────────────────────────────────────────────
  return (
    <div style={styles.dashboardContainer}>
      {/* ─── SIDEBAR ─── */}
      <div style={styles.sidebar}>
        <div style={styles.sidebarHeader}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: '#1e293b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <DollarSign size={20} color="#38bdf8" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#ffffff' }}>Finance POS 🏦</h3>
              <p style={{ margin: 0, fontSize: '11px', color: '#94a3b8' }}>{schoolInfo.name || 'Arada Academy'}</p>
            </div>
          </div>
          <div style={{ marginTop: '12px', padding: '8px 10px', backgroundColor: '#1e293b', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <UserCheck size={14} color="#10b981" />
            <span style={{ fontSize: '12px', color: '#e2e8f0', fontWeight: '700' }}>{cashierName}</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', padding: '15px 0', flex: 1, gap: '4px' }}>
          <button 
            style={activeTab === 'dashboard' ? styles.menuBtnActive : styles.menuBtn} 
            onClick={() => setActiveTab('dashboard')}
          >
            📊 ዳሽቦርድ (Overview)
          </button>
          
          <button 
            style={activeTab === 'recordPayment' ? styles.menuBtnActive : styles.menuBtn} 
            onClick={() => setActiveTab('recordPayment')}
          >
            💵 ክፍያ መመዝገቢያ (Record)
          </button>

          <button 
            style={activeTab === 'dailyReport' ? styles.menuBtnActive : styles.menuBtn} 
            onClick={() => setActiveTab('dailyReport')}
          >
            📄 የዕለቱ ሪፖርት (Daily Ledger)
          </button>

          <button 
            style={activeTab === 'debtList' ? styles.menuBtnActive : styles.menuBtn} 
            onClick={() => setActiveTab('debtList')}
          >
            <span>⚠️ የባለዕዳዎች ዝርዝር</span>
            {debtors.length > 0 && (
              <span style={{ backgroundColor: '#ef4444', color: 'white', fontSize: '11px', padding: '1px 6px', borderRadius: '10px', fontWeight: 'bold', marginLeft: 'auto' }}>
                {debtors.length}
              </span>
            )}
          </button>

          <button 
            style={activeTab === 'onlineApprovals' ? styles.menuBtnActive : styles.menuBtn} 
            onClick={() => setActiveTab('onlineApprovals')}
          >
            <span>🔔 የባንክ ማረጋገጫ (Online)</span>
            {pendingPayments.length > 0 && (
              <span style={{ backgroundColor: '#f59e0b', color: '#78350f', fontSize: '11px', padding: '1px 7px', borderRadius: '10px', fontWeight: '900', marginLeft: 'auto' }}>
                {pendingPayments.length} አዲስ
              </span>
            )}
          </button>
        </div>

        <div style={{ padding: '15px', borderTop: '1px solid #1e293b' }}>
          <button style={styles.logoutBtn} onClick={handleLogout}>
            <span>ውጣ (Logout)</span>
          </button>
        </div>
      </div>

      {/* ─── MAIN CONTENT ─── */}
      <div style={styles.mainContent}>
        {/* Top Header Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '15px' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '24px', fontWeight: '900', color: '#0f172a' }}>
              {activeTab === 'dashboard' && '📊 የፋይናንስ ጠቅላላ ማጠቃለያ (Overview)'}
              {activeTab === 'recordPayment' && '💵 አዲስ ክፍያ መመዝገቢያ (POS Checkout)'}
              {activeTab === 'dailyReport' && '📄 የዕለቱ ግብይቶች እና ማወራረጃ (Daily Audit)'}
              {activeTab === 'debtList' && '⚠️ ያልተከፈሉ ዕዳዎች ዝርዝር (Debtors Directory)'}
              {activeTab === 'onlineApprovals' && '🔔 ያልፀደቁ የባንክ ክፍያዎች (Online Approvals)'}
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#64748b' }}>
              ቀን፦ <strong style={{ color: '#0284c7' }}>{getEthiopianDate().formatted} ዓ.ም</strong> • ካሸር፦ <strong>{cashierName}</strong>
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button 
              onClick={fetchFinancialData} 
              disabled={isFetchingData}
              style={{ padding: '9px 14px', backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: '700', color: '#475569' }}
            >
              <RefreshCw size={14} className={isFetchingData ? 'spin' : ''} />
              <span>{isFetchingData ? 'በማደስ ላይ...' : 'አድስ (Refresh)'}</span>
            </button>
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════════ */}
        {/* 1. DASHBOARD TAB */}
        {/* ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'dashboard' && (
          <div>
            {/* Top 4 Stat Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '25px' }}>
              <div style={styles.kpiCard}>
                <span style={{ fontSize: '12.5px', color: '#166534', fontWeight: 'bold' }}>💵 የዛሬ ስብስብ (Today Collected)</span>
                <h2 style={{ margin: '8px 0 2px', color: '#15803d', fontSize: '26px', fontWeight: '900' }}>Br {totalCollectedToday.toFixed(2)}</h2>
                <span style={{ fontSize: '11px', color: '#166534' }}>{validTodayPayments.length} ትክክለኛ ግብይቶች</span>
              </div>

              <div style={styles.kpiCard}>
                <span style={{ fontSize: '12.5px', color: '#1e40af', fontWeight: 'bold' }}>👥 ያጠናቀቁ ተማሪዎች (Cleared)</span>
                <h2 style={{ margin: '8px 0 2px', color: '#1d4ed8', fontSize: '26px', fontWeight: '900' }}>{clearedStudents.length} <span style={{ fontSize: '14px', color: '#64748b' }}>/ {students.length}</span></h2>
                <div style={{ width: '100%', height: '5px', backgroundColor: '#e2e8f0', borderRadius: '3px', marginTop: '6px' }}>
                  <div style={{ width: `${paidPercentage}%`, height: '100%', backgroundColor: '#3b82f6', borderRadius: '3px' }} />
                </div>
                <span style={{ fontSize: '11px', color: '#1e40af', marginTop: '4px', display: 'block' }}>{paidPercentage}% ክፍያ ተጠናቋል</span>
              </div>

              <div style={styles.kpiCard}>
                <span style={{ fontSize: '12.5px', color: '#991b1b', fontWeight: 'bold' }}>⚠️ ዕዳ ያለባቸው (Debtors)</span>
                <h2 style={{ margin: '8px 0 2px', color: '#ef4444', fontSize: '26px', fontWeight: '900' }}>{debtors.length} ተማሪዎች</h2>
                <span style={{ fontSize: '11px', color: '#991b1b' }}>ቀሪ ክፍያ ያለባቸው</span>
              </div>

              <div style={styles.kpiCard}>
                <span style={{ fontSize: '12.5px', color: '#854d0e', fontWeight: 'bold' }}>🔔 በመጠባበቅ ላይ ያለ (Online Slip)</span>
                <h2 style={{ margin: '8px 0 2px', color: '#b45309', fontSize: '26px', fontWeight: '900' }}>{pendingPayments.length} ክፍያዎች</h2>
                <span style={{ fontSize: '11px', color: '#854d0e' }}>ካሸር ማረጋገጫ የሚጠብቁ</span>
              </div>
            </div>

            {/* Quick Actions Bar */}
            <div style={{ backgroundColor: '#ffffff', padding: '20px', borderRadius: '14px', border: '1px solid #e2e8f0', marginBottom: '25px', display: 'flex', gap: '15px', alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ flex: 1 }}>
                <h4 style={{ margin: '0 0 4px', fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>ፈጣን እርምጃዎች (Quick Navigation)</h4>
                <p style={{ margin: 0, fontSize: '12.5px', color: '#64748b' }}>የክፍያ መመዝገቢያ ወይም የዕለቱን የገንዘብ ሳጥን ማወራረጃ ይክፈቱ።</p>
              </div>
              <button 
                onClick={() => setActiveTab('recordPayment')}
                style={{ padding: '10px 18px', backgroundColor: '#0284c7', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '800', fontSize: '13px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <DollarSign size={16} />
                <span>ክፍያ መዝግብ (Record Payment)</span>
              </button>
              <button 
                onClick={() => setShowDayEndModal(true)}
                style={{ padding: '10px 18px', backgroundColor: '#0f172a', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '800', fontSize: '13px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Printer size={16} />
                <span>የዕለቱ ሂሳብ ማወራረጃ (Z-Report)</span>
              </button>
            </div>

            {/* Recent Payments Table Preview */}
            <div style={{ backgroundColor: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>የዛሬ የቅርብ ክፍያዎች (Today's Recent Transactions)</h4>
                <button onClick={() => setActiveTab('dailyReport')} style={{ background: 'none', border: 'none', color: '#0284c7', fontSize: '12.5px', fontWeight: '800', cursor: 'pointer' }}>
                  ሁሉንም እይ ({todayPayments.length}) →
                </button>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                      <th style={styles.th}>ደረሰኝ ቁጥር</th>
                      <th style={styles.th}>የተማሪ ስም</th>
                      <th style={styles.th}>አይነት</th>
                      <th style={styles.th}>መጠን</th>
                      <th style={styles.th}>መንገድ</th>
                      <th style={styles.th}>ሁኔታ</th>
                      <th style={{ ...styles.th, textAlign: 'center' }}>ደረሰኝ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {todayPayments.length === 0 ? (
                      <tr><td colSpan="7" style={{ textAlign: 'center', padding: '30px', color: '#94a3b8' }}>ዛሬ እስካሁን የተመዘገበ ክፍያ የለም።</td></tr>
                    ) : (
                      todayPayments.slice(0, 5).map(p => (
                        <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ ...styles.td, fontFamily: 'monospace', fontWeight: 'bold' }}>{p.receiptNumber || p.paymentId}</td>
                          <td style={{ ...styles.td, fontWeight: '700' }}>{p.studentName}</td>
                          <td style={styles.td}><span style={{ backgroundColor: '#e2e8f0', padding: '2px 6px', borderRadius: '4px', fontSize: '11px' }}>{p.category || 'Tuition'}</span></td>
                          <td style={{ ...styles.td, fontWeight: '800', color: p.status === 'voided' ? '#94a3b8' : '#059669' }}>Br {parseFloat(p.amount || 0).toFixed(2)}</td>
                          <td style={styles.td}>{p.method}</td>
                          <td style={styles.td}>
                            <span style={{ backgroundColor: p.status === 'voided' ? '#fee2e2' : '#ecfdf5', color: p.status === 'voided' ? '#b91c1c' : '#047857', padding: '2px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: 'bold' }}>
                              {p.status === 'voided' ? 'የተሰረዘ' : 'ትክክለኛ'}
                            </span>
                          </td>
                          <td style={{ ...styles.td, textAlign: 'center' }}>
                            <button 
                              onClick={() => setReceiptData({ ...p, currentDebt: 0, advance: 0, lateFee: 0 })}
                              style={{ padding: '4px 8px', backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', color: '#0284c7', borderRadius: '6px', cursor: 'pointer', fontSize: '11.5px', fontWeight: '700' }}
                            >
                              🖨️ እይ
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════ */}
        {/* 2. RECORD PAYMENT TAB (SMART POS CHECKOUT) */}
        {/* ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'recordPayment' && (
          <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap' }}>
            {/* Left Column: Student Selector & Ethiopian Month Matrix */}
            <div style={{ flex: 1.2, minWidth: '320px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Student Search Box */}
              <div style={{ backgroundColor: '#ffffff', padding: '22px', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                <h3 style={{ margin: '0 0 6px', fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>1. ተማሪ ይፈልጉ (Search Student)</h3>
                <p style={{ margin: '0 0 14px', fontSize: '12.5px', color: '#64748b' }}>በተማሪ ስም፣ መታወቂያ (ID) ወይም በወላጅ ስልክ ቁጥር ይፈልጉ፦</p>

                <div style={{ position: 'relative' }}>
                  <Search size={16} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                  <input 
                    type="text" 
                    placeholder="ምሳሌ፡ አበበ ወይም STD-102 ወይም 0911..." 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{ ...styles.inputField, paddingLeft: '36px' }}
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery('')} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>✕</button>
                  )}
                </div>

                {/* Dropdown Suggestions */}
                {searchQuery && !selectedStudent && (
                  <div style={{ marginTop: '10px', maxHeight: '220px', overflowY: 'auto', border: '1px solid #cbd5e1', borderRadius: '10px', backgroundColor: '#ffffff' }}>
                    {searchResults.length === 0 ? (
                      <div style={{ padding: '15px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>ምንም ተማሪ አልተገኘም!</div>
                    ) : (
                      searchResults.map(s => (
                        <div 
                          key={s.id} 
                          onClick={() => {
                            setSelectedStudent(s);
                            setSearchQuery(s.fullName);
                          }}
                          style={{ padding: '10px 14px', borderBottom: '1px solid #f1f5f9', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', transition: 'background 0.1s ease' }}
                          onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f8fafc'}
                          onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#ffffff'}
                        >
                          <div>
                            <strong style={{ fontSize: '13.5px', color: '#0f172a' }}>{s.fullName}</strong>
                            <div style={{ fontSize: '11.5px', color: '#64748b' }}>ID: {s.id} • Grade {s.currentGrade || '-'} ({s.currentSection || ''})</div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <span style={{ fontSize: '12px', fontWeight: '800', color: (s.fees?.totalDebt || 0) > 0 ? '#ef4444' : '#10b981' }}>
                              {(s.fees?.totalDebt || 0) > 0 ? `ዕዳ: Br ${s.fees?.totalDebt}` : '✅ ዕዳ የለም'}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Selected Student Card */}
                {selectedStudent && (
                  <div style={{ marginTop: '18px', padding: '16px', borderRadius: '12px', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <h4 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>{selectedStudent.fullName}</h4>
                          <span style={{ backgroundColor: '#e2e8f0', color: '#334155', padding: '2px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold' }}>
                            Grade {selectedStudent.currentGrade || '-'} {selectedStudent.currentSection || ''}
                          </span>
                        </div>
                        <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                          መታወቂያ (ID): <strong>{selectedStudent.id}</strong> • ወላጅ: <strong>{selectedStudent.parentName || 'N/A'} ({selectedStudent.parentPhone || 'N/A'})</strong>
                        </div>
                      </div>
                      <button 
                        onClick={() => handleOpenLedger(selectedStudent)}
                        style={{ padding: '6px 10px', backgroundColor: '#3b82f6', color: 'white', border: 'none', borderRadius: '6px', fontSize: '11.5px', fontWeight: 'bold', cursor: 'pointer' }}
                      >
                        📋 ማህደር
                      </button>
                    </div>

                    {/* Financial Summary Badges */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginTop: '14px' }}>
                      <div style={{ backgroundColor: '#fee2e2', padding: '10px', borderRadius: '8px', border: '1px solid #fca5a5' }}>
                        <span style={{ fontSize: '11px', color: '#991b1b', fontWeight: 'bold' }}>ቀሪ ዕዳ (Current Debt)</span>
                        <h4 style={{ margin: '4px 0 0', color: '#ef4444', fontSize: '16px' }}>Br {selectedStudent.fees?.totalDebt || 0}</h4>
                      </div>

                      <div style={{ backgroundColor: '#dcfce7', padding: '10px', borderRadius: '8px', border: '1px solid #86efac' }}>
                        <span style={{ fontSize: '11px', color: '#166534', fontWeight: 'bold' }}>ቅድመ-ክፍያ (Advance)</span>
                        <h4 style={{ margin: '4px 0 0', color: '#15803d', fontSize: '16px' }}>Br {selectedStudent.fees?.advancePayment || 0}</h4>
                      </div>

                      <div style={{ backgroundColor: '#eff6ff', padding: '10px', borderRadius: '8px', border: '1px solid #bfdbfe' }}>
                        <span style={{ fontSize: '11px', color: '#1e40af', fontWeight: 'bold' }}>ወርሃዊ ክፍያ (Monthly)</span>
                        <h4 style={{ margin: '4px 0 0', color: '#1d4ed8', fontSize: '16px' }}>Br {selectedStudent.fees?.monthlyFee || 0}</h4>
                      </div>
                    </div>

                    {/* Deadline Late Fee Alert */}
                    {isPastDeadline && (selectedStudent.fees?.totalDebt > 0) && (
                      <div style={{ marginTop: '12px', backgroundColor: '#fffbeb', padding: '10px', borderRadius: '6px', borderLeft: '4px solid #f59e0b', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '12px', color: '#b45309', fontWeight: 'bold' }}>⚠️ የክፍያ ጊዜ ስላለፈበት የ Br {LATE_FEE_AMOUNT} ቅጣት (Late Fee) ታክሏል!</span>
                        <span style={{ fontSize: '13px', color: '#d97706', fontWeight: '900' }}>+ Br {LATE_FEE_AMOUNT}</span>
                      </div>
                    )}

                    <button 
                      onClick={() => {
                        setSelectedStudent(null);
                        setSearchQuery('');
                      }} 
                      style={{ marginTop: '12px', width: '100%', padding: '6px', backgroundColor: 'transparent', border: '1px solid #cbd5e1', color: '#64748b', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }}
                    >
                      ✕ ተማሪውን ቀይር
                    </button>
                  </div>
                )}
              </div>

              {/* Ethiopian 10-Month Academic Tuition Matrix */}
              {selectedStudent && (
                <div style={{ backgroundColor: '#ffffff', padding: '22px', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
                      📅 የ 10 ወራት ክፍያ ሁኔታ (Ethiopian Academic Months)
                    </h3>
                    <span style={{ fontSize: '11px', color: '#64748b' }}>ጠቅ በማድረግ ወሩን ይምረጡ</span>
                  </div>

                  {(() => {
                    const months = ['መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት', 'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ'];
                    const debt = parseFloat(selectedStudent.fees?.totalDebt || 0);
                    const monthly = parseFloat(selectedStudent.fees?.monthlyFee || 1);
                    const unpaidCount = debt > 0 ? Math.min(10, Math.ceil(debt / monthly)) : 0;
                    const currentMonthName = getCurrentEthMonthName() || 'መስከረም';
                    const currentMonthIdx = Math.max(0, months.indexOf(currentMonthName));

                    return (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '8px' }}>
                        {months.map((m, idx) => {
                          let status = 'upcoming';
                          if (idx <= currentMonthIdx) {
                            const fromEnd = currentMonthIdx - idx;
                            status = fromEnd < unpaidCount ? 'unpaid' : 'paid';
                          } else {
                            status = 'upcoming';
                          }

                          const isSelected = targetPaymentMonth === m;

                          return (
                            <div
                              key={m}
                              onClick={() => {
                                setTargetPaymentMonth(m);
                                if (monthly > 0) setPaymentAmount(monthly.toString());
                              }}
                              style={{
                                padding: '10px 8px',
                                borderRadius: '8px',
                                textAlign: 'center',
                                cursor: 'pointer',
                                border: isSelected 
                                  ? '2px solid #0284c7' 
                                  : status === 'paid' 
                                    ? '1px solid #a7f3d0' 
                                    : status === 'unpaid' 
                                      ? '1px solid #fca5a5' 
                                      : '1px solid #e2e8f0',
                                backgroundColor: isSelected 
                                  ? '#f0f9ff' 
                                  : status === 'paid' 
                                    ? '#ecfdf5' 
                                    : status === 'unpaid' 
                                      ? '#fef2f2' 
                                      : '#f8fafc',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              <div style={{ fontSize: '12px', fontWeight: '800', color: isSelected ? '#0284c7' : '#1e293b' }}>{m}</div>
                              <div style={{ fontSize: '10px', fontWeight: 'bold', marginTop: '3px', color: status === 'paid' ? '#047857' : status === 'unpaid' ? '#b91c1c' : '#94a3b8' }}>
                                {status === 'paid' ? '✓ የተከፈለ' : status === 'unpaid' ? '⚠️ ዕዳ' : '⚪ ወደፊት'}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            {/* Right Column: Checkout Form & Live Preview */}
            <div style={{ flex: 1.3, minWidth: '340px' }}>
              <div style={{ backgroundColor: '#ffffff', padding: '24px', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                <h3 style={{ margin: '0 0 16px', fontSize: '17px', fontWeight: '800', color: '#0f172a' }}>2. የክፍያ ዝርዝር (Payment Details)</h3>

                <form onSubmit={handleRecordPayment} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {/* Amount Field + Quick Presets */}
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                      የተከፈለው ጠቅላላ መጠን (Total Amount in ETB) *
                    </label>
                    <input 
                      type="number" 
                      step="any"
                      placeholder="0.00" 
                      value={paymentAmount}
                      onChange={(e) => setPaymentAmount(e.target.value)}
                      required
                      style={{ ...styles.inputField, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}
                    />

                    {/* Quick Preset Amount Chips */}
                    {selectedStudent && (
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                        {(selectedStudent.fees?.totalDebt || 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => setPaymentAmount(String(selectedStudent.fees.totalDebt))}
                            style={styles.chipBtn}
                          >
                            ⚡ ሙሉ ዕዳ: Br {selectedStudent.fees.totalDebt}
                          </button>
                        )}
                        {(selectedStudent.fees?.monthlyFee || 0) > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => setPaymentAmount(String(selectedStudent.fees.monthlyFee))}
                              style={styles.chipBtn}
                            >
                              የ 1 ወር: Br {selectedStudent.fees.monthlyFee}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPaymentAmount(String(selectedStudent.fees.monthlyFee * 2))}
                              style={styles.chipBtn}
                            >
                              የ 2 ወር: Br {selectedStudent.fees.monthlyFee * 2}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPaymentAmount(String(selectedStudent.fees.monthlyFee * 3))}
                              style={styles.chipBtn}
                            >
                              የ 3 ወር (ሩብ ዓመት): Br {selectedStudent.fees.monthlyFee * 3}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Target Month & Fee Category Row */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#0284c7', marginBottom: '6px' }}>
                        📅 የተከፈለበት ወር (Month)
                      </label>
                      <select 
                        value={targetPaymentMonth}
                        onChange={(e) => setTargetPaymentMonth(e.target.value)}
                        style={{ ...styles.inputField, backgroundColor: '#f0f9ff', borderColor: '#bae6fd', color: '#0369a1', fontWeight: 'bold' }}
                      >
                        {ETHIOPIAN_ACADEMIC_MONTHS.map(m => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                        የክፍያ አይነት (Category)
                      </label>
                      <select 
                        value={feeCategory}
                        onChange={(e) => setFeeCategory(e.target.value)}
                        style={styles.inputField}
                      >
                        <option value="Tuition (የትምህርት ክፍያ)">Tuition (የትምህርት ክፍያ)</option>
                        <option value="Registration (ምዝገባ)">Registration (ምዝገባ)</option>
                        <option value="Transport (የትራንስፖርት ክፍያ)">Transport (የትራንስፖርት ክፍያ)</option>
                        <option value="Uniform/Material (ዩኒፎርም/መፅሀፍት)">Uniform/Material (ዩኒፎርም/መፅሀፍት)</option>
                        <option value="Cafeteria Wallet (የካፌ ኪስ ገንዘብ)">Cafeteria Wallet (የካፌ ኪስ ገንዘብ)</option>
                        <option value="Tutorial (የማጠናከሪያ ክፍያ)">Tutorial (የማጠናከሪያ ክፍያ)</option>
                        <option value="Other (ሌሎች)">Other (ሌሎች)</option>
                      </select>
                    </div>
                  </div>

                  {/* Payment Channel & Ref */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                        የክፍያ መንገድ (Method)
                      </label>
                      <select 
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        style={styles.inputField}
                      >
                        <option value="Cash">Cash (ጥሬ ገንዘብ)</option>
                        <option value="CBE">CBE (የኢትዮጵያ ንግድ ባንክ)</option>
                        <option value="Telebirr">Telebirr (ቴሌብር)</option>
                        <option value="Awash">Awash Bank (አዋሽ ባንክ)</option>
                        <option value="CBE Birr">CBE Birr (ሲቢኢ ብር)</option>
                        <option value="Bank Transfer">Other Bank Transfer (ሌላ ባንክ)</option>
                        <option value="Chapa">Chapa / Card (ካርድ)</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                        ደረሰኝ ቁጥር (Ref Number)
                      </label>
                      <input 
                        type="text" 
                        placeholder="ባዶ ከተዉት በራስሰር ይሰየማል" 
                        value={receiptNumber}
                        onChange={(e) => setReceiptNumber(e.target.value)}
                        style={styles.inputField}
                      />
                    </div>
                  </div>

                  {/* Submit Button */}
                  <button 
                    type="submit" 
                    disabled={isSubmitting || !selectedStudent}
                    style={{
                      ...styles.primaryBtn,
                      backgroundColor: !selectedStudent ? '#94a3b8' : '#10b981',
                      marginTop: '8px',
                      padding: '14px'
                    }}
                  >
                    {isSubmitting ? 'ክፍያውን በማስቀመጥ ላይ...' : '✅ ክፍያውን መዝግብ እና ደረሰኝ አትም (Confirm & Print)'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════ */}
        {/* 3. DAILY REPORT & RECONCILIATION TAB */}
        {/* ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'dailyReport' && (() => {
          const cashPayments = validTodayPayments.filter(p => p.method === 'Cash');
          const cbePayments = validTodayPayments.filter(p => p.method === 'CBE');
          const telebirrPayments = validTodayPayments.filter(p => p.method === 'Telebirr');
          const awashPayments = validTodayPayments.filter(p => p.method === 'Awash');
          const cbeBirrPayments = validTodayPayments.filter(p => p.method === 'CBE Birr');
          const otherPayments = validTodayPayments.filter(p => !['Cash', 'CBE', 'Telebirr', 'Awash', 'CBE Birr'].includes(p.method));

          const cashTotal = cashPayments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
          const cbeTotal = cbePayments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
          const telebirrTotal = telebirrPayments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
          const awashTotal = awashPayments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
          const cbeBirrTotal = cbeBirrPayments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
          const otherTotal = otherPayments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
          const digitalTotal = cbeTotal + telebirrTotal + awashTotal + cbeBirrTotal + otherTotal;

          return (
            <div>
              {/* Top Summary & Action Bar */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button 
                    onClick={() => setShowDayEndModal(true)}
                    style={{ padding: '10px 18px', backgroundColor: '#0f172a', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '800', fontSize: '13px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Printer size={15} />
                    <span>🖨️ የዕለቱ ሂሳብ ማወራረጃ ሉህ (Z-Report)</span>
                  </button>
                  <button 
                    onClick={handleExportTodayToExcel}
                    style={{ padding: '10px 18px', backgroundColor: '#ffffff', color: '#047857', border: '1px solid #10b981', borderRadius: '8px', fontWeight: '800', fontSize: '13px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <FileSpreadsheet size={15} />
                    <span>📥 ወደ Excel ላክ (.xlsx)</span>
                  </button>
                </div>
              </div>

              {/* Channel Breakdown Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', marginBottom: '24px' }}>
                <div style={{ backgroundColor: '#f0fdf4', padding: '14px', borderRadius: '10px', borderLeft: '4px solid #22c55e' }}>
                  <span style={{ fontSize: '11.5px', color: '#166534', fontWeight: 'bold' }}>💵 Cash (ጥሬ ገንዘብ)</span>
                  <h3 style={{ margin: '6px 0 2px', color: '#15803d', fontSize: '18px' }}>Br {cashTotal.toFixed(2)}</h3>
                  <span style={{ fontSize: '10.5px', color: '#166534' }}>{cashPayments.length} ደረሰኞች</span>
                </div>

                <div style={{ backgroundColor: '#eff6ff', padding: '14px', borderRadius: '10px', borderLeft: '4px solid #3b82f6' }}>
                  <span style={{ fontSize: '11.5px', color: '#1e40af', fontWeight: 'bold' }}>🏦 CBE (ንግድ ባንክ)</span>
                  <h3 style={{ margin: '6px 0 2px', color: '#1d4ed8', fontSize: '18px' }}>Br {cbeTotal.toFixed(2)}</h3>
                  <span style={{ fontSize: '10.5px', color: '#1e40af' }}>{cbePayments.length} ደረሰኞች</span>
                </div>

                <div style={{ backgroundColor: '#fdf4ff', padding: '14px', borderRadius: '10px', borderLeft: '4px solid #d946ef' }}>
                  <span style={{ fontSize: '11.5px', color: '#86198f', fontWeight: 'bold' }}>📱 Telebirr (ቴሌብር)</span>
                  <h3 style={{ margin: '6px 0 2px', color: '#c026d3', fontSize: '18px' }}>Br {telebirrTotal.toFixed(2)}</h3>
                  <span style={{ fontSize: '10.5px', color: '#86198f' }}>{telebirrPayments.length} ደረሰኞች</span>
                </div>

                <div style={{ backgroundColor: '#fffbeb', padding: '14px', borderRadius: '10px', borderLeft: '4px solid #f59e0b' }}>
                  <span style={{ fontSize: '11.5px', color: '#92400e', fontWeight: 'bold' }}>🏛️ Awash (አዋሽ)</span>
                  <h3 style={{ margin: '6px 0 2px', color: '#b45309', fontSize: '18px' }}>Br {awashTotal.toFixed(2)}</h3>
                  <span style={{ fontSize: '10.5px', color: '#92400e' }}>{awashPayments.length} ደረሰኞች</span>
                </div>

                <div style={{ backgroundColor: '#f0fdfa', padding: '14px', borderRadius: '10px', borderLeft: '4px solid #14b8a6' }}>
                  <span style={{ fontSize: '11.5px', color: '#115e59', fontWeight: 'bold' }}>💳 CBE Birr</span>
                  <h3 style={{ margin: '6px 0 2px', color: '#0f766e', fontSize: '18px' }}>Br {cbeBirrTotal.toFixed(2)}</h3>
                  <span style={{ fontSize: '10.5px', color: '#115e59' }}>{cbeBirrPayments.length} ደረሰኞች</span>
                </div>

                <div style={{ backgroundColor: '#0f172a', padding: '14px', borderRadius: '10px', color: 'white' }}>
                  <span style={{ fontSize: '11.5px', color: '#94a3b8', fontWeight: 'bold' }}>ጠቅላላ ገቢ (Total)</span>
                  <h3 style={{ margin: '6px 0 2px', color: '#38bdf8', fontSize: '18px' }}>Br {totalCollectedToday.toFixed(2)}</h3>
                  <span style={{ fontSize: '10.5px', color: '#94a3b8' }}>{validTodayPayments.length} ግብይቶች</span>
                </div>
              </div>

              {/* Filter Bar */}
              <div style={{ backgroundColor: '#ffffff', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0', marginBottom: '16px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ flex: 1, minWidth: '220px', position: 'relative' }}>
                  <Search size={15} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                  <input 
                    type="text" 
                    placeholder="በተማሪ ስም ወይም በደረሰኝ ቁጥር ይፈልጉ..." 
                    value={reportSearch}
                    onChange={(e) => setReportSearch(e.target.value)}
                    style={{ ...styles.inputField, paddingLeft: '32px' }}
                  />
                </div>

                <select 
                  value={reportMethodFilter}
                  onChange={(e) => setReportMethodFilter(e.target.value)}
                  style={styles.selectField}
                >
                  <option value="all">ሁሉንም መንገዶች (All Methods)</option>
                  <option value="Cash">Cash (ጥሬ ገንዘብ)</option>
                  <option value="CBE">CBE (ንግድ ባንክ)</option>
                  <option value="Telebirr">Telebirr (ቴሌብር)</option>
                  <option value="Awash">Awash Bank</option>
                  <option value="CBE Birr">CBE Birr</option>
                </select>

                <select 
                  value={reportCategoryFilter}
                  onChange={(e) => setReportCategoryFilter(e.target.value)}
                  style={styles.selectField}
                >
                  <option value="all">ሁሉንም አይነቶች (All Categories)</option>
                  <option value="Tuition">Tuition (የትምህርት ክፍያ)</option>
                  <option value="Registration">Registration (ምዝገባ)</option>
                  <option value="Transport">Transport (ትራንስፖርት)</option>
                  <option value="Uniform">Uniform/Material</option>
                  <option value="Cafeteria">Cafeteria</option>
                </select>
              </div>

              {/* Daily Ledger Table */}
              <div style={{ backgroundColor: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                      <th style={styles.th}>ደረሰኝ ቁጥር</th>
                      <th style={styles.th}>የተማሪ ስም</th>
                      <th style={styles.th}>ክፍል / ሴክሽን</th>
                      <th style={styles.th}>የክፍያ አይነት</th>
                      <th style={styles.th}>የተከፈለበት ወር</th>
                      <th style={styles.th}>የብር መጠን</th>
                      <th style={styles.th}>መንገድ</th>
                      <th style={styles.th}>ሁኔታ</th>
                      <th style={{ ...styles.th, textAlign: 'center' }}>እርምጃዎች</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDailyReport.length === 0 ? (
                      <tr><td colSpan="9" style={{ textAlign: 'center', padding: '30px', color: '#94a3b8' }}>ምንም ክፍያ አልተገኘም!</td></tr>
                    ) : (
                      filteredDailyReport.map(p => {
                        const isVoided = p.status === 'voided';
                        return (
                          <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: isVoided ? '#fef2f2' : 'transparent' }}>
                            <td style={{ ...styles.td, fontFamily: 'monospace', fontWeight: 'bold' }}>{p.receiptNumber || p.paymentId}</td>
                            <td style={{ ...styles.td, fontWeight: '700' }}>{p.studentName}</td>
                            <td style={styles.td}>Grade {p.studentGrade || '-'} {p.studentSection || ''}</td>
                            <td style={styles.td}><span style={{ backgroundColor: '#e2e8f0', padding: '2px 6px', borderRadius: '4px', fontSize: '11px' }}>{p.category || 'Tuition'}</span></td>
                            <td style={styles.td}>{p.targetMonth || p.month || '-'}</td>
                            <td style={{ ...styles.td, fontWeight: '800', color: isVoided ? '#94a3b8' : '#059669', textDecoration: isVoided ? 'line-through' : 'none' }}>
                              Br {parseFloat(p.amount || 0).toFixed(2)}
                            </td>
                            <td style={styles.td}>{p.method}</td>
                            <td style={styles.td}>
                              <span style={{ backgroundColor: isVoided ? '#fee2e2' : '#ecfdf5', color: isVoided ? '#b91c1c' : '#047857', padding: '2px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: 'bold' }}>
                                {isVoided ? 'የተሰረዘ' : 'ትክክለኛ'}
                              </span>
                            </td>
                            <td style={{ ...styles.td, textAlign: 'center' }}>
                              <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                                <button 
                                  onClick={() => setReceiptData({ ...p, currentDebt: 0, advance: 0, lateFee: 0 })}
                                  style={{ padding: '4px 8px', backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', color: '#0284c7', borderRadius: '6px', cursor: 'pointer', fontSize: '11.5px', fontWeight: '700' }}
                                >
                                  🖨️ ደረሰኝ
                                </button>
                                {!isVoided && (
                                  <button 
                                    onClick={() => handleVoidPayment(p)}
                                    disabled={isSubmitting}
                                    style={{ padding: '4px 8px', backgroundColor: 'transparent', border: '1px solid #ef4444', color: '#ef4444', borderRadius: '6px', cursor: 'pointer', fontSize: '11.5px', fontWeight: 'bold' }}
                                  >
                                    ሰርዝ
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

        {/* ══════════════════════════════════════════════════════════════ */}
        {/* 4. DEBT LIST TAB */}
        {/* ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'debtList' && (
          <div>
            {/* Filter & Export Bar */}
            <div style={{ backgroundColor: '#ffffff', padding: '16px', borderRadius: '14px', border: '1px solid #e2e8f0', marginBottom: '20px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ flex: 1, minWidth: '220px', position: 'relative' }}>
                <Search size={15} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                <input 
                  type="text" 
                  placeholder="በተማሪ ስም፣ መታወቂያ ወይም ስልክ ይፈልጉ..." 
                  value={debtSearch}
                  onChange={(e) => {
                    setDebtSearch(e.target.value);
                    setDebtCurrentPage(1);
                  }}
                  style={{ ...styles.inputField, paddingLeft: '32px' }}
                />
              </div>

              <select 
                value={debtGradeFilter}
                onChange={(e) => {
                  setDebtGradeFilter(e.target.value);
                  setDebtCurrentPage(1);
                }}
                style={styles.selectField}
              >
                <option value="all">ክፍሎች ሁሉ (All Grades)</option>
                {availableGrades.map(g => (
                  <option key={g} value={g}>Grade {g}</option>
                ))}
              </select>

              <select 
                value={debtSectionFilter}
                onChange={(e) => {
                  setDebtSectionFilter(e.target.value);
                  setDebtCurrentPage(1);
                }}
                style={styles.selectField}
              >
                <option value="all">ሴክሽኖች ሁሉ (All Sections)</option>
                {availableSections.map(s => (
                  <option key={s} value={s}>Section {s}</option>
                ))}
              </select>

              <select 
                value={debtItemsPerPage}
                onChange={(e) => {
                  setDebtItemsPerPage(Number(e.target.value));
                  setDebtCurrentPage(1);
                }}
                style={styles.selectField}
              >
                <option value={15}>15 በገጽ</option>
                <option value={30}>30 በገጽ</option>
                <option value={50}>50 በገጽ</option>
                <option value={-1}>ሁሉንም አሳይ</option>
              </select>

              <button 
                onClick={handleExportDebtorsToExcel}
                style={{ padding: '9px 14px', backgroundColor: '#ffffff', color: '#047857', border: '1px solid #10b981', borderRadius: '8px', fontWeight: '800', fontSize: '12.5px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <FileSpreadsheet size={15} />
                <span>ወደ Excel ላክ</span>
              </button>
            </div>

            {/* Debtors Table */}
            <div style={{ backgroundColor: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                    <th style={styles.th}>የተማሪ ስም</th>
                    <th style={styles.th}>መታወቂያ (ID)</th>
                    <th style={styles.th}>ክፍል / ሴክሽን</th>
                    <th style={styles.th}>ወርሃዊ ክፍያ</th>
                    <th style={styles.th}>ቀሪ ዕዳ (Debt)</th>
                    <th style={styles.th}>ወላጅ / ስልክ</th>
                    <th style={{ ...styles.th, textAlign: 'center' }}>እርምጃዎች</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedDebtors.length === 0 ? (
                    <tr><td colSpan="7" style={{ textAlign: 'center', padding: '30px', color: '#94a3b8' }}>ምንም ባለዕዳ ተማሪ አልተገኘም! 🎉</td></tr>
                  ) : (
                    paginatedDebtors.map(s => (
                      <tr key={s.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ ...styles.td, fontWeight: '700' }}>{s.fullName}</td>
                        <td style={{ ...styles.td, fontFamily: 'monospace' }}>{s.id}</td>
                        <td style={styles.td}>Grade {s.currentGrade || '-'} {s.currentSection || ''}</td>
                        <td style={styles.td}>Br {s.fees?.monthlyFee || 0}</td>
                        <td style={{ ...styles.td, fontWeight: '800', color: '#ef4444' }}>Br {s.fees?.totalDebt || 0}</td>
                        <td style={styles.td}>
                          <span style={{ color: '#0f172a', fontWeight: '600' }}>{s.parentName || '-'}</span>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>{s.parentPhone || '-'}</div>
                        </td>
                        <td style={{ ...styles.td, textAlign: 'center' }}>
                          <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                            <button 
                              onClick={() => {
                                setSelectedStudent(s);
                                setSearchQuery(s.fullName);
                                setActiveTab('recordPayment');
                              }}
                              style={{ padding: '4px 10px', backgroundColor: '#10b981', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '11.5px', fontWeight: '800' }}
                            >
                              💵 ክፈል (Pay)
                            </button>
                            <button 
                              onClick={() => handleOpenLedger(s)}
                              style={{ padding: '4px 8px', backgroundColor: '#f1f5f9', border: '1px solid #cbd5e1', color: '#475569', borderRadius: '6px', cursor: 'pointer', fontSize: '11.5px', fontWeight: 'bold' }}
                            >
                              📋 ማህደር
                            </button>
                            <button 
                              onClick={() => handleSendSingleDebtReminder(s)}
                              style={{ padding: '4px 8px', backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', color: '#0284c7', borderRadius: '6px', cursor: 'pointer', fontSize: '11.5px', fontWeight: 'bold' }}
                            >
                              🔔 ማሳሰቢያ
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              {/* Pagination Footer */}
              {debtItemsPerPage !== -1 && totalDebtPages > 1 && (
                <div style={{ padding: '14px 20px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc' }}>
                  <span style={{ fontSize: '12.5px', color: '#64748b' }}>
                    ገጽ <strong>{debtCurrentPage}</strong> ከ <strong>{totalDebtPages}</strong> (ጠቅላላ {filteredDebtors.length} ተማሪዎች)
                  </span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button 
                      onClick={() => setDebtCurrentPage(prev => Math.max(1, prev - 1))}
                      disabled={debtCurrentPage === 1}
                      style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', cursor: debtCurrentPage === 1 ? 'not-allowed' : 'pointer' }}
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <button 
                      onClick={() => setDebtCurrentPage(prev => Math.min(totalDebtPages, prev + 1))}
                      disabled={debtCurrentPage === totalDebtPages}
                      style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', cursor: debtCurrentPage === totalDebtPages ? 'not-allowed' : 'pointer' }}
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════ */}
        {/* 5. ONLINE APPROVALS TAB */}
        {/* ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'onlineApprovals' && (
          <div>
            {pendingPayments.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
                <div style={{ width: '60px', height: '60px', borderRadius: '50%', backgroundColor: '#ecfdf5', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px' }}>
                  <CheckCircle size={32} color="#10b981" />
                </div>
                <h3 style={{ margin: '0 0 6px', fontSize: '18px', color: '#0f172a' }}>ሁሉም የባንክ ክፍያዎች ፀድቀዋል! 🎉</h3>
                <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>እስካሁን ምንም አዲስ ማረጋገጫ የሚጠብቅ የባንክ ደረሰኝ የለም።</p>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '18px' }}>
                {pendingPayments.map(payment => (
                  <div key={payment.id} style={{ backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '14px', padding: '20px', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
                      <span style={{ backgroundColor: '#fef9c3', color: '#854d0e', padding: '3px 8px', borderRadius: '6px', fontSize: '11.5px', fontWeight: '800' }}>
                        ⏳ ማረጋገጫ በመጠባበቅ ላይ
                      </span>
                      <span style={{ fontSize: '12px', color: '#64748b' }}>{payment.date || 'N/A'}</span>
                    </div>

                    <h3 style={{ margin: '0 0 4px', fontSize: '16px', color: '#0f172a', fontWeight: '800' }}>{payment.studentName}</h3>
                    <p style={{ margin: '0 0 14px', color: '#64748b', fontSize: '12.5px' }}>መታወቂያ: {payment.studentId}</p>

                    <div style={{ backgroundColor: '#f8fafc', padding: '12px', borderRadius: '8px', marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: '#64748b' }}>የተላከው መጠን:</span>
                        <strong style={{ color: '#10b981', fontSize: '15px' }}>Br {parseFloat(payment.amount || 0).toFixed(2)}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: '#64748b' }}>የክፍያ አይነት:</span>
                        <strong>{payment.category || 'Tuition'}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: '#64748b' }}>ባንክ/ዘዴ:</span>
                        <strong>{payment.method}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: '#64748b' }}>ትራንዛክሽን (Ref):</span>
                        <strong style={{ fontFamily: 'monospace' }}>{payment.receiptNumber || 'አልተፃፈም'}</strong>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button 
                        onClick={() => {
                          setSelectedPending(payment);
                          setShowApprovalModal(true);
                          setRejectReason('');
                        }}
                        style={{ flex: 1, padding: '10px', backgroundColor: '#0284c7', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '800', fontSize: '12.5px', cursor: 'pointer' }}
                      >
                        🔍 ደረሰኙን እይ
                      </button>
                      <button 
                        onClick={() => handleApprovePending(payment)}
                        disabled={isSubmitting}
                        style={{ flex: 1, padding: '10px', backgroundColor: '#10b981', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '800', fontSize: '12.5px', cursor: 'pointer' }}
                      >
                        ⚡ አፅድቅ
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </div>

      {/* ══════════════════════════════════════════════════════════════ */}
      {/* MODAL 1: OFFICIAL RECEIPT (PRINT / REPRINT) */}
      {/* ══════════════════════════════════════════════════════════════ */}
      {receiptData && (
        <div style={styles.modalBackdrop}>
          <style>
            {`
              @media print {
                body * { visibility: hidden; }
                #printable-receipt, #printable-receipt * { visibility: visible; }
                #printable-receipt { position: absolute; left: 0; top: 0; width: 100%; border: none; box-shadow: none; }
                #no-print-btn { display: none !important; }
              }
            `}
          </style>

          <div id="printable-receipt" style={{ backgroundColor: 'white', width: '100%', maxWidth: '420px', padding: '30px', borderRadius: '12px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)', position: 'relative' }}>
            {/* Header Branding */}
            <div style={{ textAlign: 'center', borderBottom: '2px dashed #cbd5e1', paddingBottom: '16px', marginBottom: '16px' }}>
              <h2 style={{ margin: '0 0 4px', color: '#0f172a', fontSize: '20px', fontWeight: '900' }}>{schoolInfo.name || 'Arada Academy'}</h2>
              <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>ኦፊሴላዊ የክፍያ ደረሰኝ (Official Payment Receipt)</p>
            </div>

            {/* Receipt Body */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px', color: '#1e293b', marginBottom: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>ቀን (Date):</span>
                <strong>{receiptData.ethDate || formatEthDate(receiptData.createdAt || Date.now(), true)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>የተከፈለበት ወር:</span>
                <strong style={{ color: '#0284c7' }}>{receiptData.month || receiptData.targetMonth || 'የዚህ ወር'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>ደረሰኝ ቁ. (Ref):</span>
                <strong style={{ fontFamily: 'monospace' }}>{(receiptData.receiptNumber || receiptData.paymentId || '').toUpperCase()}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>ካሸር (Cashier):</span>
                <strong>{receiptData.recordedBy || cashierName}</strong>
              </div>

              <div style={{ borderTop: '1px solid #e2e8f0', margin: '6px 0' }} />

              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>የተማሪው ስም:</span>
                <strong>{receiptData.studentName}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>መታወቂያ (ID):</span>
                <strong>{receiptData.studentId}</strong>
              </div>
              {(receiptData.studentGrade || selectedStudent?.currentGrade) && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>ክፍል / ሴክሽን:</span>
                  <strong>Grade {receiptData.studentGrade || selectedStudent?.currentGrade} {receiptData.studentSection || selectedStudent?.currentSection || ''}</strong>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>የክፍያ አይነት:</span>
                <strong>{receiptData.category}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>የክፍያ መንገድ:</span>
                <strong>{receiptData.method}</strong>
              </div>

              <div style={{ borderTop: '1px dashed #cbd5e1', margin: '8px 0' }} />

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '15px' }}>
                <strong>የተከፈለው መጠን:</strong>
                <strong style={{ color: '#10b981' }}>Br {parseFloat(receiptData.amount || 0).toFixed(2)}</strong>
              </div>
              {receiptData.lateFee > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: '#ef4444' }}>
                  <span>- የቅጣት ክፍያ ተካቷል:</span>
                  <span>Br {receiptData.lateFee}</span>
                </div>
              )}
              {receiptData.advance > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: '#3b82f6' }}>
                  <span>- ወደ ቀጣይ ወር የዞረ:</span>
                  <span>Br {receiptData.advance}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px' }}>
                <span style={{ color: '#64748b' }}>ቀሪ ዕዳ:</span>
                <strong style={{ color: (receiptData.currentDebt || 0) > 0 ? '#ef4444' : '#10b981' }}>
                  Br {parseFloat(receiptData.currentDebt || 0).toFixed(2)}
                </strong>
              </div>
            </div>

            {/* QR Code Verification */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '14px', padding: '10px', backgroundColor: '#f8fafc', borderRadius: '8px' }}>
              <QRCodeSVG value={`https://arada.edu.et/verify?tx=${receiptData.paymentId || receiptData.receiptNumber}`} size={75} />
              <p style={{ margin: '6px 0 0', fontSize: '9.5px', color: '#64748b', textAlign: 'center' }}>ትክክለኛነቱን ለማረጋገጥ ይህንን ኮድ ስካን ያድርጉ</p>
            </div>

            {/* Statutory Legal Disclaimer */}
            <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '6px', padding: '8px', marginBottom: '14px', textAlign: 'center' }}>
              <p style={{ margin: 0, fontSize: '9.5px', color: '#92400e', lineHeight: 1.3, fontWeight: 'bold' }}>
                ማሳሰቢያ፦ ይህ ዲጂታል መረጃ ለክትትል ማሳወቂያ ብቻ የሚያገለግል ነው። ህጋዊ ደረሰኝ ከትምህርት ቤቱ ገንዘብ ያዥ የተሰጠው ማህተም እና ፊርማ ያለበት ኦሪጅናል ደረሰኝ ብቻ ነው።
              </p>
            </div>

            {/* Signatures */}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '16px' }}>
              <div style={{ textAlign: 'center', flex: 1 }}>
                <div style={{ borderBottom: '1px solid #1e293b', width: '75%', margin: '0 auto 4px' }} />
                <span style={{ fontSize: '10.5px', color: '#475569' }}>የካሸር ፊርማ</span>
              </div>
              <div style={{ textAlign: 'center', flex: 1 }}>
                <div style={{ borderBottom: '1px solid #1e293b', width: '75%', margin: '0 auto 4px' }} />
                <span style={{ fontSize: '10.5px', color: '#475569' }}>የት/ቤቱ ማህተም</span>
              </div>
            </div>

            {/* Actions (Non-printable) */}
            <div id="no-print-btn" style={{ display: 'flex', gap: '10px', marginTop: '24px' }}>
              <button onClick={() => window.print()} style={{ flex: 1, padding: '10px', backgroundColor: '#0284c7', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '800', cursor: 'pointer' }}>
                🖨️ አትም (Print)
              </button>
              <button onClick={() => setReceiptData(null)} style={{ flex: 1, padding: '10px', backgroundColor: '#f1f5f9', color: '#475569', border: 'none', borderRadius: '8px', fontWeight: '800', cursor: 'pointer' }}>
                ✖ ዝጋ (Close)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════ */}
      {/* MODAL 2: DAY-END RECONCILIATION SHEET (Z-REPORT) */}
      {/* ══════════════════════════════════════════════════════════════ */}
      {showDayEndModal && (() => {
        const cashPayments = validTodayPayments.filter(p => p.method === 'Cash');
        const cbePayments = validTodayPayments.filter(p => p.method === 'CBE');
        const telebirrPayments = validTodayPayments.filter(p => p.method === 'Telebirr');
        const awashPayments = validTodayPayments.filter(p => p.method === 'Awash');
        const cbeBirrPayments = validTodayPayments.filter(p => p.method === 'CBE Birr');
        const otherPayments = validTodayPayments.filter(p => !['Cash', 'CBE', 'Telebirr', 'Awash', 'CBE Birr'].includes(p.method));

        const cashTotal = cashPayments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
        const cbeTotal = cbePayments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
        const telebirrTotal = telebirrPayments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
        const awashTotal = awashPayments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
        const cbeBirrTotal = cbeBirrPayments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
        const otherTotal = otherPayments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
        const digitalTotal = cbeTotal + telebirrTotal + awashTotal + cbeBirrTotal + otherTotal;

        const countedCash = parseFloat(cashDrawerCount) || 0;
        const cashDiscrepancy = countedCash - cashTotal;

        return (
          <div style={styles.modalBackdrop}>
            <style>
              {`
                @media print {
                  body * { visibility: hidden; }
                  #printable-dayend, #printable-dayend * { visibility: visible; }
                  #printable-dayend { position: absolute; left: 0; top: 0; width: 100%; border: none; box-shadow: none; }
                  #no-print-dayend-btn { display: none !important; }
                }
              `}
            </style>

            <div id="printable-dayend" style={{ backgroundColor: 'white', width: '100%', maxWidth: '720px', maxHeight: '90vh', overflowY: 'auto', padding: '36px', borderRadius: '16px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
              {/* Header */}
              <div style={{ textAlign: 'center', borderBottom: '2px solid #0f172a', paddingBottom: '16px', marginBottom: '20px' }}>
                <h2 style={{ margin: '0 0 4px', color: '#0f172a', fontSize: '22px', fontWeight: '900' }}>{schoolInfo.name || 'Arada Academy'}</h2>
                <h4 style={{ margin: '0 0 4px', color: '#475569', fontSize: '15px' }}>ኦፊሴላዊ የዕለቱ ሂሳብ ማወራረጃ ሉህ (Daily Closing Balance Sheet)</h4>
                <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>
                  ቀን፦ {getEthiopianDate().formatted} ዓ.ም • ሰዓት፦ {new Date().toLocaleTimeString()}
                </p>
              </div>

              {/* Meta Info */}
              <div style={{ display: 'flex', justifyContent: 'space-between', backgroundColor: '#f8fafc', padding: '12px 18px', borderRadius: '8px', marginBottom: '20px', border: '1px solid #e2e8f0', fontSize: '12.5px' }}>
                <div><strong>ገንዘብ ያዥ (Cashier)፦</strong> <span>{cashierName}</span></div>
                <div><strong>የትምህርት ቤት ID፦</strong> <span>{schoolId}</span></div>
                <div><strong>ጠቅላላ ክፍያዎች፦</strong> <span>{validTodayPayments.length}</span></div>
              </div>

              {/* 3 Summary Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '22px' }}>
                <div style={{ backgroundColor: '#f0fdf4', padding: '14px', borderRadius: '8px', border: '1px solid #bbf7d0', textAlign: 'center' }}>
                  <span style={{ fontSize: '11.5px', color: '#166534', fontWeight: 'bold' }}>ጥሬ ገንዘብ (Cash Total)</span>
                  <h3 style={{ margin: '4px 0 0', color: '#15803d', fontSize: '18px' }}>Br {cashTotal.toFixed(2)}</h3>
                </div>
                <div style={{ backgroundColor: '#eff6ff', padding: '14px', borderRadius: '8px', border: '1px solid #bfdbfe', textAlign: 'center' }}>
                  <span style={{ fontSize: '11.5px', color: '#1e40af', fontWeight: 'bold' }}>ባንክ/ዲጂታል (Digital Total)</span>
                  <h3 style={{ margin: '4px 0 0', color: '#1d4ed8', fontSize: '18px' }}>Br {digitalTotal.toFixed(2)}</h3>
                </div>
                <div style={{ backgroundColor: '#0f172a', padding: '14px', borderRadius: '8px', textAlign: 'center', color: 'white' }}>
                  <span style={{ fontSize: '11.5px', color: '#94a3b8', fontWeight: 'bold' }}>ጠቅላላ ገቢ (Grand Total)</span>
                  <h3 style={{ margin: '4px 0 0', color: '#38bdf8', fontSize: '18px' }}>Br {totalCollectedToday.toFixed(2)}</h3>
                </div>
              </div>

              {/* Channels Breakdown Table */}
              <h4 style={{ margin: '0 0 8px', color: '#0f172a', fontSize: '13.5px', borderBottom: '1px solid #cbd5e1', paddingBottom: '4px' }}>
                1. በክፍያ መንገድ ዝርዝር (Payment Methods Breakdown)
              </h4>
              <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '20px', fontSize: '12px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f1f5f9' }}>
                    <th style={{ padding: '8px', textAlign: 'left' }}>የክፍያ መንገድ</th>
                    <th style={{ padding: '8px', textAlign: 'center' }}>ብዛት</th>
                    <th style={{ padding: '8px', textAlign: 'right' }}>የብር መጠን</th>
                    <th style={{ padding: '8px', textAlign: 'right' }}>ድርሻ (%)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '6px 8px' }}>💵 Cash (ጥሬ ገንዘብ)</td>
                    <td style={{ padding: '6px 8px', textAlign: 'center' }}>{cashPayments.length}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right' }}>Br {cashTotal.toFixed(2)}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right' }}>{totalCollectedToday > 0 ? Math.round((cashTotal / totalCollectedToday) * 100) : 0}%</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '6px 8px' }}>🏦 CBE (የኢትዮጵያ ንግድ ባንክ)</td>
                    <td style={{ padding: '6px 8px', textAlign: 'center' }}>{cbePayments.length}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right' }}>Br {cbeTotal.toFixed(2)}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right' }}>{totalCollectedToday > 0 ? Math.round((cbeTotal / totalCollectedToday) * 100) : 0}%</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '6px 8px' }}>📱 Telebirr (ቴሌብር)</td>
                    <td style={{ padding: '6px 8px', textAlign: 'center' }}>{telebirrPayments.length}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right' }}>Br {telebirrTotal.toFixed(2)}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right' }}>{totalCollectedToday > 0 ? Math.round((telebirrTotal / totalCollectedToday) * 100) : 0}%</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '6px 8px' }}>🏛️ Awash Bank</td>
                    <td style={{ padding: '6px 8px', textAlign: 'center' }}>{awashPayments.length}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right' }}>Br {awashTotal.toFixed(2)}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right' }}>{totalCollectedToday > 0 ? Math.round((awashTotal / totalCollectedToday) * 100) : 0}%</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '6px 8px' }}>💳 CBE Birr</td>
                    <td style={{ padding: '6px 8px', textAlign: 'center' }}>{cbeBirrPayments.length}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right' }}>Br {cbeBirrTotal.toFixed(2)}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right' }}>{totalCollectedToday > 0 ? Math.round((cbeBirrTotal / totalCollectedToday) * 100) : 0}%</td>
                  </tr>
                  {otherTotal > 0 && (
                    <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '6px 8px' }}>🌐 ሌሎች ዝውውሮች</td>
                      <td style={{ padding: '6px 8px', textAlign: 'center' }}>{otherPayments.length}</td>
                      <td style={{ padding: '6px 8px', textAlign: 'right' }}>Br {otherTotal.toFixed(2)}</td>
                      <td style={{ padding: '6px 8px', textAlign: 'right' }}>{totalCollectedToday > 0 ? Math.round((otherTotal / totalCollectedToday) * 100) : 0}%</td>
                    </tr>
                  )}
                  <tr style={{ backgroundColor: '#f8fafc', fontWeight: 'bold', borderTop: '2px solid #cbd5e1' }}>
                    <td style={{ padding: '8px' }}>ድምር (Total)</td>
                    <td style={{ padding: '8px', textAlign: 'center' }}>{validTodayPayments.length}</td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>Br {totalCollectedToday.toFixed(2)}</td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>100%</td>
                  </tr>
                </tbody>
              </table>

              {/* Physical Cash Drawer Reconciliation Box */}
              <div style={{ backgroundColor: '#f8fafc', border: '2px solid #cbd5e1', borderRadius: '10px', padding: '16px', marginBottom: '22px' }}>
                <h4 style={{ margin: '0 0 10px', color: '#0f172a', fontSize: '13px' }}>💵 የጥሬ ገንዘብ ሳጥን ማወራረጃ (Physical Drawer Count)</h4>
                
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '14px', marginBottom: '12px' }}>
                  <div>
                    <span style={{ fontSize: '11px', color: '#64748b' }}>የሲስተም ጥሬ ገንዘብ (Expected):</span>
                    <h4 style={{ margin: '2px 0 0', color: '#0f172a' }}>Br {cashTotal.toFixed(2)}</h4>
                  </div>
                  <div>
                    <span style={{ fontSize: '11px', color: '#64748b' }}>በእጅ የተቆጠረ (Counted Cash):</span>
                    <input 
                      type="number" 
                      step="any"
                      placeholder="0.00" 
                      value={cashDrawerCount}
                      onChange={(e) => setCashDrawerCount(e.target.value)}
                      style={{ width: '100%', padding: '6px 10px', borderRadius: '6px', border: '1px solid #94a3b8', fontSize: '13px', marginTop: '2px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <span style={{ fontSize: '11px', color: '#64748b' }}>ልዩነት (Discrepancy):</span>
                    <h4 style={{ margin: '2px 0 0', color: cashDrawerCount === '' ? '#64748b' : Math.abs(cashDiscrepancy) < 0.01 ? '#10b981' : cashDiscrepancy > 0 ? '#10b981' : '#ef4444' }}>
                      {cashDrawerCount === '' ? '-' : `${cashDiscrepancy >= 0 ? '+' : ''}${cashDiscrepancy.toFixed(2)} ETB`}
                    </h4>
                    {cashDrawerCount !== '' && (
                      <span style={{ fontSize: '10px', fontWeight: 'bold', color: Math.abs(cashDiscrepancy) < 0.01 ? '#10b981' : '#ef4444' }}>
                        {Math.abs(cashDiscrepancy) < 0.01 ? '✓ ትክክለኛ (Balanced)' : cashDiscrepancy > 0 ? '▲ ትርፍ (Surplus)' : '▼ ጉድለት (Shortage)'}
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <span style={{ fontSize: '11px', color: '#64748b' }}>የገንዘብ ያዥ ማስታወሻ (Drawer Notes)፦</span>
                  <textarea 
                    rows={2} 
                    placeholder="ማንኛውም ያልተለመደ የጥሬ ገንዘብ ሁኔታ ካለ እዚህ ይፃፉ..." 
                    value={drawerNotes}
                    onChange={(e) => setDrawerNotes(e.target.value)}
                    style={{ width: '100%', padding: '6px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px', marginTop: '4px', resize: 'vertical', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              {/* Signatures */}
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '24px', paddingTop: '16px', borderTop: '1px solid #cbd5e1' }}>
                <div style={{ textAlign: 'center', width: '200px' }}>
                  <div style={{ borderBottom: '1px solid #0f172a', height: '30px', marginBottom: '6px' }} />
                  <strong style={{ fontSize: '12px', color: '#0f172a' }}>የገንዘብ ያዥ ፊርማ</strong>
                  <p style={{ margin: '2px 0 0', fontSize: '11px', color: '#64748b' }}>{cashierName}</p>
                </div>
                <div style={{ textAlign: 'center', width: '200px' }}>
                  <div style={{ borderBottom: '1px solid #0f172a', height: '30px', marginBottom: '6px' }} />
                  <strong style={{ fontSize: '12px', color: '#0f172a' }}>የዳይሬክተር / ኦዲተር ማረጋገጫ</strong>
                  <p style={{ margin: '2px 0 0', fontSize: '11px', color: '#64748b' }}>ፊርማ እና ቀን</p>
                </div>
              </div>

              {/* Actions Footer */}
              <div id="no-print-dayend-btn" style={{ display: 'flex', gap: '12px', marginTop: '26px' }}>
                <button 
                  onClick={() => window.print()}
                  style={{ flex: 1, padding: '11px', backgroundColor: '#0284c7', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '800', cursor: 'pointer' }}
                >
                  🖨️ አትም (Print Balance Sheet)
                </button>
                <button 
                  onClick={() => handleSaveDailyReconciliation(cashTotal, countedCash, cashDiscrepancy, digitalTotal)}
                  disabled={isSavingReconciliation}
                  style={{ flex: 1, padding: '11px', backgroundColor: '#10b981', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '800', cursor: 'pointer' }}
                >
                  {isSavingReconciliation ? 'በማስቀመጥ ላይ...' : '💾 ማወራረጃውን መዝግብ (Save)'}
                </button>
                <button 
                  onClick={() => setShowDayEndModal(false)}
                  style={{ flex: 0.7, padding: '11px', backgroundColor: '#f1f5f9', color: '#475569', border: 'none', borderRadius: '8px', fontWeight: '800', cursor: 'pointer' }}
                >
                  ✖ ዝጋ
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ══════════════════════════════════════════════════════════════ */}
      {/* MODAL 3: ONLINE PAYMENT APPROVAL MODAL */}
      {/* ══════════════════════════════════════════════════════════════ */}
      {showApprovalModal && selectedPending && (
        <div style={styles.modalBackdrop}>
          <div style={{ backgroundColor: 'white', borderRadius: '14px', width: '90%', maxWidth: isZoomed ? '95%' : '820px', display: 'flex', overflow: 'hidden', height: isZoomed ? '92vh' : '82vh', transition: 'all 0.3s ease' }}>
            {/* Left: Receipt Slip Image */}
            <div style={{ flex: isZoomed ? 2 : 1.1, backgroundColor: '#0f172a', padding: '14px', display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'relative' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center', marginBottom: '8px' }}>
                <h4 style={{ margin: 0, color: 'white', fontSize: '13px' }}>የባንክ ደረሰኝ (Screenshot)</h4>
                <button 
                  onClick={() => setIsZoomed(!isZoomed)}
                  style={{ backgroundColor: '#1e293b', border: '1px solid #334155', color: 'white', padding: '4px 8px', borderRadius: '6px', fontSize: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  {isZoomed ? <ZoomOut size={13} /> : <ZoomIn size={13} />}
                  <span>{isZoomed ? 'አሳንስ' : 'አጉላ'}</span>
                </button>
              </div>

              {selectedPending.receiptImageUrl ? (
                <div style={{ width: '100%', height: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                  {(() => {
                    const actualUrl = typeof selectedPending.receiptImageUrl === 'object'
                      ? (selectedPending.receiptImageUrl.url || selectedPending.receiptImageUrl.secure_url)
                      : selectedPending.receiptImageUrl;

                    return (typeof actualUrl === 'string' && actualUrl.startsWith('http')) ? (
                      <div 
                        onClick={() => setIsZoomed(!isZoomed)}
                        style={{ width: '100%', height: '90%', cursor: isZoomed ? 'zoom-out' : 'zoom-in', display: 'flex', justifyContent: 'center', alignItems: 'center' }}
                      >
                        <img 
                          src={actualUrl} 
                          alt="Bank Receipt" 
                          style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: '8px' }} 
                        />
                      </div>
                    ) : (
                      <div style={{ color: '#fca5a5', textAlign: 'center', padding: '20px' }}>
                        <AlertTriangle size={36} color="#ef4444" style={{ margin: '0 auto 10px' }} />
                        <p style={{ fontWeight: 'bold', margin: '0 0 4px' }}>ደረሰኙ ሊታይ አልቻለም!</p>
                        <p style={{ fontSize: '11px', color: '#cbd5e1' }}>ትክክለኛ የፎቶ ሊንክ አልተገኘም።</p>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', color: '#94a3b8' }}>ምንም ደረሰኝ ፎቶ አልተያያዘም!</div>
              )}
            </div>

            {/* Right: Confirmation Controls */}
            {!isZoomed && (
              <div style={{ flex: 1, padding: '24px', display: 'flex', flexDirection: 'column', backgroundColor: '#f8fafc', overflowY: 'auto' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h3 style={{ margin: 0, color: '#0f172a', fontSize: '17px', fontWeight: '800' }}>ክፍያ ማረጋገጫ</h3>
                  <button onClick={() => setShowApprovalModal(false)} style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#ef4444' }}>✕</button>
                </div>

                <div style={{ marginBottom: '16px', backgroundColor: 'white', padding: '14px', borderRadius: '10px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px' }}>
                  <div><strong>ተማሪ:</strong> {selectedPending.studentName} ({selectedPending.studentId})</div>
                  <div><strong>የተላከው መጠን:</strong> <strong style={{ color: '#10b981', fontSize: '16px' }}>Br {selectedPending.amount}</strong></div>
                  <div><strong>የክፍያ አይነት:</strong> {selectedPending.category || 'Tuition'}</div>
                  <div><strong>ትራንዛክሽን (Ref):</strong> <span style={{ fontFamily: 'monospace', backgroundColor: '#f1f5f9', padding: '2px 6px', borderRadius: '4px' }}>{selectedPending.receiptNumber || 'አልተፃፈም'}</span></div>
                </div>

                <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde047', padding: '12px', borderRadius: '8px', marginBottom: '16px' }}>
                  <p style={{ margin: 0, fontSize: '12px', color: '#854d0e', lineHeight: 1.4 }}>
                    ⚠️ <strong>ማሳሰቢያ:</strong> የባንክ ደረሰኙን ፎቶ በትክክል ካረጋገጡ በኋላ <strong>"አፅድቅ"</strong> የሚለውን ይጫኑ።
                  </p>
                </div>

                <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <button 
                    onClick={() => handleApprovePending(selectedPending)}
                    disabled={isSubmitting}
                    style={{ padding: '12px', backgroundColor: '#10b981', color: 'white', border: 'none', borderRadius: '8px', fontSize: '14px', fontWeight: '800', cursor: 'pointer' }}
                  >
                    ⚡ ፈጣን አፅድቅ (Quick Approve)
                  </button>

                  <button 
                    onClick={handleReviewPending}
                    disabled={isSubmitting}
                    style={{ padding: '12px', backgroundColor: '#0284c7', color: 'white', border: 'none', borderRadius: '8px', fontSize: '14px', fontWeight: '800', cursor: 'pointer' }}
                  >
                    ✍️ ፎርሙ ላይ ሙላ እና አፅድቅ (Review)
                  </button>

                  <div style={{ borderTop: '1px solid #e2e8f0', margin: '6px 0' }} />

                  <input 
                    type="text" 
                    placeholder="ክፍያው ውድቅ የተደረገበትን ምክንያት ይፃፉ..." 
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    style={{ ...styles.inputField, padding: '8px 10px', fontSize: '12px' }}
                  />
                  <button 
                    onClick={handleRejectPending}
                    disabled={isSubmitting}
                    style={{ padding: '10px', backgroundColor: 'transparent', color: '#ef4444', border: '1px solid #ef4444', borderRadius: '8px', fontWeight: 'bold', fontSize: '12.5px', cursor: 'pointer' }}
                  >
                    ❌ ውድቅ አድርግ (Reject)
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════ */}
      {/* MODAL 4: STUDENT LIFETIME LEDGER MODAL */}
      {/* ══════════════════════════════════════════════════════════════ */}
      {showLedgerModal && selectedStudent && (
        <div style={styles.modalBackdrop}>
          <div style={{ backgroundColor: 'white', borderRadius: '14px', width: '95%', maxWidth: '640px', maxHeight: '85vh', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
            <div style={{ padding: '18px 22px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc', borderTopLeftRadius: '14px', borderTopRightRadius: '14px' }}>
              <div>
                <h3 style={{ margin: '0 0 2px', color: '#0f172a', fontSize: '16px', fontWeight: '800' }}>የ {selectedStudent.fullName} የክፍያ ማህደር</h3>
                <span style={{ fontSize: '12px', color: '#64748b' }}>መታወቂያ: {selectedStudent.id} • ክፍል: Grade {selectedStudent.currentGrade || '-'}</span>
              </div>
              <button onClick={() => setShowLedgerModal(false)} style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#ef4444' }}>✕</button>
            </div>

            <div style={{ padding: '20px', overflowY: 'auto', flex: 1 }}>
              {loadingLedger ? (
                <div style={{ textAlign: 'center', padding: '30px', color: '#0284c7', fontWeight: 'bold' }}>⏳ ሙሉ ማህደሩን ከዳታቤዝ በመጫን ላይ...</div>
              ) : studentLedger.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '30px', color: '#94a3b8' }}>ምንም አይነት የክፍያ ታሪክ የለም።</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {studentLedger.map((record, index) => {
                    const isVoided = record.status === 'voided';
                    return (
                      <div key={record.id || index} style={{ padding: '12px 14px', borderRadius: '8px', border: isVoided ? '1px solid #fca5a5' : '1px solid #e2e8f0', backgroundColor: isVoided ? '#fef2f2' : '#ffffff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <strong style={{ color: isVoided ? '#94a3b8' : '#0f172a', fontSize: '14px', textDecoration: isVoided ? 'line-through' : 'none' }}>
                            Br {parseFloat(record.amount || 0).toFixed(2)}
                          </strong>
                          <span style={{ fontSize: '11px', color: 'white', backgroundColor: isVoided ? '#94a3b8' : '#64748b', padding: '1px 5px', borderRadius: '4px', marginLeft: '8px' }}>
                            {record.method}
                          </span>
                          {isVoided && <span style={{ fontSize: '10px', color: '#ef4444', marginLeft: '6px', fontWeight: 'bold' }}>🚫 ተሰርዟል</span>}
                          <p style={{ margin: '3px 0 0', fontSize: '11.5px', color: '#64748b' }}>
                            ደረሰኝ: {record.receiptNumber || record.paymentId || 'N/A'} {record.category ? `• ${record.category}` : ''} {record.targetMonth ? `(${record.targetMonth})` : ''}
                          </p>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: '12px', color: '#475569', fontWeight: '700' }}>{record.ethDate || record.date || 'N/A'}</span>
                          <div style={{ fontSize: '10.5px', color: '#94a3b8' }}>በ {record.recordedBy || 'N/A'}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div style={{ padding: '14px 20px', borderTop: '1px solid #e2e8f0', backgroundColor: '#f8fafc', borderBottomLeftRadius: '14px', borderBottomRightRadius: '14px', textAlign: 'right' }}>
              <button onClick={() => setShowLedgerModal(false)} style={{ padding: '8px 16px', backgroundColor: '#64748b', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '12.5px' }}>
                ዝጋ (Close)
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// ──────────────────────────────────────────────────────────────
// STYLES
// ──────────────────────────────────────────────────────────────
const styles = {
  loginContainer: { height: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc', fontFamily: 'system-ui, -apple-system, sans-serif' },
  loginBox: { backgroundColor: '#ffffff', padding: '36px', borderRadius: '18px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)', width: '100%', maxWidth: '400px', border: '1px solid #e2e8f0' },
  dashboardContainer: { display: 'flex', height: '100vh', fontFamily: 'system-ui, -apple-system, sans-serif', backgroundColor: '#f8fafc', overflow: 'hidden' },
  sidebar: { width: '250px', backgroundColor: '#0f172a', color: 'white', display: 'flex', flexDirection: 'column' },
  sidebarHeader: { padding: '22px 18px', borderBottom: '1px solid #1e293b' },
  menuBtn: { padding: '12px 18px', background: 'transparent', color: '#94a3b8', border: 'none', textAlign: 'left', fontSize: '13.5px', cursor: 'pointer', borderLeft: '3px solid transparent', display: 'flex', alignItems: 'center', gap: '8px', transition: 'all 0.15s ease' },
  menuBtnActive: { padding: '12px 18px', background: '#1e293b', color: '#38bdf8', border: 'none', textAlign: 'left', fontSize: '13.5px', cursor: 'pointer', borderLeft: '3px solid #38bdf8', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '8px' },
  logoutBtn: { width: '100%', padding: '10px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: '800', fontSize: '13px' },
  mainContent: { flex: 1, padding: '30px', overflowY: 'auto' },
  kpiCard: { backgroundColor: '#ffffff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' },
  inputField: { width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', outline: 'none', boxSizing: 'border-box' },
  selectField: { padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12.5px', outline: 'none', backgroundColor: '#ffffff', cursor: 'pointer' },
  primaryBtn: { width: '100%', padding: '12px', backgroundColor: '#0284c7', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '800', fontSize: '14px', cursor: 'pointer', transition: 'background 0.15s ease' },
  chipBtn: { backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', color: '#0369a1', borderRadius: '6px', padding: '5px 10px', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer' },
  errorAlert: { color: '#b91c1c', backgroundColor: '#fee2e2', padding: '10px', borderRadius: '8px', fontSize: '12.5px', textAlign: 'center', fontWeight: 'bold', border: '1px solid #fca5a5' },
  modalBackdrop: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(3px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 99999 },
  th: { padding: '11px 14px', textAlign: 'left', fontWeight: '800', color: '#475569', fontSize: '12px' },
  td: { padding: '11px 14px', fontSize: '12.5px', color: '#1e293b' }
};
