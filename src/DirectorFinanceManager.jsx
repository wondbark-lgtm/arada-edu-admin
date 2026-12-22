import React, { useState, useMemo } from 'react';
import { 
  doc, 
  collection, 
  getDoc, 
  getDocs, 
  updateDoc, 
  setDoc, 
  query, 
  where, 
  limit, 
  writeBatch, 
  serverTimestamp 
} from 'firebase/firestore';
import { db } from './firebase';
import { SecurityService } from './SecurityService';
import { NotificationSender } from './NotificationSender';
import { PUSH_GATEWAY_URL } from './config';
import { directorStyles as defaultStyles } from './directorStyles';
import { 
  getEthiopianDate, 
  ETHIOPIAN_ACADEMIC_MONTHS, 
  getCurrentEthMonthName, 
  getCurrentEthDay,
  formatEthDate 
} from './ethiopianDateUtils';
import * as XLSX from 'xlsx';
import { 
  DollarSign, CreditCard, Search, FileSpreadsheet, AlertTriangle, 
  CheckCircle, Clock, Shield, Plus, X, Copy, Check, Send, Sparkles, 
  ChevronLeft, ChevronRight, Eye, RefreshCw, Calendar, TrendingUp, 
  AlertCircle, ArrowUpRight, ArrowDownRight, UserCheck, Smartphone, 
  Printer, Download, Filter, Receipt, BookOpen
} from 'lucide-react';

