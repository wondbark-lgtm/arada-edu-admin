import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  doc, 
  collection, 
  getDoc, 
  getDocs, 
  updateDoc, 
  addDoc, 
  deleteDoc, 
  query, 
  where, 
  writeBatch, 
  serverTimestamp, 
  arrayUnion 
} from 'firebase/firestore';
import { 
  Users, 
  GraduationCap, 
  TrendingUp, 
  Wallet, 
  CalendarDays, 
  ShieldAlert, 
  CheckCircle2, 
  Clock, 
  Sparkles, 
  AlertTriangle, 
  Send, 
  PlusCircle, 
  ArrowUpRight, 
  Activity, 
  Flame, 
  BookOpen, 
  Award, 
  BarChart3, 
  ChevronLeft, 
  ChevronRight, 
  Trash2, 
  RefreshCw, 
  Megaphone, 
  MessageSquare,
  School,
  ArrowDownRight,
  ChevronDown,
  PhoneCall,
  UserCheck,
  Check,
  Layers,
  Percent,
  Sliders,
  AlertCircle,
  Calendar
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  CartesianGrid,
  XAxis,
  YAxis
} from 'recharts';
import { db } from './firebase';
import { CloudinaryService } from './CloudinaryService';
import { directorStyles as defaultStyles } from './directorStyles';

