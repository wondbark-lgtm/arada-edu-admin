import React, { useState, useEffect } from "react";
import { 
  doc, 
  updateDoc, 
  writeBatch,
  collection,
  addDoc,
  serverTimestamp,
  arrayUnion
} from "firebase/firestore";
import { db } from "./firebase";
import { CloudinaryService } from "./CloudinaryService";
import { 
  Building2, 
  Clock, 
  CreditCard, 
  GraduationCap, 
  AlertTriangle, 
  Save, 
  Upload, 
  ShieldAlert, 
  CheckCircle2, 
  Phone, 
  Sliders,
  DollarSign,
  Award,
  RefreshCw,
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Check,
  Shield,
  Layers,
  History,
  Users,
  Sparkles,
  HelpCircle,
  Trash2,
  Plus,
  Image as ImageIcon
} from "lucide-react";

export default function SchoolSettingsManager({
  schoolId,
  schoolData,
  schoolName = "Smart Campus",
  fetchAllData,
  students = [],
  classes = [],
  styles = {}
}) {
  const [activeTab, setActiveTab] = useState("branding"); // "branding", "gate", "finance", "academic", "semester"
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState("");

  // ─── 1. Branding & Identity State ───
  const [branding, setBranding] = useState({
    name: schoolName || "",
    slogan: "",
    phone: "",
    email: "",
    address: "",
    academicYear: "2018 ዓ.ም",
    activeSemester: "1ኛ ሴሚስተር",
    logoUrl: ""
  });
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState("");

  // ─── 2. Gate & Attendance Rules State ───
  const [gateRules, setGateRules] = useState({
    teacherLateTime: "08:15",
    studentLateTime: "08:15",
    maxWeeklyLates: 3,
    maxDeniedThreshold: 5
  });
  const [clearingStudentId, setClearingStudentId] = useState(null);

  // ─── 3. Finance & Banking State ───
  const [financeSettings, setFinanceSettings] = useState({
    penaltyDeadlineDay: 15,
    lateFeeAmount: 50,
    bankCBE: "",
    bankCBEName: "",
    bankAwash: "",
    bankAwashName: "",
    bankTelebirr: "",
    bankTelebirrName: "",
    bankCBEBirr: "",
    bankCBEBirrName: ""
  });

  // ─── Leadership, Departments & Facilities State ───
  const [leadershipList, setLeadershipList] = useState([]);
  const [newLeader, setNewLeader] = useState({
    name: "",
    role: "ዋና ዳይሬክተር",
    bio: "",
    phone: "",
    photoUrl: ""
  });
  const [leaderPhotoFile, setLeaderPhotoFile] = useState(null);
  const [leaderPhotoPreview, setLeaderPhotoPreview] = useState("");
  const [isUploadingLeaderPhoto, setIsUploadingLeaderPhoto] = useState(false);

  // Departments
  const [departmentsList, setDepartmentsList] = useState([]);
  const [newDept, setNewDept] = useState({
    name: "",
    phone: "",
    icon: "📞",
    emergency: false
  });

  // Facilities
  const [facilitiesList, setFacilitiesList] = useState([]);
  const [newFacility, setNewFacility] = useState({
    title: "",
    desc: "",
    icon: "🏛️"
  });

    // ─── 4. Dynamic Academic & Rollover Policies State ───
  const [gradeSettings, setGradeSettings] = useState({
    gradeLadderType: "primary", // 'primary' | 'highschool' | 'k12' | 'custom'
    minGrade: "1",
    maxGrade: "8",
    graduatingGrade: "8"
  });

  const [promotionCriteria, setPromotionCriteria] = useState({
    passingMarkPct: 50,
    academicRiskThreshold: 60,
    attendanceRiskThreshold: 85,
    minAttendanceRequirement: 75,
    requireCoreSubjects: false
  });

  const [sectionStrategy, setSectionStrategy] = useState("direct"); // 'direct' | 'pool'

  // ─── 5. Semester & Rollover Engine States ───
  const [transitionMode, setTransitionMode] = useState("annual"); // "midyear" | "annual"
  const [rolloverStep, setRolloverStep] = useState(1); // 1: Audit, 2: Simulation, 3: Overrides, 4: Execute
  const [studentOverrides, setStudentOverrides] = useState({}); // { [studentId]: { action: 'promote' | 'retain' | 'makeup', reason: '' } }
  const [overrideSearch, setOverrideSearch] = useState("");
  const [isExecutingRollover, setIsExecutingRollover] = useState(false);
  const [rolloverCompleteData, setRolloverCompleteData] = useState(null);
  const [confirmMidYearModal, setConfirmMidYearModal] = useState(false);
  const [midYearLoading, setMidYearLoading] = useState(false);
  const [confirmationChecks, setConfirmationChecks] = useState({
    archiveConfirmed: false,
    debtConfirmed: false,
    yearConfirmed: false,
    resetHomeroomTeachers: false
  });

  // Load school data from Firestore props
  useEffect(() => {
    if (schoolData) {
      setBranding({
        name: schoolData.name || schoolData.schoolName || schoolName || "",
        slogan: schoolData.slogan || schoolData.motto || "እውቀት ለተሻለ ነገ መሰረት ነው",
        phone: schoolData.phone || schoolData.contactPhone || "",
        email: schoolData.email || schoolData.contactEmail || "",
        address: schoolData.address || schoolData.location || "አዲስ አበባ፣ ኢትዮጵያ",
        academicYear: schoolData.academicYear || "2018 ዓ.ም",
        activeSemester: schoolData.activeSemester || "1ኛ ሴሚስተር",
        logoUrl: schoolData.logoUrl || ""
      });
      setLogoPreview(schoolData.logoUrl || "");

      setGateRules({
        teacherLateTime: schoolData.teacherLateTime || "08:15",
        studentLateTime: schoolData.studentLateTime || "08:15",
        maxWeeklyLates: Number(schoolData.maxWeeklyLates || 3),
        maxDeniedThreshold: Number(schoolData.maxDeniedThreshold || 5)
      });

      setFinanceSettings({
        penaltyDeadlineDay: Number(schoolData.penaltyDeadlineDay || 15),
        lateFeeAmount: Number(schoolData.lateFeeAmount || 50),
        bankCBE: schoolData.bankCBE || schoolData.bankAccounts?.cbe?.account || "",
        bankCBEName: schoolData.bankCBEName || schoolData.bankAccounts?.cbe?.holder || "",
        bankAwash: schoolData.bankAwash || schoolData.bankAccounts?.awash?.account || "",
        bankAwashName: schoolData.bankAwashName || schoolData.bankAccounts?.awash?.holder || "",
        bankTelebirr: schoolData.bankTelebirr || schoolData.bankAccounts?.telebirr?.account || "",
        bankTelebirrName: schoolData.bankTelebirrName || schoolData.bankAccounts?.telebirr?.holder || "",
        bankCBEBirr: schoolData.bankCBEBirr || schoolData.bankAccounts?.cbeBirr?.account || "",
        bankCBEBirrName: schoolData.bankCBEBirrName || schoolData.bankAccounts?.cbeBirr?.holder || ""
      });

      if (schoolData.gradeSettings) {
        setGradeSettings(schoolData.gradeSettings);
      } else if (schoolData.graduatingGrade || schoolData.maxGrade) {
        setGradeSettings(prev => ({
          ...prev,
          minGrade: schoolData.minGrade || "1",
          maxGrade: schoolData.maxGrade || "8",
          graduatingGrade: schoolData.graduatingGrade || "8"
        }));
      }

      if (schoolData.promotionCriteria) {
        setPromotionCriteria(prev => ({
          ...prev,
          ...schoolData.promotionCriteria
        }));
      } else {
        setPromotionCriteria({
          passingMarkPct: Number(schoolData.passingMarkPct || 50),
          academicRiskThreshold: Number(schoolData.academicRiskThreshold || 60),
          attendanceRiskThreshold: Number(schoolData.attendanceRiskThreshold || 85),
          minAttendanceRequirement: Number(schoolData.minAttendanceRequirement ?? 75),
          requireCoreSubjects: Boolean(schoolData.requireCoreSubjects)
        });
      }

      if (schoolData.sectionStrategy) {
        setSectionStrategy(schoolData.sectionStrategy);
      }

      if (Array.isArray(schoolData.leadership)) {
        setLeadershipList(schoolData.leadership);
      }
      if (Array.isArray(schoolData.departments)) {
        setDepartmentsList(schoolData.departments);
      }
      if (Array.isArray(schoolData.facilities)) {
        setFacilitiesList(schoolData.facilities);
      }
    }
  }, [schoolData, schoolName]);

  const showNotification = (msg) => {
    setSaveSuccessMsg(msg);
    setTimeout(() => setSaveSuccessMsg(""), 4000);
  };

  // ─── Leadership & Campus Management Handlers ───
  const handleSaveLeadershipAndCampus = async (overrideLeadership, overrideDepts, overrideFacs) => {
    if (!schoolId) return;
    setIsSaving(true);
    try {
      const finalLeadership = overrideLeadership !== undefined ? overrideLeadership : leadershipList;
      const finalDepts = overrideDepts !== undefined ? overrideDepts : departmentsList;
      const finalFacs = overrideFacs !== undefined ? overrideFacs : facilitiesList;

      const schoolRef = doc(db, "schools", schoolId);
      await updateDoc(schoolRef, {
        leadership: finalLeadership,
        departments: finalDepts,
        facilities: finalFacs,
        updatedAt: new Date().toISOString()
      });

      fetchAllData && fetchAllData();
      showNotification("✅ የአመራሮችና የካምፓስ መረጃዎች በተሳካ ሁኔታ ተቀምጠዋል!");
    } catch (err) {
      console.error(err);
      alert("መረጃውን ማስቀመጥ አልተቻለም! እባክዎ ድጋሚ ይሞክሩ።");
    }
    setIsSaving(false);
  };

  const handleAddLeader = async (e) => {
    e.preventDefault();
    if (!newLeader.name.trim()) {
      alert("እባክዎ የአመራሩን ሙሉ ስም ያስገቡ!");
      return;
    }
    setIsUploadingLeaderPhoto(true);
    try {
      let finalPhotoUrl = newLeader.photoUrl;
      if (leaderPhotoFile) {
        const uploadResult = await CloudinaryService.uploadMedia(leaderPhotoFile);
        if (uploadResult.success) {
          finalPhotoUrl = uploadResult.url;
        } else {
          alert("የአመራሩን ፎቶ ወደ Cloudinary መጫን አልተቻለም! " + (uploadResult.error || ""));
          setIsUploadingLeaderPhoto(false);
          return;
        }
      }

      const updated = [
        ...leadershipList,
        {
          name: newLeader.name.trim(),
          role: newLeader.role.trim() || "አመራር",
          bio: newLeader.bio.trim(),
          phone: newLeader.phone.trim(),
          photoUrl: finalPhotoUrl || ""
        }
      ];

      setLeadershipList(updated);
      setNewLeader({ name: "", role: "ዋና ዳይሬክተር", bio: "", phone: "", photoUrl: "" });
      setLeaderPhotoFile(null);
      setLeaderPhotoPreview("");
      await handleSaveLeadershipAndCampus(updated, departmentsList, facilitiesList);
    } catch (err) {
      console.error(err);
      alert("አመራሩን መመዝገብ አልተቻለም!");
    }
    setIsUploadingLeaderPhoto(false);
  };

  const handleDeleteLeader = async (index) => {
    if (!window.confirm("በእርግጠኝነት ይህንን አመራር መሰረዝ ይፈልጋሉ?")) return;
    const updated = leadershipList.filter((_, i) => i !== index);
    setLeadershipList(updated);
    await handleSaveLeadershipAndCampus(updated, departmentsList, facilitiesList);
  };

  const handleAddDept = async (e) => {
    e.preventDefault();
    if (!newDept.name.trim() || !newDept.phone.trim()) {
      alert("የክፍሉን ስም እና ስልክ ቁጥር ያስገቡ!");
      return;
    }
    const updated = [...departmentsList, { ...newDept, name: newDept.name.trim(), phone: newDept.phone.trim() }];
    setDepartmentsList(updated);
    setNewDept({ name: "", phone: "", icon: "📞", emergency: false });
    await handleSaveLeadershipAndCampus(leadershipList, updated, facilitiesList);
  };

  const handleDeleteDept = async (index) => {
    const updated = departmentsList.filter((_, i) => i !== index);
    setDepartmentsList(updated);
    await handleSaveLeadershipAndCampus(leadershipList, updated, facilitiesList);
  };

  const handleAddFacility = async (e) => {
    e.preventDefault();
    if (!newFacility.title.trim()) {
      alert("የአገልግሎት ክፍሉን ስም ያስገቡ!");
      return;
    }
    const updated = [...facilitiesList, { ...newFacility, title: newFacility.title.trim(), desc: newFacility.desc.trim() }];
    setFacilitiesList(updated);
    setNewFacility({ title: "", desc: "", icon: "🏛️" });
    await handleSaveLeadershipAndCampus(leadershipList, departmentsList, updated);
  };

  const handleDeleteFacility = async (index) => {
    const updated = facilitiesList.filter((_, i) => i !== index);
    setFacilitiesList(updated);
    await handleSaveLeadershipAndCampus(leadershipList, departmentsList, updated);
  };

    // ─── Helpers: Academic Progression ───
  const getNextGrade = (currentGrade, maxGrade) => {
    if (!currentGrade) return { nextGrade: "2", isGraduating: false };
    const curStr = String(currentGrade).trim();
    const maxStr = String(maxGrade).trim();

    if (curStr === maxStr || Number(curStr) === Number(maxStr)) {
      return { nextGrade: "ተመራቂ (Alumni)", isGraduating: true };
    }

    if (curStr.toLowerCase().includes("kg 1")) return { nextGrade: "KG 2", isGraduating: false };
    if (curStr.toLowerCase().includes("kg 2")) return { nextGrade: "KG 3", isGraduating: false };
    if (curStr.toLowerCase().includes("kg 3")) return { nextGrade: "1", isGraduating: false };

    const num = parseInt(curStr, 10);
    if (!isNaN(num)) {
      const nextNum = num + 1;
      if (nextNum > Number(maxStr)) {
        return { nextGrade: "ተመራቂ (Alumni)", isGraduating: true };
      }
      return { nextGrade: String(nextNum), isGraduating: false };
    }

    return { nextGrade: `${curStr} (Next)`, isGraduating: false };
  };

  const getNextAcademicYear = (current) => {
    const match = String(current || "").match(/\d+/);
    if (match) {
      const nextNum = parseInt(match[0], 10) + 1;
      return String(current).replace(match[0], String(nextNum));
    }
    return "2019 ዓ.ም";
  };

  // ─── Save Handlers ───
  const handleSaveBranding = async (e) => {
    e.preventDefault();
    if (!schoolId) return;
    setIsSaving(true);
    try {
      let finalLogoUrl = branding.logoUrl;
      if (logoFile) {
        const uploadResult = await CloudinaryService.uploadMedia(logoFile);
        if (uploadResult.success) {
          finalLogoUrl = uploadResult.url;
        } else {
          alert("ሎጎውን ወደ ሰርቨር መጫን አልተቻለም! እባክዎ እንደገና ይሞክሩ።");
          setIsSaving(false);
          return;
        }
      }

      const schoolRef = doc(db, "schools", schoolId);
      await updateDoc(schoolRef, {
        name: branding.name.trim(),
        schoolName: branding.name.trim(),
        slogan: branding.slogan.trim(),
        phone: branding.phone.trim(),
        email: branding.email.trim(),
        address: branding.address.trim(),
        academicYear: branding.academicYear,
        activeSemester: branding.activeSemester,
        logoUrl: finalLogoUrl,
        updatedAt: new Date().toISOString()
      });

      setBranding(prev => ({ ...prev, logoUrl: finalLogoUrl }));
      setLogoFile(null);
      fetchAllData && fetchAllData();
      showNotification("✅ የትምህርት ቤቱ መለያ እና አርማ በተሳካ ሁኔታ ተቀምጧል!");
    } catch (err) {
      console.error(err);
      alert("ቅንብሩን ማስቀመጥ አልተቻለም! የኢንተርኔት ግንኙነትዎን ያረጋግጡ።");
    }
    setIsSaving(false);
  };

  const handleSaveGateRules = async (e) => {
    e.preventDefault();
    if (!schoolId) return;
    setIsSaving(true);
    try {
      const schoolRef = doc(db, "schools", schoolId);
      await updateDoc(schoolRef, {
        teacherLateTime: gateRules.teacherLateTime,
        studentLateTime: gateRules.studentLateTime,
        maxWeeklyLates: Number(gateRules.maxWeeklyLates),
        maxDeniedThreshold: Number(gateRules.maxDeniedThreshold),
        updatedAt: new Date().toISOString()
      });
      fetchAllData && fetchAllData();
      showNotification("✅ የበረኛ እና የመግቢያ ሰዓት ደንቦች በተሳካ ሁኔታ ተቀምጠዋል!");
    } catch (err) {
      console.error(err);
      alert("ደንቦቹን ማስቀመጥ አልተቻለም! እባክዎ ድጋሚ ይሞክሩ።");
    }
    setIsSaving(false);
  };

  const handleSaveFinance = async (e) => {
    e.preventDefault();
    if (!schoolId) return;
    setIsSaving(true);
    try {
      const schoolRef = doc(db, "schools", schoolId);
      await updateDoc(schoolRef, {
        penaltyDeadlineDay: Number(financeSettings.penaltyDeadlineDay),
        lateFeeAmount: Number(financeSettings.lateFeeAmount),
        bankCBE: financeSettings.bankCBE.trim(),
        bankCBEName: financeSettings.bankCBEName.trim(),
        bankAwash: financeSettings.bankAwash.trim(),
        bankAwashName: financeSettings.bankAwashName.trim(),
        bankTelebirr: financeSettings.bankTelebirr.trim(),
        bankTelebirrName: financeSettings.bankTelebirrName.trim(),
        bankCBEBirr: financeSettings.bankCBEBirr.trim(),
        bankCBEBirrName: financeSettings.bankCBEBirrName.trim(),
        bankAccounts: {
          cbe: { account: financeSettings.bankCBE.trim(), holder: financeSettings.bankCBEName.trim() },
          awash: { account: financeSettings.bankAwash.trim(), holder: financeSettings.bankAwashName.trim() },
          telebirr: { account: financeSettings.bankTelebirr.trim(), holder: financeSettings.bankTelebirrName.trim() },
          cbeBirr: { account: financeSettings.bankCBEBirr.trim(), holder: financeSettings.bankCBEBirrName.trim() }
        },
        updatedAt: new Date().toISOString()
      });
      fetchAllData && fetchAllData();
      showNotification("✅ የፋይናንስ፣ የቅጣት እና የባንክ ሂሳብ ቅንብሮች በተሳካ ሁኔታ ተቀምጠዋል!");
    } catch (err) {
      console.error(err);
      alert("የፋይናንስ መረጃውን ማስቀመጥ አልተቻለም!");
    }
    setIsSaving(false);
  };

  const handleSaveAcademic = async (e) => {
    e.preventDefault();
    if (!schoolId) return;
    setIsSaving(true);
    try {
      const schoolRef = doc(db, "schools", schoolId);
      await updateDoc(schoolRef, {
        gradeSettings,
        promotionCriteria,
        sectionStrategy,
        // Legacy flat fields for backward compatibility
        passingMarkPct: Number(promotionCriteria.passingMarkPct),
        academicRiskThreshold: Number(promotionCriteria.academicRiskThreshold),
        attendanceRiskThreshold: Number(promotionCriteria.attendanceRiskThreshold),
        minGrade: gradeSettings.minGrade,
        maxGrade: gradeSettings.maxGrade,
        graduatingGrade: gradeSettings.graduatingGrade,
        updatedAt: new Date().toISOString()
      });
      fetchAllData && fetchAllData();
      showNotification("✅ የአካዳሚክ እና የደረጃ ሽግግር ፖሊሲዎች በተሳካ ሁኔታ ተቀምጠዋል!");
    } catch (err) {
      console.error(err);
      alert("የአካዳሚክ ፖሊሲውን ማስቀመጥ አልተቻለም!");
    }
    setIsSaving(false);
  };

  // Clear single student gate hold
  const handleClearGateHold = async (studentId) => {
    setClearingStudentId(studentId);
    try {
      const studentRef = doc(db, "students", studentId);
      await updateDoc(studentRef, {
        "attendance.needsDirectorClearance": false,
        "attendance.weeklyLateCount": 0
      });
      fetchAllData && fetchAllData();
      showNotification("✅ የተማሪው የበረኛ ፍቃድ ተለቋል (Gate Hold Cleared)!");
    } catch (err) {
      console.error(err);
      alert("የበር ፍቃድ መልቀቅ አልተቻለም!");
    }
    setClearingStudentId(null);
  };

  // Clear ALL blocked students
  const handleClearAllGateHolds = async () => {
    const blocked = students.filter(s => s.attendance?.needsDirectorClearance === true);
    if (blocked.length === 0) return;
    if (!window.confirm(`ሁሉንም ${blocked.length} የታገዱ ተማሪዎች በአንድ ጊዜ ፍቃድ መስጠት ይፈልጋሉ?`)) return;

    setIsSaving(true);
    try {
      const batch = writeBatch(db);
      blocked.forEach(s => {
        const sRef = doc(db, "students", s.id);
        batch.update(sRef, {
          "attendance.needsDirectorClearance": false,
          "attendance.weeklyLateCount": 0
        });
      });
      await batch.commit();
      fetchAllData && fetchAllData();
      showNotification(`✅ ለ ${blocked.length} ተማሪዎች የበረኛ ፍቃድ ተሰጥቷል!`);
    } catch (err) {
      console.error(err);
      alert("ፍቃድ መስጠት አልተቻለም!");
    }
    setIsSaving(false);
  };

  // ─── Mode A: 1st Semester Mid-Year Transition ───
  const handleExecuteMidYearTransition = async () => {
    setMidYearLoading(true);
    try {
      const chunkSize = 400;
      for (let i = 0; i < students.length; i += chunkSize) {
        const chunk = students.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        chunk.forEach(s => {
          const sRef = doc(db, "students", s.id);
          batch.update(sRef, {
            "attendance.tardyCount": 0,
            "attendance.absentCount": 0,
            "attendance.weeklyLateCount": 0,
            "attendance.needsDirectorClearance": false
          });
        });
        await batch.commit();
      }

      const schoolRef = doc(db, "schools", schoolId);
      await updateDoc(schoolRef, {
        activeSemester: "2ኛ ሴሚስተር",
        lastSemesterTransitionDate: new Date().toISOString()
      });

      setBranding(prev => ({ ...prev, activeSemester: "2ኛ ሴሚስተር" }));
      setConfirmMidYearModal(false);
      fetchAllData && fetchAllData();
      alert("🎉 የ 1ኛ ሴሚስተር ውጤትና አቴንዳንስ ተጠናቆ 2ኛ ሴሚስተር በይፋ ተጀምሯል! የተማሪዎች ክፍል እንዳልተቀየረ ቀጥሏል።");
    } catch (err) {
      console.error(err);
      alert("ሴሚስተሩን ማጠናቀቅ አልተቻለም፦ " + err.message);
    }
    setMidYearLoading(false);
  };

  // ─── Mode B: Annual Rollover Simulation Calculator ───
  const calculateStudentPromotion = (student) => {
    // 1. Resolve Grade properly from student or from their assigned class
    let rawGrade = student.grade || student.gradeLevel;
    if (!rawGrade && student.classId && classes && classes.length > 0) {
      const cls = classes.find(c => c.id === student.classId);
      if (cls) rawGrade = cls.gradeLevel || cls.grade;
    }
    rawGrade = rawGrade || "1";
    const { nextGrade, isGraduating } = getNextGrade(rawGrade, gradeSettings.graduatingGrade);

    // 2. Real Academic Score Extraction (Order of Truth):
    let avg = null;
    let hasRealGrades = false;

    // Check direct averages first
    if (student.annualAverage !== undefined && student.annualAverage !== null && Number(student.annualAverage) > 0) {
      avg = Number(student.annualAverage);
      hasRealGrades = true;
    } else if (student.totalAverage !== undefined && student.totalAverage !== null && Number(student.totalAverage) > 0) {
      avg = Number(student.totalAverage);
      hasRealGrades = true;
    } else if (student.average !== undefined && student.average !== null && Number(student.average) > 0) {
      avg = Number(student.average);
      hasRealGrades = true;
    } else if (student.academicReport?.Yearly?.average !== undefined && Number(student.academicReport.Yearly.average) > 0) {
      avg = Number(student.academicReport.Yearly.average);
      hasRealGrades = true;
    } else if (student.academicReport?.Semester1?.average !== undefined && Number(student.academicReport.Semester1.average) > 0) {
      avg = Number(student.academicReport.Semester1.average);
      hasRealGrades = true;
    }

    // Check real subject-level marks from subjectPerformance (e.g. { Science: 70, Math: 80 })
    if (!hasRealGrades && student.subjectPerformance && typeof student.subjectPerformance === 'object') {
      const validScores = Object.values(student.subjectPerformance)
        .map(v => Number(v))
        .filter(v => !isNaN(v) && v >= 0);
      if (validScores.length > 0) {
        const sum = validScores.reduce((a, b) => a + b, 0);
        avg = Math.round((sum / validScores.length) * 10) / 10;
        hasRealGrades = true;
      }
    }

    // Check academicGrades (e.g. { Semester1: { Science: { finalScore: 70 } } })
    if (!hasRealGrades && student.academicGrades && typeof student.academicGrades === 'object') {
      const allScores = [];
      Object.values(student.academicGrades).forEach(semObj => {
        if (semObj && typeof semObj === 'object') {
          Object.values(semObj).forEach(subVal => {
            const sc = typeof subVal === 'object' && subVal !== null ? Number(subVal.finalScore) : Number(subVal);
            if (!isNaN(sc) && sc >= 0) allScores.push(sc);
          });
        }
      });
      if (allScores.length > 0) {
        const sum = allScores.reduce((a, b) => a + b, 0);
        avg = Math.round((sum / allScores.length) * 10) / 10;
        hasRealGrades = true;
      }
    }

    // If no grades found anywhere, avg is 0 and hasRealGrades is false
    if (avg === null) {
      avg = 0;
      hasRealGrades = false;
    }

    // 3. Real Attendance Extraction
    let att = 100;
    if (student.attendance?.attendanceRate !== undefined && student.attendance?.attendanceRate !== null) {
      att = Number(student.attendance.attendanceRate);
    } else if (student.attendance?.totalSchoolDays > 0) {
      const present = Number(student.attendance.presentDays) || 0;
      const total = Number(student.attendance.totalSchoolDays);
      att = Math.round((present / total) * 100);
    } else if (student.attendance?.absentDays !== undefined) {
      att = Math.max(0, 100 - (Number(student.attendance.absentDays) * 2));
    }

    const passesGrade = avg >= Number(promotionCriteria.passingMarkPct || 50);
    const passesAtt = Number(promotionCriteria.minAttendanceRequirement || 0) > 0 
      ? att >= Number(promotionCriteria.minAttendanceRequirement) 
      : true;

    let autoStatus = (passesGrade && passesAtt) ? "PROMOTED" : "RETAINED";
    if (autoStatus === "PROMOTED" && isGraduating) {
      autoStatus = "GRADUATED";
    }

    // Apply director override if any
    const override = studentOverrides[student.id];
    let finalStatus = autoStatus;
    if (override) {
      if (override.action === "promote") finalStatus = isGraduating ? "GRADUATED" : "PROMOTED";
      else if (override.action === "retain") finalStatus = "RETAINED";
      else if (override.action === "makeup") finalStatus = "MAKEUP";
    }

    return {
      student,
      currentGrade: rawGrade,
      nextGrade,
      isGraduating,
      avgScore: avg,
      hasRealGrades,
      attendanceRate: att,
      passesGrade,
      passesAtt,
      autoStatus,
      finalStatus,
      isOverridden: Boolean(override)
    };
  };

  // Run simulation on all students
  const simulationResults = students.map(calculateStudentPromotion);

  const stats = {
    total: simulationResults.length,
    promoted: simulationResults.filter(s => s.finalStatus === "PROMOTED").length,
    retained: simulationResults.filter(s => s.finalStatus === "RETAINED").length,
    graduated: simulationResults.filter(s => s.finalStatus === "GRADUATED").length,
    makeup: simulationResults.filter(s => s.finalStatus === "MAKEUP").length,
    missingGrades: simulationResults.filter(s => !s.hasRealGrades).length,
    overridden: Object.keys(studentOverrides).length
  };

  // Grade-by-grade transition projection
  const gradeMatrix = {};
  simulationResults.forEach(item => {
    const cg = item.currentGrade;
    if (!gradeMatrix[cg]) {
      gradeMatrix[cg] = { total: 0, promoted: 0, retained: 0, graduated: 0, nextGrade: item.nextGrade };
    }
    gradeMatrix[cg].total++;
    if (item.finalStatus === "PROMOTED") gradeMatrix[cg].promoted++;
    else if (item.finalStatus === "RETAINED") gradeMatrix[cg].retained++;
    else if (item.finalStatus === "GRADUATED") gradeMatrix[cg].graduated++;
  });

  // Retained students for Override view
  const retainedList = simulationResults.filter(s => s.autoStatus === "RETAINED" || s.finalStatus === "RETAINED" || s.finalStatus === "MAKEUP");
  const filteredRetainedList = retainedList.filter(item => {
    if (!overrideSearch.trim()) return true;
    const q = overrideSearch.toLowerCase();
    const sName = (item.student.fullName || item.student.name || item.student.firstName || "").toLowerCase();
    return sName.includes(q) || String(item.student.id).includes(q);
  });

  // ─── Mode B: Execute Annual Rollover ───
  const handleExecuteAnnualRollover = async () => {
    if (!confirmationChecks.archiveConfirmed || !confirmationChecks.debtConfirmed || !confirmationChecks.yearConfirmed) {
      alert("እባክዎ 3ቱንም የደህንነት ማረጋገጫዎች ያንብቡና ምልክት ያድርጉባቸው!");
      return;
    }

    const nextAcademicYear = getNextAcademicYear(branding.academicYear);
    const confirmMsg = `⚠️ የመጨረሻ ማስጠንቀቂያ፦\n\nየትምህርት ዘመኑን ከ "${branding.academicYear}" ወደ "${nextAcademicYear}" ማሸጋገር ይፈልጋሉ?\n\nይህ ሲደረግ፡\n- ${stats.promoted} ተማሪዎች ወደ ቀጣይ ክፍል ያልፋሉ\n- ${stats.retained} ተማሪዎች በነበሩበት ክፍል ይደግማሉ\n- ${stats.graduated} ተማሪዎች ወደ ተመራቂ (Alumni) ይቀየራሉ\n- የቆዩ የበር መውጫ ፍቃዶች በሙሉ ይሰረዛሉ\n- የተመራቂዎች የትራንስፖርት መቀመጫዎች ነጻ ይሆናሉ\n- የካፌ ዋሌት ሂሳብ ሳይነካ ይሸጋገራል\n- የሁሉም ተማሪዎች ታሪክ በደመና ባክአፕ እና በማህደር ይቀመጣል።`;
    if (!window.confirm(confirmMsg)) return;

    setIsExecutingRollover(true);
    try {
      // 1. Create Point-In-Time Cloud Snapshot Backup
      const backupData = {
        schoolId,
        schoolName: branding.name,
        fromYear: branding.academicYear,
        toYear: nextAcademicYear,
        executedAt: new Date().toISOString(),
        createdAt: serverTimestamp(),
        statsSnapshot: stats,
        policiesSnapshot: { gradeSettings, promotionCriteria, sectionStrategy },
        studentsCount: students.length,
        studentsDump: students.map(s => ({
          id: s.id,
          name: s.fullName || s.name || s.firstName,
          grade: s.grade || s.gradeLevel,
          section: s.section,
          classId: s.classId,
          totalDebt: s.fees?.totalDebt || 0,
          priorYearDebt: s.fees?.priorYearDebt || 0,
          walletBalance: s.wallet?.balance || 0,
          busId: s.busId || "none"
        }))
      };

      await addDoc(collection(db, "schools", schoolId, "rollover_backups"), backupData);

      // 2. Perform Batched Writes on Students in Chunks of 400 (Firestore limit is 500)
      const chunkSize = 400;
      for (let i = 0; i < simulationResults.length; i += chunkSize) {
        const chunk = simulationResults.slice(i, i + chunkSize);
        const batch = writeBatch(db);

        chunk.forEach(item => {
          const s = item.student;
          const sRef = doc(db, "students", s.id);

          const currentDebt = Number(s.fees?.totalDebt || 0);
          const oldPriorDebt = Number(s.fees?.priorYearDebt || 0);
          const newPriorDebt = oldPriorDebt + currentDebt;

          const historyRecord = {
            academicYear: branding.academicYear,
            grade: item.currentGrade,
            section: s.section || "A",
            status: item.finalStatus,
            annualAverage: item.avgScore,
            attendanceRate: item.attendanceRate,
            rank: s.rankInClass || null,
            conduct: s.conduct || "A",
            overrideAction: studentOverrides[s.id]?.action || null,
            overrideReason: studentOverrides[s.id]?.reason || null,
            archivedAt: new Date().toISOString()
          };

          const updatePayload = {
            "fees.priorYearDebt": newPriorDebt,
            "fees.totalDebt": 0,
            "fees.paymentStatus": newPriorDebt > 0 ? "has_prior_debt" : "cleared",
            "attendance.tardyCount": 0,
            "attendance.absentCount": 0,
            "attendance.weeklyLateCount": 0,
            "attendance.needsDirectorClearance": false,
            activePasses: [], // Clean slate for gate passes in the new year
            subjectPerformance: {}, // Fresh start for subjects in new year
            annualAverage: 0,
            totalAverage: 0,
            average: 0,
            "pointsBreakdown.academic": 0,
            "pointsBreakdown.attendance": 100,
            "pointsBreakdown.behavior": 100,
            academicHistory: arrayUnion(historyRecord)
          };

          if (item.finalStatus === "PROMOTED") {
            updatePayload.grade = item.nextGrade;
            updatePayload.gradeLevel = item.nextGrade;
            updatePayload.academicStatus = "active";
            updatePayload.isRepeating = false;
            if (sectionStrategy === "direct") {
              const targetGrade = item.nextGrade;
              const targetSection = s.section || "A";
              const matchingClass = classes.find(c => 
                (Number(c.gradeLevel) === Number(targetGrade) || String(c.gradeLevel) === String(targetGrade)) &&
                String(c.section || "").trim().toUpperCase() === String(targetSection).trim().toUpperCase()
              );
              if (matchingClass) {
                updatePayload.classId = matchingClass.id || matchingClass.classId;
                updatePayload.className = matchingClass.className;
                updatePayload.section = targetSection;
              } else {
                updatePayload.section = targetSection;
                updatePayload.classId = null;
              }
            } else {
              updatePayload.section = "unassigned";
              updatePayload.classId = null;
            }
          } else if (item.finalStatus === "RETAINED" || item.finalStatus === "MAKEUP") {
            updatePayload.academicStatus = "active";
            updatePayload.isRepeating = true;
          } else if (item.finalStatus === "GRADUATED") {
            updatePayload.academicStatus = "alumni";
            updatePayload.isGraduated = true;
            updatePayload.busId = "none";
            updatePayload.classId = null;
            updatePayload.section = "graduated";
            updatePayload.transportType = "walking";
          }

          batch.update(sRef, updatePayload);
        });

        await batch.commit();
      }

      // 3. Batch Update Classes to Next Academic Year (and optionally reset homeroom)
      if (classes && classes.length > 0) {
        for (let i = 0; i < classes.length; i += chunkSize) {
          const classChunk = classes.slice(i, i + chunkSize);
          const classBatch = writeBatch(db);
          classChunk.forEach(cls => {
            const clsRef = doc(db, "classes", cls.id || cls.classId);
            const classUpdate = {
              academicYear: nextAcademicYear,
              updatedAt: serverTimestamp()
            };
            if (confirmationChecks.resetHomeroomTeachers) {
              classUpdate.homeroomTeacherId = "";
              classUpdate.homeroomTeacherName = "ያልተመደበ (Unassigned)";
            }
            classBatch.update(clsRef, classUpdate);
          });
          await classBatch.commit();
        }
      }

      // 4. Update School Academic Year
      const schoolRef = doc(db, "schools", schoolId);
      await updateDoc(schoolRef, {
        academicYear: nextAcademicYear,
        activeSemester: "1ኛ ሴሚስተር",
        lastAnnualRolloverDate: new Date().toISOString()
      });

      setBranding(prev => ({
        ...prev,
        academicYear: nextAcademicYear,
        activeSemester: "1ኛ ሴሚስተር"
      }));

      setRolloverCompleteData({
        fromYear: branding.academicYear,
        toYear: nextAcademicYear,
        promoted: stats.promoted,
        retained: stats.retained,
        graduated: stats.graduated,
        total: stats.total,
        classesUpdated: classes.length,
        homeroomReset: Boolean(confirmationChecks.resetHomeroomTeachers)
      });

      fetchAllData && fetchAllData();
    } catch (err) {
      console.error("Rollover execution error:", err);
      alert("የሽግግር ሂደቱ ላይ ስህተት ተከስቷል፦ " + err.message);
    }
    setIsExecutingRollover(false);
  };

  const gateWaitingStudents = students.filter(s => s.attendance?.needsDirectorClearance === true);

  return (
    <div style={{ maxWidth: "1200px", margin: "0 auto", paddingBottom: "60px" }}>
      {/* Header Banner */}
      <div style={{ 
        backgroundColor: "#ffffff", 
        padding: "24px 28px", 
        borderRadius: "20px", 
        border: "1px solid #e2e8f0", 
        boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
        marginBottom: "24px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "16px"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div style={{ 
            width: "52px", 
            height: "52px", 
            borderRadius: "16px", 
            background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
            color: "#ffffff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 8px 16px -4px rgba(2, 132, 199, 0.4)"
          }}>
            <Sliders size={26} />
          </div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <h2 style={{ margin: 0, fontSize: "22px", fontWeight: "900", color: "#0f172a" }}>
                የትምህርት ቤት ቅንብሮች (School Settings)
              </h2>
              <span style={{ 
                fontSize: "11px", 
                backgroundColor: "#e0f2fe", 
                color: "#0369a1", 
                padding: "3px 10px", 
                borderRadius: "20px", 
                fontWeight: "800" 
              }}>
                {branding.academicYear} • {branding.activeSemester}
              </span>
            </div>
            <p style={{ margin: "4px 0 0 0", color: "#64748b", fontSize: "13.5px" }}>
              የትምህርት ቤቱን ብራንዲንግ፣ የበረኛ ሰዓት ህጎች፣ የባንክ ሂሳቦች እንዲሁም የተማሪዎች ዓመታዊ የደረጃ ሽግግር ሞተር
            </p>
          </div>
        </div>

        {saveSuccessMsg && (
          <div style={{ 
            backgroundColor: "#ecfdf5", 
            color: "#065f46", 
            padding: "10px 18px", 
            borderRadius: "12px", 
            border: "1px solid #a7f3d0", 
            fontSize: "13px", 
            fontWeight: "700",
            display: "flex",
            alignItems: "center",
            gap: "8px"
          }}>
            <CheckCircle2 size={18} color="#10b981" />
            {saveSuccessMsg}
          </div>
        )}
      </div>

      {/* Modern Navigation Tabs */}
      <div style={{ 
        display: "flex", 
        gap: "10px", 
        marginBottom: "24px", 
        borderBottom: "1px solid #e2e8f0", 
        paddingBottom: "12px",
        overflowX: "auto"
      }}>
        {[
          { id: "branding", label: "የትምህርት ቤቱ መለያ (Branding)", icon: Building2 },
          { id: "leadership", label: "አመራሮችና ካምፓስ (Staff & Photos)", icon: Users },
          { id: "gate", label: `የበረኛና ሰዓት ደንቦች (${gateWaitingStudents.length})`, icon: Clock, badge: gateWaitingStudents.length },
          { id: "finance", label: "ፋይናንስ፣ ቅጣትና ባንክ", icon: CreditCard },
          { id: "academic", label: "የአካዳሚክ ፖሊሲና የክፍል ደረጃዎች", icon: GraduationCap },
          { id: "semester", label: "ሴሚስተርና ዓመታዊ ሽግግር 🎓", icon: AlertTriangle, danger: true }
        ].map(t => {
          const Icon = t.icon;
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "11px 18px",
                borderRadius: "12px",
                cursor: "pointer",
                fontSize: "14px",
                fontWeight: isActive ? "800" : "600",
                transition: "all 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
                backgroundColor: isActive 
                  ? (t.danger ? "#fee2e2" : "#0284c7") 
                  : "#ffffff",
                color: isActive 
                  ? (t.danger ? "#991b1b" : "#ffffff") 
                  : "#475569",
                boxShadow: isActive 
                  ? (t.danger ? "0 4px 12px rgba(239, 68, 68, 0.25)" : "0 4px 14px rgba(2, 132, 199, 0.3)") 
                  : "0 1px 2px rgba(0,0,0,0.03)",
                border: isActive ? "none" : "1px solid #e2e8f0"
              }}
            >
              <Icon size={18} color={isActive ? (t.danger ? "#991b1b" : "#ffffff") : (t.danger ? "#ef4444" : "#64748b")} />
              <span>{t.label}</span>
              {t.badge > 0 && (
                <span style={{ 
                  backgroundColor: isActive ? "#ffffff" : "#ef4444", 
                  color: isActive ? "#dc2626" : "#ffffff", 
                  fontSize: "11px", 
                  padding: "1px 7px", 
                  borderRadius: "10px", 
                  fontWeight: "900" 
                }}>
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: BRANDING */}
      {activeTab === "branding" && (
        <div style={{ backgroundColor: "#ffffff", padding: "32px", borderRadius: "20px", border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "20px" }}>
            <Building2 size={22} color="#0284c7" />
            <h3 style={{ margin: 0, fontSize: "18px", fontWeight: "800", color: "#0f172a" }}>
              የትምህርት ቤቱ መለያ፣ አድራሻ እና አርማ (School Identity)
            </h3>
          </div>
          <p style={{ margin: "0 0 24px 0", fontSize: "13.5px", color: "#64748b" }}>
            እዚህ የሚቀይሯቸው መረጃዎች በወላጅ ሞባይል አፕሊኬሽን፣ በደረሰኞች እና በይፋዊ ሰነዶች ላይ በቀጥታ ይታያሉ።
          </p>

          <form onSubmit={handleSaveBranding} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "22px" }}>
            <div>
              <label style={{ fontSize: "13px", fontWeight: "700", color: "#334155", display: "block", marginBottom: "8px" }}>
                የትምህርት ቤቱ ይፋዊ ስም *
              </label>
              <input 
                type="text" 
                value={branding.name} 
                onChange={(e) => setBranding({ ...branding, name: e.target.value })}
                required
                style={{ width: "100%", padding: "11px 14px", border: "1px solid #cbd5e1", borderRadius: "10px", fontSize: "14px" }}
              />
            </div>

            <div>
              <label style={{ fontSize: "13px", fontWeight: "700", color: "#334155", display: "block", marginBottom: "8px" }}>
                መሪ ቃል (Motto / Slogan)
              </label>
              <input 
                type="text" 
                value={branding.slogan} 
                onChange={(e) => setBranding({ ...branding, slogan: e.target.value })}
                placeholder="ለምሳሌ፡ እውቀት ለተሻለ ነገ" 
                style={{ width: "100%", padding: "11px 14px", border: "1px solid #cbd5e1", borderRadius: "10px", fontSize: "14px" }}
              />
            </div>

            <div>
              <label style={{ fontSize: "13px", fontWeight: "700", color: "#334155", display: "block", marginBottom: "8px" }}>
                ስልክ ቁጥር
              </label>
              <input 
                type="text" 
                value={branding.phone} 
                onChange={(e) => setBranding({ ...branding, phone: e.target.value })}
                style={{ width: "100%", padding: "11px 14px", border: "1px solid #cbd5e1", borderRadius: "10px", fontSize: "14px" }}
              />
            </div>

            <div>
              <label style={{ fontSize: "13px", fontWeight: "700", color: "#334155", display: "block", marginBottom: "8px" }}>
                ኢሜይል
              </label>
              <input 
                type="email" 
                value={branding.email} 
                onChange={(e) => setBranding({ ...branding, email: e.target.value })}
                style={{ width: "100%", padding: "11px 14px", border: "1px solid #cbd5e1", borderRadius: "10px", fontSize: "14px" }}
              />
            </div>

            <div style={{ gridColumn: "span 2" }}>
              <label style={{ fontSize: "13px", fontWeight: "700", color: "#334155", display: "block", marginBottom: "8px" }}>
                የትምህርት ቤቱ አድራሻ (ከተማ፣ ክፍለ ከተማ፣ ወረዳ)
              </label>
              <input 
                type="text" 
                value={branding.address} 
                onChange={(e) => setBranding({ ...branding, address: e.target.value })}
                style={{ width: "100%", padding: "11px 14px", border: "1px solid #cbd5e1", borderRadius: "10px", fontSize: "14px" }}
              />
            </div>

            {/* Logo Upload Section */}
            <div style={{ gridColumn: "span 2", borderTop: "1px solid #e2e8f0", paddingTop: "20px" }}>
              <label style={{ fontSize: "13px", fontWeight: "700", color: "#334155", display: "block", marginBottom: "8px" }}>
                የትምህርት ቤቱ አርማ (School Emblem / Logo)
              </label>
              <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
                <div style={{ 
                  width: "80px", 
                  height: "80px", 
                  borderRadius: "16px", 
                  border: "2px dashed #cbd5e1", 
                  display: "flex", 
                  alignItems: "center", 
                  justifyContent: "center", 
                  overflow: "hidden",
                  backgroundColor: "#f8fafc"
                }}>
                  {logoPreview ? (
                    <img src={logoPreview} alt="Logo" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
                  ) : (
                    <Upload size={24} color="#94a3b8" />
                  )}
                </div>

                <div>
                  <input 
                    type="file" 
                    accept="image/*" 
                    id="logoUploadInput"
                    onChange={(e) => {
                      const file = e.target.files[0];
                      if (file) {
                        setLogoFile(file);
                        setLogoPreview(URL.createObjectURL(file));
                      }
                    }} 
                    style={{ display: "none" }}
                  />
                  <label 
                    htmlFor="logoUploadInput"
                    style={{ 
                      display: "inline-flex", 
                      alignItems: "center", 
                      gap: "8px", 
                      padding: "9px 16px", 
                      backgroundColor: "#f1f5f9", 
                      color: "#0f172a", 
                      borderRadius: "10px", 
                      fontSize: "13px", 
                      fontWeight: "700", 
                      cursor: "pointer",
                      border: "1px solid #cbd5e1"
                    }}
                  >
                    <Upload size={16} /> አዲስ አርማ ምረጥ
                  </label>
                  <span style={{ display: "block", fontSize: "11.5px", color: "#64748b", marginTop: "6px" }}>
                    PNG ወይም JPG ቅርጸት (ከ 2MB በታች ይመረጣል)
                  </span>
                </div>
              </div>
            </div>

            <div style={{ gridColumn: "span 2", marginTop: "10px" }}>
              <button 
                type="submit" 
                disabled={isSaving}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "13px 26px",
                  backgroundColor: "#0284c7",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "12px",
                  fontSize: "14px",
                  fontWeight: "800",
                  cursor: "pointer",
                  boxShadow: "0 4px 14px -2px rgba(2, 132, 199, 0.35)"
                }}
              >
                <Save size={18} />
                {isSaving ? "በማስቀመጥ ላይ..." : "የመለያ መረጃዎችን ሴቭ አድርግ (Save Identity)"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB: LEADERSHIP, DEPARTMENTS & FACILITIES */}
      {activeTab === "leadership" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          {/* Header Info Card */}
          <div style={{
            backgroundColor: "#f0f9ff",
            border: "1px solid #bae6fd",
            borderRadius: "16px",
            padding: "20px 24px",
            display: "flex",
            alignItems: "center",
            gap: "16px"
          }}>
            <div style={{
              width: "48px",
              height: "48px",
              borderRadius: "14px",
              backgroundColor: "#0284c7",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "white"
            }}>
              <Users size={24} />
            </div>
            <div>
              <h3 style={{ margin: "0 0 4px 0", fontSize: "17px", fontWeight: "800", color: "#0c4a6e" }}>
                👨‍💼 የትምህርት ቤት አመራሮችና ካምፓስ (Leadership & Campus Directory)
              </h3>
              <p style={{ margin: 0, fontSize: "13px", color: "#0369a1", lineHeight: 1.5 }}>
                እዚህ ጋር የሚመዘገቡት የትምህርት ቤቱ ዋና ዳይሬክተር፣ ምክትል ዳይሬክተሮችና ኃላፊዎች ፎቷቸው በቀጥታ በCloudinary ተጭኖ በሞባይል መተግበሪያው ላይ ለተማሪዎችና ወላጆች ይታያል።
              </p>
            </div>
          </div>

          {/* Section 1: Add New Leadership Member Form */}
          <div style={{
            backgroundColor: "#ffffff",
            borderRadius: "18px",
            padding: "24px",
            border: "1px solid #e2e8f0",
            boxShadow: "0 2px 8px rgba(0,0,0,0.03)"
          }}>
            <h4 style={{ margin: "0 0 16px 0", fontSize: "15px", fontWeight: "800", color: "#1e293b", display: "flex", alignItems: "center", gap: "8px" }}>
              <Plus size={18} color="#0284c7" /> አዲስ አመራር / አስተዳዳሪ መዝግብ
            </h4>

            <form onSubmit={handleAddLeader}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px", marginBottom: "16px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "12.5px", fontWeight: "700", color: "#475569", marginBottom: "6px" }}>
                    ሙሉ ስም (Full Name) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="ምሳሌ፡ ዶ/ር ዳዊት አበበ"
                    value={newLeader.name}
                    onChange={(e) => setNewLeader({ ...newLeader, name: e.target.value })}
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13.5px", boxSizing: "border-box" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "12.5px", fontWeight: "700", color: "#475569", marginBottom: "6px" }}>
                    የሥራ ኃላፊነት (Role/Title) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="ምሳሌ፡ ዋና ዳይሬክተር (Principal)"
                    value={newLeader.role}
                    onChange={(e) => setNewLeader({ ...newLeader, role: e.target.value })}
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13.5px", boxSizing: "border-box" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "12.5px", fontWeight: "700", color: "#475569", marginBottom: "6px" }}>
                    ስልክ ቁጥር (Contact Phone)
                  </label>
                  <input
                    type="text"
                    placeholder="ምሳሌ፡ +251 91 123 4567"
                    value={newLeader.phone}
                    onChange={(e) => setNewLeader({ ...newLeader, phone: e.target.value })}
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13.5px", boxSizing: "border-box" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "16px", alignItems: "start", marginBottom: "16px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "12.5px", fontWeight: "700", color: "#475569", marginBottom: "6px" }}>
                    አጭር መግለጫ / ባዮግራፊ (Bio / Description)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="የትምህርት ደረጃ፣ የስራ ልምድ ወይም የስራ ኃላፊነት ዝርዝር..."
                    value={newLeader.bio}
                    onChange={(e) => setNewLeader({ ...newLeader, bio: e.target.value })}
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13px", boxSizing: "border-box", resize: "vertical" }}
                  />
                </div>

                {/* Cloudinary Photo Upload */}
                <div>
                  <label style={{ display: "block", fontSize: "12.5px", fontWeight: "700", color: "#475569", marginBottom: "6px" }}>
                    የአመራሩ ፎቶ (Cloudinary Photo)
                  </label>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    {leaderPhotoPreview ? (
                      <img
                        src={leaderPhotoPreview}
                        alt="Preview"
                        style={{ width: "50px", height: "50px", borderRadius: "50%", objectFit: "cover", border: "2px solid #0284c7" }}
                      />
                    ) : (
                      <div style={{ width: "50px", height: "50px", borderRadius: "50%", backgroundColor: "#e2e8f0", display: "flex", alignItems: "center", justifyContent: "center", color: "#64748b" }}>
                        <ImageIcon size={22} />
                      </div>
                    )}
                    <label style={{
                      padding: "8px 14px",
                      backgroundColor: "#f1f5f9",
                      border: "1px solid #cbd5e1",
                      borderRadius: "8px",
                      cursor: "pointer",
                      fontSize: "12.5px",
                      fontWeight: "700",
                      color: "#334155",
                      display: "flex",
                      alignItems: "center",
                      gap: "6px"
                    }}>
                      <Upload size={14} /> ፎቶ ምረጥ
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: "none" }}
                        onChange={(e) => {
                          const file = e.target.files[0];
                          if (file) {
                            setLeaderPhotoFile(file);
                            setLeaderPhotoPreview(URL.createObjectURL(file));
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button
                  type="submit"
                  disabled={isUploadingLeaderPhoto || isSaving}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "10px 22px",
                    backgroundColor: "#0284c7",
                    color: "white",
                    border: "none",
                    borderRadius: "10px",
                    fontSize: "13.5px",
                    fontWeight: "800",
                    cursor: "pointer",
                    boxShadow: "0 2px 8px rgba(2, 132, 199, 0.3)"
                  }}
                >
                  {isUploadingLeaderPhoto ? (
                    <>⏳ ፎቶ ወደ Cloudinary በመጫን ላይ...</>
                  ) : (
                    <>+ አመራር መዝግብ (Save Leader)</>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Section 2: Current Registered Leadership Cards */}
          <div style={{
            backgroundColor: "#ffffff",
            borderRadius: "18px",
            padding: "24px",
            border: "1px solid #e2e8f0",
            boxShadow: "0 2px 8px rgba(0,0,0,0.03)"
          }}>
            <h4 style={{ margin: "0 0 16px 0", fontSize: "15px", fontWeight: "800", color: "#1e293b" }}>
              📋 የተመዘገቡ አመራሮች ({leadershipList.length})
            </h4>

            {leadershipList.length === 0 ? (
              <div style={{ textAlign: "center", padding: "30px", color: "#94a3b8" }}>
                <div style={{ fontSize: "36px", marginBottom: "8px" }}>⌛</div>
                <div style={{ fontWeight: "700", fontSize: "14px" }}>እስካሁን የተመዘገበ አመራር የለም።</div>
                <div style={{ fontSize: "12px", marginTop: "4px" }}>ከላይ ባለው ፎርም የትምህርት ቤቱን አመራሮች ፎቷቸውን ጨምረው መመዝገብ ይችላሉ።</div>
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "16px" }}>
                {leadershipList.map((leader, idx) => (
                  <div
                    key={idx}
                    style={{
                      border: "1px solid #e2e8f0",
                      borderRadius: "14px",
                      padding: "16px",
                      backgroundColor: "#f8fafc",
                      display: "flex",
                      gap: "14px",
                      alignItems: "flex-start",
                      position: "relative"
                    }}
                  >
                    {leader.photoUrl ? (
                      <img
                        src={leader.photoUrl}
                        alt={leader.name}
                        style={{ width: "56px", height: "56px", borderRadius: "14px", objectFit: "cover", border: "2px solid #e2e8f0" }}
                      />
                    ) : (
                      <div style={{
                        width: "56px",
                        height: "56px",
                        borderRadius: "14px",
                        backgroundColor: "#e0f2fe",
                        color: "#0284c7",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "20px",
                        fontWeight: "800"
                      }}>
                        {(leader.name || "A").charAt(0)}
                      </div>
                    )}

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: "800", fontSize: "14.5px", color: "#0f172a", marginBottom: "2px" }}>
                        {leader.name}
                      </div>
                      <span style={{
                        display: "inline-block",
                        backgroundColor: "#e0f2fe",
                        color: "#0369a1",
                        fontSize: "11px",
                        fontWeight: "800",
                        padding: "2px 8px",
                        borderRadius: "6px",
                        marginBottom: "6px"
                      }}>
                        {leader.role}
                      </span>
                      {leader.phone && (
                        <div style={{ fontSize: "12px", color: "#475569", marginBottom: "4px" }}>
                          📞 {leader.phone}
                        </div>
                      )}
                      {leader.bio && (
                        <div style={{ fontSize: "11.5px", color: "#64748b", lineHeight: 1.4 }}>
                          {leader.bio}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteLeader(idx)}
                      style={{
                        background: "none",
                        border: "none",
                        color: "#ef4444",
                        cursor: "pointer",
                        padding: "4px",
                        borderRadius: "6px"
                      }}
                      title="አመራሩን ሰርዝ"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 3: Department Contacts Directory */}
          <div style={{
            backgroundColor: "#ffffff",
            borderRadius: "18px",
            padding: "24px",
            border: "1px solid #e2e8f0",
            boxShadow: "0 2px 8px rgba(0,0,0,0.03)"
          }}>
            <h4 style={{ margin: "0 0 16px 0", fontSize: "15px", fontWeight: "800", color: "#1e293b", display: "flex", alignItems: "center", gap: "8px" }}>
              📞 የክፍሎችና አገልግሎቶች የስልክ አድራሻ (Departments & Emergency Numbers)
            </h4>

            {/* Add Dept Form */}
            <form onSubmit={handleAddDept} style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "16px" }}>
              <input
                type="text"
                required
                placeholder="የክፍሉ ስም (ምሳሌ፡ ሬጅስትራር)"
                value={newDept.name}
                onChange={(e) => setNewDept({ ...newDept, name: e.target.value })}
                style={{ flex: "2", minWidth: "160px", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13px" }}
              />
              <input
                type="text"
                required
                placeholder="ስልክ ቁጥር"
                value={newDept.phone}
                onChange={(e) => setNewDept({ ...newDept, phone: e.target.value })}
                style={{ flex: "2", minWidth: "140px", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13px" }}
              />
              <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12.5px", color: "#dc2626", fontWeight: "700", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={newDept.emergency}
                  onChange={(e) => setNewDept({ ...newDept, emergency: e.target.checked })}
                />
                የአስቸኳይ ጊዜ (Emergency)
              </label>
              <button
                type="submit"
                disabled={isSaving}
                style={{ padding: "9px 16px", backgroundColor: "#0284c7", color: "white", border: "none", borderRadius: "10px", fontWeight: "700", fontSize: "13px", cursor: "pointer" }}
              >
                + ክፍል መዝግብ
              </button>
            </form>

            {/* List Depts */}
            {departmentsList.length > 0 ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "10px" }}>
                {departmentsList.map((d, i) => (
                  <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", backgroundColor: d.emergency ? "#fef2f2" : "#f8fafc", borderRadius: "10px", border: d.emergency ? "1px solid #fecaca" : "1px solid #e2e8f0" }}>
                    <div>
                      <div style={{ fontWeight: "700", fontSize: "13px", color: d.emergency ? "#991b1b" : "#1e293b" }}>
                        {d.emergency ? "🚨 " : "📞 "}{d.name}
                      </div>
                      <div style={{ fontSize: "12px", color: "#64748b" }}>{d.phone}</div>
                    </div>
                    <button onClick={() => handleDeleteDept(i)} style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer" }}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ color: "#94a3b8", fontSize: "12.5px", textAlign: "center", padding: "12px" }}>
                እስካሁን የተመዘገበ የክፍል ስልክ የለም።
              </div>
            )}
          </div>

          {/* Section 4: Campus Facilities */}
          <div style={{
            backgroundColor: "#ffffff",
            borderRadius: "18px",
            padding: "24px",
            border: "1px solid #e2e8f0",
            boxShadow: "0 2px 8px rgba(0,0,0,0.03)"
          }}>
            <h4 style={{ margin: "0 0 16px 0", fontSize: "15px", fontWeight: "800", color: "#1e293b", display: "flex", alignItems: "center", gap: "8px" }}>
              🏛️ የካምፓስ አገልግሎት መስጫ ክፍሎችና መሰረተ-ልማት (Facilities)
            </h4>

            {/* Add Facility Form */}
            <form onSubmit={handleAddFacility} style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "16px" }}>
              <input
                type="text"
                required
                placeholder="የአገልግሎቱ ስም (ምሳሌ፡ ቤተ-መጻሕፍት / Library)"
                value={newFacility.title}
                onChange={(e) => setNewFacility({ ...newFacility, title: e.target.value })}
                style={{ flex: "2", minWidth: "180px", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13px" }}
              />
              <input
                type="text"
                placeholder="መግለጫ (ምሳሌ፡ ከ15,000 በላይ መጽሐፍት)"
                value={newFacility.desc}
                onChange={(e) => setNewFacility({ ...newFacility, desc: e.target.value })}
                style={{ flex: "3", minWidth: "220px", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13px" }}
              />
              <button
                type="submit"
                disabled={isSaving}
                style={{ padding: "9px 16px", backgroundColor: "#0284c7", color: "white", border: "none", borderRadius: "10px", fontWeight: "700", fontSize: "13px", cursor: "pointer" }}
              >
                + አገልግሎት መዝግብ
              </button>
            </form>

            {/* List Facilities */}
            {facilitiesList.length > 0 ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "10px" }}>
                {facilitiesList.map((f, i) => (
                  <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", backgroundColor: "#f8fafc", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                    <div>
                      <div style={{ fontWeight: "700", fontSize: "13px", color: "#1e293b" }}>
                        🏛️ {f.title}
                      </div>
                      {f.desc && <div style={{ fontSize: "12px", color: "#64748b" }}>{f.desc}</div>}
                    </div>
                    <button onClick={() => handleDeleteFacility(i)} style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer" }}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ color: "#94a3b8", fontSize: "12.5px", textAlign: "center", padding: "12px" }}>
                እስካሁን የተመዘገበ የካምፓስ አገልግሎት መረጃ የለም።
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: GATE & ATTENDANCE RULES */}
      {activeTab === "gate" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          {/* Waiting Clearances */}
          {gateWaitingStudents.length > 0 && (
            <div style={{ backgroundColor: "#fef2f2", border: "1px solid #fecaca", borderRadius: "18px", padding: "20px 24px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <ShieldAlert size={24} color="#dc2626" />
                  <div>
                    <h4 style={{ margin: 0, fontSize: "16px", fontWeight: "800", color: "#991b1b" }}>
                      የዳይሬክተሩን ፍቃድ የሚጠባበቁ ተማሪዎች ({gateWaitingStudents.length})
                    </h4>
                    <span style={{ fontSize: "12.5px", color: "#b91c1c" }}>
                      በሳምንቱ ውስጥ ከተፈቀደው በላይ አርፍደው በበረኛው የተያዙ ተማሪዎች
                    </span>
                  </div>
                </div>

                <button 
                  onClick={handleClearAllGateHolds}
                  disabled={isSaving}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "9px 18px",
                    backgroundColor: "#dc2626",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "10px",
                    fontSize: "13px",
                    fontWeight: "800",
                    cursor: "pointer",
                    boxShadow: "0 4px 10px rgba(220, 38, 38, 0.3)"
                  }}
                >
                  <CheckCircle2 size={16} /> ለሁሉም ፍቃድ ስጥ (Clear All)
                </button>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "12px" }}>
                {gateWaitingStudents.map(s => (
                  <div key={s.id} style={{ backgroundColor: "#ffffff", padding: "14px 18px", borderRadius: "12px", border: "1px solid #fca5a5", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ fontWeight: "800", color: "#0f172a", fontSize: "14px" }}>{s.name}</div>
                      <div style={{ fontSize: "12px", color: "#64748b" }}>
                        ክፍል፦ {s.grade} "{s.section || 'A'}" · የዚህ ሳምንት መዘግየት፦ <strong style={{ color: "#dc2626" }}>{s.attendance?.weeklyLateCount || 3} ቀናት</strong>
                      </div>
                    </div>
                    <button
                      onClick={() => handleClearGateHold(s.id)}
                      disabled={clearingStudentId === s.id}
                      style={{
                        padding: "7px 14px",
                        backgroundColor: "#10b981",
                        color: "#ffffff",
                        border: "none",
                        borderRadius: "8px",
                        fontSize: "12px",
                        fontWeight: "700",
                        cursor: "pointer"
                      }}
                    >
                      {clearingStudentId === s.id ? "በማጽደቅ ላይ..." : "ፍቀድለት ✓"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Gate Thresholds Form */}
          <div style={{ backgroundColor: "#ffffff", padding: "32px", borderRadius: "20px", border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "20px" }}>
              <Clock size={22} color="#0284c7" />
              <h3 style={{ margin: 0, fontSize: "18px", fontWeight: "800", color: "#0f172a" }}>
                የበረኛ መግቢያ ሰዓት እና የማስጠንቀቂያ ደንቦች (Gate Policies)
              </h3>
            </div>
            <p style={{ margin: "0 0 24px 0", fontSize: "13.5px", color: "#64748b" }}>
              በረኛው በሞባይል ካሜራው ተማሪዎችና መምህራን ሲገቡ ቼክ ሲያደርግ እነዚህን ሰዓቶችና ደንቦች መሰረት አድርጎ ይሰራል፡
            </p>

            <form onSubmit={handleSaveGateRules} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "22px" }}>
              <div>
                <label style={{ fontSize: "13px", fontWeight: "700", color: "#334155", display: "block", marginBottom: "8px" }}>
                  የተማሪዎች መግቢያ የመጨረሻ ሰዓት (Student Late Cut-Off)
                </label>
                <input 
                  type="time" 
                  value={gateRules.studentLateTime}
                  onChange={(e) => setGateRules({ ...gateRules, studentLateTime: e.target.value })}
                  required
                  style={{ width: "100%", padding: "11px 14px", border: "1px solid #cbd5e1", borderRadius: "10px", fontSize: "14px", fontWeight: "700" }}
                />
                <span style={{ fontSize: "11.5px", color: "#64748b", marginTop: "4px", display: "block" }}>
                  ከዚህ ሰዓት በኋላ የገባ ተማሪ "አርፍዷል (Tardy)" ተብሎ ይመዘገባል።
                </span>
              </div>

              <div>
                <label style={{ fontSize: "13px", fontWeight: "700", color: "#334155", display: "block", marginBottom: "8px" }}>
                  የመምህራን መግቢያ የመጨረሻ ሰዓት (Teacher Late Cut-Off)
                </label>
                <input 
                  type="time" 
                  value={gateRules.teacherLateTime}
                  onChange={(e) => setGateRules({ ...gateRules, teacherLateTime: e.target.value })}
                  required
                  style={{ width: "100%", padding: "11px 14px", border: "1px solid #cbd5e1", borderRadius: "10px", fontSize: "14px", fontWeight: "700" }}
                />
                <span style={{ fontSize: "11.5px", color: "#64748b", marginTop: "4px", display: "block" }}>
                  ከዚህ ሰዓት በኋላ የገቡ መምህራን በዳሽቦርዱ ላይ የዘገዩ ተብለው ይመዘገባሉ።
                </span>
              </div>

              <div>
                <label style={{ fontSize: "13px", fontWeight: "700", color: "#334155", display: "block", marginBottom: "8px" }}>
                  በሳምንት የሚፈቀደው ከፍተኛ የማርፈድ ብዛት (Max Weekly Lates)
                </label>
                <input 
                  type="number" 
                  min="1" 
                  max="5"
                  value={gateRules.maxWeeklyLates}
                  onChange={(e) => setGateRules({ ...gateRules, maxWeeklyLates: e.target.value })}
                  required
                  style={{ width: "100%", padding: "11px 14px", border: "1px solid #cbd5e1", borderRadius: "10px", fontSize: "14px" }}
                />
                <span style={{ fontSize: "11.5px", color: "#64748b", marginTop: "4px", display: "block" }}>
                  ይህን ያህል ቀን ያረፈደ ተማሪ በረኛው በሩ ላይ አግቶ የዳይሬክተሩን ፍቃድ ይጠይቃል።
                </span>
              </div>

              <div>
                <label style={{ fontSize: "13px", fontWeight: "700", color: "#334155", display: "block", marginBottom: "8px" }}>
                  ጠቅላላ በር ላይ የመከልከል ጣሪያ (Denial Threshold)
                </label>
                <input 
                  type="number" 
                  min="3" 
                  max="10"
                  value={gateRules.maxDeniedThreshold}
                  onChange={(e) => setGateRules({ ...gateRules, maxDeniedThreshold: e.target.value })}
                  required
                  style={{ width: "100%", padding: "11px 14px", border: "1px solid #cbd5e1", borderRadius: "10px", fontSize: "14px" }}
                />
                <span style={{ fontSize: "11.5px", color: "#64748b", marginTop: "4px", display: "block" }}>
                  በሴሚስተር ውስጥ ወላጁ ቀርቦ ሳይነጋገር መግባት የማይችልበት የመጨረሻ ገደብ።
                </span>
              </div>

              <div style={{ gridColumn: "span 2", marginTop: "10px" }}>
                <button 
                  type="submit" 
                  disabled={isSaving}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "13px 26px",
                    backgroundColor: "#0284c7",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "12px",
                    fontSize: "14px",
                    fontWeight: "800",
                    cursor: "pointer",
                    boxShadow: "0 4px 14px -2px rgba(2, 132, 199, 0.35)"
                  }}
                >
                  <Save size={18} />
                  {isSaving ? "በማስቀመጥ ላይ..." : "የሰዓት ደንቦችን ሴቭ አድርግ (Save Gate Rules)"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 3: FINANCE & BANK ACCOUNTS */}
      {activeTab === "finance" && (
        <div style={{ backgroundColor: "#ffffff", padding: "32px", borderRadius: "20px", border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "20px" }}>
            <CreditCard size={22} color="#0284c7" />
            <h3 style={{ margin: 0, fontSize: "18px", fontWeight: "800", color: "#0f172a" }}>
              የፋይናንስ፣ የኢትዮጵያ ቅጣት ቀን እና ይፋዊ የባንክ ሂሳቦች
            </h3>
          </div>
          <p style={{ margin: "0 0 24px 0", fontSize: "13.5px", color: "#64748b" }}>
            እዚህ የሚመዘገቡት የባንክ ሂሳብ ቁጥሮች ወላጆች በሞባይል አፕሊኬሽኑ ላይ ደረሰኝ ሲልኩ የሚከፍሉባቸው አማራጮች ናቸው።
          </p>

          <form onSubmit={handleSaveFinance} style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            {/* Penalty Settings */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px", padding: "20px", backgroundColor: "#fffbeb", borderRadius: "16px", border: "1px solid #fef3c7" }}>
              <div>
                <label style={{ fontSize: "13px", fontWeight: "800", color: "#92400e", display: "block", marginBottom: "8px" }}>
                  📅 ቅጣት የሚጀምርበት የኢትዮጵያ ቀን (Ethiopian Penalty Day)
                </label>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <span style={{ fontSize: "14px", fontWeight: "700", color: "#92400e" }}>ከወሩ</span>
                  <input 
                    type="number" 
                    min="1" 
                    max="30" 
                    value={financeSettings.penaltyDeadlineDay} 
                    onChange={(e) => setFinanceSettings({ ...financeSettings, penaltyDeadlineDay: e.target.value })}
                    required
                    style={{ width: "90px", padding: "10px", border: "1px solid #fcd34d", borderRadius: "8px", fontSize: "16px", fontWeight: "900", textAlign: "center", backgroundColor: "#ffffff" }}
                  />
                  <span style={{ fontSize: "14px", fontWeight: "700", color: "#92400e" }}>ኛ ቀን በኋላ</span>
                </div>
                <span style={{ fontSize: "11.5px", color: "#b45309", marginTop: "6px", display: "block" }}>
                  ምሳሌ፡ 15 ከተባለ በኢትዮጵያ ወር አቆጣጠር ከ 15 በኋላ ቅጣት ይጀምራል።
                </span>
              </div>

              <div>
                <label style={{ fontSize: "13px", fontWeight: "800", color: "#92400e", display: "block", marginBottom: "8px" }}>
                  💵 የመዘግየት ቅጣት የብር መጠን (Late Fee ETB)
                </label>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <input 
                    type="number" 
                    min="0" 
                    step="10"
                    value={financeSettings.lateFeeAmount} 
                    onChange={(e) => setFinanceSettings({ ...financeSettings, lateFeeAmount: e.target.value })}
                    required
                    style={{ width: "120px", padding: "10px", border: "1px solid #fcd34d", borderRadius: "8px", fontSize: "16px", fontWeight: "900", backgroundColor: "#ffffff" }}
                  />
                  <span style={{ fontSize: "15px", fontWeight: "800", color: "#92400e" }}>ብር</span>
                </div>
                <span style={{ fontSize: "11.5px", color: "#b45309", marginTop: "6px", display: "block" }}>
                  ቀኑ ካለፈ በወላጆች ዕዳ ላይ በራስ-ሰር የሚጨመር የቅጣት ገንዘብ።
                </span>
              </div>
            </div>

            {/* School Bank Accounts */}
            <div>
              <h4 style={{ margin: "0 0 14px 0", fontSize: "15px", fontWeight: "800", color: "#0f172a" }}>
                🏦 የትምህርት ቤቱ የክፍያ አማራጮች (Official Bank & Wallet Accounts)
              </h4>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "18px" }}>
                <div style={{ padding: "16px", backgroundColor: "#f8fafc", borderRadius: "14px", border: "1px solid #e2e8f0" }}>
                  <label style={{ fontSize: "13px", fontWeight: "800", color: "#4338ca", display: "block", marginBottom: "6px" }}>
                    🔵 CBE (የኢትዮጵያ ንግድ ባንክ)
                  </label>
                  <input 
                    type="text" 
                    placeholder="የሂሳብ ቁጥር (Account Number)" 
                    value={financeSettings.bankCBE}
                    onChange={(e) => setFinanceSettings({ ...financeSettings, bankCBE: e.target.value })}
                    style={{ width: "100%", padding: "10px 12px", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "13.5px", marginBottom: "8px", backgroundColor: "#ffffff" }}
                  />
                  <input 
                    type="text" 
                    placeholder="የሂሳቡ ስም (Account Holder Name)" 
                    value={financeSettings.bankCBEName}
                    onChange={(e) => setFinanceSettings({ ...financeSettings, bankCBEName: e.target.value })}
                    style={{ width: "100%", padding: "10px 12px", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "13.5px", backgroundColor: "#ffffff" }}
                  />
                </div>

                <div style={{ padding: "16px", backgroundColor: "#f8fafc", borderRadius: "14px", border: "1px solid #e2e8f0" }}>
                  <label style={{ fontSize: "13px", fontWeight: "800", color: "#0369a1", display: "block", marginBottom: "6px" }}>
                    🔷 Awash Bank (አዋሽ ባንክ)
                  </label>
                  <input 
                    type="text" 
                    placeholder="የሂሳብ ቁጥር (Account Number)" 
                    value={financeSettings.bankAwash}
                    onChange={(e) => setFinanceSettings({ ...financeSettings, bankAwash: e.target.value })}
                    style={{ width: "100%", padding: "10px 12px", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "13.5px", marginBottom: "8px", backgroundColor: "#ffffff" }}
                  />
                  <input 
                    type="text" 
                    placeholder="የሂሳቡ ስም (Account Holder Name)" 
                    value={financeSettings.bankAwashName}
                    onChange={(e) => setFinanceSettings({ ...financeSettings, bankAwashName: e.target.value })}
                    style={{ width: "100%", padding: "10px 12px", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "13.5px", backgroundColor: "#ffffff" }}
                  />
                </div>

                <div style={{ padding: "16px", backgroundColor: "#f8fafc", borderRadius: "14px", border: "1px solid #e2e8f0" }}>
                  <label style={{ fontSize: "13px", fontWeight: "800", color: "#059669", display: "block", marginBottom: "6px" }}>
                    🟢 Telebirr (ቴሌብር)
                  </label>
                  <input 
                    type="text" 
                    placeholder="የስልክ ወይም የሂሳብ ቁጥር" 
                    value={financeSettings.bankTelebirr}
                    onChange={(e) => setFinanceSettings({ ...financeSettings, bankTelebirr: e.target.value })}
                    style={{ width: "100%", padding: "10px 12px", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "13.5px", marginBottom: "8px", backgroundColor: "#ffffff" }}
                  />
                  <input 
                    type="text" 
                    placeholder="የሂሳቡ ስም" 
                    value={financeSettings.bankTelebirrName}
                    onChange={(e) => setFinanceSettings({ ...financeSettings, bankTelebirrName: e.target.value })}
                    style={{ width: "100%", padding: "10px 12px", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "13.5px", backgroundColor: "#ffffff" }}
                  />
                </div>

                <div style={{ padding: "16px", backgroundColor: "#f8fafc", borderRadius: "14px", border: "1px solid #e2e8f0" }}>
                  <label style={{ fontSize: "13px", fontWeight: "800", color: "#b45309", display: "block", marginBottom: "6px" }}>
                    🟠 CBE Birr (ሲቢኢ ብር)
                  </label>
                  <input 
                    type="text" 
                    placeholder="የስልክ ወይም የሂሳብ ቁጥር" 
                    value={financeSettings.bankCBEBirr}
                    onChange={(e) => setFinanceSettings({ ...financeSettings, bankCBEBirr: e.target.value })}
                    style={{ width: "100%", padding: "10px 12px", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "13.5px", marginBottom: "8px", backgroundColor: "#ffffff" }}
                  />
                  <input 
                    type="text" 
                    placeholder="የሂሳቡ ስም" 
                    value={financeSettings.bankCBEBirrName}
                    onChange={(e) => setFinanceSettings({ ...financeSettings, bankCBEBirrName: e.target.value })}
                    style={{ width: "100%", padding: "10px 12px", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "13.5px", backgroundColor: "#ffffff" }}
                  />
                </div>
              </div>
            </div>

            <div>
              <button 
                type="submit" 
                disabled={isSaving}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "13px 26px",
                  backgroundColor: "#0284c7",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "12px",
                  fontSize: "14px",
                  fontWeight: "800",
                  cursor: "pointer",
                  boxShadow: "0 4px 14px -2px rgba(2, 132, 199, 0.35)"
                }}
              >
                <Save size={18} />
                {isSaving ? "በማስቀመጥ ላይ..." : "የፋይናንስ መረጃዎችን ሴቭ አድርግ (Save Finance)"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 4: DYNAMIC ACADEMIC POLICIES & GRADE LADDER */}
      {activeTab === "academic" && (
        <div style={{ backgroundColor: "#ffffff", padding: "32px", borderRadius: "20px", border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "20px" }}>
            <GraduationCap size={22} color="#0284c7" />
            <div>
              <h3 style={{ margin: 0, fontSize: "18px", fontWeight: "800", color: "#0f172a" }}>
                የአካዳሚክ ፖሊሲ፣ የማለፊያ መስፈርቶች እና የክፍል ደረጃዎች (Academic SaaS Engine)
              </h3>
              <p style={{ margin: "4px 0 0 0", fontSize: "13px", color: "#64748b" }}>
                የትምህርት ቤቱ የክፍል ደረጃዎች መጀመሪያ እና መጨረሻ፣ የማለፊያ ጣሪያዎች እና የሴክሽን ሽግግር ስልቶች
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveAcademic} style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            {/* Section 1: Grade Ladder & Terminal Grade */}
            <div style={{ padding: "20px", backgroundColor: "#f8fafc", borderRadius: "16px", border: "1px solid #e2e8f0" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
                <Layers size={18} color="#0284c7" />
                <h4 style={{ margin: 0, fontSize: "15px", fontWeight: "800", color: "#0f172a" }}>
                  1. የትምህርት ቤቱ የክፍል ደረጃዎች (Grade Ladder & Terminal Class)
                </h4>
              </div>

              {/* Presets */}
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "16px" }}>
                {[
                  { id: "primary", label: "🎒 አንደኛ ደረጃ (KG - 8ኛ)", min: "1", max: "8", grad: "8" },
                  { id: "highschool", label: "🎓 ሁለተኛ ደረጃ (9ኛ - 12ኛ)", min: "9", max: "12", grad: "12" },
                  { id: "k12", label: "🏫 አጠቃላይ ት/ቤት (KG - 12ኛ)", min: "KG 1", max: "12", grad: "12" },
                  { id: "custom", label: "⚙️ የተለየ / ብጁ (Custom)", min: gradeSettings.minGrade, max: gradeSettings.maxGrade, grad: gradeSettings.graduatingGrade }
                ].map(p => {
                  const isSel = gradeSettings.gradeLadderType === p.id;
                  return (
                    <button
                      type="button"
                      key={p.id}
                      onClick={() => {
                        setGradeSettings({
                          gradeLadderType: p.id,
                          minGrade: p.min,
                          maxGrade: p.max,
                          graduatingGrade: p.grad
                        });
                      }}
                      style={{
                        padding: "8px 14px",
                        borderRadius: "8px",
                        border: isSel ? "2px solid #0284c7" : "1px solid #cbd5e1",
                        backgroundColor: isSel ? "#e0f2fe" : "#ffffff",
                        color: isSel ? "#0369a1" : "#475569",
                        fontWeight: isSel ? "800" : "600",
                        fontSize: "13px",
                        cursor: "pointer"
                      }}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              {/* Min & Max Inputs */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "16px" }}>
                <div>
                  <label style={{ fontSize: "12.5px", fontWeight: "700", color: "#475569", display: "block", marginBottom: "6px" }}>
                    ዝቅተኛ ክፍል (Lowest Grade)
                  </label>
                  <input 
                    type="text"
                    value={gradeSettings.minGrade}
                    onChange={(e) => setGradeSettings({ ...gradeSettings, minGrade: e.target.value, gradeLadderType: "custom" })}
                    placeholder="ለምሳሌ፡ 1 ወይም KG 1"
                    style={{ width: "100%", padding: "10px", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "14px", backgroundColor: "#ffffff" }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: "12.5px", fontWeight: "700", color: "#475569", display: "block", marginBottom: "6px" }}>
                    ከፍተኛ ክፍል (Highest Grade)
                  </label>
                  <input 
                    type="text"
                    value={gradeSettings.maxGrade}
                    onChange={(e) => setGradeSettings({ ...gradeSettings, maxGrade: e.target.value, gradeLadderType: "custom" })}
                    placeholder="ለምሳሌ፡ 8 ወይም 12"
                    style={{ width: "100%", padding: "10px", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "14px", backgroundColor: "#ffffff" }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: "12.5px", fontWeight: "800", color: "#0369a1", display: "block", marginBottom: "6px" }}>
                    🎓 ተመራቂ ክፍል (Graduating / Terminal Grade) *
                  </label>
                  <input 
                    type="text"
                    value={gradeSettings.graduatingGrade}
                    onChange={(e) => setGradeSettings({ ...gradeSettings, graduatingGrade: e.target.value, gradeLadderType: "custom" })}
                    placeholder="ለምሳሌ፡ 8 ወይም 12"
                    style={{ width: "100%", padding: "10px", border: "2px solid #38bdf8", borderRadius: "8px", fontSize: "14px", fontWeight: "800", backgroundColor: "#ffffff" }}
                  />
                </div>
              </div>
              <p style={{ margin: "10px 0 0 0", fontSize: "12px", color: "#64748b" }}>
                💡 ማስታወሻ፦ ተማሪዎች <strong>{gradeSettings.graduatingGrade}ኛ ክፍልን</strong> ሲያጠናቅቁ ደረጃቸው በራስ-ሰር ወደ <strong>"ተመራቂ (Alumni)"</strong> ይቀየራል እንጂ ወደ ቀጣይ ክፍል አይገፉም።
              </p>
            </div>

            {/* Section 2: Passing & Promotion Thresholds */}
            <div style={{ padding: "20px", backgroundColor: "#f8fafc", borderRadius: "16px", border: "1px solid #e2e8f0" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
                <Award size={18} color="#0284c7" />
                <h4 style={{ margin: 0, fontSize: "15px", fontWeight: "800", color: "#0f172a" }}>
                  2. የደረጃ ማለፊያ እና የአቴንዳንስ መስፈርቶች (Passing Criteria)
                </h4>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "16px" }}>
                <div style={{ padding: "14px", backgroundColor: "#ffffff", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                  <label style={{ fontSize: "12.5px", fontWeight: "800", color: "#0f172a", display: "block", marginBottom: "6px" }}>
                    ዝቅተኛ የማለፊያ ነጥብ (Passing Mark)
                  </label>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <input 
                      type="number" 
                      min="35" 
                      max="75"
                      value={promotionCriteria.passingMarkPct}
                      onChange={(e) => setPromotionCriteria({ ...promotionCriteria, passingMarkPct: Number(e.target.value) })}
                      style={{ width: "80px", padding: "8px", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "16px", fontWeight: "900", textAlign: "center" }}
                    />
                    <span style={{ fontSize: "15px", fontWeight: "800", color: "#64748b" }}>%</span>
                  </div>
                  <span style={{ fontSize: "11px", color: "#64748b", marginTop: "4px", display: "block" }}>
                    ከዚህ በታች ያመጣ ተማሪ በሲስተሙ እንደ "የደገመ (Retained)" ይሰላል።
                  </span>
                </div>

                <div style={{ padding: "14px", backgroundColor: "#ffffff", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                  <label style={{ fontSize: "12.5px", fontWeight: "800", color: "#0f172a", display: "block", marginBottom: "6px" }}>
                    አነስተኛ የመገኘት ምጣኔ (Min Attendance)
                  </label>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <input 
                      type="number" 
                      min="0" 
                      max="95"
                      value={promotionCriteria.minAttendanceRequirement}
                      onChange={(e) => setPromotionCriteria({ ...promotionCriteria, minAttendanceRequirement: Number(e.target.value) })}
                      style={{ width: "80px", padding: "8px", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "16px", fontWeight: "900", textAlign: "center" }}
                    />
                    <span style={{ fontSize: "15px", fontWeight: "800", color: "#64748b" }}>%</span>
                  </div>
                  <span style={{ fontSize: "11px", color: "#64748b", marginTop: "4px", display: "block" }}>
                    (0 ከተደረገ የአቴንዳንስ ማለፊያ ገደብ አይተገበርም)።
                  </span>
                </div>

                <div style={{ padding: "14px", backgroundColor: "#ffffff", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                  <label style={{ fontSize: "12.5px", fontWeight: "800", color: "#0f172a", display: "block", marginBottom: "6px" }}>
                    የትምህርት ስጋት ገደብ (Risk Alert)
                  </label>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <input 
                      type="number" 
                      min="40" 
                      max="85"
                      value={promotionCriteria.academicRiskThreshold}
                      onChange={(e) => setPromotionCriteria({ ...promotionCriteria, academicRiskThreshold: Number(e.target.value) })}
                      style={{ width: "80px", padding: "8px", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "16px", fontWeight: "900", textAlign: "center" }}
                    />
                    <span style={{ fontSize: "15px", fontWeight: "800", color: "#64748b" }}>%</span>
                  </div>
                  <span style={{ fontSize: "11px", color: "#64748b", marginTop: "4px", display: "block" }}>
                    በዳሽቦርዱ Risk Radar ውስጥ ክትትል የሚደረግባቸው ተማሪዎች ገደብ።
                  </span>
                </div>
              </div>
            </div>

            {/* Section 3: Section Allocation Strategy */}
            <div style={{ padding: "20px", backgroundColor: "#f8fafc", borderRadius: "16px", border: "1px solid #e2e8f0" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
                <Users size={18} color="#0284c7" />
                <h4 style={{ margin: 0, fontSize: "15px", fontWeight: "800", color: "#0f172a" }}>
                  3. ተማሪዎች ሲያልፉ የሴክሽን ድልድል ስልት (Section Allocation Strategy)
                </h4>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                <div 
                  onClick={() => setSectionStrategy("direct")}
                  style={{
                    padding: "16px",
                    borderRadius: "12px",
                    border: sectionStrategy === "direct" ? "2px solid #0284c7" : "1px solid #cbd5e1",
                    backgroundColor: sectionStrategy === "direct" ? "#f0f9ff" : "#ffffff",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "12px"
                  }}
                >
                  <input type="radio" checked={sectionStrategy === "direct"} onChange={() => {}} style={{ marginTop: "4px" }} />
                  <div>
                    <strong style={{ fontSize: "14px", color: "#0f172a" }}>ቀጥተኛ ሽግግር (Direct Rollover)</strong>
                    <p style={{ margin: "4px 0 0 0", fontSize: "12px", color: "#64748b", lineHeight: "1.5" }}>
                      7A የነበረው ተማሪ በቀጥታ ወደ 8A፣ 7B የነበረው ወደ 8B ያለምንም ዳግም ድልድል በቀጥታ ይሸጋገራል።
                    </p>
                  </div>
                </div>

                <div 
                  onClick={() => setSectionStrategy("pool")}
                  style={{
                    padding: "16px",
                    borderRadius: "12px",
                    border: sectionStrategy === "pool" ? "2px solid #0284c7" : "1px solid #cbd5e1",
                    backgroundColor: sectionStrategy === "pool" ? "#f0f9ff" : "#ffffff",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "12px"
                  }}
                >
                  <input type="radio" checked={sectionStrategy === "pool"} onChange={() => {}} style={{ marginTop: "4px" }} />
                  <div>
                    <strong style={{ fontSize: "14px", color: "#0f172a" }}>የተማሪዎች የጋራ ድልድል (Unassigned Section Pool)</strong>
                    <p style={{ margin: "4px 0 0 0", fontSize: "12px", color: "#64748b", lineHeight: "1.5" }}>
                      ተማሪዎች ወደ 8ኛ ክፍል ካለፉ በኋላ ሴክሽን ሳይመደብ ይቀመጣሉ፤ ትምህርት ቤቱ እንደ አዲስ በውጤት ወይም በፊደል ተራ ሴክሽን ይመድባቸዋል።
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <button 
                type="submit" 
                disabled={isSaving}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "13px 26px",
                  backgroundColor: "#0284c7",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "12px",
                  fontSize: "14px",
                  fontWeight: "800",
                  cursor: "pointer",
                  boxShadow: "0 4px 14px -2px rgba(2, 132, 199, 0.35)"
                }}
              >
                <Save size={18} />
                {isSaving ? "በማስቀመጥ ላይ..." : "የአካዳሚክ ፖሊሲዎችን ሴቭ አድርግ (Save Policies)"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 5: SEMESTER TRANSITION & ANNUAL ROLLOVER ENGINE */}
      {activeTab === "semester" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          
          {/* Completion Screen (If Just Executed) */}
          {rolloverCompleteData && (
            <div style={{ backgroundColor: "#ecfdf5", border: "2px solid #10b981", borderRadius: "20px", padding: "32px", textAlign: "center" }}>
              <div style={{ width: "64px", height: "64px", borderRadius: "50%", backgroundColor: "#10b981", color: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
                <Sparkles size={36} />
              </div>
              <h3 style={{ margin: 0, fontSize: "24px", fontWeight: "900", color: "#065f46" }}>
                እንኳን ደስ አለዎት! የ{rolloverCompleteData.toYear} የትምህርት ዘመን በይፋ ተጀምሯል!
              </h3>
              <p style={{ margin: "8px auto 24px", fontSize: "14px", color: "#047857", maxWidth: "600px" }}>
                የትምህርት ዘመኑ ሽግግር በደመና ባክአፕ ተመዝግቦ የሁሉም ተማሪዎች ታሪክ በቋሚ ማህደር (academicHistory) ተቆልፏል።
              </p>

              <div style={{ display: "flex", justifyContent: "center", gap: "20px", flexWrap: "wrap", marginBottom: "24px" }}>
                <div style={{ padding: "16px 24px", backgroundColor: "#ffffff", borderRadius: "12px", border: "1px solid #a7f3d0" }}>
                  <div style={{ fontSize: "12px", color: "#047857", fontWeight: "700" }}>ያለፉ (Promoted)</div>
                  <div style={{ fontSize: "28px", fontWeight: "900", color: "#065f46" }}>{rolloverCompleteData.promoted}</div>
                </div>
                <div style={{ padding: "16px 24px", backgroundColor: "#ffffff", borderRadius: "12px", border: "1px solid #a7f3d0" }}>
                  <div style={{ fontSize: "12px", color: "#92400e", fontWeight: "700" }}>የደገሙ (Retained)</div>
                  <div style={{ fontSize: "28px", fontWeight: "900", color: "#b45309" }}>{rolloverCompleteData.retained}</div>
                </div>
                <div style={{ padding: "16px 24px", backgroundColor: "#ffffff", borderRadius: "12px", border: "1px solid #a7f3d0" }}>
                  <div style={{ fontSize: "12px", color: "#1e40af", fontWeight: "700" }}>ተመራቂዎች (Alumni)</div>
                  <div style={{ fontSize: "28px", fontWeight: "900", color: "#1d4ed8" }}>{rolloverCompleteData.graduated}</div>
                </div>
              </div>

              <button
                onClick={() => {
                  setRolloverCompleteData(null);
                  setRolloverStep(1);
                }}
                style={{
                  padding: "12px 24px",
                  backgroundColor: "#065f46",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "10px",
                  fontSize: "14px",
                  fontWeight: "800",
                  cursor: "pointer"
                }}
              >
                ወደ ቅንብሮች ተመለስ (Done)
              </button>
            </div>
          )}

          {!rolloverCompleteData && (
            <>
              {/* Dual-Mode Selector Bar */}
              <div style={{ backgroundColor: "#ffffff", padding: "12px", borderRadius: "16px", border: "1px solid #e2e8f0", display: "flex", gap: "10px" }}>
                <button
                  type="button"
                  onClick={() => setTransitionMode("midyear")}
                  style={{
                    flex: 1,
                    padding: "14px 20px",
                    borderRadius: "12px",
                    border: transitionMode === "midyear" ? "2px solid #0284c7" : "1px solid transparent",
                    backgroundColor: transitionMode === "midyear" ? "#f0f9ff" : "#f8fafc",
                    color: transitionMode === "midyear" ? "#0369a1" : "#64748b",
                    fontWeight: "800",
                    fontSize: "14.5px",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "10px"
                  }}
                >
                  <Clock size={18} />
                  1. የ 1ኛ ሴሚስተር ማጠቃለያ (Mid-Year Transition)
                </button>

                <button
                  type="button"
                  onClick={() => setTransitionMode("annual")}
                  style={{
                    flex: 1,
                    padding: "14px 20px",
                    borderRadius: "12px",
                    border: transitionMode === "annual" ? "2px solid #dc2626" : "1px solid transparent",
                    backgroundColor: transitionMode === "annual" ? "#fef2f2" : "#f8fafc",
                    color: transitionMode === "annual" ? "#991b1b" : "#64748b",
                    fontWeight: "800",
                    fontSize: "14.5px",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "10px"
                  }}
                >
                  <GraduationCap size={18} />
                  2. ዓመታዊ የደረጃ ሽግግር ሞተር (Annual Rollover & Promotion)
                </button>
              </div>

              {/* ─── SUB-MODE A: MID-YEAR TRANSITION ─── */}
              {transitionMode === "midyear" && (
                <div style={{ backgroundColor: "#ffffff", padding: "32px", borderRadius: "20px", border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px" }}>
                    <Clock size={24} color="#0284c7" />
                    <div>
                      <h3 style={{ margin: 0, fontSize: "18px", fontWeight: "800", color: "#0f172a" }}>
                        የ 1ኛ ሴሚስተር ማጠቃለያ እና የ 2ኛ ሴሚስተር ጅማሮ (Mid-Year)
                      </h3>
                      <span style={{ fontSize: "13px", color: "#64748b" }}>
                        በጥር/የካቲት ወር 1ኛ መንፈቀ ዓመት ሲጠናቀቅ የሚከናወን መደበኛ ሂደት
                      </span>
                    </div>
                  </div>

                  <div style={{ backgroundColor: "#f0f9ff", border: "1px solid #bae6fd", borderRadius: "14px", padding: "20px", marginBottom: "24px" }}>
                    <h4 style={{ margin: "0 0 10px 0", fontSize: "14.5px", fontWeight: "800", color: "#0369a1" }}>
                      💡 በ 1ኛ ሴሚስተር ማጠቃለያ ወቅት ምን ይከናወናል?
                    </h4>
                    <ul style={{ margin: 0, paddingLeft: "20px", fontSize: "13.5px", color: "#0369a1", lineHeight: "1.8" }}>
                      <li><strong>የተማሪዎች ክፍል አይቀየርም!</strong> 7A የነበረው ተማሪ እዛው 7A ውስጥ ይቀጥላል።</li>
                      <li>የ 1ኛ ሴሚስተር አቴንዳንስ ይቆለፋል፤ ለ 2ኛ ሴሚስተር ሳምንታዊ የመዘግየት ቆጣሪዎች ወደ ዜሮ ይጸዳሉ።</li>
                      <li>ያልተከፈለ የ 1ኛ ሴሚስተር የትምህርት ክፍያ ዕዳ ካለ በቀጥታ ወደ 2ኛ ሴሚስተር ይሸጋገራል (አይሰረዝም)።</li>
                      <li>የትምህርት ቤቱ ይፋዊ ሁኔታ ከ <strong>"{branding.activeSemester}"</strong> ወደ <strong>"2ኛ ሴሚስተር"</strong> ይቀየራል።</li>
                    </ul>
                  </div>

                  {branding.activeSemester === "2ኛ ሴሚስተር" ? (
                    <div style={{ padding: "16px", backgroundColor: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "12px", color: "#166534", fontWeight: "700", fontSize: "14px", display: "flex", alignItems: "center", gap: "10px" }}>
                      <CheckCircle2 size={20} color="#16a34a" />
                      ትምህርት ቤቱ በአሁኑ ሰዓት በ 2ኛ ሴሚስተር ላይ ይገኛል። ዓመቱ ሲጠናቀቅ "ዓመታዊ የደረጃ ሽግግር" ትሩን ይጠቀሙ።
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmMidYearModal(true)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "13px 26px",
                        backgroundColor: "#0284c7",
                        color: "#ffffff",
                        border: "none",
                        borderRadius: "12px",
                        fontSize: "14px",
                        fontWeight: "800",
                        cursor: "pointer",
                        boxShadow: "0 4px 14px rgba(2, 132, 199, 0.35)"
                      }}
                    >
                      <Clock size={18} />
                      የ 1ኛ ሴሚስተርን አጠናቅቅ እና 2ኛ ሴሚስተርን ጀምር
                    </button>
                  )}

                  {/* Mid-Year Confirm Modal */}
                  {confirmMidYearModal && (
                    <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15, 23, 42, 0.7)", backdropFilter: "blur(4px)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 99999 }}>
                      <div style={{ backgroundColor: "#ffffff", padding: "30px", borderRadius: "20px", maxWidth: "460px", width: "90%" }}>
                        <h3 style={{ margin: "0 0 10px 0", color: "#0f172a", fontSize: "18px", fontWeight: "900" }}>የ 1ኛ ሴሚስተር ማጠቃለያ ማረጋገጫ</h3>
                        <p style={{ margin: "0 0 20px 0", fontSize: "13.5px", color: "#64748b", lineHeight: "1.6" }}>
                          የ 1ኛ ሴሚስተር መረጃዎች ተቆልፈው ለ 2ኛ ሴሚስተር አዲስ ሰሌዳ ይከፈታል። የተማሪዎች ክፍል አይቀየርም። እርግጠኛ ነዎት?
                        </p>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                          <button onClick={() => setConfirmMidYearModal(false)} style={{ padding: "10px 18px", backgroundColor: "#f1f5f9", border: "none", borderRadius: "8px", fontWeight: "700", cursor: "pointer" }}>ሰርዝ</button>
                          <button onClick={handleExecuteMidYearTransition} disabled={midYearLoading} style={{ padding: "10px 20px", backgroundColor: "#0284c7", color: "#ffffff", border: "none", borderRadius: "8px", fontWeight: "800", cursor: "pointer" }}>
                            {midYearLoading ? "በማከናወን ላይ..." : "አዎ፣ 2ኛ ሴሚስተርን ጀምር"}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ─── SUB-MODE B: ANNUAL ROLLOVER 4-STEP WIZARD ─── */}
              {transitionMode === "annual" && (
                <div style={{ backgroundColor: "#ffffff", padding: "32px", borderRadius: "20px", border: "1px solid #fecaca", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
                  
                  {/* Wizard Header & Stepper */}
                  <div style={{ marginBottom: "28px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "20px" }}>
                      <div>
                        <h3 style={{ margin: 0, fontSize: "20px", fontWeight: "900", color: "#991b1b" }}>
                          ዓመታዊ የተማሪዎች የደረጃ ሽግግር ሞተር (Student Promotion Engine)
                        </h3>
                        <p style={{ margin: "4px 0 0 0", fontSize: "13px", color: "#7f1d1d" }}>
                          የ {branding.academicYear} የትምህርት ዘመንን አጠናቆ ተማሪዎችን በውጤታቸው መሰረት ወደ ቀጣይ ክፍል ማሸጋገሪያ
                        </p>
                      </div>

                      <span style={{ fontSize: "12px", fontWeight: "800", backgroundColor: "#fee2e2", color: "#991b1b", padding: "4px 12px", borderRadius: "20px" }}>
                        ደረጃ {rolloverStep} ከ 4
                      </span>
                    </div>

                    {/* Step Tabs */}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px" }}>
                      {[
                        { step: 1, label: "1. ቅድመ-ፍተሻ (Audit)" },
                        { step: 2, label: "2. ቅድመ-ዕይታ (Simulation)" },
                        { step: 3, label: "3. ልዩ ውሳኔዎች (Overrides)" },
                        { step: 4, label: "4. ባክአፕና ሽግግር (Execute)" }
                      ].map(s => {
                        const isCurrent = rolloverStep === s.step;
                        const isDone = rolloverStep > s.step;
                        return (
                          <div 
                            key={s.step} 
                            onClick={() => {
                              if (isDone || isCurrent) setRolloverStep(s.step);
                            }}
                            style={{
                              padding: "10px 14px",
                              borderRadius: "8px",
                              backgroundColor: isCurrent ? "#991b1b" : isDone ? "#dcfce7" : "#f1f5f9",
                              color: isCurrent ? "#ffffff" : isDone ? "#166534" : "#94a3b8",
                              fontWeight: isCurrent ? "800" : "700",
                              fontSize: "12px",
                              textAlign: "center",
                              cursor: (isDone || isCurrent) ? "pointer" : "default",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: "6px"
                            }}
                          >
                            {isDone ? "✓ " : ""}{s.label}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* ─── STEP 1: PRE-FLIGHT HEALTH AUDIT ─── */}
                  {rolloverStep === 1 && (
                    <div>
                      <h4 style={{ margin: "0 0 14px 0", fontSize: "16px", fontWeight: "800", color: "#0f172a" }}>
                        ደረጃ 1፦ የትምህርት ቤቱ የዳታ ዝግጁነት ፍተሻ (Pre-Flight System Audit)
                      </h4>
                      <p style={{ margin: "0 0 20px 0", fontSize: "13.5px", color: "#64748b" }}>
                        ሲስተሙ የሁሉንም {students.length} ተማሪዎች ውጤትና አቴንዳንስ በትምህርት ቤቱ ፖሊሲ መሰረት ፈትሾ አጠቃላይ ሁኔታውን አዘጋጅቷል፡
                      </p>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px", marginBottom: "24px" }}>
                        <div style={{ padding: "18px", backgroundColor: "#f8fafc", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                          <div style={{ fontSize: "12px", color: "#64748b", fontWeight: "700" }}>ጠቅላላ የተመዘገቡ ተማሪዎች</div>
                          <div style={{ fontSize: "28px", fontWeight: "900", color: "#0f172a", marginTop: "4px" }}>{stats.total}</div>
                          <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "2px" }}>በሲስተሙ የተገኙ</div>
                        </div>

                        <div style={{ padding: "18px", backgroundColor: "#f0fdf4", borderRadius: "12px", border: "1px solid #bbf7d0" }}>
                          <div style={{ fontSize: "12px", color: "#166534", fontWeight: "700" }}>የማለፊያ መስፈርቱን ያሟሉ</div>
                          <div style={{ fontSize: "28px", fontWeight: "900", color: "#16a34a", marginTop: "4px" }}>
                            {stats.promoted + stats.graduated}
                          </div>
                          <div style={{ fontSize: "11.5px", color: "#15803d", marginTop: "2px" }}>
                            ውጤት ≥ {promotionCriteria.passingMarkPct}%
                          </div>
                        </div>

                        <div style={{ padding: "18px", backgroundColor: "#fef2f2", borderRadius: "12px", border: "1px solid #fecaca" }}>
                          <div style={{ fontSize: "12px", color: "#991b1b", fontWeight: "700" }}>የውጤት/አቴንዳንስ ስጋት ያለባቸው</div>
                          <div style={{ fontSize: "28px", fontWeight: "900", color: "#dc2626", marginTop: "4px" }}>{stats.retained}</div>
                          <div style={{ fontSize: "11.5px", color: "#b91c1c", marginTop: "2px" }}>ልዩ ውሳኔ የሚሹ</div>
                        </div>

                        <div style={{ padding: "18px", backgroundColor: "#eff6ff", borderRadius: "12px", border: "1px solid #bfdbfe" }}>
                          <div style={{ fontSize: "12px", color: "#1e40af", fontWeight: "700" }}>ዘንድሮ የሚመረቁ ክፍል</div>
                          <div style={{ fontSize: "28px", fontWeight: "900", color: "#2563eb", marginTop: "4px" }}>
                            {gradeSettings.graduatingGrade}ኛ ክፍል
                          </div>
                          <div style={{ fontSize: "11.5px", color: "#1d4ed8", marginTop: "2px" }}>{stats.graduated} ተማሪዎች</div>
                        </div>
                      </div>

                      <div style={{ display: "flex", justifyContent: "flex-end" }}>
                        <button
                          onClick={() => setRolloverStep(2)}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            padding: "12px 24px",
                            backgroundColor: "#0284c7",
                            color: "#ffffff",
                            border: "none",
                            borderRadius: "10px",
                            fontSize: "14px",
                            fontWeight: "800",
                            cursor: "pointer"
                          }}
                        >
                          ወደ ቅድመ-ዕይታ ቀጥል (Simulation) <ArrowRight size={18} />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* ─── STEP 2: SIMULATION & DRY-RUN PREVIEW ─── */}
                  {rolloverStep === 2 && (
                    <div>
                      <h4 style={{ margin: "0 0 14px 0", fontSize: "16px", fontWeight: "800", color: "#0f172a" }}>
                        ደረጃ 2፦ የሽግግር ቅድመ-ዕይታ (Dry-Run Projection Table)
                      </h4>
                      <p style={{ margin: "0 0 20px 0", fontSize: "13.5px", color: "#64748b" }}>
                        ሽግግሩ ከመፈጸሙ በፊት እያንዳንዱ ክፍል እንዴት እንደሚያልፍ እና ተማሪዎች የት እንደሚመደቡ የቀረበ ትንበያ፦
                      </p>

                      <div style={{ overflowX: "auto", marginBottom: "24px" }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
                          <thead>
                            <tr style={{ backgroundColor: "#f8fafc", borderBottom: "2px solid #e2e8f0" }}>
                              <th style={{ padding: "12px 16px", color: "#475569" }}>የአሁን ክፍል</th>
                              <th style={{ padding: "12px 16px", color: "#475569" }}>ጠቅላላ ተማሪ</th>
                              <th style={{ padding: "12px 16px", color: "#16a34a" }}>ወደ ቀጣይ ክፍል የሚያልፉ</th>
                              <th style={{ padding: "12px 16px", color: "#dc2626" }}>የሚደግሙ (Retained)</th>
                              <th style={{ padding: "12px 16px", color: "#0284c7" }}>የቀጣይ ዓመት ክፍል ምደባ</th>
                            </tr>
                          </thead>
                          <tbody>
                            {Object.entries(gradeMatrix).map(([grade, data], idx) => (
                              <tr key={idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                                <td style={{ padding: "12px 16px", fontWeight: "800", color: "#0f172a" }}>
                                  {grade}ኛ ክፍል
                                </td>
                                <td style={{ padding: "12px 16px", fontWeight: "700" }}>
                                  {data.total} ተማሪዎች
                                </td>
                                <td style={{ padding: "12px 16px", color: "#16a34a", fontWeight: "800" }}>
                                  {data.promoted + data.graduated} ተማሪ
                                </td>
                                <td style={{ padding: "12px 16px", color: "#dc2626", fontWeight: "800" }}>
                                  {data.retained} ተማሪ
                                </td>
                                <td style={{ padding: "12px 16px" }}>
                                  <span style={{ 
                                    padding: "3px 10px", 
                                    borderRadius: "12px", 
                                    fontSize: "12px", 
                                    fontWeight: "800", 
                                    backgroundColor: data.nextGrade.includes("Alumni") ? "#eff6ff" : "#f0fdf4", 
                                    color: data.nextGrade.includes("Alumni") ? "#1e40af" : "#166534" 
                                  }}>
                                    ➔ {data.nextGrade} {sectionStrategy === "pool" ? "(ሴክሽን ድልድል የሚጠበቅ)" : "(ቀጥተኛ ሴክሽን)"}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <button
                          onClick={() => setRolloverStep(1)}
                          style={{ display: "flex", alignItems: "center", gap: "6px", padding: "10px 18px", backgroundColor: "#f1f5f9", border: "none", borderRadius: "8px", fontWeight: "700", cursor: "pointer" }}
                        >
                          <ArrowLeft size={16} /> ተመለስ
                        </button>
                        <button
                          onClick={() => setRolloverStep(3)}
                          style={{ display: "flex", alignItems: "center", gap: "6px", padding: "12px 24px", backgroundColor: "#0284c7", color: "#ffffff", border: "none", borderRadius: "10px", fontWeight: "800", cursor: "pointer" }}
                        >
                          ልዩ ውሳኔዎችን መርምር ({stats.retained}) <ArrowRight size={18} />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* ─── STEP 3: ADMINISTRATIVE OVERRIDES ─── */}
                  {rolloverStep === 3 && (
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "16px" }}>
                        <div>
                          <h4 style={{ margin: 0, fontSize: "16px", fontWeight: "800", color: "#0f172a" }}>
                            ደረጃ 3፦ የዳይሬክተሩ ልዩ ውሳኔዎች (Administrative Overrides)
                          </h4>
                          <span style={{ fontSize: "13px", color: "#64748b" }}>
                            ከማለፊያ ነጥብ ወይም ከአቴንዳንስ ገደብ በታች ያሉ ተማሪዎችን በእጅ መርምሮ ልዩ ውሳኔ መስጫ
                          </span>
                        </div>

                        <input 
                          type="text" 
                          placeholder="የተማሪ ስም ፈልግ..."
                          value={overrideSearch}
                          onChange={(e) => setOverrideSearch(e.target.value)}
                          style={{ padding: "8px 14px", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "13px", width: "220px" }}
                        />
                      </div>

                      {filteredRetainedList.length === 0 ? (
                        <div style={{ padding: "40px", textAlign: "center", backgroundColor: "#f8fafc", borderRadius: "12px", color: "#64748b" }}>
                          🎉 ሁሉም ተማሪዎች የማለፊያ መስፈርቱን አሟልተዋል! ምንም ልዩ ውሳኔ የሚሻ ተማሪ የለም።
                        </div>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "24px" }}>
                          {filteredRetainedList.map(item => {
                            const s = item.student;
                            const override = studentOverrides[s.id];
                            return (
                              <div key={s.id} style={{ padding: "16px", backgroundColor: "#ffffff", borderRadius: "12px", border: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "14px" }}>
                                <div>
                                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                    <span style={{ fontWeight: "800", color: "#0f172a", fontSize: "14.5px" }}>{s.name}</span>
                                    <span style={{ fontSize: "11px", backgroundColor: "#fee2e2", color: "#991b1b", padding: "2px 8px", borderRadius: "4px", fontWeight: "700" }}>
                                      {item.currentGrade} "{s.section || 'A'}"
                                    </span>
                                  </div>
                                  <div style={{ fontSize: "12px", color: "#64748b", marginTop: "4px" }}>
                                    አማካይ ውጤት፦ <strong style={{ color: item.passesGrade ? "#16a34a" : "#dc2626" }}>{item.avgScore}%</strong> · 
                                    አቴንዳንስ፦ <strong style={{ color: item.passesAtt ? "#16a34a" : "#dc2626" }}>{item.attendanceRate}%</strong>
                                  </div>
                                </div>

                                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const reason = window.prompt("የልዩ ማለፊያ ምክንያት (ለምሳሌ፡ የህመም ሰነድ አቅርቧል)፦", "በዳይሬክተር ውሳኔ");
                                      if (reason !== null) {
                                        setStudentOverrides(prev => ({
                                          ...prev,
                                          [s.id]: { action: "promote", reason }
                                        }));
                                      }
                                    }}
                                    style={{
                                      padding: "7px 12px",
                                      borderRadius: "6px",
                                      border: override?.action === "promote" ? "2px solid #10b981" : "1px solid #cbd5e1",
                                      backgroundColor: override?.action === "promote" ? "#ecfdf5" : "#ffffff",
                                      color: override?.action === "promote" ? "#065f46" : "#475569",
                                      fontSize: "12px",
                                      fontWeight: "700",
                                      cursor: "pointer"
                                    }}
                                  >
                                    ልዩ ማለፊያ ፍቀድ ✓
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setStudentOverrides(prev => ({
                                        ...prev,
                                        [s.id]: { action: "makeup", reason: "የማካካሻ ፈተና ተፈቅዷል" }
                                      }));
                                    }}
                                    style={{
                                      padding: "7px 12px",
                                      borderRadius: "6px",
                                      border: override?.action === "makeup" ? "2px solid #f59e0b" : "1px solid #cbd5e1",
                                      backgroundColor: override?.action === "makeup" ? "#fffbeb" : "#ffffff",
                                      color: override?.action === "makeup" ? "#92400e" : "#475569",
                                      fontSize: "12px",
                                      fontWeight: "700",
                                      cursor: "pointer"
                                    }}
                                  >
                                    የማካካሻ ፈተና
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setStudentOverrides(prev => {
                                        const updated = { ...prev };
                                        delete updated[s.id];
                                        return updated;
                                      });
                                    }}
                                    style={{
                                      padding: "7px 12px",
                                      borderRadius: "6px",
                                      border: !override ? "2px solid #dc2626" : "1px solid #cbd5e1",
                                      backgroundColor: !override ? "#fef2f2" : "#ffffff",
                                      color: !override ? "#991b1b" : "#475569",
                                      fontSize: "12px",
                                      fontWeight: "700",
                                      cursor: "pointer"
                                    }}
                                  >
                                    ይድገም (Retain)
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <button
                          onClick={() => setRolloverStep(2)}
                          style={{ display: "flex", alignItems: "center", gap: "6px", padding: "10px 18px", backgroundColor: "#f1f5f9", border: "none", borderRadius: "8px", fontWeight: "700", cursor: "pointer" }}
                        >
                          <ArrowLeft size={16} /> ተመለስ
                        </button>
                        <button
                          onClick={() => setRolloverStep(4)}
                          style={{ display: "flex", alignItems: "center", gap: "6px", padding: "12px 24px", backgroundColor: "#dc2626", color: "#ffffff", border: "none", borderRadius: "10px", fontWeight: "800", cursor: "pointer" }}
                        >
                          ወደ ባክአፕና ሽግግር ቀጥል ➔
                        </button>
                      </div>
                    </div>
                  )}

                  {/* ─── STEP 4: BACKUP & FINAL EXECUTION ─── */}
                  {rolloverStep === 4 && (
                    <div>
                      <h4 style={{ margin: "0 0 14px 0", fontSize: "16px", fontWeight: "800", color: "#991b1b" }}>
                        ደረጃ 4፦ የደመና ባክአፕ ዋስትና እና የሽግግሩ ማጠቃለያ (Backup & Execution)
                      </h4>

                      {/* Snapshot & Platform Integrity Card */}
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "16px", marginBottom: "20px" }}>
                        <div style={{ padding: "20px", backgroundColor: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "14px", display: "flex", alignItems: "flex-start", gap: "14px" }}>
                          <Shield size={26} color="#16a34a" style={{ flexShrink: 0, marginTop: "2px" }} />
                          <div>
                            <strong style={{ fontSize: "14.5px", color: "#166534" }}>የዳታ ጥበቃ ዋስትና (Zero-Data-Loss)</strong>
                            <p style={{ margin: "4px 0 0 0", fontSize: "12.5px", color: "#15803d", lineHeight: "1.6" }}>
                              የሁሉም {students.length} ተማሪዎች ውጤት፣ አቴንዳንስና የክፍያ ታሪክ በሙሉ በደመና ባክአፕ ላይ Snapshot ይወሰዳል።
                            </p>
                          </div>
                        </div>

                        <div style={{ padding: "20px", backgroundColor: "#f0f9ff", border: "1px solid #bae6fd", borderRadius: "14px", display: "flex", alignItems: "flex-start", gap: "14px" }}>
                          <DollarSign size={26} color="#0284c7" style={{ flexShrink: 0, marginTop: "2px" }} />
                          <div>
                            <strong style={{ fontSize: "14.5px", color: "#0369a1" }}>የዋሌትና ትራንስፖርት ጥበቃ</strong>
                            <p style={{ margin: "4px 0 0 0", fontSize: "12.5px", color: "#0284c7", lineHeight: "1.6" }}>
                              የተማሪዎች የካፌ ቦርሳ ገንዘብ ሳይነካ ይሸጋገራል። የተመራቂዎች የአውቶቡስ ምደባና የቆዩ የበር ፍቃዶች በራስ-ሰር ይጸዳሉ።
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Confirmation Checkboxes */}
                      <div style={{ backgroundColor: "#fff5f5", padding: "20px", borderRadius: "14px", border: "1px solid #fee2e2", marginBottom: "24px", display: "flex", flexDirection: "column", gap: "12px" }}>
                        <label style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "13.5px", fontWeight: "700", color: "#7f1d1d", cursor: "pointer" }}>
                          <input 
                            type="checkbox" 
                            checked={confirmationChecks.archiveConfirmed}
                            onChange={(e) => setConfirmationChecks({ ...confirmationChecks, archiveConfirmed: e.target.checked })}
                          />
                          የተማሪዎች ውጤቶች እና አቴንዳንስ ወደ ቋሚ ማህደር (academicHistory) መዛወራቸውን አረጋግጫለሁ።
                        </label>

                        <label style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "13.5px", fontWeight: "700", color: "#7f1d1d", cursor: "pointer" }}>
                          <input 
                            type="checkbox" 
                            checked={confirmationChecks.debtConfirmed}
                            onChange={(e) => setConfirmationChecks({ ...confirmationChecks, debtConfirmed: e.target.checked })}
                          />
                          ያልተከፈሉ የትምህርት ክፍያ ዕዳዎች ወደ አዲሱ ዓመት (priorYearDebt) እንዲተላለፉ ተስማምቻለሁ።
                        </label>

                        <label style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "13.5px", fontWeight: "700", color: "#7f1d1d", cursor: "pointer" }}>
                          <input 
                            type="checkbox" 
                            checked={confirmationChecks.yearConfirmed}
                            onChange={(e) => setConfirmationChecks({ ...confirmationChecks, yearConfirmed: e.target.checked })}
                          />
                          የትምህርት ዘመኑ ከ "{branding.academicYear}" ወደ "{getNextAcademicYear(branding.academicYear)}" እንዲቀየር ፈቅጃለሁ።
                        </label>

                        <label style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "13px", fontWeight: "700", color: "#1e293b", cursor: "pointer", backgroundColor: "#ffffff", padding: "10px 14px", borderRadius: "8px", border: "1px solid #fecaca", marginTop: "4px" }}>
                          <input 
                            type="checkbox" 
                            checked={confirmationChecks.resetHomeroomTeachers}
                            onChange={(e) => setConfirmationChecks({ ...confirmationChecks, resetHomeroomTeachers: e.target.checked })}
                          />
                          <span>(አማራጭ) የአስተማሪዎች የክፍል ሃላፊነት (Homeroom) በአዲሱ ዓመት ባዶ ይሁን (በአዲስ ይመደባል)</span>
                        </label>
                      </div>

                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <button
                          onClick={() => setRolloverStep(3)}
                          disabled={isExecutingRollover}
                          style={{ display: "flex", alignItems: "center", gap: "6px", padding: "10px 18px", backgroundColor: "#f1f5f9", border: "none", borderRadius: "8px", fontWeight: "700", cursor: "pointer" }}
                        >
                          <ArrowLeft size={16} /> ተመለስ
                        </button>

                        <button
                          onClick={handleExecuteAnnualRollover}
                          disabled={isExecutingRollover || !confirmationChecks.archiveConfirmed || !confirmationChecks.debtConfirmed || !confirmationChecks.yearConfirmed}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "10px",
                            padding: "14px 28px",
                            backgroundColor: (confirmationChecks.archiveConfirmed && confirmationChecks.debtConfirmed && confirmationChecks.yearConfirmed) ? "#dc2626" : "#cbd5e1",
                            color: "#ffffff",
                            border: "none",
                            borderRadius: "12px",
                            fontSize: "14.5px",
                            fontWeight: "900",
                            cursor: (confirmationChecks.archiveConfirmed && confirmationChecks.debtConfirmed && confirmationChecks.yearConfirmed && !isExecutingRollover) ? "pointer" : "not-allowed",
                            boxShadow: (confirmationChecks.archiveConfirmed && confirmationChecks.debtConfirmed && confirmationChecks.yearConfirmed) ? "0 4px 16px rgba(220, 38, 38, 0.4)" : "none"
                          }}
                        >
                          <GraduationCap size={20} />
                          {isExecutingRollover ? "ሽግግሩ በደመና ላይ እየተከናወነ ነው..." : "🚀 የደረጃ ሽግግሩን ፈጽም እና አዲሱን ዓመት ጀምር"}
                        </button>
                      </div>
                    </div>
                  )}

                </div>
              )}
            </>
          )}

          {/* ─── SUCCESS CELEBRATION MODAL ─── */}
          {rolloverCompleteData && (
            <div style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: "rgba(15, 23, 42, 0.75)",
              backdropFilter: "blur(6px)",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              zIndex: 99999,
              padding: "20px"
            }}>
              <div style={{
                backgroundColor: "#ffffff",
                borderRadius: "24px",
                maxWidth: "560px",
                width: "100%",
                padding: "36px",
                boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
                textAlign: "center"
              }}>
                <div style={{
                  width: "72px",
                  height: "72px",
                  borderRadius: "24px",
                  backgroundColor: "#ecfdf5",
                  color: "#059669",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto 20px auto",
                  boxShadow: "0 10px 20px -5px rgba(16, 185, 129, 0.3)"
                }}>
                  <Sparkles size={36} />
                </div>

                <h3 style={{ margin: "0 0 8px 0", fontSize: "22px", fontWeight: "900", color: "#0f172a" }}>
                  🎓 የትምህርት ዘመን ሽግግር በስኬት ተፈጽሟል!
                </h3>
                <p style={{ margin: "0 0 24px 0", fontSize: "14px", color: "#64748b" }}>
                  የትምህርት ቤቱ የትምህርት ዘመን ከ <strong>{rolloverCompleteData.fromYear}</strong> ወደ <strong>{rolloverCompleteData.toYear}</strong> በይፋ ተሸጋግሯል።
                </p>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "12px", marginBottom: "24px" }}>
                  <div style={{ padding: "14px", backgroundColor: "#f0fdf4", borderRadius: "14px", border: "1px solid #bbf7d0" }}>
                    <div style={{ fontSize: "11px", fontWeight: "700", color: "#166534" }}>ያለፉ (Promoted)</div>
                    <div style={{ fontSize: "24px", fontWeight: "900", color: "#15803d", marginTop: "4px" }}>{rolloverCompleteData.promoted}</div>
                  </div>
                  <div style={{ padding: "14px", backgroundColor: "#fef2f2", borderRadius: "14px", border: "1px solid #fecaca" }}>
                    <div style={{ fontSize: "11px", fontWeight: "700", color: "#991b1b" }}>የደገሙ (Retained)</div>
                    <div style={{ fontSize: "24px", fontWeight: "900", color: "#b91c1c", marginTop: "4px" }}>{rolloverCompleteData.retained}</div>
                  </div>
                  <div style={{ padding: "14px", backgroundColor: "#eff6ff", borderRadius: "14px", border: "1px solid #bfdbfe" }}>
                    <div style={{ fontSize: "11px", fontWeight: "700", color: "#1e40af" }}>ተመራቂ (Alumni)</div>
                    <div style={{ fontSize: "24px", fontWeight: "900", color: "#1d4ed8", marginTop: "4px" }}>{rolloverCompleteData.graduated}</div>
                  </div>
                </div>

                <div style={{ backgroundColor: "#f8fafc", borderRadius: "14px", padding: "16px", marginBottom: "24px", textAlign: "left", fontSize: "12.5px", color: "#475569", lineHeight: "1.7" }}>
                  <div>✅ የ {rolloverCompleteData.total} ተማሪዎች መረጃዎች በደመና ባክአፕና ማህደር ተቀምጠዋል</div>
                  <div>✅ የተማሪዎች የካፍቴሪያ ዋሌት (Wallet Balance) ሙሉ በሙሉ ሳይነካ ተላልፏል</div>
                  <div>✅ የተመራቂዎች የአውቶቡስ ትራንስፖርት መቀመጫዎች ነጻ ተደርገዋል</div>
                  <div>✅ የቆዩ የበር መውጫና የደንብ ልብስ ፍቃዶች ጸድተዋል</div>
                  {rolloverCompleteData.homeroomReset && <div>✅ የአስተማሪዎች የክፍል ሃላፊነት (Homeroom) ለአዲሱ ዓመት ተለቋል</div>}
                </div>

                <button
                  onClick={() => {
                    setRolloverCompleteData(null);
                    setRolloverStep(1);
                  }}
                  style={{
                    width: "100%",
                    padding: "14px",
                    backgroundColor: "#0284c7",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "12px",
                    fontSize: "15px",
                    fontWeight: "800",
                    cursor: "pointer",
                    boxShadow: "0 4px 14px rgba(2, 132, 199, 0.35)"
                  }}
                >
                  ወደ ቅንብሮች ተመለስ (ቀጥል)
                </button>
              </div>
            </div>
          )}

        </div>
      )}
    </div>
  );
}