export default function DirectorFinanceManager({
  schoolId,
  directorId,
  directorName = 'ዳይሬክተር',
  schoolName = 'Smart Academy',
  students = [],
  paymentsHistory = [],
  totalSchoolRevenue = 0,
  totalVoidedAmount = 0,
  validPayments = [],
  fetchAllData,
  schoolData,
  styles = defaultStyles
}) {
  const [financeView, setFinanceView] = useState('debts'); // 'debts', 'audit', 'settings'
  const [financeSearch, setFinanceSearch] = useState('');
  const [financeFilter, setFinanceFilter] = useState('all'); // 'all', 'debt', 'cleared', 'advance'
  const [selectedDebtors, setSelectedDebtors] = useState([]);
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [customReminderMsg, setCustomReminderMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);

  // Student Financial Dossier Modal state
  const [selectedStudentForDossier, setSelectedStudentForDossier] = useState(null);

  // Ethiopian Invoicing States
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [selectedInvoiceMonth, setSelectedInvoiceMonth] = useState(getCurrentEthMonthName() || 'መስከረም');
  const [selectedInvoiceYear, setSelectedInvoiceYear] = useState(getEthiopianDate().year);

  // Audit state
  const [auditSearch, setAuditSearch] = useState('');
  const [auditStatusFilter, setAuditStatusFilter] = useState('all'); // 'all', 'valid', 'voided'
  const [auditMethodFilter, setAuditMethodFilter] = useState('all');
  const [showDirectorVoidModal, setShowDirectorVoidModal] = useState(false);
  const [selectedPaymentToVoid, setSelectedPaymentToVoid] = useState(null);
  const [directorVoidReason, setDirectorVoidReason] = useState('');
  const [directorPinInput, setDirectorPinInput] = useState('');
  const [voidError, setVoidError] = useState('');

  // Settings state
  const [penaltyDeadlineDay, setPenaltyDeadlineDay] = useState(schoolData?.penaltyDeadlineDay || 15);
  const [lateFeeAmount, setLateFeeAmount] = useState(schoolData?.lateFeeAmount || 50);
  const [isSavingPenalty, setIsSavingPenalty] = useState(false);

  // Cashier registration state
  const [showCashierModal, setShowCashierModal] = useState(false);
  const [cashierName, setCashierName] = useState('');
  const [cashierPhone, setCashierPhone] = useState('');
  const [cashierError, setCashierError] = useState('');
  const [newCashierCreds, setNewCashierCreds] = useState(null);
  const [copiedField, setCopiedField] = useState('');

  // ─── 1. Executive Revenue & Collection Pulse Metrics ───
  const executiveMetrics = useMemo(() => {
    let totalBilled = 0;
    let totalCollected = 0;
    let totalDebt = 0;
    let totalAdvance = 0;
    let clearedCount = 0;
    let debtorsCount = 0;

    students.forEach(s => {
      const debt = parseFloat(s.fees?.totalDebt || 0);
      const paid = parseFloat(s.fees?.totalPaid || 0);
      const adv = parseFloat(s.fees?.advancePayment || 0);

      totalCollected += paid;
      totalDebt += debt;
      totalAdvance += adv;

      if (debt <= 0) {
        clearedCount++;
      } else {
        debtorsCount++;
      }
    });

    const grandTotalExpected = totalCollected + totalDebt;
    const collectionRate = grandTotalExpected > 0 
      ? Math.round((totalCollected / grandTotalExpected) * 100) 
      : 100;

    return {
      totalCollected,
      totalDebt,
      totalAdvance,
      clearedCount,
      debtorsCount,
      collectionRate,
      totalStudents: students.length
    };
  }, [students]);

  // ─── 2. Filtered Debtor Students ───
  const filteredFinanceStudents = useMemo(() => {
    return students.filter(s => {
      const sName = (s.fullName || '').toLowerCase();
      const sId = (s.id || '').toLowerCase();
      const pName = (s.parentName || '').toLowerCase();
      const pPhone = (s.parentPhone || '').toLowerCase();
      const q = financeSearch.toLowerCase().trim();

      const matchesSearch = !q || sName.includes(q) || sId.includes(q) || pName.includes(q) || pPhone.includes(q);
      if (!matchesSearch) return false;

      const debt = parseFloat(s.fees?.totalDebt || 0);
      const adv = parseFloat(s.fees?.advancePayment || 0);

      if (financeFilter === 'debt') return debt > 0;
      if (financeFilter === 'cleared') return debt <= 0;
      if (financeFilter === 'advance') return adv > 0;

      return true;
    });
  }, [students, financeSearch, financeFilter]);

  // ─── 3. Pagination Calculations ───
  const totalPages = useMemo(() => {
    if (itemsPerPage === -1) return 1;
    return Math.max(1, Math.ceil(filteredFinanceStudents.length / itemsPerPage));
  }, [filteredFinanceStudents.length, itemsPerPage]);

  const paginatedFinanceStudents = useMemo(() => {
    if (itemsPerPage === -1) return filteredFinanceStudents;
    const startIdx = (currentPage - 1) * itemsPerPage;
    return filteredFinanceStudents.slice(startIdx, startIdx + itemsPerPage);
  }, [filteredFinanceStudents, currentPage, itemsPerPage]);

  // Checkbox selection
  const handleSelectDebtor = (id) => {
    setSelectedDebtors(prev => prev.includes(id) ? prev.filter(debId => debId !== id) : [...prev, id]);
  };

  const handleSelectAllDebtors = () => {
    if (selectedDebtors.length === paginatedFinanceStudents.length) {
      setSelectedDebtors([]);
    } else {
      setSelectedDebtors(paginatedFinanceStudents.map(s => s.id));
    }
  };

  // ─── 4. Mass Fee Reminder Sender via NotificationSender ───
  const handleSendFeeReminders = async (e) => {
    e.preventDefault();
    if (selectedDebtors.length === 0) return alert("እባክዎ ማሳሰቢያ የሚላክላቸውን ተማሪዎች ይምረጡ!");

    setIsSubmitting(true);
    try {
      const exactSchoolName = schoolData?.schoolName || schoolData?.name || schoolName || "የትምህርት ቤቱ አስተዳደር";
      const batch = writeBatch(db);
      const recipientParentIds = [];

      for (let studentId of selectedDebtors) {
        const student = students.find(s => s.id === studentId);
        const debtAmount = student?.fees?.totalDebt || 0;

        const finalMessage = customReminderMsg.trim() !== '' 
          ? customReminderMsg 
          : `ውድ ወላጅ፣ የ ${student?.fullName || 'ተማሪ'} ቀሪ የትምህርት ክፍያ ዕዳ (Br ${debtAmount}) የመክፈያ ጊዜው ደርሷል።`;

        // Log in student activities
        const activityRef = doc(collection(db, 'students', studentId, 'activities'));
        batch.set(activityRef, {
          type: "warning",          
          category: "Finance",      
          pointsImpact: 0,          
          description: finalMessage,
          teacherId: "Director",    
          subject: "የክፍያ ማሳሰቢያ 🚨⚠️🛑", 
          date: new Date().toISOString(),
          createdAt: serverTimestamp()     
        });

        if (student?.parentId) {
          recipientParentIds.push(student.parentId);
        }
        recipientParentIds.push(studentId);
      }

      await batch.commit();

      // Dispatch Push Notifications via Universal NotificationSender
      const broadcastTitle = `${exactSchoolName} • 💰 የክፍያ ማሳሰቢያ ⚠️`;
      const broadcastBody = `${customReminderMsg.trim() || 'ውድ ወላጅ፣ የተማሪ ቀሪ የትምህርት ክፍያ ዕዳ የመክፈያ ጊዜው ደርሷል።'}\\n\\n👉 ቀሪ ሂሳብዎን ለማየት እና ክፍያ ለመፈፀም እዚህ ይጫኑ! 👆`;

      await NotificationSender.sendNotification({
        title: broadcastTitle,
        body: broadcastBody,
        data: { route: 'FeeManagementScreen' },
        recipientIds: Array.from(new Set(recipientParentIds.filter(Boolean))),
        schoolId: schoolId,
        senderId: directorId || 'director',
        senderName: directorName || 'የግቢ ዳይሬክተር',
        type: 'finance'
      });

      alert(`✅ የክፍያ ማሳሰቢያው ለ ${selectedDebtors.length} ተማሪዎች ወላጆች በተሳካ ሁኔታ በሞባይል ፑሽ ተልኳል!`);
      setShowReminderModal(false);
      setCustomReminderMsg('');
      setSelectedDebtors([]);
      fetchAllData && fetchAllData();
    } catch (error) {
      console.error(error);
      alert("ማሳሰቢያ መላክ አልተቻለም!");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ─── 5. Single Student Push Reminder ───
  const handleSendSingleReminder = async (student) => {
    const debt = student.fees?.totalDebt || 0;
    const parentName = student.parentName || 'ወላጅ';
    const isConfirmed = window.confirm(
      `ለተማሪ ${student.fullName} ወላጅ (${parentName}) የ Br ${debt} ቀሪ ዕዳ ማሳሰቢያ በሞባይል ፑሽ ኖቲፊኬሽን መላክ ይፈልጋሉ?`
    );
    if (!isConfirmed) return;

    try {
      const exactSchoolName = schoolData?.schoolName || schoolData?.name || schoolName || "የትምህርት ቤቱ አስተዳደር";
      const title = `${exactSchoolName} • 💰 የክፍያ ማሳሰቢያ ⚠️`;
      const body = `ውድ ${parentName}፣ የልጅዎ ${student.fullName} ቀሪ የትምህርት ክፍያ ዕዳ (Br ${debt}) የመክፈያ ጊዜው ደርሷል።\\n\\n👉 ቀሪ ሂሳብዎን ለማየት እዚህ ይጫኑ! 👆`;

      await NotificationSender.sendNotification({
        title,
        body,
        data: { route: 'FeeManagementScreen', studentId: student.id },
        recipientIds: [student.parentId, student.id].filter(Boolean),
        schoolId: schoolId,
        senderId: directorId || 'director',
        senderName: directorName || 'የግቢ ዳይሬክተር',
        type: 'finance'
      });

      alert(`✅ ማሳሰቢያው ለ ${student.fullName} ወላጅ በተሳካ ሁኔታ ተልኳል!`);
    } catch (err) {
      console.error(err);
      alert("ማሳሰቢያውን መላክ አልተቻለም!");
    }
  };

  // ─── 6. Export Debts to Excel (.xlsx) ───
  const handleExportDebtsToExcel = (onlySelected = false) => {
    const listToExport = onlySelected 
      ? filteredFinanceStudents.filter(s => selectedDebtors.includes(s.id))
      : filteredFinanceStudents;

    if (listToExport.length === 0) {
      alert("የሚወጣ ዳታ የለም!");
      return;
    }

    const data = listToExport.map((s, idx) => {
      const debt = s.fees?.totalDebt || 0;
      const paid = s.fees?.totalPaid || 0;
      const monthly = s.fees?.monthlyFee || 0;
      const advance = s.fees?.advancePayment || 0;

      return {
        "ተ.ቁ": idx + 1,
        "የተማሪው ስም": s.fullName,
        "የተማሪ ID": s.id,
        "ክፍል / ሴክሽን": `Grade ${s.currentGrade || '-'} ${s.currentSection || ''}`,
        "ወርሃዊ ክፍያ (ብር)": monthly,
        "የተከፈለ ጠቅላላ (ብር)": paid,
        "ቀሪ ዕዳ (ብር)": debt,
        "ቅድመ-ክፍያ/ትርፍ (ብር)": advance,
        "ሁኔታ": debt > 0 ? "ያልተከፈለ (Unpaid)" : "የተጠናቀቀ (Cleared)",
        "የወላጅ ስም": s.parentName || "N/A",
        "የወላጅ ስልክ": s.parentPhone || "N/A"
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Student_Debts_Ledger");
    XLSX.writeFile(workbook, `Student_Debts_${new Date().toISOString().slice(0,10)}.xlsx`);
  };

  // ─── 7. Automated Monthly Invoice Engine (Ethiopian Academic Calendar) ───
  const handleGenerateMonthlyInvoices = async (targetMonth = selectedInvoiceMonth, targetYear = selectedInvoiceYear) => {
    setIsSubmitting(true);
    try {
      const batch = writeBatch(db);
      let updatedCount = 0;
      const ethToday = getEthiopianDate();

      students.forEach(student => {
        const studentRef = doc(db, 'students', student.id);
        const monthlyFee = parseFloat(student.fees?.monthlyFee || 0);
        if (monthlyFee <= 0) return;

        let currentDebt = parseFloat(student.fees?.totalDebt || 0);
        let currentAdvance = parseFloat(student.fees?.advancePayment || 0);

        let newDebt = currentDebt;
        let newAdvance = currentAdvance;

        if (currentAdvance >= monthlyFee) {
          newAdvance = currentAdvance - monthlyFee;
        } else {
          const remainingFee = monthlyFee - currentAdvance;
          newAdvance = 0;
          newDebt = currentDebt + remainingFee;
        }

        batch.update(studentRef, {
          "fees.totalDebt": newDebt,
          "fees.advancePayment": newAdvance,
          "fees.lastBilledDate": new Date().toISOString(),
          "fees.lastBilledMonth": targetMonth,
          "fees.lastBilledYear": targetYear,
          "fees.lastBilledEthDate": ethToday.formatted
        });
        
        updatedCount++;
      });

      if (updatedCount > 0) {
        await batch.commit();
        alert(`✅ በተሳካ ሁኔታ ለ ${updatedCount} ተማሪዎች የ ${targetMonth} ${targetYear} ዓ.ም ሂሳብ (Invoice) ተፈጥሯል!`);
        setShowInvoiceModal(false);
        fetchAllData && fetchAllData();
      } else {
        alert("ወርሃዊ ክፍያ የተመዘገበለት ተማሪ አልተገኘም!");
      }
    } catch (error) {
      console.error(error);
      alert("ሂሳብ ማመንጨት አልተቻለም! የኢንተርኔት ግንኙነትዎን ያረጋግጡ።");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ─── 8. Save Penalty Settings ───
  const handleSavePenaltySettings = async (e) => {
    e.preventDefault();
    const confirmSave = window.confirm(`በእርግጠኝነት የቅጣት ህጉን ማዘመን ይፈልጋሉ?\\n\\n- ቅጣት የሚጀምርበት ቀን: በየወሩ ${penaltyDeadlineDay} \\n- የቅጣት መጠን: Br ${lateFeeAmount}`);
    if (!confirmSave) return;

    setIsSavingPenalty(true);
    try {
      await updateDoc(doc(db, 'schools', schoolId), {
        penaltyDeadlineDay: Number(penaltyDeadlineDay),
        lateFeeAmount: Number(lateFeeAmount)
      });
      alert("✅ የትምህርት ቤቱ የቅጣት ህግ በተሳካ ሁኔታ ተዘምኗል! ከዚህ በኋላ የሚሰሩ ክፍያዎች በዚሁ ህግ ይመራሉ::");
    } catch (error) {
      console.error(error);
      alert("ማዘመን አልተቻለም! የኢንተርኔት ግንኙነትዎን ያረጋግጡ።");
    } finally {
      setIsSavingPenalty(false);
    }
  };

  // ─── 9. Director Void Payment with 6-Digit Salted PIN ───
  const handleDirectorVoidPayment = async (e) => {
    e.preventDefault();
    if (!selectedPaymentToVoid) return;
    if (!directorVoidReason.trim()) {
      setVoidError("እባክዎ የማሰረዣ ምክንያት ያስገቡ!");
      return;
    }
    if (!directorPinInput.trim()) {
      setVoidError("እባክዎ የዳይሬክተር ሚስጥር ቁጥር (PIN) ያስገቡ!");
      return;
    }

    setIsSubmitting(true);
    setVoidError('');

    try {
      let dirDoc = null;
      if (directorId) {
        const dSnap = await getDoc(doc(db, 'users', directorId));
        if (dSnap.exists()) dirDoc = { id: dSnap.id, ...dSnap.data() };
      }
      if (!dirDoc) {
        const q = query(collection(db, 'users'), where('schoolId', '==', schoolId), where('role', '==', 'director'), limit(1));
        const snap = await getDocs(q);
        if (!snap.empty) dirDoc = { id: snap.docs[0].id, ...snap.docs[0].data() };
      }

      if (!dirDoc) {
        setVoidError("የዳይሬክተር አካውንት አልተገኘም!");
        setIsSubmitting(false);
        return;
      }

      const verification = SecurityService.verifyPin(directorPinInput, dirDoc.pinHash, dirDoc.pin, dirDoc.id);
      if (!verification.valid) {
        setVoidError("የተሳሳተ የዳይሬክተር PIN ቁጥር!");
        setIsSubmitting(false);
        return;
      }

      const paymentRef = doc(db, 'payments', selectedPaymentToVoid.id);
      await updateDoc(paymentRef, {
        status: 'voided',
        voidedAt: serverTimestamp(),
        voidedBy: directorName || 'ዳይሬክተር',
        voidReason: directorVoidReason
      });

      if (selectedPaymentToVoid.studentId) {
        const studentRef = doc(db, 'students', selectedPaymentToVoid.studentId);
        const sSnap = await getDoc(studentRef);
        if (sSnap.exists()) {
          const sData = sSnap.data();
          const currentTotalDebt = parseFloat(sData.fees?.totalDebt || 0);
          const currentTotalPaid = parseFloat(sData.fees?.totalPaid || 0);
          const voidAmount = parseFloat(selectedPaymentToVoid.amount || 0);

          await updateDoc(studentRef, {
            "fees.totalDebt": currentTotalDebt + voidAmount,
            "fees.totalPaid": Math.max(0, currentTotalPaid - voidAmount)
          });
        }
      }

      alert("✅ ክፍያው በተሳካ ሁኔታ ተሰርዟል (Voided)!");
      setShowDirectorVoidModal(false);
      setSelectedPaymentToVoid(null);
      setDirectorVoidReason('');
      setDirectorPinInput('');
      fetchAllData && fetchAllData();
    } catch (err) {
      console.error(err);
      setVoidError("ክፍያውን መሰረዝ አልተቻለም!");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ─── 10. Cashier Registration ───
  const handleRegisterCashier = async (e) => {
    e.preventDefault();
    setCashierError('');
    const name = cashierName.trim();
    const phone = cashierPhone.trim();

    if (!name || name.length < 2) {
      setCashierError('እባክዎ ትክክለኛ የካሸር ስም ያስገቡ!');
      return;
    }

    if (!phone || phone.length < 9) {
      setCashierError('ስህተት: ትክክለኛ የስልክ ቁጥር ያስገቡ!');
      return;
    }

    setIsSubmitting(true);
    try {
      const uid = `uid_cashier_${Math.random().toString(36).substr(2, 9)}`;

      const userData = {
        userId: uid,
        id: uid,
        schoolId: schoolId,
        role: 'cashier',
        name: name,
        phone: phone,
        failedLoginAttempts: 0,
        accountLockedUntil: null,
        isActive: true,
        passwordHasBeenSet: false,
        permissions: ["record_payment", "view_debt"],
        lastLogin: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      await setDoc(doc(db, 'users', uid), userData);
      const loginUrl = `${window.location.origin}/cashier`;

      setNewCashierCreds({
        name: userData.name,
        phone: userData.phone,
        link: loginUrl
      });

      setShowCashierModal(false);
      setCashierName('');
      setCashierPhone('');
    } catch (err) {
      console.error(err);
      setCashierError('ካሸሩን መመዝገብ አልተቻለም። የኔትወርክ ግንኙነትዎን ያረጋግጡ።');
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyToClipboard = (text, fieldName) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(''), 2500);
  };

  return (
    <div style={{ position: 'relative', paddingBottom: '60px' }}>
      
      {/* ─── Page Title & Top Actions Ribbon ─── */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#ffffff',
        padding: '24px 28px',
        borderRadius: '16px',
        border: '1px solid #e2e8f0',
        boxShadow: '0 4px 20px -4px rgba(15, 23, 42, 0.05)',
        marginBottom: '24px',
        flexWrap: 'wrap',
        gap: '16px'
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
            <h2 style={{ margin: 0, fontSize: '22px', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.5px' }}>
              የፋይናንስ እና ኦዲት ማዕከል (Finance & Audit Center)
            </h2>
            <span style={{
              backgroundColor: '#eff6ff',
              color: '#0284c7',
              border: '1px solid #bfdbfe',
              padding: '2px 10px',
              borderRadius: '20px',
              fontSize: '11px',
              fontWeight: '800',
              letterSpacing: '0.5px'
            }}>
              ENTERPRISE LEDGER
            </span>
          </div>
          <p style={{ margin: 0, color: '#64748b', fontSize: '13px' }}>
            የትምህርት ቤት ወርሃዊ የትምህርት ክፍያ አሰባሰብ፣ የቀሪ ዕዳዎች ክትትልና የኦዲት ቁጥጥር ስርዓት
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button 
            onClick={() => setShowCashierModal(true)} 
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '10px 16px',
              backgroundColor: '#f1f5f9',
              color: '#334155',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              fontWeight: '700',
              fontSize: '13px',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <Plus size={15} />
            <span>አዲስ ካሸር መዝግብ</span>
          </button>
          
          <button 
            onClick={() => setShowInvoiceModal(true)} 
            disabled={isSubmitting} 
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '10px 18px',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              borderRadius: '10px',
              border: 'none',
              fontWeight: '800',
              fontSize: '13px',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)',
              transition: 'all 0.15s ease'
            }}
          >
            <Receipt size={16} />
            <span>የወሩን ሂሳብ አመንጭ (EC Invoicing)</span>
          </button>
        </div>
      </div>

      {/* ─── Executive Revenue & Debt Pulse HUD (On Debts Tab) ─── */}
      {financeView === 'debts' && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '16px',
          marginBottom: '24px'
        }}>
          {/* Total Collected */}
          <div style={customStyles.hudCard}>
            <div style={customStyles.hudCardHeader}>
              <span style={customStyles.hudLabel}>ጠቅላላ የተሰበሰበ ገቢ</span>
              <div style={{ ...customStyles.hudIconBox, backgroundColor: '#ecfdf5', color: '#10b981' }}>
                <DollarSign size={18} />
              </div>
            </div>
            <div style={{ ...customStyles.hudValue, color: '#10b981' }}>
              Br {executiveMetrics.totalCollected.toLocaleString()}
            </div>
            <div style={customStyles.hudSubtitle}>
              {executiveMetrics.clearedCount} ተማሪዎች ሙሉ በሙሉ ከፍለዋል
            </div>
          </div>

          {/* Total Outstanding Debt */}
          <div style={customStyles.hudCard}>
            <div style={customStyles.hudCardHeader}>
              <span style={customStyles.hudLabel}>ያልተሰበሰበ ቀሪ ዕዳ</span>
              <div style={{ ...customStyles.hudIconBox, backgroundColor: '#fff1f2', color: '#ef4444' }}>
                <AlertCircle size={18} />
              </div>
            </div>
            <div style={{ ...customStyles.hudValue, color: executiveMetrics.totalDebt > 0 ? '#ef4444' : '#10b981' }}>
              Br {executiveMetrics.totalDebt.toLocaleString()}
            </div>
            <div style={customStyles.hudSubtitle}>
              {executiveMetrics.debtorsCount} ተማሪዎች ዕዳ አለባቸው
            </div>
          </div>

          {/* Collection Rate % */}
          <div style={customStyles.hudCard}>
            <div style={customStyles.hudCardHeader}>
              <span style={customStyles.hudLabel}>የስብስብ ምጣኔ (Collection)</span>
              <div style={{ ...customStyles.hudIconBox, backgroundColor: '#eff6ff', color: '#0284c7' }}>
                <TrendingUp size={18} />
              </div>
            </div>
            <div style={{ ...customStyles.hudValue, color: '#0284c7' }}>
              {executiveMetrics.collectionRate}%
            </div>
            {/* Progress bar */}
            <div style={{ width: '100%', height: '6px', backgroundColor: '#e2e8f0', borderRadius: '4px', overflow: 'hidden', marginTop: '2px' }}>
              <div style={{ width: `${executiveMetrics.collectionRate}%`, height: '100%', backgroundColor: '#0284c7', borderRadius: '4px' }} />
            </div>
          </div>

          {/* Advance Credit Balances */}
          <div style={customStyles.hudCard}>
            <div style={customStyles.hudCardHeader}>
              <span style={customStyles.hudLabel}>ቅድመ-ክፍያ / ትርፍ (Advance)</span>
              <div style={{ ...customStyles.hudIconBox, backgroundColor: '#faf5ff', color: '#9333ea' }}>
                <CreditCard size={18} />
              </div>
            </div>
            <div style={{ ...customStyles.hudValue, color: '#9333ea' }}>
              Br {executiveMetrics.totalAdvance.toLocaleString()}
            </div>
            <div style={customStyles.hudSubtitle}>
              ለቀጣይ ወራት በቅድሚያ የተከፈለ
            </div>
          </div>
        </div>
      )}

      {/* ─── Navigation Sub-tabs (Debts vs Audit vs Settings) ─── */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '2px solid #e2e8f0', marginBottom: '24px' }}>
        <button 
          onClick={() => setFinanceView('debts')} 
          style={{ 
            padding: '12px 20px', 
            backgroundColor: 'transparent', 
            border: 'none', 
            borderBottom: financeView === 'debts' ? '3px solid #0284c7' : '3px solid transparent', 
            color: financeView === 'debts' ? '#0284c7' : '#64748b', 
            fontWeight: '800', 
            cursor: 'pointer', 
            fontSize: '14px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
          👥 የተማሪዎች ዕዳ ዝርዝር (Student Debts)
        </button>
        <button 
          onClick={() => setFinanceView('audit')} 
          style={{ 
            padding: '12px 20px', 
            backgroundColor: 'transparent', 
            border: 'none', 
            borderBottom: financeView === 'audit' ? '3px solid #10b981' : '3px solid transparent', 
            color: financeView === 'audit' ? '#059669' : '#64748b', 
            fontWeight: '800', 
            cursor: 'pointer', 
            fontSize: '14px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
          📊 የክፍያ ታሪክ ኦዲት (Transaction Audit)
        </button>
        <button 
          onClick={() => setFinanceView('settings')} 
          style={{ 
            padding: '12px 20px', 
            backgroundColor: 'transparent', 
            border: 'none', 
            borderBottom: financeView === 'settings' ? '3px solid #f59e0b' : '3px solid transparent', 
            color: financeView === 'settings' ? '#d97706' : '#64748b', 
            fontWeight: '800', 
            cursor: 'pointer', 
            fontSize: '14px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
          ⚙️ የፋይናንስ መዋቅር (Settings)
        </button>
      </div>

      {/* ══════════════════════════════════════════════════════════════ */}
      {/* ─── 1. STUDENT DEBTS VIEW ─── */}
      {/* ══════════════════════════════════════════════════════════════ */}
      {financeView === 'debts' && (
        <div>
          {/* Search, Filter & Page-Size Bar */}
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            padding: '16px 22px',
            border: '1px solid #e2e8f0',
            marginBottom: '20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flex: 1, flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', minWidth: '260px', flex: 1 }}>
                <Search size={16} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                <input 
                  type="text" 
                  placeholder="በተማሪ ስም፣ መታወቂያ ወይም በወላጅ ስልክ ይፈልጉ..." 
                  value={financeSearch}
                  onChange={(e) => {
                    setFinanceSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  style={{
                    width: '100%',
                    padding: '9px 12px 9px 36px',
                    borderRadius: '9px',
                    border: '1px solid #cbd5e1',
                    fontSize: '13px',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
                {financeSearch && (
                  <button
                    onClick={() => {
                      setFinanceSearch('');
                      setCurrentPage(1);
                    }}
                    style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                  >
                    ✕
                  </button>
                )}
              </div>

              <select 
                value={financeFilter}
                onChange={(e) => {
                  setFinanceFilter(e.target.value);
                  setCurrentPage(1);
                }}
                style={{ padding: '9px 12px', borderRadius: '9px', border: '1px solid #cbd5e1', fontSize: '13px', outline: 'none', backgroundColor: 'white', cursor: 'pointer' }}
              >
                <option value="all">የክፍያ ሁኔታዎች ሁሉ (All)</option>
                <option value="debt">🔴 ዕዳ ያለባቸው ብቻ (Unpaid)</option>
                <option value="cleared">✅ ክፍያ ያጠናቀቁ (Cleared)</option>
                <option value="advance">💳 ትርፍ/ቅድመ-ክፍያ ያላቸው (Advance)</option>
              </select>

              <select
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                style={{ padding: '9px 12px', borderRadius: '9px', border: '1px solid #cbd5e1', fontSize: '13px', outline: 'none', backgroundColor: '#ffffff', cursor: 'pointer' }}
              >
                <option value={15}>15 በገጽ (15 per page)</option>
                <option value={30}>30 በገጽ (30 per page)</option>
                <option value={50}>50 በገጽ (50 per page)</option>
                <option value={-1}>ሁሉንም አሳይ (Show All)</option>
              </select>

              <button
                onClick={() => handleExportDebtsToExcel(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  backgroundColor: '#ffffff',
                  color: '#047857',
                  border: '1px solid #10b981',
                  padding: '9px 14px',
                  borderRadius: '9px',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                <FileSpreadsheet size={15} />
                <span>Excel አውርድ</span>
              </button>
            </div>

            <div style={{ fontSize: '13px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>የተገኙ፡ <strong style={{ color: '#0f172a' }}>{filteredFinanceStudents.length}</strong> ተማሪዎች</span>
              {totalPages > 1 && (
                <span style={{ backgroundColor: '#f1f5f9', padding: '3px 8px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', color: '#475569' }}>
                  ገጽ {currentPage}/{totalPages}
                </span>
              )}
            </div>
          </div>

          {/* Batch Action Toolbar when students are selected */}
          {selectedDebtors.length > 0 && (
            <div style={{
              backgroundColor: '#fffbeb',
              padding: '12px 18px',
              borderRadius: '12px',
              border: '1px solid #fde68a',
              marginBottom: '16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
              animation: 'fadeIn 0.2s ease-out'
            }}>
              <span style={{ fontSize: '13.5px', color: '#b45309', fontWeight: '800' }}>
                ✓ {selectedDebtors.length} ተማሪዎች ተመርጠዋል
              </span>
              
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button 
                  onClick={() => setShowReminderModal(true)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 16px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '800',
                    fontSize: '12.5px',
                    cursor: 'pointer',
                    boxShadow: '0 2px 8px rgba(2, 132, 199, 0.25)'
                  }}
                >
                  <Smartphone size={15} />
                  <span>📢 ለተመረጡት ማሳሰቢያ በፑሽ ላክ</span>
                </button>

                <button
                  onClick={() => handleExportDebtsToExcel(true)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    backgroundColor: '#ffffff',
                    color: '#047857',
                    border: '1px solid #10b981',
                    borderRadius: '8px',
                    fontWeight: '700',
                    fontSize: '12px',
                    cursor: 'pointer'
                  }}
                >
                  <FileSpreadsheet size={14} />
                  <span>የተመረጡትን በ Excel አውርድ</span>
                </button>

                <button
                  onClick={() => setSelectedDebtors([])}
                  style={{
                    padding: '8px 12px',
                    backgroundColor: '#f1f5f9',
                    color: '#64748b',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '700',
                    fontSize: '12px',
                    cursor: 'pointer'
                  }}
                >
                  ምርጫ ሰርዝ
                </button>
              </div>
            </div>
          )}

          {/* Student Debts Table Container */}
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 16px -4px rgba(15, 23, 42, 0.05)',
            overflow: 'hidden',
            marginBottom: '20px'
          }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
              <thead style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                <tr>
                  <th style={{ padding: '14px 16px', width: '40px', textAlign: 'center' }}>
                    <input 
                      type="checkbox" 
                      checked={paginatedFinanceStudents.length > 0 && selectedDebtors.length === paginatedFinanceStudents.length}
                      onChange={handleSelectAllDebtors}
                      style={{ cursor: 'pointer', transform: 'scale(1.15)' }}
                    />
                  </th>
                  <th style={{ padding: '14px 16px', fontWeight: '800', color: '#475569' }}>Student Name</th>
                  <th style={{ padding: '14px 16px', fontWeight: '800', color: '#475569' }}>Monthly Fee</th>
                  <th style={{ padding: '14px 16px', fontWeight: '800', color: '#475569' }}>Total Paid</th>
                  <th style={{ padding: '14px 16px', fontWeight: '800', color: '#475569' }}>Unpaid Debt (ቀሪ ዕዳ)</th>
                  <th style={{ padding: '14px 16px', fontWeight: '800', color: '#475569' }}>Advance (ትርፍ)</th>
                  <th style={{ padding: '14px 16px', fontWeight: '800', color: '#475569' }}>Status</th>
                  <th style={{ padding: '14px 16px', fontWeight: '800', color: '#475569', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedFinanceStudents.length === 0 ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                      ምንም የተማሪ የክፍያ ዳታ አልተገኘም!
                    </td>
                  </tr>
                ) : (
                  paginatedFinanceStudents.map(student => {
                    const debt = parseFloat(student.fees?.totalDebt || 0);
                    const paid = parseFloat(student.fees?.totalPaid || 0);
                    const monthly = parseFloat(student.fees?.monthlyFee || 0);
                    const adv = parseFloat(student.fees?.advancePayment || 0);
                    const hasDebt = debt > 0;
                    const isSelected = selectedDebtors.includes(student.id);

                    return (
                      <tr 
                        key={student.id} 
                        style={{ 
                          borderBottom: '1px solid #f1f5f9',
                          backgroundColor: isSelected ? '#f0f9ff' : 'transparent',
                          transition: 'background-color 0.15s ease'
                        }}
                      >
                        {/* Checkbox */}
                        <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                          <input 
                            type="checkbox" 
                            checked={isSelected}
                            onChange={() => handleSelectDebtor(student.id)}
                            style={{ cursor: 'pointer', transform: 'scale(1.15)' }}
                          />
                        </td>

                        {/* Student Info */}
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ fontWeight: '800', color: '#0f172a', fontSize: '13.5px' }}>
                            {student.fullName}
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748b', display: 'flex', gap: '6px', marginTop: '2px' }}>
                            <span style={{ fontFamily: 'monospace' }}>ID: {student.id}</span>
                            <span>•</span>
                            <span>Grade {student.currentGrade || '-'}{student.currentSection || ''}</span>
                          </div>
                        </td>

                        {/* Monthly Fee */}
                        <td style={{ padding: '12px 16px', color: '#334155', fontWeight: '600' }}>
                          Br {monthly.toLocaleString()}
                        </td>

                        {/* Total Paid */}
                        <td style={{ padding: '12px 16px', color: '#059669', fontWeight: '700' }}>
                          Br {paid.toLocaleString()}
                        </td>

                        {/* Unpaid Debt */}
                        <td style={{ padding: '12px 16px' }}>
                          <strong style={{ color: hasDebt ? '#ef4444' : '#10b981', fontSize: '13.5px' }}>
                            Br {debt.toLocaleString()}
                          </strong>
                        </td>

                        {/* Advance Credit */}
                        <td style={{ padding: '12px 16px' }}>
                          <strong style={{ color: adv > 0 ? '#9333ea' : '#94a3b8' }}>
                            Br {adv.toLocaleString()}
                          </strong>
                        </td>

                        {/* Status Badge */}
                        <td style={{ padding: '12px 16px' }}>
                          <span style={{ 
                            backgroundColor: hasDebt ? '#fee2e2' : '#d1fae5', 
                            color: hasDebt ? '#b91c1c' : '#047857', 
                            padding: '4px 10px', 
                            borderRadius: '20px', 
                            fontSize: '11px', 
                            fontWeight: '800',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}>
                            {hasDebt ? '⚠️ Unpaid' : '✅ Cleared'}
                          </span>
                        </td>

                        {/* Actions Column */}
                        <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                          <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', alignItems: 'center' }}>
                            {/* View Ledger Dossier */}
                            <button
                              onClick={() => setSelectedStudentForDossier(student)}
                              style={{
                                padding: '6px 10px',
                                backgroundColor: '#eff6ff',
                                color: '#0284c7',
                                border: '1px solid #bfdbfe',
                                borderRadius: '6px',
                                fontSize: '11.5px',
                                fontWeight: '700',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                              title="የተማሪውን ወርሃዊ የክፍያ ማህደር እና ደረሰኞች እይ"
                            >
                              <Eye size={13} />
                              <span>ማህደር</span>
                            </button>

                            {/* 1-Click Reminder if Debtor */}
                            {hasDebt && (
                              <button
                                onClick={() => handleSendSingleReminder(student)}
                                style={{
                                  padding: '6px 10px',
                                  backgroundColor: '#fffbeb',
                                  color: '#b45309',
                                  border: '1px solid #fde68a',
                                  borderRadius: '6px',
                                  fontSize: '11.5px',
                                  fontWeight: '700',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                                title="ለወላጁ የሞባይል ፑሽ ማሳሰቢያ ላክ"
                              >
                                <Smartphone size={13} />
                                <span>ማሳሰቢያ</span>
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

          {/* ─── Bottom Pagination Controls ─── */}
          {filteredFinanceStudents.length > 0 && (
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '16px 24px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 16px -4px rgba(15, 23, 42, 0.05)',
              marginBottom: '36px',
              flexWrap: 'wrap',
              gap: '12px'
            }}>
              <div style={{ fontSize: '13px', color: '#64748b' }}>
                {itemsPerPage === -1 ? (
                  <span>ሁሉንም <strong>{filteredFinanceStudents.length}</strong> ተማሪዎች እያሳየ ነው</span>
                ) : (
                  <span>
                    ከ <strong>{filteredFinanceStudents.length}</strong> ተማሪዎች ውስጥ{' '}
                    <strong style={{ color: '#0f172a' }}>
                      {(currentPage - 1) * itemsPerPage + 1} - {Math.min(currentPage * itemsPerPage, filteredFinanceStudents.length)}
                    </strong>{' '}
                    እያሳየ ነው (ገጽ <strong style={{ color: '#0284c7' }}>{currentPage}</strong> ከ <strong>{totalPages}</strong>)
                  </span>
                )}
              </div>

              {totalPages > 1 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '8px 14px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: currentPage === 1 ? '#f8fafc' : '#ffffff',
                      color: currentPage === 1 ? '#94a3b8' : '#0f172a',
                      cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                      fontSize: '13px',
                      fontWeight: '700',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <ChevronLeft size={16} />
                    <span>ቀዳሚ</span>
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter(pageNum => (
                      pageNum === 1 ||
                      pageNum === totalPages ||
                      Math.abs(pageNum - currentPage) <= 2
                    ))
                    .map((pageNum, idx, arr) => {
                      const prevPageNum = arr[idx - 1];
                      const showEllipsis = prevPageNum && pageNum - prevPageNum > 1;

                      return (
                        <React.Fragment key={pageNum}>
                          {showEllipsis && (
                            <span style={{ padding: '0 4px', color: '#94a3b8', fontSize: '13px' }}>...</span>
                          )}
                          <button
                            onClick={() => setCurrentPage(pageNum)}
                            style={{
                              minWidth: '36px',
                              height: '36px',
                              borderRadius: '8px',
                              border: pageNum === currentPage ? '1px solid #0284c7' : '1px solid #cbd5e1',
                              backgroundColor: pageNum === currentPage ? '#0284c7' : '#ffffff',
                              color: pageNum === currentPage ? '#ffffff' : '#334155',
                              fontWeight: pageNum === currentPage ? '800' : '600',
                              fontSize: '13px',
                              cursor: 'pointer',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            {pageNum}
                          </button>
                        </React.Fragment>
                      );
                    })}

                  <button
                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                    disabled={currentPage === totalPages}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '8px 14px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: currentPage === totalPages ? '#f8fafc' : '#ffffff',
                      color: currentPage === totalPages ? '#94a3b8' : '#0f172a',
                      cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                      fontSize: '13px',
                      fontWeight: '700',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <span>ቀጣይ</span>
                    <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </div>
          )}

        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════ */}
      {/* ─── 2. AUDIT VIEW ─── */}
      {/* ══════════════════════════════════════════════════════════════ */}
      {financeView === 'audit' && (() => {
        const filteredAuditPayments = paymentsHistory.filter(p => {
          const matchSearch = !auditSearch || 
            (p.studentName && p.studentName.toLowerCase().includes(auditSearch.toLowerCase())) ||
            (p.studentId && p.studentId.toLowerCase().includes(auditSearch.toLowerCase())) ||
            (p.receiptNumber && p.receiptNumber.toLowerCase().includes(auditSearch.toLowerCase())) ||
            (p.paymentId && p.paymentId.toLowerCase().includes(auditSearch.toLowerCase()));

          const matchStatus = auditStatusFilter === 'all' 
            ? true 
            : auditStatusFilter === 'voided' 
              ? p.status === 'voided' 
              : p.status !== 'voided';

          const matchMethod = auditMethodFilter === 'all' 
            ? true 
            : (p.method || '').toLowerCase() === auditMethodFilter.toLowerCase();

          return matchSearch && matchStatus && matchMethod;
        });

        return (
          <div>
            {/* Top Stats Cards */}
            <div style={{ display: 'flex', gap: '20px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'stretch' }}>
              <div style={{ flex: 1, minWidth: '200px', backgroundColor: '#f0fdf4', padding: '18px', borderRadius: '12px', border: '1px solid #bbf7d0' }}>
                <span style={{ fontSize: '13px', color: '#166534', fontWeight: 'bold' }}>ጠቅላላ ትክክለኛ ገቢ (Total Revenue)</span>
                <h2 style={{ margin: '6px 0 0', color: '#15803d', fontSize: '24px' }}>Br {totalSchoolRevenue.toFixed(2)}</h2>
                <span style={{ fontSize: '11px', color: '#166534' }}>{validPayments.length} ትክክለኛ ክፍያዎች</span>
              </div>
              <div style={{ flex: 1, minWidth: '200px', backgroundColor: '#fef2f2', padding: '18px', borderRadius: '12px', border: '1px solid #fecaca' }}>
                <span style={{ fontSize: '13px', color: '#991b1b', fontWeight: 'bold' }}>የተሰረዘ/የጠፋ ገንዘብ (Total Voided)</span>
                <h2 style={{ margin: '6px 0 0', color: '#ef4444', fontSize: '24px' }}>Br {totalVoidedAmount.toFixed(2)}</h2>
                <span style={{ fontSize: '11px', color: '#991b1b' }}>{paymentsHistory.filter(p => p.status === 'voided').length} የተሰረዙ ክፍያዎች</span>
              </div>
            </div>

            {/* Audit Filter Bar */}
            <div style={{ display: 'flex', gap: '15px', marginBottom: '20px', backgroundColor: '#ffffff', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: '250px' }}>
                <input 
                  type="text" 
                  placeholder="🔍 በተማሪ ስም፣ ደረሰኝ ቁጥር ወይም መታወቂያ ይፈልጉ..." 
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', fontSize: '13px' }}
                />
              </div>

              <select 
                value={auditStatusFilter}
                onChange={(e) => setAuditStatusFilter(e.target.value)}
                style={{ padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', backgroundColor: 'white', fontSize: '13px', cursor: 'pointer' }}
              >
                <option value="all">ሁሉንም ሁኔታዎች አሳይ (All)</option>
                <option value="valid">✅ ትክክለኛ ክፍያዎች (Valid)</option>
                <option value="voided">🚫 የተሰረዙ ክፍያዎች (Voided)</option>
              </select>

              <select 
                value={auditMethodFilter}
                onChange={(e) => setAuditMethodFilter(e.target.value)}
                style={{ padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', backgroundColor: 'white', fontSize: '13px', cursor: 'pointer' }}
              >
                <option value="all">ሁሉንም የክፍያ አይነቶች (All Methods)</option>
                <option value="cash">💵 በእጅ (Cash)</option>
                <option value="telebirr">📱 ቴሌብር (Telebirr)</option>
                <option value="cbe">🏦 ንግድ ባንክ (CBE)</option>
              </select>
            </div>

            {/* Audit Table */}
            <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                  <tr>
                    <th style={{ padding: '12px 16px', fontWeight: '800', color: '#475569' }}>ቀን (Date)</th>
                    <th style={{ padding: '12px 16px', fontWeight: '800', color: '#475569' }}>ደረሰኝ ቁጥር</th>
                    <th style={{ padding: '12px 16px', fontWeight: '800', color: '#475569' }}>የተማሪ ስም</th>
                    <th style={{ padding: '12px 16px', fontWeight: '800', color: '#475569' }}>መጠን</th>
                    <th style={{ padding: '12px 16px', fontWeight: '800', color: '#475569' }}>አይነት</th>
                    <th style={{ padding: '12px 16px', fontWeight: '800', color: '#475569' }}>ካሸር</th>
                    <th style={{ padding: '12px 16px', fontWeight: '800', color: '#475569' }}>ሁኔታ</th>
                    <th style={{ padding: '12px 16px', fontWeight: '800', color: '#475569', textAlign: 'center' }}>እርምጃ</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAuditPayments.length === 0 ? (
                    <tr><td colSpan="8" style={{ textAlign: 'center', padding: '30px', color: '#94a3b8' }}>ምንም የክፍያ ታሪክ አልተገኘም!</td></tr>
                  ) : (
                    filteredAuditPayments.map(p => {
                      const isVoided = p.status === 'voided';
                      return (
                        <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: isVoided ? '#fef2f2' : 'transparent' }}>
                          <td style={{ padding: '12px 16px', color: '#475569' }}>{p.date ? p.date.substring(0, 10) : 'N/A'}</td>
                          <td style={{ padding: '12px 16px', fontWeight: 'bold', fontFamily: 'monospace' }}>{p.receiptNumber || p.id.substring(0, 8)}</td>
                          <td style={{ padding: '12px 16px' }}><strong>{p.studentName}</strong></td>
                          <td style={{ padding: '12px 16px', fontWeight: '800', color: isVoided ? '#991b1b' : '#059669' }}>Br {parseFloat(p.amount || 0).toFixed(2)}</td>
                          <td style={{ padding: '12px 16px', textTransform: 'capitalize' }}>{p.method || 'Cash'}</td>
                          <td style={{ padding: '12px 16px', color: '#475569' }}>{p.cashierName || 'Cashier'}</td>
                          <td style={{ padding: '12px 16px' }}>
                            <span style={{ 
                              backgroundColor: isVoided ? '#fee2e2' : '#dcfce7', 
                              color: isVoided ? '#b91c1c' : '#15803d', 
                              padding: '3px 8px', 
                              borderRadius: '12px', 
                              fontSize: '11px', 
                              fontWeight: 'bold' 
                            }}>
                              {isVoided ? '🚫 የተሰረዘ' : '✅ ትክክለኛ'}
                            </span>
                          </td>
                          <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                            {!isVoided ? (
                              <button 
                                onClick={() => {
                                  setSelectedPaymentToVoid(p);
                                  setShowDirectorVoidModal(true);
                                  setVoidError('');
                                  setDirectorVoidReason('');
                                  setDirectorPinInput('');
                                }}
                                style={{ padding: '5px 10px', backgroundColor: '#fee2e2', color: '#ef4444', border: '1px solid #fecaca', borderRadius: '6px', fontSize: '11.5px', fontWeight: 'bold', cursor: 'pointer' }}
                              >
                                🚫 ሰርዝ (Void)
                              </button>
                            ) : (
                              <span style={{ fontSize: '11px', color: '#94a3b8' }}>በ {p.voidedBy || 'ዳይሬክተር'}</span>
                            )}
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
      {/* ─── 3. SETTINGS VIEW ─── */}
      {/* ══════════════════════════════════════════════════════════════ */}
      {financeView === 'settings' && (
        <div style={{ maxWidth: '680px', backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '24px', boxShadow: '0 4px 16px -4px rgba(15, 23, 42, 0.05)' }}>
          <h3 style={{ margin: '0 0 16px', fontSize: '17px', fontWeight: '800', color: '#0f172a' }}>
            ⚙️ የቅጣትና የወርሃዊ ክፍያ ህግጋት መዋቅር (Penalty & Invoice Rules)
          </h3>

          <form onSubmit={handleSavePenaltySettings} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={customStyles.inputLabel}>የወሩ የመክፈያ ቀነ-ገደብ (Monthly Deadline Day)</label>
              <input 
                type="number" 
                min="1" 
                max="30" 
                value={penaltyDeadlineDay} 
                onChange={(e) => setPenaltyDeadlineDay(e.target.value)} 
                required 
                style={customStyles.input}
              />
              <span style={{ fontSize: '11.5px', color: '#64748b' }}>በየወሩ በዚህ ቀን ካላለፈ ክፍያው በሰዓቱ እንደተከፈለ ይቆጠራል።</span>
            </div>

            <div>
              <label style={customStyles.inputLabel}>የቅጣት መጠን (Late Fee Surcharge Amount በብር)</label>
              <input 
                type="number" 
                min="0" 
                value={lateFeeAmount} 
                onChange={(e) => setLateFeeAmount(e.target.value)} 
                required 
                style={customStyles.input}
              />
              <span style={{ fontSize: '11.5px', color: '#64748b' }}>ከቀነ-ገደቡ በኋላ ለሚከፍሉ ተማሪዎች የሚጨመር የቅጣት ገንዘብ መጠን።</span>
            </div>

            <button 
              type="submit" 
              disabled={isSavingPenalty}
              style={{
                padding: '12px 20px',
                backgroundColor: '#10b981',
                color: '#ffffff',
                border: 'none',
                borderRadius: '10px',
                fontWeight: '800',
                fontSize: '13.5px',
                cursor: 'pointer',
                marginTop: '10px',
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)'
              }}
            >
              {isSavingPenalty ? 'በማስቀመጥ ላይ...' : '💾 የቅጣት ህጉን አስቀምጥ (Save Rules)'}
            </button>
          </form>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════ */}
      {/* ─── STUDENT FINANCIAL DOSSIER MODAL ─── */}
      {/* ══════════════════════════════════════════════════════════════ */}
      {selectedStudentForDossier && (
        <div style={customStyles.modalBackdrop} onClick={() => setSelectedStudentForDossier(null)}>
          <div 
            style={{ 
              ...customStyles.modalContainer, 
              maxWidth: '720px',
              padding: '24px'
            }} 
            onClick={e => e.stopPropagation()}
          >
            {/* Dossier Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: '14px', marginBottom: '18px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '17.5px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Receipt size={20} color="#0284c7" />
                  የተማሪ የክፍያ ማህደር (Student Financial Dossier)
                </h3>
                <span style={{ fontSize: '12px', color: '#64748b' }}>
                  {selectedStudentForDossier.fullName} • ID: {selectedStudentForDossier.id}
                </span>
              </div>
              <button 
                onClick={() => setSelectedStudentForDossier(null)} 
                style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            {/* Financial Overview Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px', marginBottom: '20px' }}>
              <div style={{ backgroundColor: '#f8fafc', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 'bold' }}>ወርሃዊ ክፍያ</span>
                <div style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a', marginTop: '2px' }}>
                  Br {selectedStudentForDossier.fees?.monthlyFee || 0}
                </div>
              </div>

              <div style={{ backgroundColor: '#ecfdf5', padding: '12px', borderRadius: '10px', border: '1px solid #a7f3d0', textAlign: 'center' }}>
                <span style={{ fontSize: '11px', color: '#065f46', fontWeight: 'bold' }}>የተከፈለ ጠቅላላ</span>
                <div style={{ fontSize: '16px', fontWeight: '800', color: '#059669', marginTop: '2px' }}>
                  Br {selectedStudentForDossier.fees?.totalPaid || 0}
                </div>
              </div>

              <div style={{ backgroundColor: '#fef2f2', padding: '12px', borderRadius: '10px', border: '1px solid #fecaca', textAlign: 'center' }}>
                <span style={{ fontSize: '11px', color: '#991b1b', fontWeight: 'bold' }}>ያልተከፈለ ቀሪ ዕዳ</span>
                <div style={{ fontSize: '16px', fontWeight: '800', color: '#dc2626', marginTop: '2px' }}>
                  Br {selectedStudentForDossier.fees?.totalDebt || 0}
                </div>
              </div>

              <div style={{ backgroundColor: '#faf5ff', padding: '12px', borderRadius: '10px', border: '1px solid #e9d5ff', textAlign: 'center' }}>
                <span style={{ fontSize: '11px', color: '#7e22ce', fontWeight: 'bold' }}>ቅድመ-ክፍያ (Advance)</span>
                <div style={{ fontSize: '16px', fontWeight: '800', color: '#9333ea', marginTop: '2px' }}>
                  Br {selectedStudentForDossier.fees?.advancePayment || 0}
                </div>
              </div>
            </div>

            {/* Ethiopian Academic Months Matrix */}
            <div style={{ marginBottom: '22px' }}>
              <h4 style={{ margin: '0 0 10px', fontSize: '13.5px', fontWeight: '800', color: '#334155' }}>
                📅 የ 2018 ዓ.ም የ 10 ወራት የትምህርት ክፍያ ሁኔታ (Academic Months Matrix)
              </h4>

              {(() => {
                const months = ['መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት', 'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ'];
                const debt = parseFloat(selectedStudentForDossier.fees?.totalDebt || 0);
                const monthly = parseFloat(selectedStudentForDossier.fees?.monthlyFee || 1);
                const unpaidCount = debt > 0 ? Math.min(10, Math.ceil(debt / monthly)) : 0;
                const currentMonthName = getCurrentEthMonthName() || 'መስከረም';
                const currentMonthIdx = Math.max(0, months.indexOf(currentMonthName));

                return (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '8px' }}>
                    {months.map((m, idx) => {
                      let status = 'upcoming'; // 'paid', 'unpaid', 'upcoming'

                      if (idx <= currentMonthIdx) {
                        // Months up to current month
                        const fromEnd = currentMonthIdx - idx;
                        if (fromEnd < unpaidCount) {
                          status = 'unpaid';
                        } else {
                          status = 'paid';
                        }
                      } else {
                        status = 'upcoming';
                      }

                      return (
                        <div
                          key={m}
                          style={{
                            padding: '8px 10px',
                            borderRadius: '8px',
                            textAlign: 'center',
                            border: status === 'paid' 
                              ? '1px solid #a7f3d0' 
                              : status === 'unpaid' 
                                ? '1px solid #fca5a5' 
                                : '1px solid #e2e8f0',
                            backgroundColor: status === 'paid' 
                              ? '#ecfdf5' 
                              : status === 'unpaid' 
                                ? '#fef2f2' 
                                : '#f8fafc'
                          }}
                        >
                          <div style={{ fontSize: '12px', fontWeight: '700', color: '#1e293b' }}>{m}</div>
                          <div style={{ 
                            fontSize: '10px', 
                            fontWeight: '800', 
                            marginTop: '2px',
                            color: status === 'paid' ? '#047857' : status === 'unpaid' ? '#b91c1c' : '#94a3b8' 
                          }}>
                            {status === 'paid' ? '✓ የተከፈለ' : status === 'unpaid' ? '⚠️ ዕዳ' : '⚪ ወደፊት'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            {/* Payment Receipts History for this Student */}
            <div>
              <h4 style={{ margin: '0 0 10px', fontSize: '13.5px', fontWeight: '800', color: '#334155' }}>
                🧾 የቅርብ የክፍያ ደረሰኞች (Payment Receipts History)
              </h4>

              {(() => {
                const sPayments = paymentsHistory.filter(p => p.studentId === selectedStudentForDossier.id);
                if (sPayments.length === 0) {
                  return (
                    <div style={{ textAlign: 'center', padding: '20px', backgroundColor: '#f8fafc', borderRadius: '10px', color: '#94a3b8', fontSize: '12.5px' }}>
                      ለዚህ ተማሪ እስካሁን የተመዘገበ የክፍያ ደረሰኝ የለም።
                    </div>
                  );
                }

                return (
                  <div style={{ maxHeight: '180px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '10px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                      <thead style={{ backgroundColor: '#f8fafc' }}>
                        <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                          <th style={{ padding: '8px 12px', color: '#475569' }}>ቀን</th>
                          <th style={{ padding: '8px 12px', color: '#475569' }}>ደረሰኝ #</th>
                          <th style={{ padding: '8px 12px', color: '#475569' }}>የተከፈለው መጠን</th>
                          <th style={{ padding: '8px 12px', color: '#475569' }}>አይነት</th>
                          <th style={{ padding: '8px 12px', color: '#475569' }}>ሁኔታ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sPayments.map((pay, i) => (
                          <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '8px 12px', color: '#64748b' }}>{pay.date ? pay.date.substring(0, 10) : 'N/A'}</td>
                            <td style={{ padding: '8px 12px', fontWeight: '700', fontFamily: 'monospace' }}>{pay.receiptNumber || pay.id?.substring(0, 8)}</td>
                            <td style={{ padding: '8px 12px', fontWeight: '800', color: '#059669' }}>Br {parseFloat(pay.amount || 0).toLocaleString()}</td>
                            <td style={{ padding: '8px 12px', textTransform: 'capitalize' }}>{pay.method || 'Cash'}</td>
                            <td style={{ padding: '8px 12px' }}>
                              <span style={{ 
                                backgroundColor: pay.status === 'voided' ? '#fee2e2' : '#ecfdf5', 
                                color: pay.status === 'voided' ? '#b91c1c' : '#047857',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                fontSize: '10px',
                                fontWeight: 'bold'
                              }}>
                                {pay.status === 'voided' ? 'የተሰረዘ' : 'ትክክለኛ'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>

            {/* Modal Actions Footer */}
            <div style={{ display: 'flex', gap: '10px', marginTop: '22px', borderTop: '1px solid #f1f5f9', paddingTop: '16px' }}>
              <button
                onClick={() => setSelectedStudentForDossier(null)}
                style={{
                  flex: 1,
                  padding: '11px',
                  backgroundColor: '#f1f5f9',
                  color: '#475569',
                  border: 'none',
                  borderRadius: '10px',
                  fontWeight: '700',
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                ዝጋ (Close)
              </button>

              {(selectedStudentForDossier.fees?.totalDebt || 0) > 0 && (
                <button
                  onClick={() => {
                    handleSendSingleReminder(selectedStudentForDossier);
                  }}
                  style={{
                    flex: 1.5,
                    padding: '11px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    fontWeight: '800',
                    fontSize: '13px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  <Smartphone size={15} />
                  <span>ለወላጅ በሞባይል ፑሽ ማሳሰቢያ ላክ</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════ */}
      {/* ─── MASS FEE REMINDER MODAL ─── */}
      {/* ══════════════════════════════════════════════════════════════ */}
      {showReminderModal && (
        <div style={customStyles.modalBackdrop} onClick={() => setShowReminderModal(false)}>
          <div style={{ ...customStyles.modalContainer, maxWidth: '520px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: '12px', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                📢 የጅምላ ክፍያ ማሳሰቢያ መላኪያ ({selectedDebtors.length} ተማሪዎች)
              </h3>
              <button onClick={() => setShowReminderModal(false)} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: '#64748b' }}>✕</button>
            </div>

            <form onSubmit={handleSendFeeReminders} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={customStyles.inputLabel}>የማሳሰቢያ መልዕክት (የራስዎን መልዕክት መጻፍ ይችላሉ)</label>
                <textarea 
                  rows="4" 
                  value={customReminderMsg}
                  onChange={(e) => setCustomReminderMsg(e.target.value)}
                  placeholder="ባዶ ከተዉት፡ 'ውድ ወላጅ፣ የተማሪ ቀሪ ዕዳ የመክፈያ ጊዜው ደርሷል።' የሚለው በራስ-ሰር ይላካል።"
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '13px',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              {/* Presets */}
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {[
                  "ውድ ወላጅ፣ የዚህ ወር የትምህርት ክፍያ የመክፈያ ቀን ዛሬ ያበቃል።",
                  "ውድ ወላጅ፣ እባክዎ ያልተከፈለ የትምህርት ክፍያ ቀሪ ዕዳዎን ያጠናቁ።"
                ].map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCustomReminderMsg(preset)}
                    style={{
                      backgroundColor: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      borderRadius: '6px',
                      padding: '4px 8px',
                      fontSize: '11px',
                      cursor: 'pointer',
                      color: '#334155'
                    }}
                  >
                    ⚡ {preset.substring(0, 30)}...
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  style={{
                    flex: 1,
                    padding: '12px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    fontWeight: '800',
                    fontSize: '13px',
                    cursor: isSubmitting ? 'not-allowed' : 'pointer'
                  }}
                >
                  {isSubmitting ? 'በመላክ ላይ...' : '🚀 አሁኑኑ በሞባይል ፑሽ ላክ'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowReminderModal(false)}
                  style={{
                    flex: 1,
                    padding: '12px',
                    backgroundColor: '#f1f5f9',
                    color: '#475569',
                    border: 'none',
                    borderRadius: '10px',
                    fontWeight: '700',
                    fontSize: '13px',
                    cursor: 'pointer'
                  }}
                >
                  ሰርዝ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════ */}
      {/* ─── EC INVOICING MODAL ─── */}
      {/* ══════════════════════════════════════════════════════════════ */}
      {showInvoiceModal && (
        <div style={customStyles.modalBackdrop} onClick={() => setShowInvoiceModal(false)}>
          <div style={{ ...customStyles.modalContainer, maxWidth: '480px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: '12px', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                🧾 የወርሃዊ ክፍያ መጠየቂያ ማመንጫ (EC Invoicing)
              </h3>
              <button onClick={() => setShowInvoiceModal(false)} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: '#64748b' }}>✕</button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={customStyles.inputLabel}>የክፍያ ወር (Ethiopian Academic Month)</label>
                <select 
                  value={selectedInvoiceMonth}
                  onChange={(e) => setSelectedInvoiceMonth(e.target.value)}
                  style={customStyles.input}
                >
                  {ETHIOPIAN_ACADEMIC_MONTHS.map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={customStyles.inputLabel}>የትምህርት ዘመን (Ethiopian Year)</label>
                <input 
                  type="number" 
                  value={selectedInvoiceYear} 
                  onChange={(e) => setSelectedInvoiceYear(e.target.value)}
                  style={customStyles.input} 
                />
              </div>

              <div style={{ backgroundColor: '#eff6ff', padding: '12px', borderRadius: '8px', border: '1px solid #bfdbfe', fontSize: '12.5px', color: '#1e40af' }}>
                ℹ️ ይህ እርምጃ ለሁሉም ተማሪዎች የወርሃዊ ክፍያቸውን መጠን ወደ ቀሪ ዕዳቸው ይደምራል (ቅድመ-ክፍያ ካላቸው ደግሞ በቅድሚያ ይቀነሳል)።
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleGenerateMonthlyInvoices()}
                  style={{
                    flex: 1,
                    padding: '12px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    fontWeight: '800',
                    fontSize: '13px',
                    cursor: isSubmitting ? 'not-allowed' : 'pointer'
                  }}
                >
                  {isSubmitting ? 'ሂሳብ በማመንጨት ላይ...' : '🧾 ሂሳቡን አመንጭ'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowInvoiceModal(false)}
                  style={{
                    flex: 1,
                    padding: '12px',
                    backgroundColor: '#f1f5f9',
                    color: '#475569',
                    border: 'none',
                    borderRadius: '10px',
                    fontWeight: '700',
                    fontSize: '13px',
                    cursor: 'pointer'
                  }}
                >
                  ሰርዝ
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════ */}
      {/* ─── DIRECTOR VOID PAYMENT MODAL ─── */}
      {/* ══════════════════════════════════════════════════════════════ */}
      {showDirectorVoidModal && selectedPaymentToVoid && (
        <div style={customStyles.modalBackdrop} onClick={() => setShowDirectorVoidModal(false)}>
          <div style={{ ...customStyles.modalContainer, maxWidth: '480px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: '12px', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#ef4444' }}>
                🚫 ክፍያ ማሰረዣ (Director Void Authorization)
              </h3>
              <button onClick={() => setShowDirectorVoidModal(false)} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: '#64748b' }}>✕</button>
            </div>

            <form onSubmit={handleDirectorVoidPayment} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ backgroundColor: '#fef2f2', padding: '12px', borderRadius: '8px', border: '1px solid #fecaca', fontSize: '13px' }}>
                <strong>የተማሪ ስም:</strong> {selectedPaymentToVoid.studentName}<br/>
                <strong>የክፍያ መጠን:</strong> Br {selectedPaymentToVoid.amount}<br/>
                <strong>ደረሰኝ #:</strong> {selectedPaymentToVoid.receiptNumber || selectedPaymentToVoid.id}
              </div>

              {voidError && (
                <div style={{ color: '#ef4444', fontSize: '12.5px', fontWeight: 'bold' }}>
                  ⚠️ {voidError}
                </div>
              )}

              <div>
                <label style={customStyles.inputLabel}>የማሰረዣ ምክንያት (Reason) *</label>
                <input 
                  type="text" 
                  placeholder="ምሳሌ፡ በስህተት የገባ ወይም የካሸር ጥፋት" 
                  value={directorVoidReason}
                  onChange={(e) => setDirectorVoidReason(e.target.value)}
                  required 
                  style={customStyles.input}
                />
              </div>

              <div>
                <label style={customStyles.inputLabel}>የዳይሬክተር ሚስጥር ቁጥር (PIN) *</label>
                <input 
                  type="password" 
                  placeholder="የእርስዎን ፒን ያስገቡ" 
                  value={directorPinInput}
                  onChange={(e) => setDirectorPinInput(e.target.value)}
                  required 
                  style={customStyles.input}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  style={{
                    flex: 1,
                    padding: '12px',
                    backgroundColor: '#ef4444',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    fontWeight: '800',
                    fontSize: '13px',
                    cursor: isSubmitting ? 'not-allowed' : 'pointer'
                  }}
                >
                  {isSubmitting ? 'በማሰረዝ ላይ...' : '🚫 ክፍያውን ሰርዝ (Void)'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowDirectorVoidModal(false)}
                  style={{
                    flex: 1,
                    padding: '12px',
                    backgroundColor: '#f1f5f9',
                    color: '#475569',
                    border: 'none',
                    borderRadius: '10px',
                    fontWeight: '700',
                    fontSize: '13px',
                    cursor: 'pointer'
                  }}
                >
                  ተመለስ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════ */}
      {/* ─── REGISTER CASHIER MODAL ─── */}
      {/* ══════════════════════════════════════════════════════════════ */}
      {showCashierModal && (
        <div style={customStyles.modalBackdrop} onClick={() => setShowCashierModal(false)}>
          <div style={{ ...customStyles.modalContainer, maxWidth: '480px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: '12px', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                ➕ አዲስ ካሸር መመዝገቢያ (Register Cashier)
              </h3>
              <button onClick={() => setShowCashierModal(false)} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: '#64748b' }}>✕</button>
            </div>

            <form onSubmit={handleRegisterCashier} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {cashierError && (
                <div style={{ color: '#ef4444', fontSize: '12.5px', fontWeight: 'bold' }}>
                  ⚠️ {cashierError}
                </div>
              )}

              <div>
                <label style={customStyles.inputLabel}>የካሸሩ ሙሉ ስም *</label>
                <input 
                  type="text" 
                  placeholder="ምሳሌ፡ አልማዝ ታደሰ" 
                  value={cashierName}
                  onChange={(e) => setCashierName(e.target.value)}
                  required 
                  style={customStyles.input}
                />
              </div>

              <div>
                <label style={customStyles.inputLabel}>የካሸሩ ስልክ ቁጥር (Login Phone) *</label>
                <input 
                  type="text" 
                  placeholder="09... ወይም +251..." 
                  value={cashierPhone}
                  onChange={(e) => setCashierPhone(e.target.value)}
                  required 
                  style={customStyles.input}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  style={{
                    flex: 1,
                    padding: '12px',
                    backgroundColor: '#10b981',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    fontWeight: '800',
                    fontSize: '13px',
                    cursor: isSubmitting ? 'not-allowed' : 'pointer'
                  }}
                >
                  {isSubmitting ? 'በመመዝገብ ላይ...' : 'ካሸሩን መዝግብ እና ፒን ፍጠር'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowCashierModal(false)}
                  style={{
                    flex: 1,
                    padding: '12px',
                    backgroundColor: '#f1f5f9',
                    color: '#475569',
                    border: 'none',
                    borderRadius: '10px',
                    fontWeight: '700',
                    fontSize: '13px',
                    cursor: 'pointer'
                  }}
                >
                  ሰርዝ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── NEW CASHIER CREDENTIALS MODAL ─── */}
      {newCashierCreds && (
        <div style={customStyles.modalBackdrop}>
          <div style={{ ...customStyles.modalContainer, maxWidth: '440px' }}>
            <h3 style={{ margin: '0 0 12px', color: '#10b981', fontSize: '18px', fontWeight: '800' }}>
              ✅ ካሸሩ በተሳካ ሁኔታ ተመዝግቧል!
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 16px' }}>
              እባክዎ እነዚህን መረጃዎች ለካሸሩ ያስረክቡ፡
            </p>

            <div style={{ backgroundColor: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
              <div><strong>ስም:</strong> {newCashierCreds.name}</div>
              <div><strong>ስልክ:</strong> {newCashierCreds.phone}</div>
              <div><strong>የመግቢያ ፖርታል:</strong> <a href={newCashierCreds.link} target="_blank" rel="noreferrer" style={{ color: '#0284c7' }}>{newCashierCreds.link}</a></div>
            </div>

            <button
              onClick={() => {
                const credMsg = `የካሸር ፖርታል መግቢያ:\nስልክ: ${newCashierCreds.phone}\nሊንክ: ${newCashierCreds.link}`;
                copyToClipboard(credMsg, 'all');
              }}
              style={{
                width: '100%',
                padding: '10px',
                backgroundColor: '#0284c7',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontWeight: '700',
                fontSize: '13px',
                cursor: 'pointer',
                marginTop: '14px'
              }}
            >
              {copiedField === 'all' ? '✓ ተገልብጧል' : '📋 መረጃውን ሙሉ ለሙሉ ኮፒ አድርግ'}
            </button>

            <button
              onClick={() => setNewCashierCreds(null)}
              style={{
                width: '100%',
                padding: '10px',
                backgroundColor: '#f1f5f9',
                color: '#475569',
                border: 'none',
                borderRadius: '8px',
                fontWeight: '700',
                fontSize: '13px',
                cursor: 'pointer',
                marginTop: '8px'
              }}
            >
              ጨርስ (Done)
            </button>
          </div>
        </div>
      )}

    </div>
  );
}

// ─── STYLES ───
const customStyles = {
  hudCard: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    padding: '18px 20px',
    border: '1px solid #e2e8f0',
    boxShadow: '0 4px 16px -4px rgba(15, 23, 42, 0.05)',
    display: 'flex',
    flexDirection: 'column',
    gap: '6px'
  },
  hudCardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  hudLabel: {
    fontSize: '12px',
    fontWeight: '700',
    color: '#64748b'
  },
  hudIconBox: {
    width: '32px',
    height: '32px',
    borderRadius: '8px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  hudValue: {
    fontSize: '22px',
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: '-0.5px'
  },
  hudSubtitle: {
    fontSize: '11px',
    color: '#94a3b8'
  },
  inputLabel: {
    display: 'block',
    fontSize: '12px',
    fontWeight: '700',
    color: '#475569',
    marginBottom: '5px'
  },
  input: {
    width: '100%',
    padding: '9px 12px',
    borderRadius: '9px',
    border: '1px solid #cbd5e1',
    fontSize: '13px',
    outline: 'none',
    boxSizing: 'border-box'
  },
  modalBackdrop: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    backdropFilter: 'blur(3px)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1100,
    padding: '20px'
  },
  modalContainer: {
    backgroundColor: '#ffffff',
    borderRadius: '18px',
    padding: '24px',
    width: '100%',
    maxHeight: '90vh',
    overflowY: 'auto',
    boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
    animation: 'fadeIn 0.2s ease-out'
  }
};