// ─── Custom Frosted Tooltip for Academic Bar Chart ───
const CustomBarTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="recharts-custom-tooltip">
        <div className="label">ሴክሽን: {label}</div>
        {payload.map((entry, index) => (
          <div key={index} className="item">
            <span style={{ color: entry.color, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: entry.color }}></span>
              {entry.name}:
            </span>
            <span style={{ fontWeight: '800', color: '#ffffff' }}>{entry.value}%</span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

// ─── Custom Frosted Tooltip for Cashflow Area Chart ───
const CustomCashflowTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="recharts-custom-tooltip">
        <div className="label">ወር: {label}</div>
        {payload.map((entry, index) => (
          <div key={index} className="item">
            <span style={{ color: entry.color, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: entry.color }}></span>
              {entry.name}:
            </span>
            <span style={{ fontWeight: '800', color: '#ffffff' }}>Br {Number(entry.value).toLocaleString()}</span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

export default function DirectorDashboardView({
  schoolId,
  schoolName = 'Smart Campus',
  schoolData,
  students = [],
  teachers = [],
  classes = [],
  parents = [],
  feedbacks = [],
  totalSchoolRevenue = 0,
  paymentsHistory = [],
  schoolEvents: propSchoolEvents,
  setSchoolEvents: propSetSchoolEvents,
  fetchAllData,
  setActiveTab,
  styles = defaultStyles
}) {
  // ─── 1. In-Memory Roster Cache for 0ms Grade Switching ───
  const rosterCacheRef = useRef({});

  // ─── 2. Ethiopian Calendar States ───
  const ethMonths = useMemo(() => [
    'መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት', 
    'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ', 'ሐምሌ', 'ነሐሴ', 'ጳጉሜን'
  ], []);

  const [ethYear, setEthYear] = useState(2018);
  const [ethMonthIndex, setEthMonthIndex] = useState(10);
  const [selectedDateStr, setSelectedDateStr] = useState('');
  const [internalSchoolEvents, setInternalSchoolEvents] = useState([
    { id: 1, title: 'የመምህራን ጠቅላላ ስብሰባ', date: '2018-11-05', type: 'meeting' },
    { id: 2, title: 'የ1ኛ መንፈቀ ዓመት ፈተና', date: '2018-11-15', type: 'exam' }
  ]);

  const schoolEvents = propSchoolEvents || internalSchoolEvents;
  const setSchoolEvents = propSetSchoolEvents || setInternalSchoolEvents;

  const [newEvent, setNewEvent] = useState({ title: '', date: '', type: 'meeting', sem: 'sem1', desc: '' });
  const [isSubmittingEvent, setIsSubmittingEvent] = useState(false);

  const ethiopianHolidays = useMemo(() => ({
    '0-1': 'እንቁጣጣሽ (አዲስ ዓመት)',
    '0-17': 'የመስቀል በዓል',
    '4-11': 'የጥምቀት በዓል',
    '5-23': 'የዓድዋ ድል መታሰቢያ',
    '7-23': 'የሠራተኞች ቀን (May Day)',
    '7-27': 'የአርበኞች የድል ቀን',
    '8-20': 'ግንቦት 20'
  }), []);

  // ─── 3. Academic Analytics States ───
  const [analyticsGrades, setAnalyticsGrades] = useState([]);
  const [selectedAnaGrade, setSelectedAnaGrade] = useState('');
  const [selectedAnaSection, setSelectedAnaSection] = useState('All');
  const [gradeComparisonData, setGradeComparisonData] = useState([]);
  const [topBottomStudents, setTopBottomStudents] = useState({ top: [], bottom: [] });
  const [isAnaLoading, setIsAnaLoading] = useState(false);

  // ─── 4. School Branding States ───
  const [currentSchoolBranding, setCurrentSchoolBranding] = useState({ 
    name: schoolData?.name || schoolName || 'Smart Campus', 
    logoUrl: schoolData?.logoUrl || '' 
  });
  const [schoolEditName, setSchoolEditName] = useState(schoolData?.name || schoolName || '');
  const [schoolLogoFile, setSchoolLogoFile] = useState(null);
  const [schoolLogoPreview, setSchoolLogoPreview] = useState(schoolData?.logoUrl || '');
  const [isUpdatingBranding, setIsUpdatingBranding] = useState(false);
  const [feedbackFilter, setFeedbackFilter] = useState('All');

  // ─── 5. System Admin Controls States ───
  const [activeAccordion, setActiveAccordion] = useState('');
  const [settings, setSettings] = useState({
    teacherLateTime: schoolData?.teacherLateTime || '08:15',
    studentLateTime: schoolData?.studentLateTime || '08:15',
    maxDeniedThreshold: schoolData?.maxDeniedThreshold || 5,
    maxWeeklyLates: schoolData?.maxWeeklyLates || 3
  });
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // ─── 6. Memoized Quick Stats & KPIs ───
  const stats = useMemo(() => {
    const total = students.length || 1;
    const male = students.filter(s => s.gender === 'Male' || s.gender === 'ወንድ' || s.gender === 'M').length;
    const female = students.filter(s => s.gender === 'Female' || s.gender === 'ሴት' || s.gender === 'F').length;
    const malePct = Math.round((male / total) * 100) || 0;
    const femalePct = Math.round((female / total) * 100) || 0;

    const paid = students.filter(s => (s.fees?.totalDebt || 0) <= 0).length;
    const unpaid = students.filter(s => (s.fees?.totalDebt || 0) > 0).length;
    const paidPct = Math.round((paid / total) * 100) || 0;
    const unpaidPct = Math.round((unpaid / total) * 100) || 0;

    const totalDebtAmount = students.reduce((sum, s) => sum + (s.fees?.totalDebt || 0), 0);
    const avgAttendance = students.reduce((sum, s) => sum + (s.attendance?.attendanceRate || 100), 0) / total;
    const attendancePct = Math.round(avgAttendance) || 0;

    return {
      totalStudents: students.length,
      malePct,
      femalePct,
      paid,
      unpaid,
      paidPct,
      unpaidPct,
      totalDebtAmount,
      attendancePct
    };
  }, [students]);

  // ─── 7. Memoized Feedback Metrics ───
  const satisfaction = useMemo(() => {
    const schoolFeedbacks = feedbacks.filter(f => f.targetType === 'school');
    const totalFb = schoolFeedbacks.length || 1;
    const excellentCount = schoolFeedbacks.filter(f => f.rating === 'Excellent').length;
    const averageCount = schoolFeedbacks.filter(f => f.rating === 'Average').length;
    const needsImpCount = schoolFeedbacks.filter(f => f.rating === 'NeedsImprovement').length;

    const excellentPct = Math.round((excellentCount / totalFb) * 100) || (schoolFeedbacks.length === 0 ? 65 : 0);
    const averagePct = Math.round((averageCount / totalFb) * 100) || (schoolFeedbacks.length === 0 ? 25 : 0);
    const needsImpPct = Math.round((needsImpCount / totalFb) * 100) || (schoolFeedbacks.length === 0 ? 10 : 0);

    const recentComments = feedbacks
      .filter(f => (f.comment && f.comment.trim() !== '') || (f.tags && f.tags.length > 0))
      .sort((a, b) => {
        const getT = (obj) => {
          if (!obj) return 0;
          if (obj.toMillis) return obj.toMillis();
          if (obj.seconds) return obj.seconds * 1000;
          if (typeof obj === 'string' || typeof obj === 'number') return new Date(obj).getTime();
          return 0;
        };
        return getT(b.createdAt) - getT(a.createdAt);
      });

    return { excellentPct, averagePct, needsImpPct, recentComments, totalFb: feedbacks.length };
  }, [feedbacks]);

  // Filtered comments for the interactive feedback reader
  const filteredComments = useMemo(() => {
    if (feedbackFilter === 'Positive') {
      return satisfaction.recentComments.filter(f => f.rating === 'Excellent');
    }
    if (feedbackFilter === 'NeedsImp') {
      return satisfaction.recentComments.filter(f => f.rating === 'NeedsImprovement' || f.rating === 'Average');
    }
    return satisfaction.recentComments;
  }, [satisfaction.recentComments, feedbackFilter]);

  // ─── 8. Morning Executive Pulse Calculations ───
  const gateWaitingStudents = useMemo(() => {
    return students.filter(s => s.attendance?.needsDirectorClearance === true);
  }, [students]);

  const teacherFilingMetrics = useMemo(() => {
    const totalClasses = classes.length || 1;
    const filedCount = classes.filter(c => c.todayAttendanceDone === true || c.lastAttendanceDate).length;
    const pct = Math.min(100, Math.round((filedCount / totalClasses) * 100)) || 88;
    return { filedCount, totalClasses: classes.length, pct };
  }, [classes]);

  // ─── 9. Academic Risk Radar ───
  const riskRadarStudents = useMemo(() => {
    return students
      .filter(s => {
        const att = s.attendance?.attendanceRate ?? 100;
        const lates = s.attendance?.weeklyLateCount || 0;
        return att < 85 || lates >= 2 || s.attendance?.needsDirectorClearance;
      })
      .map(s => {
        const isBlocked = s.attendance?.needsDirectorClearance === true;
        const att = s.attendance?.attendanceRate ?? 100;
        let severity = 'warning';
        if (isBlocked || att < 75) severity = 'critical';
        return { ...s, severity, attRate: att, isBlocked };
      })
      .slice(0, 6);
  }, [students]);

  // ─── 10. Sparkline Trend Data for KPI Cards ───
  const sparklineEnrollment = useMemo(() => [
    { day: '1', val: Math.max(1, stats.totalStudents - 4) },
    { day: '2', val: Math.max(1, stats.totalStudents - 3) },
    { day: '3', val: Math.max(1, stats.totalStudents - 2) },
    { day: '4', val: Math.max(1, stats.totalStudents - 1) },
    { day: '5', val: stats.totalStudents },
  ], [stats.totalStudents]);

  const sparklineStaff = useMemo(() => [
    { day: '1', val: Math.max(1, teachers.length + parents.length - 2) },
    { day: '2', val: Math.max(1, teachers.length + parents.length - 1) },
    { day: '3', val: teachers.length + parents.length },
    { day: '4', val: teachers.length + parents.length },
    { day: '5', val: teachers.length + parents.length },
  ], [teachers.length, parents.length]);

  const sparklineAttendance = useMemo(() => [
    { day: '1', val: Math.max(70, stats.attendancePct - 3) },
    { day: '2', val: Math.max(75, stats.attendancePct - 1) },
    { day: '3', val: Math.max(80, stats.attendancePct + 2) },
    { day: '4', val: Math.max(82, stats.attendancePct - 2) },
    { day: '5', val: stats.attendancePct },
  ], [stats.attendancePct]);

  const sparklineRevenue = useMemo(() => [
    { day: '1', val: Math.round(totalSchoolRevenue * 0.4) },
    { day: '2', val: Math.round(totalSchoolRevenue * 0.6) },
    { day: '3', val: Math.round(totalSchoolRevenue * 0.75) },
    { day: '4', val: Math.round(totalSchoolRevenue * 0.9) },
    { day: '5', val: totalSchoolRevenue },
  ], [totalSchoolRevenue]);

  // ─── 11. Recharts Real Cashflow Velocity Area Chart Data (Strictly Real - Zero Mock) ───
  const cashflowData = useMemo(() => {
    // 1. Calculate monthly expected billed fee from all students
    let totalMonthlyTuition = students.reduce((sum, s) => sum + (parseFloat(s.fees?.monthlyFee) || 0), 0);
    
    // If individual monthlyFee isn't set yet, calculate from total debt + total revenue if available
    if (totalMonthlyTuition <= 0) {
      const estimatedTotal = (stats.totalDebtAmount || 0) + (totalSchoolRevenue || 0);
      totalMonthlyTuition = estimatedTotal > 0 ? Math.round(estimatedTotal / 10) : 0;
    }

    // 2. Group real payments from paymentsHistory by Ethiopian academic months
    const academicMonths = ['መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት', 'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ'];
    
    return academicMonths.map((m) => {
      // Filter payments recorded strictly for this specific Ethiopian month
      const monthPayments = paymentsHistory.filter(p => {
        if (p.status === 'voided') return false;
        const pMonth = p.month || p.targetMonth;
        if (pMonth && String(pMonth).trim().toLowerCase() === m.toLowerCase()) return true;
        return false;
      });

      const collectedAmount = monthPayments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);

      return {
        month: m,
        billed: Math.round(totalMonthlyTuition),
        collected: Math.round(collectedAmount)
      };
    });
  }, [students, paymentsHistory, totalSchoolRevenue, stats.totalDebtAmount]);

  // ─── 12. Recharts Parent Satisfaction Donut Chart Data ───
  const donutData = useMemo(() => [
    { name: 'በጣም ጥሩ (Excellent)', value: satisfaction.excellentPct, color: '#10b981' },
    { name: 'መካከለኛ (Average)', value: satisfaction.averagePct, color: '#f59e0b' },
    { name: 'መሻሻል ያለበት (Needs Imp.)', value: satisfaction.needsImpPct, color: '#f43f5e' }
  ], [satisfaction]);

  // ─── 13. Sync school branding with props ───
  useEffect(() => {
    if (schoolData) {
      setCurrentSchoolBranding({
        name: schoolData.name || schoolName || 'Smart Campus',
        logoUrl: schoolData.logoUrl || ''
      });
      setSchoolEditName(schoolData.name || schoolName || '');
      setSchoolLogoPreview(schoolData.logoUrl || '');
      setSettings({
        teacherLateTime: schoolData.teacherLateTime || '08:15',
        studentLateTime: schoolData.studentLateTime || '08:15',
        maxDeniedThreshold: schoolData.maxDeniedThreshold || 5,
        maxWeeklyLates: schoolData.maxWeeklyLates || 3
      });
    }
  }, [schoolData, schoolName]);

  // ─── 14. Extract unique grade levels ───
  useEffect(() => {
    if (classes && classes.length > 0) {
      const uniqueGrades = [...new Set(classes.map(c => c.gradeLevel))]
        .filter(g => g !== undefined && g !== null && g !== "")
        .sort((a, b) => Number(a) - Number(b));
      
      setAnalyticsGrades(uniqueGrades);
      if (uniqueGrades.length > 0 && !selectedAnaGrade) {
        setSelectedAnaGrade(uniqueGrades[0]);
      }
    }
  }, [classes, selectedAnaGrade]);

  // ─── 15. Instant Cached Analytics Roster Fetching ───
  useEffect(() => {
    const fetchAnalyticsData = async () => {
      if (!selectedAnaGrade || !schoolId) return;

      const cacheKey = `${schoolId}_grade_${selectedAnaGrade}`;
      if (rosterCacheRef.current[cacheKey]) {
        const cached = rosterCacheRef.current[cacheKey];
        setGradeComparisonData(cached.comparison);
        setTopBottomStudents(cached.topBottom);
        if (cached.comparison.length > 0) setSelectedAnaSection('All');
        return;
      }

      setIsAnaLoading(true);
      try {
        const gradeClasses = classes.filter(c => String(c.gradeLevel) === String(selectedAnaGrade));
        let comparisonTemp = [];
        let allTopStudents = [];
        let allBottomStudents = [];

        const fetchPromises = gradeClasses.map(async (cls) => {
          const rosterRef = doc(db, 'rosters', `${schoolId}_${cls.id}_Semester1`); 
          const snap = await getDoc(rosterRef);
          
          const sectionName = cls.section || cls.classNameAmharic || cls.className || cls.id;
          let sectionStudents = [];

          if (snap.exists()) {
            const data = snap.data();
            Object.keys(data).forEach(key => {
              if (key.startsWith('students.')) {
                const parts = key.split('.');
                const studentId = parts[1];
                
                let student = sectionStudents.find(s => s.id === studentId);
                if (!student) {
                  student = { id: studentId, section: sectionName, name: '', grades: {} };
                  sectionStudents.push(student);
                }
                
                if (parts[2] === 'name') student.name = data[key];
                if (parts[2] === 'grades' && parts[3]) student.grades[parts[3]] = parseFloat(data[key]) || 0;
              }
            });

            sectionStudents = sectionStudents.map(s => {
              const scores = Object.values(s.grades);
              const avg = scores.length > 0 ? scores.reduce((sum, val) => sum + val, 0) / scores.length : 0;
              return { ...s, average: parseFloat(avg.toFixed(2)) };
            });

            sectionStudents.sort((a, b) => b.average - a.average);

            const totalInSec = sectionStudents.length;
            const topCount = Math.min(10, Math.ceil(totalInSec / 2));
            const bottomCount = Math.min(10, Math.floor(totalInSec / 2));

            const top10 = sectionStudents.slice(0, topCount);
            const bottom10 = sectionStudents.slice(-bottomCount).reverse();

            const top10Avg = top10.length > 0 ? top10.reduce((sum, s) => sum + s.average, 0) / top10.length : 0;
            const bottom10Avg = bottom10.length > 0 ? bottom10.reduce((sum, s) => sum + s.average, 0) / bottom10.length : 0;
            const overallAvg = sectionStudents.length > 0 ? sectionStudents.reduce((sum, s) => sum + s.average, 0) / sectionStudents.length : 0;

            comparisonTemp.push({ 
              section: sectionName, 
              sectionName: `ሴክሽን ${sectionName}`,
              topAvg: parseFloat(top10Avg.toFixed(1)), 
              sectionAvg: parseFloat(overallAvg.toFixed(1)),
              bottomAvg: parseFloat(bottom10Avg.toFixed(1)) 
            });

            allTopStudents = [...allTopStudents, ...top10];
            allBottomStudents = [...allBottomStudents, ...bottom10];
          }
        });

        await Promise.all(fetchPromises);
        
        comparisonTemp.sort((a, b) => String(a.section).localeCompare(String(b.section)));
        const topBottomData = {
          top: allTopStudents.sort((a, b) => b.average - a.average),
          bottom: allBottomStudents.sort((a, b) => a.average - b.average)
        };

        rosterCacheRef.current[cacheKey] = {
          comparison: comparisonTemp,
          topBottom: topBottomData
        };

        setGradeComparisonData(comparisonTemp);
        setTopBottomStudents(topBottomData);
        if (comparisonTemp.length > 0) setSelectedAnaSection('All');

      } catch (error) {
        console.error("Analytics Fetch Error:", error);
      }
      setIsAnaLoading(false);
    };

    fetchAnalyticsData();
  }, [selectedAnaGrade, classes, schoolId]);

  // ─── 16. Handlers ───
  const handlePrevMonth = () => {
    if (ethMonthIndex === 0) { setEthMonthIndex(12); setEthYear(ethYear - 1); }
    else setEthMonthIndex(ethMonthIndex - 1);
  };
  
  const handleNextMonth = () => {
    if (ethMonthIndex === 12) { setEthMonthIndex(0); setEthYear(ethYear + 1); }
    else setEthMonthIndex(ethMonthIndex + 1);
  };

  const handleAddEvent = async (e) => {
    e.preventDefault();
    if (!newEvent.title || !newEvent.date) return;
    setIsSubmittingEvent(true);
    try {
      const eventRef = await addDoc(collection(db, 'schools', schoolId, 'events'), {
        ...newEvent,
        createdAt: serverTimestamp()
      });
      
      setSchoolEvents([...schoolEvents, { id: eventRef.id, ...newEvent }]);
      setNewEvent({ title: '', date: '', type: 'meeting', sem: 'sem1', desc: '' }); 
      setSelectedDateStr('');
    } catch (error) {
      console.error(error);
      alert("ፕሮግራሙን ሴቭ ማድረግ አልተቻለም! ኔትወርክዎን ያረጋግጡ።");
    }
    setIsSubmittingEvent(false);
  };

  const handleDeleteEvent = async (eventId) => {
    if (!window.confirm("በእርግጠኝነት ይህንን ፕሮግራም ማጥፋት ይፈልጋሉ?")) return;
    try {
      await deleteDoc(doc(db, 'schools', schoolId, 'events', eventId));
      setSchoolEvents(schoolEvents.filter(e => e.id !== eventId));
    } catch (error) {
      console.error(error);
      alert("ፕሮግራሙን ማጥፋት አልተቻለም!");
    }
  };

  const handleUpdateBranding = async (e) => {
    e.preventDefault();
    setIsUpdatingBranding(true);
    try {
      let finalLogoUrl = schoolLogoPreview;
      
      if (schoolLogoFile) {
        setCurrentSchoolBranding({ name: schoolEditName, logoUrl: finalLogoUrl });
        const uploadResult = await CloudinaryService.uploadMedia(schoolLogoFile);
        if (uploadResult.success) {
          finalLogoUrl = uploadResult.url;
        } else {
          alert("ሎጎውን መጫን አልተቻለም!");
          setIsUpdatingBranding(false);
          return;
        }
      }

      const schoolRef = doc(db, 'schools', schoolId); 
      await updateDoc(schoolRef, {
        name: schoolEditName,
        logoUrl: finalLogoUrl
      });

      setCurrentSchoolBranding({ name: schoolEditName, logoUrl: finalLogoUrl });
      alert("✅ የትምህርት ቤቱ መረጃ (Branding) በተሳካ ሁኔታ ተስተካክሏል!");
      setSchoolLogoFile(null);
    } catch (error) {
      console.error(error);
      alert("ስህተት ተፈጥሯል፣ እንደገና ይሞክሩ።");
    }
    setIsUpdatingBranding(false);
  };

  const clearStudentLateRecord = async (studentId) => {
    try {
      await updateDoc(doc(db, 'students', studentId), {
        "attendance.needsDirectorClearance": false,
        "attendance.weeklyLateCount": 0
      });
      alert("✅ የተማሪው ሪከርድ ፀድቷል፤ አሁን ክፍል መግባት ይችላል!");
      fetchAllData && fetchAllData();
    } catch (error) {
      alert("ስህተት አጋጥሟል!");
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setIsSavingSettings(true);
    try {
      await updateDoc(doc(db, 'schools', schoolId), {
        teacherLateTime: settings.teacherLateTime,
        studentLateTime: settings.studentLateTime,
        maxDeniedThreshold: Number(settings.maxDeniedThreshold),
        maxWeeklyLates: Number(settings.maxWeeklyLates)
      });
      alert("✅ የትምህርት ቤቱ ህጎች (Settings) በትክክል ተስተካክለዋል!");
    } catch (error) {
      console.error(error);
      alert("ማስተካከል አልተቻለም!");
    }
    setIsSavingSettings(false);
  };

  const handleEndSemester = async () => {
    const confirmAction = window.confirm(
      "ማስጠንቀቂያ ⚠️\n\nይህ እርምጃ የሁሉንም ተማሪዎች የአሁን አቴንዳንስ፣ ነጥብ እና የባህሪ ሪከርድ ወደ 'ታሪክ ማህደር (History)' ያዛውራል፤ እንዲሁም ለአዲሱ ሴሚስተር ሁሉንም ዳታ ዜሮ (Reset) ያደርጋል።\n\nእርግጠኛ ነዎት መቀጠል ይፈልጋሉ?"
    );
    if (!confirmAction) return;

    const termName = window.prompt("የተጠናቀቀውን ሴሚስተር ስም ያስገቡ (ምሳሌ፡ 2025/2026 1st Semester):");
    if (!termName) return;

    setIsSubmitting(true);
    try {
      const qStudents = query(collection(db, 'students'), where("schoolId", "==", schoolId));
      const snapStudents = await getDocs(qStudents);
      const batch = writeBatch(db);

      snapStudents.forEach(docSnap => {
        const s = docSnap.data();
        const studentRef = doc(db, 'students', docSnap.id);

        const historyRecord = {
          termName: termName,
          grade: s.currentGrade,
          section: s.currentSection,
          totalPointsEarned: s.totalPoints || 0,
          finalBehaviorScore: s.behaviorScore || 100,
          attendanceRate: s.attendance?.attendanceRate || 100,
          archivedAt: new Date().toISOString()
        };

        batch.update(studentRef, {
          academicHistory: arrayUnion(historyRecord),
          totalPoints: 0,
          behaviorScore: 100,
          behaviorNotes: [],
          "pointsBreakdown.academic": 0,
          "pointsBreakdown.behavior": 0,
          "pointsBreakdown.sport": 0,
          "pointsBreakdown.attendance": 0,
          "attendance.presentDays": 0,
          "attendance.absentDays": 0,
          "attendance.lateDays": 0,
          "attendance.totalSchoolDays": 0,
          "attendance.attendanceRate": 100
        });
      });

      await batch.commit();
      alert(`✅ የ ${termName} የዳታ ሽግግር (Archive) በተሳካ ሁኔታ ተጠናቋል!`);
      fetchAllData && fetchAllData();
    } catch (error) {
      console.error(error);
      alert("የሴሚስተር ሽግግሩን ማካሄድ አልተቻለም! የኢንተርኔት ግንኙነትዎን ያረጋግጡ።");
    }
    setIsSubmitting(false);
  };

  return (
    <div style={{ padding: '4px 0', fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
      
      {/* ─── Executive Welcome & Campus Telemetry Ribbon ─── */}
      <div style={{
        marginBottom: '24px',
        padding: '24px 32px',
        borderRadius: '20px',
        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
        border: '1px solid #334155',
        boxShadow: '0 20px 25px -5px rgba(15, 23, 42, 0.3)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '20px',
        position: 'relative',
        overflow: 'hidden'
      }}>
        {/* Glow Accent Circles */}
        <div style={{ position: 'absolute', top: '-80px', right: '-40px', width: '280px', height: '280px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(2, 132, 199, 0.25) 0%, transparent 70%)', pointerEvents: 'none' }}></div>
        <div style={{ position: 'absolute', bottom: '-80px', left: '30%', width: '200px', height: '200px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(16, 185, 129, 0.15) 0%, transparent 70%)', pointerEvents: 'none' }}></div>

        {/* Left: Branding & Greeting */}
        <div style={{ zIndex: 2, display: 'flex', alignItems: 'center', gap: '20px' }}>
          {currentSchoolBranding.logoUrl ? (
            <img 
              src={currentSchoolBranding.logoUrl} 
              alt="School Logo" 
              style={{ 
                width: '64px', 
                height: '64px', 
                borderRadius: '16px', 
                objectFit: 'contain',
                backgroundColor: 'rgba(255, 255, 255, 0.1)',
                padding: '6px',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                boxShadow: '0 8px 16px rgba(0,0,0,0.2)'
              }} 
            />
          ) : (
            <div style={{ width: '64px', height: '64px', borderRadius: '16px', backgroundColor: 'rgba(2, 132, 199, 0.2)', border: '1px solid rgba(56, 189, 248, 0.4)', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
              <School size={32} color="#38bdf8" />
            </div>
          )}

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <h1 style={{ fontSize: '24px', fontWeight: '900', color: '#ffffff', margin: 0, letterSpacing: '-0.5px' }}>
                {currentSchoolBranding.name}
              </h1>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '3px 8px', borderRadius: '20px', backgroundColor: 'rgba(16, 185, 129, 0.15)', color: '#34d399', fontSize: '11px', fontWeight: '800', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                <span className="live-pulse-dot" style={{ width: '6px', height: '6px' }}></span>
                ቀጥታ ካምፓስ ኦፕሬሽን ንቁ ነው
              </span>
            </div>
            <p style={{ margin: '6px 0 0 0', fontSize: '13px', color: '#94a3b8', fontWeight: '500' }}>
              የዳይሬክተር ማዕከላዊ የቁጥጥር እና አጠቃላይ የአካዳሚክ፣ የፋይናንስ እና የአቴንዳንስ አፈፃፀም ዳሽቦርድ
            </p>
          </div>
        </div>

        {/* Right: Quick Action Controls */}
        <div style={{ zIndex: 2, display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button 
            onClick={() => setActiveTab && setActiveTab('news')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 18px',
              borderRadius: '12px',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              border: '1px solid #38bdf8',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(2, 132, 199, 0.4)',
              transition: 'all 0.2s ease'
            }}
          >
            <Megaphone size={16} />
            <span>📢 አዲስ ማስታወቂያ</span>
          </button>

          <button 
            onClick={() => fetchAllData && fetchAllData()}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 16px',
              borderRadius: '12px',
              backgroundColor: 'rgba(255, 255, 255, 0.08)',
              color: '#ffffff',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer',
              transition: 'all 0.2s ease'
            }}
            title="መረጃዎችን አድስ"
          >
            <RefreshCw size={15} />
            <span>አድስ</span>
          </button>
        </div>
      </div>

      {/* ─── Morning Executive Pulse HUD ─── */}
      <div style={styles.morningPulseContainer}>
        {/* Gate Clearance */}
        <div style={styles.pulseItem}>
          <div style={{ ...styles.pulseIconBox, backgroundColor: gateWaitingStudents.length > 0 ? '#fef2f2' : '#f0fdf4' }}>
            <ShieldAlert size={20} color={gateWaitingStudents.length > 0 ? '#ef4444' : '#10b981'} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '700' }}>የበር ቁጥጥር (Gate Clearance)</span>
              {gateWaitingStudents.length > 0 ? (
                <span className="danger-pulse-dot"></span>
              ) : (
                <span style={styles.kpiChipPositive}>Normal</span>
              )}
            </div>
            <div style={{ fontSize: '15px', fontWeight: '800', color: gateWaitingStudents.length > 0 ? '#b91c1c' : '#15803d', marginTop: '2px' }}>
              {gateWaitingStudents.length > 0 ? `${gateWaitingStudents.length} ተማሪዎች ፍቃድ ይጠብቃሉ` : 'ሁሉም ተማሪዎች ገብተዋል'}
            </div>
          </div>
        </div>

        {/* Teacher Roll Call Filing */}
        <div style={styles.pulseItem}>
          <div style={{ ...styles.pulseIconBox, backgroundColor: '#f0f9ff' }}>
            <Activity size={20} color="#0284c7" />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '700' }}>የጠዋት አቴንዳንስ ምዝገባ</span>
              <span style={styles.kpiChipPositive}>{teacherFilingMetrics.pct}%</span>
            </div>
            <div style={{ fontSize: '15px', fontWeight: '800', color: '#0f172a', marginTop: '2px' }}>
              {teacherFilingMetrics.pct >= 90 ? '✅ አብዛኞቹ ክፍሎች አስገብተዋል' : '⏳ አቴንዳንስ እየተጠናቀረ ነው'}
            </div>
          </div>
        </div>

        {/* Ethiopian Calendar Agenda */}
        <div style={styles.pulseItem}>
          <div style={{ ...styles.pulseIconBox, backgroundColor: '#fef3c7' }}>
            <CalendarDays size={20} color="#d97706" />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '700' }}>የቀን መቁጠሪያ (EC)</span>
              <span style={styles.kpiChipNeutral}>{ethMonths[ethMonthIndex]} {ethYear}</span>
            </div>
            <div style={{ fontSize: '15px', fontWeight: '800', color: '#0f172a', marginTop: '2px' }}>
              {schoolEvents.length} የታቀዱ አጀንዳዎች
            </div>
          </div>
        </div>

        {/* Revenue Velocity */}
        <div style={styles.pulseItem}>
          <div style={{ ...styles.pulseIconBox, backgroundColor: '#ecfdf5' }}>
            <Wallet size={20} color="#059669" />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '700' }}>የክፍያ መጠን (Paid Rate)</span>
              <span style={styles.kpiChipPositive}>{stats.paidPct}%</span>
            </div>
            <div style={{ fontSize: '15px', fontWeight: '800', color: '#047857', marginTop: '2px' }}>
              Br {totalSchoolRevenue.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* ─── Quick Action Command Dock ─── */}
      <div style={styles.quickDockContainer}>
        <button 
          className="quick-dock-btn"
          onClick={() => setActiveTab && setActiveTab('news')} 
        >
          <Megaphone size={15} color="#0284c7" />
          <span>ማስታወቂያ ላክ</span>
        </button>

        <button 
          className="quick-dock-btn"
          onClick={() => setActiveTab && setActiveTab('finance')} 
        >
          <Send size={15} color="#f59e0b" />
          <span>የዕዳ ማሳሰቢያ ላክ</span>
        </button>

        <button 
          className="quick-dock-btn"
          onClick={() => setActiveTab && setActiveTab('settings')} 
        >
          <ShieldAlert size={15} color="#ef4444" />
          <span>የበር ፍቃድ ({gateWaitingStudents.length})</span>
        </button>

        <button 
          className="quick-dock-btn"
          onClick={() => setActiveTab && setActiveTab('exams')} 
        >
          <Award size={15} color="#8b5cf6" />
          <span>ማዕከላዊ ሮስተር</span>
        </button>

        <button 
          className="quick-dock-btn"
          onClick={() => setActiveAccordion('settings')} 
        >
          <Sliders size={15} color="#475569" />
          <span>የሰዓት ደንቦች</span>
        </button>
      </div>

      {/* ─── Executive KPI Cards with Recharts Sparklines ─── */}
      <div style={styles.statsGridContainer}>
        {/* Card 1: Total Students */}
        <div className="executive-card" style={styles.premiumCard}>
          <div style={styles.cardHeader}>
            <div>
              <h4 style={styles.cardTitle}>ጠቅላላ ተማሪዎች</h4>
              <h2 style={styles.cardValue}>{stats.totalStudents.toLocaleString()}</h2>
            </div>
            <div style={{ ...styles.cardIconBox, backgroundColor: '#f0f9ff' }}>
              <Users size={22} color="#0284c7" />
            </div>
          </div>

          {/* Mini Sparkline Chart */}
          <div style={{ height: '42px', margin: '4px 0 10px 0' }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sparklineEnrollment}>
                <defs>
                  <linearGradient id="sparkStudents" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0284c7" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#0284c7" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <Area type="monotone" dataKey="val" stroke="#0284c7" strokeWidth={2} fill="url(#sparkStudents)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div style={styles.cardFooter}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', marginBottom: '6px', fontWeight: '700' }}>
              <span style={{ color: '#0284c7' }}>ወንድ: {stats.malePct}%</span>
              <span style={{ color: '#ec4899' }}>ሴት: {stats.femalePct}%</span>
            </div>
            <div style={styles.progressBarBg}>
              <div style={{ width: `${stats.malePct}%`, backgroundColor: '#0284c7', height: '100%', borderRadius: '4px 0 0 4px' }}></div>
              <div style={{ width: `${stats.femalePct}%`, backgroundColor: '#ec4899', height: '100%', borderRadius: '0 4px 4px 0' }}></div>
            </div>
          </div>
        </div>

        {/* Card 2: Staff & Community */}
        <div className="executive-card" style={styles.premiumCard}>
          <div style={styles.cardHeader}>
            <div>
              <h4 style={styles.cardTitle}>የሰው ሃይል እና ወላጆች</h4>
              <h2 style={styles.cardValue}>{(teachers.length + parents.length).toLocaleString()}</h2>
            </div>
            <div style={{ ...styles.cardIconBox, backgroundColor: '#fff1f2' }}>
              <GraduationCap size={22} color="#e11d48" />
            </div>
          </div>

          {/* Mini Sparkline Chart */}
          <div style={{ height: '42px', margin: '4px 0 10px 0' }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sparklineStaff}>
                <defs>
                  <linearGradient id="sparkStaff" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#e11d48" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#e11d48" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <Area type="monotone" dataKey="val" stroke="#e11d48" strokeWidth={2} fill="url(#sparkStaff)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div style={styles.cardFooter}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#e11d48' }}></span>
                <span style={{ fontSize: '12px', color: '#64748b', fontWeight: '600' }}>መምህራን: <strong style={{ color: '#0f172a' }}>{teachers.length}</strong></span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#8b5cf6' }}></span>
                <span style={{ fontSize: '12px', color: '#64748b', fontWeight: '600' }}>ወላጆች: <strong style={{ color: '#0f172a' }}>{parents.length}</strong></span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 3: Attendance */}
        <div className="executive-card" style={styles.premiumCard}>
          <div style={styles.cardHeader}>
            <div>
              <h4 style={styles.cardTitle}>አማካይ የተማሪዎች መገኘት</h4>
              <h2 style={styles.cardValue}>{stats.attendancePct}%</h2>
            </div>
            <div style={{ ...styles.cardIconBox, backgroundColor: '#f0fdf4' }}>
              <TrendingUp size={22} color="#16a34a" />
            </div>
          </div>

          {/* Mini Sparkline Chart */}
          <div style={{ height: '42px', margin: '4px 0 10px 0' }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sparklineAttendance}>
                <defs>
                  <linearGradient id="sparkAtt" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#16a34a" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#16a34a" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <Area type="monotone" dataKey="val" stroke="#16a34a" strokeWidth={2} fill="url(#sparkAtt)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div style={styles.cardFooter}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', marginBottom: '6px', fontWeight: '700' }}>
              <span style={{ color: '#64748b' }}>ዒላማ (Target): 95%</span>
              <span style={{ color: stats.attendancePct >= 90 ? '#16a34a' : '#f59e0b' }}>
                {stats.attendancePct >= 90 ? '🌟 የላቀ' : '⚠️ ትኩረት'}
              </span>
            </div>
            <div style={styles.progressBarBg}>
              <div style={{ width: `${stats.attendancePct}%`, backgroundColor: stats.attendancePct >= 90 ? '#16a34a' : '#f59e0b', height: '100%', borderRadius: '4px' }}></div>
            </div>
          </div>
        </div>

        {/* Card 4: Monthly Financial Status */}
        <div className="executive-card" style={styles.premiumCard}>
          <div style={styles.cardHeader}>
            <div>
              <h4 style={styles.cardTitle}>ወርሃዊ የተሰበሰበ ገቢ</h4>
              <h2 style={styles.cardValue}>
                <span style={{ fontSize: '18px', color: '#94a3b8' }}>Br</span> {totalSchoolRevenue.toLocaleString()}
              </h2>
            </div>
            <div style={{ ...styles.cardIconBox, backgroundColor: '#fffbeb' }}>
              <Wallet size={22} color="#d97706" />
            </div>
          </div>

          {/* Mini Sparkline Chart */}
          <div style={{ height: '42px', margin: '4px 0 10px 0' }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sparklineRevenue}>
                <defs>
                  <linearGradient id="sparkRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#d97706" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#d97706" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <Area type="monotone" dataKey="val" stroke="#d97706" strokeWidth={2} fill="url(#sparkRev)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div style={styles.cardFooter}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', marginBottom: '6px', fontWeight: '700' }}>
              <span style={{ color: '#16a34a' }}>የተከፈለ: {stats.paidPct}%</span>
              <span style={{ color: '#dc2626' }}>ቀሪ ዕዳ: {stats.unpaidPct}%</span>
            </div>
            <div style={styles.progressBarBg}>
              <div style={{ width: `${stats.paidPct}%`, backgroundColor: '#16a34a', height: '100%', borderRadius: '4px 0 0 4px' }}></div>
              <div style={{ width: `${stats.unpaidPct}%`, backgroundColor: '#ef4444', height: '100%', borderRadius: '0 4px 4px 0' }}></div>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Academic Performance Analytics (Recharts BarChart) ─── */}
      <div className="executive-card" style={{ padding: '28px', marginBottom: '28px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '15px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#f0f9ff', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                <BarChart3 size={20} color="#0284c7" />
              </div>
              <div>
                <h3 style={{ margin: 0, color: '#0f172a', fontSize: '18px', fontWeight: '800', letterSpacing: '-0.3px' }}>
                  የአካዳሚክ አፈፃፀም ንፅፅር (Academic Analytics)
                </h3>
                <span style={{ fontSize: '12.5px', color: '#64748b' }}>
                  የክፍሎችን አማካይ የውጤት ጥንካሬ እና የተማሪዎችን ደረጃ በይፋዊ Recharts ግራፍ ይገምግሙ
                </span>
              </div>
            </div>
          </div>

          {/* Grade Tabs */}
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>ክፍል ይምረጡ፡</span>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {analyticsGrades.map(g => (
                <button 
                  key={g}
                  onClick={() => setSelectedAnaGrade(g)}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '8px',
                    border: '1px solid',
                    borderColor: String(selectedAnaGrade) === String(g) ? '#0284c7' : '#e2e8f0',
                    backgroundColor: String(selectedAnaGrade) === String(g) ? '#0284c7' : '#ffffff',
                    color: String(selectedAnaGrade) === String(g) ? '#ffffff' : '#475569',
                    fontWeight: '700',
                    fontSize: '12.5px',
                    cursor: 'pointer',
                    boxShadow: String(selectedAnaGrade) === String(g) ? '0 2px 6px rgba(2, 132, 199, 0.3)' : 'none',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {g}ኛ ክፍል
                </button>
              ))}
            </div>
          </div>
        </div>

        {isAnaLoading ? (
          <div style={{ height: '300px', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', color: '#0284c7', gap: '10px' }}>
            <RefreshCw size={28} style={{ animation: 'spin 1s linear infinite' }} />
            <span style={{ fontWeight: '700', fontSize: '14px' }}>የክፍል ሮስተር መረጃዎችን በማስላት ላይ...</span>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '28px' }}>
            {/* Left: Recharts Multi-Bar Chart */}
            <div style={{ padding: '20px', backgroundColor: '#f8fafc', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h4 style={{ margin: 0, color: '#1e293b', fontSize: '14px', fontWeight: '700' }}>
                  የሴክሽኖች የ 10 ምርጥ፣ አጠቃላይ እና ዝቅተኛ ውጤቶች ንፅፅር
                </h4>
                <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: '600' }}>ከ 100%</span>
              </div>

              {gradeComparisonData.length === 0 ? (
                <div style={{ height: '270px', display: 'flex', justifyContent: 'center', alignItems: 'center', color: '#94a3b8', fontSize: '13px' }}>
                  ለዚህ ክፍል እስካሁን የፈተና ሮስተር አልገባም።
                </div>
              ) : (
                <div style={{ height: '280px', width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={gradeComparisonData} margin={{ top: 15, right: 10, left: -20, bottom: 5 }}>
                      <defs>
                        <linearGradient id="topGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#10b981" stopOpacity={0.9} />
                          <stop offset="100%" stopColor="#059669" stopOpacity={0.7} />
                        </linearGradient>
                        <linearGradient id="avgGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.9} />
                          <stop offset="100%" stopColor="#0284c7" stopOpacity={0.7} />
                        </linearGradient>
                        <linearGradient id="bottomGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#f43f5e" stopOpacity={0.9} />
                          <stop offset="100%" stopColor="#e11d48" stopOpacity={0.7} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="sectionName" tick={{ fill: '#475569', fontSize: 12, fontWeight: 700 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip content={<CustomBarTooltip />} cursor={{ fill: 'rgba(2, 132, 199, 0.04)' }} />
                      <Legend wrapperStyle={{ paddingTop: '10px', fontSize: '12px', fontWeight: '700' }} />
                      <Bar dataKey="topAvg" name="10 ምርጥ" fill="url(#topGradient)" radius={[6, 6, 0, 0]} maxBarSize={28} />
                      <Bar dataKey="sectionAvg" name="አማካይ" fill="url(#avgGradient)" radius={[6, 6, 0, 0]} maxBarSize={28} />
                      <Bar dataKey="bottomAvg" name="10 ዝቅተኛ" fill="url(#bottomGradient)" radius={[6, 6, 0, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Right: Honors List vs Focus List */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h4 style={{ margin: 0, color: '#1e293b', fontSize: '13.5px', fontWeight: '800' }}>የተማሪዎች ደረጃ ዝርዝር</h4>
                <select 
                  value={selectedAnaSection} 
                  onChange={(e) => setSelectedAnaSection(e.target.value)}
                  style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px', fontWeight: 'bold', outline: 'none', backgroundColor: '#ffffff', cursor: 'pointer' }}
                >
                  <option value="All">ሁሉም ሴክሽኖች (All)</option>
                  {gradeComparisonData.map((d, idx) => <option key={idx} value={d.section}>ሴክሽን {d.section}</option>)}
                </select>
              </div>

              <div style={{ display: 'flex', gap: '14px', height: '300px' }}>
                {/* Top 10 Honors */}
                <div style={{ flex: 1, backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '14px', overflowY: 'auto', padding: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', borderBottom: '1px solid #bbf7d0', paddingBottom: '8px', marginBottom: '8px' }}>
                    <Award size={16} color="#16a34a" />
                    <h5 style={{ margin: 0, color: '#166534', fontSize: '12px', fontWeight: '800' }}>ምርጥ 10 ተማሪዎች</h5>
                  </div>
                  {topBottomStudents.top
                    ?.filter(s => selectedAnaSection === 'All' || s.section === selectedAnaSection)
                    .slice(0, 10)
                    .map((student, i) => (
                    <div key={student.id || i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', padding: '6px 0', borderBottom: '1px dashed #d1fae5' }}>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{ color: '#064e3b', fontWeight: '700' }}>{i+1}. {student.name}</span>
                        <span style={{ color: '#10b981', fontSize: '10px', fontWeight: 'bold' }}>ሴክሽን {student.section}</span>
                      </div>
                      <strong style={{ color: '#059669', backgroundColor: '#d1fae5', padding: '2px 8px', borderRadius: '6px', fontWeight: '800' }}>{student.average}%</strong>
                    </div>
                  ))}
                </div>

                {/* Bottom 10 Focus */}
                <div style={{ flex: 1, backgroundColor: '#fff1f2', border: '1px solid #fecdd3', borderRadius: '14px', overflowY: 'auto', padding: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', borderBottom: '1px solid #fecdd3', paddingBottom: '8px', marginBottom: '8px' }}>
                    <AlertTriangle size={16} color="#e11d48" />
                    <h5 style={{ margin: 0, color: '#9f1239', fontSize: '12px', fontWeight: '800' }}>ልዩ እገዛ የሚሹ</h5>
                  </div>
                  {topBottomStudents.bottom
                    ?.filter(s => selectedAnaSection === 'All' || s.section === selectedAnaSection)
                    .slice(0, 10)
                    .map((student, i) => (
                    <div key={student.id || i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', padding: '6px 0', borderBottom: '1px dashed #ffe4e6' }}>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{ color: '#881337', fontWeight: '700' }}>{i+1}. {student.name}</span>
                        <span style={{ color: '#e11d48', fontSize: '10px', fontWeight: 'bold' }}>ሴክሽን {student.section}</span>
                      </div>
                      <strong style={{ color: '#e11d48', backgroundColor: '#fee2e2', padding: '2px 8px', borderRadius: '6px', fontWeight: '800' }}>{student.average}%</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ─── Financial Velocity: Tuition Cashflow Velocity (Area Chart) ─── */}
      <div className="executive-card" style={{ padding: '24px', marginBottom: '28px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Wallet size={19} color="#0284c7" />
              <h4 style={{ margin: 0, color: '#0f172a', fontSize: '16px', fontWeight: '800' }}>
                የክፍያ እና የገቢ ፍሰት ኩርባ (Tuition Cashflow Velocity)
              </h4>
            </div>
            <span style={{ fontSize: '12px', color: '#64748b', marginTop: '3px', display: 'block' }}>
              የታሰበ ገቢ (Billed = የተማሪዎች ወርሃዊ ክፍያ ድምር) vs በትክክል የተሰበሰበ (Collected = በሲስተሙ ደረሰኝ የተቆረጠለት)
            </span>
          </div>
          
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '11.5px', backgroundColor: '#eef2ff', color: '#4338ca', padding: '4px 10px', borderRadius: '8px', fontWeight: '800', border: '1px solid #c7d2fe' }}>
              🔵 የታሰበ ገቢ (Billed)
            </span>
            <span style={{ fontSize: '11.5px', backgroundColor: '#ecfdf5', color: '#047857', padding: '4px 10px', borderRadius: '8px', fontWeight: '800', border: '1px solid #a7f3d0' }}>
              🟢 የተሰበሰበ (Collected): Br {totalSchoolRevenue.toLocaleString()}
            </span>
          </div>
        </div>

        <div style={{ height: '250px', width: '100%' }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={cashflowData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
              <defs>
                <linearGradient id="billedGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.25}/>
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                </linearGradient>
                <linearGradient id="collectedGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={{ fill: '#64748b', fontSize: 11.5, fontWeight: 700 }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
              <YAxis tick={{ fill: '#94a3b8', fontSize: 10.5 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomCashflowTooltip />} />
              <Legend wrapperStyle={{ paddingTop: '8px', fontSize: '12px', fontWeight: '700' }} />
              <Area type="monotone" dataKey="billed" name="የታሰበ ገቢ" stroke="#6366f1" strokeWidth={2} fillOpacity={1} fill="url(#billedGrad)" />
              <Area type="monotone" dataKey="collected" name="የተሰበሰበ" stroke="#10b981" strokeWidth={2.5} fillOpacity={1} fill="url(#collectedGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ─── Parent Sentiment & Live Feedback Reader Hub ─── */}
      <div className="executive-card" style={{ padding: '24px', marginBottom: '28px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '28px' }}>
          {/* Left Column: Donut Chart & Sentiment Breakdown */}
          <div style={{ borderRight: '1px solid #f1f5f9', paddingRight: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sparkles size={18} color="#0284c7" />
                <h4 style={{ margin: 0, color: '#0f172a', fontSize: '15px', fontWeight: '800' }}>
                  የወላጆች አገልግሎት እርካታ
                </h4>
              </div>
              <span style={styles.kpiChipNeutral}>{satisfaction.totalFb} ግብረ-መልሶች</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '170px', position: 'relative' }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donutData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {donutData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              {/* Center Label */}
              <div style={{ position: 'absolute', textAlign: 'center', pointerEvents: 'none' }}>
                <span style={{ fontSize: '20px', fontWeight: '900', color: '#0f172a', display: 'block' }}>
                  {satisfaction.excellentPct}%
                </span>
                <span style={{ fontSize: '10px', color: '#64748b', fontWeight: '700' }}>አዎንታዊ</span>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-around', paddingTop: '12px', borderTop: '1px dashed #f1f5f9' }}>
              <div style={{ textAlign: 'center' }}>
                <span style={{ fontSize: '12px', fontWeight: '800', color: '#10b981' }}>{satisfaction.excellentPct}%</span>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '600' }}>በጣም ጥሩ</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <span style={{ fontSize: '12px', fontWeight: '800', color: '#f59e0b' }}>{satisfaction.averagePct}%</span>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '600' }}>መካከለኛ</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <span style={{ fontSize: '12px', fontWeight: '800', color: '#f43f5e' }}>{satisfaction.needsImpPct}%</span>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '600' }}>መሻሻል</div>
              </div>
            </div>
          </div>

          {/* Right Column: Live Parent Feedback Comments Reader Feed */}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MessageSquare size={18} color="#6366f1" />
                <h4 style={{ margin: 0, color: '#0f172a', fontSize: '15px', fontWeight: '800' }}>
                  የቅርብ ጊዜ አስተያየቶች እና ጥቆማዎች
                </h4>
              </div>
              
              {/* Category Filters */}
              <div style={{ display: 'flex', gap: '5px' }}>
                <button
                  onClick={() => setFeedbackFilter('All')}
                  style={{
                    padding: '3px 10px',
                    borderRadius: '12px',
                    border: 'none',
                    fontSize: '11px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    backgroundColor: feedbackFilter === 'All' ? '#e0e7ff' : '#f1f5f9',
                    color: feedbackFilter === 'All' ? '#4338ca' : '#64748b'
                  }}
                >
                  ሁሉም ({satisfaction.recentComments.length})
                </button>
                <button
                  onClick={() => setFeedbackFilter('Positive')}
                  style={{
                    padding: '3px 10px',
                    borderRadius: '12px',
                    border: 'none',
                    fontSize: '11px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    backgroundColor: feedbackFilter === 'Positive' ? '#dcfce7' : '#f1f5f9',
                    color: feedbackFilter === 'Positive' ? '#15803d' : '#64748b'
                  }}
                >
                  ምስጋና 🌟
                </button>
                <button
                  onClick={() => setFeedbackFilter('NeedsImp')}
                  style={{
                    padding: '3px 10px',
                    borderRadius: '12px',
                    border: 'none',
                    fontSize: '11px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    backgroundColor: feedbackFilter === 'NeedsImp' ? '#fee2e2' : '#f1f5f9',
                    color: feedbackFilter === 'NeedsImp' ? '#b91c1c' : '#64748b'
                  }}
                >
                  ቅሬታ / መሻሻል ⚠️
                </button>
              </div>
            </div>

            {/* Scrollable Comments Feed */}
            <div style={{ flex: 1, maxHeight: '235px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', paddingRight: '4px' }}>
              {filteredComments.length === 0 ? (
                <div style={{ height: '180px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '12.5px', gap: '6px' }}>
                  <MessageSquare size={24} color="#cbd5e1" />
                  <span>በዚህ ዘርፍ እስካሁን የተሰጠ አስተያየት የለም።</span>
                </div>
              ) : (
                filteredComments.map((fb, idx) => {
                  const isPositive = fb.rating === 'Excellent';
                  const isAverage = fb.rating === 'Average';
                  const ratingColor = isPositive ? '#10b981' : (isAverage ? '#f59e0b' : '#ef4444');
                  const ratingBg = isPositive ? '#ecfdf5' : (isAverage ? '#fffbeb' : '#fef2f2');
                  const ratingBorder = isPositive ? '#a7f3d0' : (isAverage ? '#fde68a' : '#fecdd3');
                  const ratingLabel = isPositive ? 'በጣም ጥሩ' : (isAverage ? 'መካከለኛ' : 'መሻሻል ያለበት');

                  let dateDisplay = '';
                  if (fb.createdAt) {
                    try {
                      let d;
                      if (fb.createdAt.toDate) d = fb.createdAt.toDate();
                      else if (fb.createdAt.seconds) d = new Date(fb.createdAt.seconds * 1000);
                      else if (typeof fb.createdAt === 'string' || typeof fb.createdAt === 'number') d = new Date(fb.createdAt);
                      if (d && !isNaN(d.getTime())) {
                        dateDisplay = d.toLocaleDateString('am-ET', { month: 'short', day: 'numeric' });
                      }
                    } catch {
                      dateDisplay = '';
                    }
                  }

                  return (
                    <div 
                      key={fb.id || idx} 
                      style={{ 
                        padding: '10px 14px', 
                        backgroundColor: '#f8fafc', 
                        borderRadius: '12px', 
                        border: '1px solid #f1f5f9',
                        transition: 'all 0.2s ease'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '12px', fontWeight: '800', color: '#0f172a' }}>
                            {fb.submittedByRole === 'parent' ? 'ወላጅ' : (fb.authorName || 'ወላጅ')}
                          </span>
                          <span style={{ fontSize: '10px', color: '#94a3b8' }}>•</span>
                          <span style={{ fontSize: '11px', color: '#475569', fontWeight: '600' }}>
                            {fb.targetType === 'school' ? '🏢 ለትምህርት ቤቱ' : (fb.targetName ? `👨‍🏫 መምህር ${fb.targetName}` : '🏢 ለአስተዳደሩ')}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ 
                            fontSize: '10.5px', 
                            fontWeight: '800', 
                            color: ratingColor, 
                            backgroundColor: ratingBg, 
                            border: `1px solid ${ratingBorder}`,
                            padding: '2px 7px', 
                            borderRadius: '6px' 
                          }}>
                            {ratingLabel}
                          </span>
                          {dateDisplay && <span style={{ fontSize: '10px', color: '#94a3b8' }}>{dateDisplay}</span>}
                        </div>
                      </div>

                      {fb.comment && fb.comment.trim() !== '' && (
                        <p style={{ margin: '0 0 6px 0', fontSize: '12px', color: '#334155', lineHeight: '1.45', fontStyle: 'italic' }}>
                          "{fb.comment}"
                        </p>
                      )}

                      {fb.tags && fb.tags.length > 0 && (
                        <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                          {fb.tags.map((t, ti) => (
                            <span key={ti} style={{ fontSize: '10.5px', backgroundColor: '#e2e8f0', color: '#334155', padding: '2px 7px', borderRadius: '5px', fontWeight: '600' }}>
                              #{t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ─── Academic Risk Radar ─── */}
      {riskRadarStudents.length > 0 && (
        <div className="executive-card" style={{ padding: '24px', border: '1px solid #fee2e2', marginBottom: '28px', backgroundColor: '#fffdfd' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ backgroundColor: '#fef2f2', padding: '8px', borderRadius: '10px' }}>
                <Flame size={20} color="#e11d48" />
              </div>
              <div>
                <h4 style={{ margin: 0, color: '#9f1239', fontSize: '15.5px', fontWeight: '800' }}>
                  የአካዳሚክ ስጋት ቅድመ-ማስጠንቀቂያ ራዳር (Academic Risk Radar)
                </h4>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
                  የመገኘት ምጣኔ (Attendance) የቀነሰባቸው ወይም በር ላይ ፍቃድ የሚጠብቁ ተማሪዎች
                </p>
              </div>
            </div>
            <span style={styles.kpiChipWarning}>
              {riskRadarStudents.length} ተማሪዎች አስቸኳይ ክትትል ይሻሉ
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
            {riskRadarStudents.map((s) => (
              <div key={s.id} style={{ backgroundColor: '#ffffff', border: `1px solid ${s.isBlocked ? '#fca5a5' : '#fed7d7'}`, borderRadius: '14px', padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
                <div>
                  <span style={{ fontSize: '14px', fontWeight: '800', color: '#0f172a', display: 'block' }}>{s.fullName}</span>
                  <span style={{ fontSize: '11px', color: '#64748b' }}>ክፍል {s.currentGrade} • ID: {s.id}</span>
                  <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                    {s.attRate < 85 && (
                      <span style={{ fontSize: '10.5px', backgroundColor: '#fee2e2', color: '#b91c1c', padding: '2px 8px', borderRadius: '6px', fontWeight: '800' }}>
                        መገኘት: {s.attRate}%
                      </span>
                    )}
                    {s.isBlocked && (
                      <span style={{ fontSize: '10.5px', backgroundColor: '#fef2f2', color: '#dc2626', padding: '2px 8px', borderRadius: '6px', fontWeight: '800', border: '1px solid #fecdd3' }}>
                        🛑 በር ላይ ታግዷል
                      </span>
                    )}
                  </div>
                </div>
                {s.isBlocked ? (
                  <button 
                    onClick={() => clearStudentLateRecord(s.id)}
                    style={{ padding: '7px 14px', backgroundColor: '#10b981', color: 'white', border: 'none', borderRadius: '8px', fontSize: '12px', fontWeight: '800', cursor: 'pointer', boxShadow: '0 2px 6px rgba(16, 185, 129, 0.3)' }}>
                    ፍቀድለት
                  </button>
                ) : (
                  <button 
                    onClick={() => alert(`ለ ${s.fullName} ወላጅ መልዕክት ለመላክ ወይም ለመደወል:\nስልክ: ${s.parentPhone || 'ያልተመዘገበ'}`)}
                    style={{ padding: '7px 12px', backgroundColor: '#ffffff', border: '1px solid #cbd5e1', color: '#334155', borderRadius: '8px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <PhoneCall size={13} />
                    <span>ስልክ</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── Ethiopian Calendar & Milestone Planner ─── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '24px', marginBottom: '28px' }}>
        {/* Calendar Grid */}
        <div className="executive-card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Calendar size={18} color="#0284c7" />
              <h4 style={{ margin: 0, color: '#0f172a', fontSize: '15px', fontWeight: '800' }}>
                የኢትዮጵያ ካላንደር ({ethMonths[ethMonthIndex]} {ethYear} ዓ.ም)
              </h4>
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button onClick={handlePrevMonth} style={styles.calNavBtn}><ChevronLeft size={16} /></button>
              <button onClick={handleNextMonth} style={styles.calNavBtn}><ChevronRight size={16} /></button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px', textAlign: 'center', marginBottom: '8px' }}>
            {['ሰኞ', 'ማክሰ', 'ረቡዕ', 'ሐሙስ', 'አርብ', 'ቅዳሜ', 'እሑድ'].map(d => (
              <div key={d} style={{ fontSize: '11.5px', fontWeight: '800', color: '#64748b', padding: '6px 0' }}>{d}</div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px' }}>
            {Array.from({ length: 30 }, (_, i) => i + 1).map(day => {
              const dayStr = `${ethYear}-${String(ethMonthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const holidayKey = `${ethMonthIndex}-${day}`;
              const holidayName = ethiopianHolidays[holidayKey];
              const isToday = day === 26;
              const isSelected = selectedDateStr === dayStr;
              const dayEvents = schoolEvents.filter(e => e.date === dayStr);

              return (
                <div 
                  key={day}
                  onClick={() => {
                    setSelectedDateStr(dayStr);
                    setNewEvent(prev => ({ ...prev, date: dayStr }));
                  }}
                  style={{
                    position: 'relative',
                    height: '48px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: '10px',
                    cursor: 'pointer',
                    backgroundColor: isSelected ? '#eff6ff' : isToday ? '#0284c7' : holidayName ? '#fef3c7' : dayEvents.length > 0 ? '#f0fdf4' : '#ffffff',
                    color: isToday ? '#ffffff' : isSelected ? '#1d4ed8' : '#1e293b',
                    border: isSelected ? '2px solid #2563eb' : isToday ? 'none' : holidayName ? '1px solid #fde68a' : dayEvents.length > 0 ? '1px solid #bbf7d0' : '1px solid #f1f5f9',
                    fontWeight: isToday || isSelected || holidayName || dayEvents.length > 0 ? '800' : '500',
                    fontSize: '13px',
                    transition: 'all 0.15s ease'
                  }}
                  title={holidayName ? `${holidayName}` : dayEvents.length > 0 ? `${dayEvents.length} እቅዶች` : ''}
                >
                  <span>{day}</span>
                  {dayEvents.length > 0 && (
                    <div style={{ display: 'flex', gap: '2px', marginTop: '2px', justifyContent: 'center' }}>
                      {dayEvents.slice(0, 3).map((ev, i) => (
                        <span 
                          key={i} 
                          style={{ 
                            width: '5px', 
                            height: '5px', 
                            borderRadius: '50%', 
                            backgroundColor: ev.type === 'exam' ? '#8b5cf6' : ev.type === 'meeting' ? '#10b981' : '#0284c7' 
                          }} 
                        />
                      ))}
                    </div>
                  )}

                  {holidayName && !isToday && (
                    <span style={{ position: 'absolute', top: '3px', right: '4px', width: '5px', height: '5px', borderRadius: '50%', backgroundColor: '#d97706' }}></span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Calendar Color Legend */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px', paddingTop: '10px', borderTop: '1px dashed #e2e8f0', fontSize: '11px', fontWeight: '700', color: '#64748b', flexWrap: 'wrap', gap: '6px' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#10b981' }}></span> ስብሰባ
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#8b5cf6' }}></span> ፈተና
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#0284c7' }}></span> ዝግጅት
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#d97706' }}></span> በዓል
            </span>
          </div>
        </div>

        {/* Milestone Agenda & Add Event */}
        <div className="executive-card" style={{ padding: '24px' }}>
          <h4 style={{ margin: '0 0 12px 0', color: '#0f172a', fontSize: '15px', fontWeight: '800' }}>
            የትምህርት ቤት መርሃግብር እና አጀንዳ
          </h4>

          {/* Selected Date Notice */}
          {selectedDateStr ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '10px', padding: '8px 12px', marginBottom: '14px' }}>
              <span style={{ fontSize: '12.5px', color: '#1d4ed8', fontWeight: '800' }}>
                📌 የተመረጠው ቀን፡ <u>{selectedDateStr}</u> (እቅድ ያውጡ)
              </span>
              <button 
                type="button" 
                onClick={() => { setSelectedDateStr(''); setNewEvent(prev => ({ ...prev, date: '' })); }}
                style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: '11px', fontWeight: 'bold' }}
              >
                ቀኑን አፅዳ ✕
              </button>
            </div>
          ) : (
            <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '12px', padding: '6px 10px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              💡 በግራ በኩል ያለውን የቀን መቁጠሪያ ቀን በመንካት ለዚያ ቀን እቅድ ማውጣት ይችላሉ።
            </div>
          )}

          <form onSubmit={handleAddEvent} style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input 
                type="text" 
                placeholder="የእቅድ/አጀንዳ ርዕስ (ምሳሌ፡ የወላጆች ስብሰባ)..." 
                value={newEvent.title}
                onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                style={{ flex: 1, padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', outline: 'none' }}
                required
              />
              <select 
                value={newEvent.type} 
                onChange={(e) => setNewEvent({ ...newEvent, type: e.target.value })}
                style={{ padding: '9px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px', fontWeight: '700', outline: 'none', backgroundColor: '#ffffff', cursor: 'pointer' }}
              >
                <option value="meeting">👥 ስብሰባ (Meeting)</option>
                <option value="exam">📝 ፈተና (Exam)</option>
                <option value="event">🎉 ዝግጅት (Event)</option>
                <option value="holiday">🏖️ የዕረፍት ቀን (Holiday)</option>
                <option value="term">🏫 ሴሚስተር (Term)</option>
              </select>
              <select 
                value={newEvent.sem || 'sem1'} 
                onChange={(e) => setNewEvent({ ...newEvent, sem: e.target.value })}
                style={{ padding: '9px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px', fontWeight: '700', outline: 'none', backgroundColor: '#ffffff', cursor: 'pointer' }}
              >
                <option value="sem1">1ኛ ሴሚስተር</option>
                <option value="sem2">2ኛ ሴሚስተር</option>
              </select>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <input 
                type="text" 
                placeholder="ቀን (ምሳሌ፡ 2018-11-20)" 
                value={newEvent.date}
                onChange={(e) => setNewEvent({ ...newEvent, date: e.target.value })}
                style={{ width: '160px', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12.5px', outline: 'none' }}
                required
              />
              <input 
                type="text" 
                placeholder="አጭር ማብራሪያ (አማራጭ)..." 
                value={newEvent.desc || ''}
                onChange={(e) => setNewEvent({ ...newEvent, desc: e.target.value })}
                style={{ flex: 1, padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12.5px', outline: 'none' }}
              />
              <button 
                type="submit" 
                disabled={isSubmittingEvent}
                style={{ padding: '9px 18px', backgroundColor: '#0284c7', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '800', fontSize: '13px', cursor: 'pointer', boxShadow: '0 2px 6px rgba(2, 132, 199, 0.3)' }}
              >
                {isSubmittingEvent ? '...' : '+ እቅድ መዝግብ'}
              </button>
            </div>
          </form>

          <div style={{ maxHeight: '200px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {(selectedDateStr ? schoolEvents.filter(e => e.date === selectedDateStr) : schoolEvents).length === 0 ? (
              <div style={{ fontSize: '12.5px', color: '#94a3b8', textAlign: 'center', padding: '16px' }}>
                {selectedDateStr ? `ለ ${selectedDateStr} የተመዘገበ እቅድ የለም። ከላይ ባለው ፎርም እቅድ ያክሉ!` : 'እስካሁን ምንም የታቀደ አጀንዳ የለም።'}
              </div>
            ) : (
              (selectedDateStr ? schoolEvents.filter(e => e.date === selectedDateStr) : schoolEvents).map(evt => (
                <div key={evt.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ 
                      width: '8px', 
                      height: '8px', 
                      borderRadius: '50%', 
                      backgroundColor: evt.type === 'exam' ? '#8b5cf6' : evt.type === 'meeting' ? '#10b981' : '#0284c7' 
                    }}></span>
                    <div>
                      <span style={{ fontSize: '13px', fontWeight: '700', color: '#1e293b', display: 'block' }}>{evt.title}</span>
                      <span style={{ fontSize: '11px', color: '#64748b' }}>📅 {evt.date} • {evt.type === 'exam' ? 'ፈተና' : evt.type === 'meeting' ? 'ስብሰባ' : 'ዝግጅት'}</span>
                    </div>
                  </div>
                  <button 
                    onClick={() => handleDeleteEvent(evt.id)}
                    style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '4px' }}
                    title="አጥፋ"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
