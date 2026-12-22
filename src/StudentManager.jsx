import React, { useState, useEffect, useMemo } from 'react';
import { 
  Users, UserPlus, Search, Filter, FileSpreadsheet, Eye, Printer, 
  Ticket, Edit, Trash2, Key, Phone, AlertTriangle, CheckCircle, 
  Clock, Shield, Heart, Bus, Award, X, ChevronRight, Download,
  Sparkles, RefreshCw, Copy, Check, MapPin, Calendar, BookOpen,
  DollarSign, Activity, AlertCircle, ChevronDown, ExternalLink
} from 'lucide-react';
import { CloudinaryService } from './CloudinaryService';
import { db } from './firebase'; 
import { 
  doc, writeBatch, arrayUnion, arrayRemove, deleteDoc, collection, 
  query, where, getDocs, serverTimestamp, onSnapshot, updateDoc,
  orderBy, limit
} from 'firebase/firestore';
import { QRCodeSVG } from 'qrcode.react';
import * as XLSX from 'xlsx';
import { SecurityService } from './SecurityService';

export default function StudentManager({ 
  schoolId, 
  classes = [], 
  parents = [], 
  students = [], 
  fetchAllData,
  schoolData,
  schoolName = 'Smart Academy'
}) {
  // ─── Core Form & Modal States ───
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [studentToPrint, setStudentToPrint] = useState(null);
  const [idCardSide, setIdCardSide] = useState('both'); // 'both' | 'front' | 'back'
  const [selectedStudentDossier, setSelectedStudentDossier] = useState(null);
  const [dossierTab, setDossierTab] = useState('bio'); // 'bio' | 'academics' | 'finance' | 'attendance' | 'discipline'
  const [dossierSemester, setDossierSemester] = useState('Semester1');
  const [dossierActivities, setDossierActivities] = useState([]);
  const [loadingDossierActivities, setLoadingDossierActivities] = useState(false);
  const [dossierActivityFilter, setDossierActivityFilter] = useState('All');
  
  // Parent Search in Form
  const [parentSearchTerm, setParentSearchTerm] = useState('');
  const [selectedParent, setSelectedParent] = useState(null);
  const [showParentList, setShowParentList] = useState(false);

  // Edit Student
  const [editingStudent, setEditingStudent] = useState(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [editPhotoBase64, setEditPhotoBase64] = useState('');
  const [selectedEditFile, setSelectedEditFile] = useState(null);

  // Digital Pass Modal
  const [showPassModal, setShowPassModal] = useState(false);
  const [selectedStudentForPass, setSelectedStudentForPass] = useState(null);
  const [passForm, setPassForm] = useState({ type: 'exit_pass', durationHours: 24, reason: '' });
  const [isSubmittingPass, setIsSubmittingPass] = useState(false);

  // Buses
  const [buses, setBuses] = useState([]);

  // Filters & Pagination
  const [searchTerm, setSearchTerm] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterGender, setFilterGender] = useState('all');
  const [filterFinance, setFilterFinance] = useState('all'); // 'all' | 'debt' | 'paid'
  const [filterGate, setFilterGate] = useState('all'); // 'all' | 'blocked' | 'active'
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 12;

  // Photo & QR
  const [photoBase64, setPhotoBase64] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [pendingPhotoStudent, setPendingPhotoStudent] = useState(null);

  // Action Menu
  const [activeActionMenu, setActiveActionMenu] = useState(null);

  // ─── Fetch Buses ───
  useEffect(() => {
    if (!schoolId) return;
    const fetchBuses = async () => {
      try {
        const q = query(collection(db, 'buses'), where('schoolId', '==', schoolId));
        const snap = await getDocs(q);
        const busesData = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setBuses(busesData);
      } catch (error) {
        console.error("Error fetching buses:", error);
      }
    };
    fetchBuses();
  }, [schoolId]);

  // ─── Photo Listener for Mobile Camera QR ───
  useEffect(() => {
    if (!pendingPhotoStudent) return;
    const unsub = onSnapshot(doc(db, 'students', pendingPhotoStudent.id), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.photoUrl && data.photoUrl !== "") {
          setPendingPhotoStudent(null);
          setStudentToPrint(data);
          fetchAllData && fetchAllData();
        }
      }
    });
    return () => unsub();
  }, [pendingPhotoStudent]);

  // ─── Live Activity Feed Loader for Student Dossier ───
  useEffect(() => {
    if (!selectedStudentDossier?.id) {
      setDossierActivities([]);
      return;
    }
    const fetchActivities = async () => {
      setLoadingDossierActivities(true);
      try {
        const actRef = collection(db, 'students', selectedStudentDossier.id, 'activities');
        const qAct = query(actRef, orderBy('createdAt', 'desc'), limit(30));
        const snap = await getDocs(qAct);
        const acts = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setDossierActivities(acts);
      } catch (err) {
        console.log('Error fetching student activities:', err);
      }
      setLoadingDossierActivities(false);
    };
    fetchActivities();
  }, [selectedStudentDossier?.id]);

  // Close Action Menu on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('.action-menu-container')) {
        setActiveActionMenu(null);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  // ─── Photo Handlers ───
  const handlePhotoCapture = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setSelectedFile(file);
    setIsCompressing(true);
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      setPhotoBase64(event.target.result); 
      setIsCompressing(false);
    };
  };

  const handleEditPhotoCapture = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setSelectedEditFile(file);
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      setEditPhotoBase64(event.target.result);
    };
  };

  // ─── Register Student ───
  const handleAddStudent = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const fName = e.target.fName.value.trim();
    const mName = e.target.mName.value.trim();
    const lName = e.target.lName.value.trim();
    const classId = e.target.classId.value;
    const parentId = e.target.parentId.value;
    const busId = e.target.busId.value;
    const age = parseInt(e.target.age?.value?.trim()) || 0;
    
    let emergencyPhone = e.target.emergencyPhone?.value.trim();
    let guardianPhone = e.target.guardianPhone?.value.trim();
    const monthlyFee = parseFloat(e.target.monthlyFee.value.trim()) || 0;

    const subCity = e.target.subCity?.value.trim() || "";
    const wereda = e.target.wereda?.value.trim() || "";
    const houseNo = e.target.houseNo?.value.trim() || "";
    const previousSchool = e.target.previousSchool?.value.trim() || "";
    const specialNeeds = e.target.specialNeeds?.value.trim() || "የለም";

    const formatPhone = (phoneInput) => {
      if (!phoneInput) return "";
      let p = phoneInput.replace(/\s+/g, '');
      if (p.startsWith('0')) return '+251' + p.substring(1);
      if (p.startsWith('9') || p.startsWith('7')) return '+251' + p;
      return p;
    };

    emergencyPhone = formatPhone(emergencyPhone);
    guardianPhone = formatPhone(guardianPhone);

    const nameRegex = /^[a-zA-Z\u1200-\u137F\s]{2,50}$/; 
    if (!nameRegex.test(fName) || !nameRegex.test(mName) || !nameRegex.test(lName)) {
      alert("ስህተት: የተማሪው ስም ቁጥር ወይም ልዩ ምልክቶችን መያዝ አይችልም!"); 
      return;
    }

    const phoneRegex = /^\+251[79]\d{8}$/; 
    if (emergencyPhone && !phoneRegex.test(emergencyPhone)) {
      alert("ስህተት: የስልክ ቁጥሩ ትክክል አይደለም! እባክዎ በ 09... ወይም 07... ጀምረው ያስገቡ።"); 
      return;
    }

    setIsSubmitting(true);

    try {
      const year = new Date().getFullYear();
      const timeStampStr = Date.now().toString().slice(-5);
      const secureRandom = Math.floor(10 + Math.random() * 90); 
      const studentId = `STU-${year}-${timeStampStr}-${secureRandom}`;
      
      const selectedClass = classes.find(c => c.id === classId);
      const parentObj = parents.find(p => p.id === parentId);
      const rollNum = selectedClass ? `${selectedClass.gradeLevel}${selectedClass.section}-${Math.floor(100 + Math.random() * 900)}` : `00-000`;

      const rawQrObject = JSON.stringify({ type: 'student', sid: studentId, school: schoolId });
      const secureQrToken = "ARADA-" + btoa(rawQrObject).split('').reverse().join('');

      const studentPhone = e.target.studentPhone?.value?.trim() || "";

      let finalPhotoUrl = "";
      if (selectedFile) {
        const uploadResult = await CloudinaryService.uploadMedia(selectedFile);
        if (uploadResult.success) {
          finalPhotoUrl = uploadResult.url;
        } else {
          alert("ፎቶውን መጫን አልተቻለም! እባክዎ እንደገና ይሞክሩ።");
          setIsSubmitting(false);
          return;
        }
      }

      const studentData = {
        studentId, 
        id: studentId, 
        schoolId, 
        classId: classId,
        stream: e.target.stream?.value || "",
        studentPhone: studentPhone,
        failedLoginAttempts: 0,
        accountLockedUntil: null,
        firstName: fName, 
        middleName: mName, 
        lastName: lName,
        fullName: `${fName} ${mName} ${lName}`,
        nameAmharic: e.target.nameAmharic?.value || "",
        gender: e.target.gender.value,
        age: age, 
        dateOfBirth: "N/A",
        photoUrl: finalPhotoUrl, 
        enrollmentDate: serverTimestamp(), 
        enrollmentYear: year, 
        rollNumber: rollNum,
        qrCodeData: secureQrToken, 
        qrCodeUrl: "", 
        qrCodeGeneratedAt: serverTimestamp(),
        parentId, 
        parentName: parentObj ? parentObj.name : "ያልተመደበ", 
        parentPhone: parentObj ? parentObj.phone : "",
        emergencyContact: {
          name: e.target.emergencyName?.value || "",
          phone: emergencyPhone,
          relationship: e.target.emergencyRel?.value || ""
        },
        guardianId: null, 
        guardianName: e.target.guardianName?.value || null, 
        guardianPhone: guardianPhone,
        address: { subCity, wereda, houseNo }, 
        previousSchool: previousSchool, 
        specialNeeds: specialNeeds,
        academicStatus: "active", 
        currentGrade: selectedClass ? parseInt(selectedClass.gradeLevel) : 0, 
        currentSection: selectedClass ? selectedClass.section : "",
        previousGrade: selectedClass ? parseInt(selectedClass.gradeLevel) - 1 : 0, 
        academicHistory: [], 
        attendance: { 
          presentDays: 0, 
          absentDays: 0, 
          lateDays: 0, 
          totalSchoolDays: 0, 
          attendanceRate: 100, 
          consecutiveAbsences: 0,
          needsDirectorClearance: false
        },
        lastScanIn: null, 
        lastScanOut: null, 
        isInSchool: false,
        fees: { 
          monthlyFee: monthlyFee, 
          registrationFee: 0, 
          materialFee: 0, 
          totalAnnualFee: monthlyFee * 10, 
          totalPaid: 0, 
          totalDebt: 0, 
          totalPenalty: 0, 
          paymentStatus: "unpaid", 
          paymentHistory: [] 
        },
        wallet: { balance: 0, totalDeposited: 0, totalSpent: 0, lastDepositDate: null, transactions: [] },
        totalPoints: 0, 
        rankInClass: 0, 
        rankInSchool: 0, 
        pointsBreakdown: { academic: 0, behavior: 0, sport: 0, attendance: 0 }, 
        badges: [],
        behaviorScore: 100, 
        behaviorNotes: [],
        bloodType: e.target.blood?.value || "", 
        allergies: e.target.allergies?.value ? e.target.allergies.value.split(',').map(a => a.trim()) : [], 
        medications: [], 
        medicalNotes: e.target.medicalNotes?.value || "",
        busId: busId,
        activePasses: [],
        examEligibility: { isEligible: true, reason: null, checkedAt: serverTimestamp() },
        createdAt: serverTimestamp(), 
        updatedAt: serverTimestamp(), 
        createdBy: "director", 
        updatedBy: "director"
      };

      const batch = writeBatch(db);
      batch.set(doc(db, 'students', studentId), studentData);
      
      if (parentId) {
        batch.update(doc(db, 'users', parentId), { childrenIds: arrayUnion(studentId) });
      }
      
      await batch.commit(); 
      e.target.reset(); 
      setPhotoBase64('');
      setSelectedFile(null);
      setSelectedParent(null);
      setShowAddForm(false);
      
      fetchAllData && fetchAllData();

      if (finalPhotoUrl) {
        setStudentToPrint(studentData);
        alert(`✅ ተማሪው በተሳካ ሁኔታ ተመዝግቧል!\n\n📌 የተማሪ መታወቂያ: ${studentId}\n\nመታወቂያውን ማተም ይችላሉ።`);
      } else {
        const cameraLink = `${window.location.origin}/camera/${studentId}`;
        setPendingPhotoStudent({ id: studentId, link: cameraLink, data: studentData });
        alert(`✅ ተማሪው ተመዝግቧል!\n\n📌 የተማሪ መታወቂያ: ${studentId}\n\nፎቶ በስልክ ለማንሳት የ QR ኮዱን በስልክዎ ስካን ያድርጉ።`);
      }
      
    } catch (error) {
      console.error(error);
      alert("ስህተት አጋጥሟል! እባክዎ እንደገና ይሞክሩ።");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ─── Update Student ───
  const handleUpdateStudent = async (e) => {
    e.preventDefault();
    setIsUpdating(true);
    
    try {
      const studentRef = doc(db, 'students', editingStudent.id);
      
      let finalPhotoUrl = editingStudent.photoUrl || "";
      if (selectedEditFile) {
        const uploadResult = await CloudinaryService.uploadMedia(selectedEditFile);
        if (uploadResult.success) {
          finalPhotoUrl = uploadResult.url;
        } else {
          alert("አዲሱን ፎቶ መጫን አልተቻለም!");
          setIsUpdating(false);
          return;
        }
      }

      const fName = e.target.fName.value.trim();
      const mName = e.target.mName.value.trim();
      const lName = e.target.lName.value.trim();
      const newClassId = e.target.classId.value;
      const selectedClass = classes.find(c => c.id === newClassId);
      const newParentId = e.target.parentId.value;
      const parentObj = parents.find(p => p.id === newParentId);

      const updatedPayload = {
        firstName: fName,
        middleName: mName,
        lastName: lName,
        fullName: `${fName} ${mName} ${lName}`,
        nameAmharic: e.target.nameAmharic?.value || "",
        gender: e.target.gender.value,
        age: parseInt(e.target.age.value) || editingStudent.age || 0,
        photoUrl: finalPhotoUrl,
        classId: newClassId,
        currentGrade: selectedClass ? parseInt(selectedClass.gradeLevel) : editingStudent.currentGrade,
        currentSection: selectedClass ? selectedClass.section : editingStudent.currentSection,
        stream: e.target.stream?.value !== undefined ? e.target.stream.value : (editingStudent.stream || ""),
        parentId: newParentId,
        parentName: parentObj ? parentObj.name : editingStudent.parentName,
        parentPhone: parentObj ? parentObj.phone : editingStudent.parentPhone,
        studentPhone: e.target.studentPhone?.value !== undefined ? e.target.studentPhone.value.trim() : (editingStudent.studentPhone || ""),
        emergencyContact: {
          name: e.target.emergencyName?.value || "",
          phone: e.target.emergencyPhone?.value || "",
          relationship: e.target.emergencyRel?.value || ""
        },
        guardianName: e.target.guardianName?.value || null,
        guardianPhone: e.target.guardianPhone?.value || null,
        address: {
          subCity: e.target.subCity?.value || "",
          wereda: e.target.wereda?.value || "",
          houseNo: e.target.houseNo?.value || ""
        },
        bloodType: e.target.blood?.value || "",
        allergies: e.target.allergies?.value ? e.target.allergies.value.split(',').map(a => a.trim()) : [],
        medicalNotes: e.target.medicalNotes?.value || "",
        specialNeeds: e.target.specialNeeds?.value || "የለም",
        busId: e.target.busId.value,
        "fees.monthlyFee": parseFloat(e.target.monthlyFee.value) || editingStudent.fees?.monthlyFee || 0,
        updatedAt: serverTimestamp()
      };

      await updateDoc(studentRef, updatedPayload);
      
      // If student was currently in Dossier view, update state
      if (selectedStudentDossier?.id === editingStudent.id) {
        setSelectedStudentDossier(prev => ({ ...prev, ...updatedPayload }));
      }

      alert("✅ የተማሪው መረጃ በተሳካ ሁኔታ ተስተካክሏል!");
      setEditingStudent(null);
      setSelectedEditFile(null);
      setEditPhotoBase64('');
      fetchAllData && fetchAllData();
    } catch (error) {
      console.error(error);
      alert("ማስተካከል አልተቻለም!");
    } finally {
      setIsUpdating(false);
    }
  };

  // ─── Delete / Deactivate Student ───
  const handleDeleteStudent = async (studentId, studentName, parentId) => {
    const isConfirmed = window.confirm(
      `⚠️ ማስጠንቀቂያ!\n\nተማሪ: "${studentName}" ከትምህርት ቤቱ መዝገብ እንዲሰረዝ እርግጠኛ ነዎት?\n\nይህ እርምጃ የተማሪውን መታወቂያ እና ዳታ ያጠፋል።`
    );
    if (!isConfirmed) return;

    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'students', studentId));
      if (parentId) {
        batch.update(doc(db, 'users', parentId), {
          childrenIds: arrayRemove(studentId)
        });
      }
      await batch.commit();
      
      if (selectedStudentDossier?.id === studentId) {
        setSelectedStudentDossier(null);
      }
      
      alert(`✅ ተማሪ ${studentName} ተሰርዟል!`);
      fetchAllData && fetchAllData();
    } catch (error) {
      console.error(error);
      alert("ተማሪውን መሰረዝ አልተቻለም!");
    }
  };



  // ─── Grant Digital Pass ───
  const handleGrantPass = async (e) => {
    e.preventDefault();
    setIsSubmittingPass(true);
    try {
      const studentRef = doc(db, 'students', selectedStudentForPass.id);
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + Number(passForm.durationHours));

      const passLabels = {
        exit_pass: '🚪 የግቢ መውጫ ፍቃድ (Exit Pass)',
        uniform_pass: '👕 የደንብ ልብስ ፍቃድ (Uniform Pass)',
        exam_pass: '📝 የፈተና መግቢያ ማረጋገጫ (Exam Clearance)',
        free_meal: '🍛 ነፃ ምሳ / ካፌ (Free Meal)'
      };

      const newPass = {
        id: 'PASS-' + Date.now().toString().slice(-6),
        type: passForm.type,
        label: passLabels[passForm.type] || passForm.type,
        reason: passForm.reason,
        grantedBy: 'የግቢ ዳይሬክተር (Director)',
        grantedAt: new Date().toISOString(),
        expiresAt: expiresAt.toISOString(),
        active: true
      };

      await updateDoc(studentRef, {
        activePasses: arrayUnion(newPass)
      });

      if (selectedStudentDossier?.id === selectedStudentForPass.id) {
        setSelectedStudentDossier(prev => ({
          ...prev,
          activePasses: [...(prev.activePasses || []), newPass]
        }));
      }

      alert(`✅ ፍቃድ ለ ${selectedStudentForPass.fullName} በተሳካ ሁኔታ ተሰጥቷል!`);
      setShowPassModal(false);
      setPassForm({ type: 'exit_pass', durationHours: 24, reason: '' });
      fetchAllData && fetchAllData();
    } catch (error) {
      console.error(error);
      alert("ፍቃድ መስጠት አልተቻለም!");
    } finally {
      setIsSubmittingPass(false);
    }
  };

  // ─── Instant Gate Clearance Override ───
  const handleClearGateHold = async (studentId, studentName) => {
    try {
      await updateDoc(doc(db, 'students', studentId), {
        'attendance.needsDirectorClearance': false,
        'attendance.weeklyLateCount': 0
      });
      if (selectedStudentDossier?.id === studentId) {
        setSelectedStudentDossier(prev => ({
          ...prev,
          attendance: { ...prev.attendance, needsDirectorClearance: false, weeklyLateCount: 0 }
        }));
      }
      alert(`✅ ለተማሪ ${studentName} የበረኛ ፍቃድ ተሰጥቷል!`);
      fetchAllData && fetchAllData();
    } catch (err) {
      console.error(err);
      alert("ፍቃድ መስጠት አልተቻለም!");
    }
  };

  // ─── Export Roster to Excel ───
  const handleExportToExcel = () => {
    if (!students || students.length === 0) {
      alert("የሚወጣ የተማሪ ዳታ የለም!");
      return;
    }

    const dataToExport = filteredStudents.map((s, index) => {
      const cls = classes.find(c => c.id === s.classId);
      return {
        "ተ.ቁ": index + 1,
        "የተማሪ መታወቂያ (ID)": s.id,
        "ሙሉ ስም": s.fullName,
        "ስም በአማርኛ": s.nameAmharic || "N/A",
        "ክፍል": cls ? `Grade ${cls.gradeLevel} - ${cls.section}` : "ያልተመደበ",
        "የትምህርት ዘርፍ (Stream)": s.stream === 'natural' ? 'ተፈጥሮ ሳይንስ' : s.stream === 'social' ? 'ማህበራዊ ሳይንስ' : 'አጠቃላይ',
        "ጾታ": s.gender === 'Male' || s.gender === 'ወንድ' ? 'ወንድ' : 'ሴት',
        "እድሜ": s.age || "N/A",
        "የወላጅ ስም": s.parentName || "ያልተመደበ",
        "የወላጅ ስልክ": s.parentPhone || "N/A",
        "የአደጋ ጊዜ ስልክ": s.emergencyContact?.phone || "N/A",
        "ወርሃዊ ክፍያ (ብር)": s.fees?.monthlyFee || 0,
        "ቀሪ ዕዳ (ብር)": s.fees?.totalDebt || 0,
        "የመገኘት ምጣኔ (%)": `${s.attendance?.attendanceRate || 100}%`,
        "የባህሪ ነጥብ": s.behaviorScore || 100,
        "የትራንስፖርት አይነት": s.busId && s.busId !== 'none' ? 'አውቶቡስ' : 'የግል'
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Students_Roster");
    
    let fileName = `School_Students_Roster_${new Date().toISOString().slice(0,10)}.xlsx`;
    if (filterClass) {
      const cls = classes.find(c => c.id === filterClass);
      if (cls) fileName = `Grade_${cls.gradeLevel}_${cls.section}_Roster.xlsx`;
    }
    
    XLSX.writeFile(workbook, fileName);
  };

  // ─── Filtered & Paginated Students ───
  const filteredStudents = useMemo(() => {
    return students.filter(s => {
      // Text Search
      const search = searchTerm.toLowerCase();
      const matchesSearch = !searchTerm || 
        s.fullName?.toLowerCase().includes(search) ||
        s.nameAmharic?.toLowerCase().includes(search) ||
        s.id?.toLowerCase().includes(search) ||
        s.parentName?.toLowerCase().includes(search) ||
        s.parentPhone?.includes(searchTerm);

      // Class Filter
      const matchesClass = !filterClass || s.classId === filterClass;

      // Gender Filter
      const matchesGender = filterGender === 'all' || 
        (filterGender === 'male' && (s.gender === 'Male' || s.gender === 'ወንድ' || s.gender === 'M')) ||
        (filterGender === 'female' && (s.gender === 'Female' || s.gender === 'ሴት' || s.gender === 'F'));

      // Finance Filter
      const hasDebt = (s.fees?.totalDebt || 0) > 0;
      const matchesFinance = filterFinance === 'all' ||
        (filterFinance === 'debt' && hasDebt) ||
        (filterFinance === 'paid' && !hasDebt);

      // Gate Filter
      const isBlocked = s.attendance?.needsDirectorClearance === true;
      const matchesGate = filterGate === 'all' ||
        (filterGate === 'blocked' && isBlocked) ||
        (filterGate === 'active' && !isBlocked);

      return matchesSearch && matchesClass && matchesGender && matchesFinance && matchesGate;
    });
  }, [students, searchTerm, filterClass, filterGender, filterFinance, filterGate]);

  const totalPages = Math.ceil(filteredStudents.length / itemsPerPage);
  const currentStudents = filteredStudents.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  // ─── Key Metrics Summary ───
  const metrics = useMemo(() => {
    const total = students.length;
    const male = students.filter(s => s.gender === 'Male' || s.gender === 'ወንድ' || s.gender === 'M').length;
    const female = students.filter(s => s.gender === 'Female' || s.gender === 'ሴት' || s.gender === 'F').length;
    const withDebt = students.filter(s => (s.fees?.totalDebt || 0) > 0);
    const totalDebtAmount = withDebt.reduce((sum, s) => sum + (s.fees?.totalDebt || 0), 0);
    const gateBlocked = students.filter(s => s.attendance?.needsDirectorClearance === true).length;
    const busUsers = students.filter(s => s.busId && s.busId !== 'none').length;
    return { total, male, female, withDebtCount: withDebt.length, totalDebtAmount, gateBlocked, busUsers };
  }, [students]);

  return (
    <div style={{ padding: '0 0 60px 0' }}>
      
      {/* ─── Top Executive Header Ribbon ─── */}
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
            <span style={{ 
              display: 'inline-flex', 
              padding: '6px', 
              borderRadius: '10px', 
              backgroundColor: '#eff6ff', 
              color: '#0284c7' 
            }}>
              <Users size={22} />
            </span>
            <h2 style={{ margin: 0, fontSize: '21px', fontWeight: '800', color: '#0f172a' }}>
              የተማሪዎች ማስተዳደሪያ እና መመዝገቢያ ማዕከል (Student Master ERP & Dossier)
            </h2>
          </div>
          <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
            የተማሪዎችን 360° ሙሉ ማህደር፣ የትምህርት አፈጻጸም፣ የክፍያ ሁኔታ፣ አቴንዳንስ፣ መታወቂያ እና የዲጂታል ፍቃድ ማስተዳደሪያ
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            onClick={handleExportToExcel}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 18px',
              backgroundColor: '#ffffff',
              color: '#0f172a',
              border: '1px solid #cbd5e1',
              borderRadius: '10px',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer',
              boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
            }}
          >
            <FileSpreadsheet size={16} color="#10b981" />
            <span>Excel አውርድ (Roster)</span>
          </button>

          <button
            onClick={() => setShowAddForm(prev => !prev)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 20px',
              backgroundColor: showAddForm ? '#64748b' : '#0284c7',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              fontSize: '13.5px',
              fontWeight: '700',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)'
            }}
          >
            {showAddForm ? <X size={17} /> : <UserPlus size={17} />}
            <span>{showAddForm ? 'ቅጹን ዝጋ' : '+ አዲስ ተማሪ መዝግብ'}</span>
          </button>
        </div>
      </div>

      {/* ─── Metric Pills HUD ─── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: '16px',
        marginBottom: '24px'
      }}>
        {/* Total Students */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          padding: '16px 20px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          gap: '14px'
        }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', backgroundColor: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0284c7' }}>
            <Users size={22} />
          </div>
          <div>
            <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>ጠቅላላ የተመዘገቡ</div>
            <div style={{ fontSize: '20px', fontWeight: '800', color: '#0f172a' }}>{metrics.total} <span style={{ fontSize: '12px', fontWeight: '600', color: '#94a3b8' }}>ተማሪዎች</span></div>
          </div>
        </div>

        {/* Gender Ratio */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          padding: '16px 20px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          gap: '14px'
        }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', backgroundColor: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16a34a' }}>
            <Activity size={22} />
          </div>
          <div>
            <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>የጾታ ስብጥር</div>
            <div style={{ fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
              👦 {metrics.male} ወንድ <span style={{ color: '#cbd5e1' }}>•</span> 👧 {metrics.female} ሴት
            </div>
          </div>
        </div>

        {/* Debt Status */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          padding: '16px 20px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          gap: '14px'
        }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', backgroundColor: '#fffbeb', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#d97706' }}>
            <DollarSign size={22} />
          </div>
          <div>
            <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>የክፍያ ዕዳ ያለባቸው</div>
            <div style={{ fontSize: '18px', fontWeight: '800', color: '#b45309' }}>
              {metrics.withDebtCount} <span style={{ fontSize: '12px', fontWeight: '600', color: '#d97706' }}>({metrics.totalDebtAmount.toLocaleString()} ብር)</span>
            </div>
          </div>
        </div>

        {/* Gate Blocked */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          padding: '16px 20px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          gap: '14px'
        }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', backgroundColor: metrics.gateBlocked > 0 ? '#fef2f2' : '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', color: metrics.gateBlocked > 0 ? '#dc2626' : '#94a3b8' }}>
            <Shield size={22} />
          </div>
          <div>
            <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>የበረኛ ፍቃድ ተጠባቂ</div>
            <div style={{ fontSize: '18px', fontWeight: '800', color: metrics.gateBlocked > 0 ? '#dc2626' : '#0f172a' }}>
              {metrics.gateBlocked} <span style={{ fontSize: '12px', fontWeight: '600', color: '#94a3b8' }}>ተማሪዎች</span>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Collapsible Master Registration Form ─── */}
      {showAddForm && (
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          padding: '28px',
          border: '1px solid #cbd5e1',
          boxShadow: '0 8px 30px rgba(0,0,0,0.06)',
          marginBottom: '28px',
          animation: 'fadeIn 0.2s ease-out'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
            <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Sparkles size={19} color="#0284c7" />
              አዲስ ተማሪ መመዝገቢያ ቅጽ (Student Master Registration)
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold' }}
            >
              ዝጋ ✕
            </button>
          </div>

          <form onSubmit={handleAddStudent} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px' }}>
            
            {/* Column 1: Personal Info */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ fontSize: '13.5px', fontWeight: '800', color: '#0284c7', borderBottom: '2px solid #e0f2fe', paddingBottom: '6px' }}>
                1. የግል መረጃ (Personal Bio)
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <input name="fName" type="text" placeholder="ስም (First Name) *" required style={styles.input} />
                <input name="mName" type="text" placeholder="የአባት ስም *" required style={styles.input} />
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <input name="lName" type="text" placeholder="የአያት ስም *" required style={styles.input} />
                <input name="nameAmharic" type="text" placeholder="ሙሉ ስም በአማርኛ (አማራጭ)" style={styles.input} />
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <input name="age" type="number" placeholder="እድሜ (ምሳሌ፡ 12) *" min="3" max="25" required style={{ ...styles.input, flex: 1 }} />
                <select name="gender" required style={{ ...styles.input, flex: 1 }}>
                  <option value="">ጾታ ይምረጡ *</option>
                  <option value="Male">ወንድ (Male)</option>
                  <option value="Female">ሴት (Female)</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', display: 'block', marginBottom: '4px' }}>
                  የተማሪው ፎቶ (የቀጥታ ካሜራ ወይም ፋይል)
                </label>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <input 
                    type="file" 
                    accept="image/*" 
                    onChange={handlePhotoCapture}
                    style={{ fontSize: '12px', flex: 1 }}
                  />
                  {photoBase64 && (
                    <img 
                      src={photoBase64} 
                      alt="Preview" 
                      style={{ width: '40px', height: '40px', borderRadius: '8px', objectFit: 'cover', border: '1px solid #cbd5e1' }} 
                    />
                  )}
                </div>
              </div>

              <div>
                <label style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', display: 'block', marginBottom: '4px' }}>
                  የመኖሪያ አድራሻ
                </label>
                <input name="subCity" type="text" placeholder="ክፍለ ከተማ / ዞን" style={styles.input} />
                <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                  <input name="wereda" type="text" placeholder="ወረዳ / ቀበሌ" style={{ ...styles.input, flex: 1 }} />
                  <input name="houseNo" type="text" placeholder="የቤት ቁጥር" style={{ ...styles.input, width: '90px' }} />
                </div>
              </div>
            </div>

            {/* Column 2: Academic & Guardian */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ fontSize: '13.5px', fontWeight: '800', color: '#0284c7', borderBottom: '2px solid #e0f2fe', paddingBottom: '6px' }}>
                2. ትምህርት እና ወላጅ (Academic & Guardian)
              </div>

              <select name="classId" required style={styles.input}>
                <option value="">-- የሚመደብበት ክፍል ይምረጡ * --</option>
                {classes.map(c => (
                  <option key={c.id} value={c.id}>
                    Grade {c.gradeLevel} - {c.section} ({c.classNameAmharic || `${c.gradeLevel}ኛ ${c.section}`})
                  </option>
                ))}
              </select>

              <div>
                <label style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', display: 'block', marginBottom: '4px' }}>
                  የትምህርት ዘርፍ (Stream - ለ 11ኛ እና 12ኛ ክፍል)
                </label>
                <select name="stream" style={styles.input}>
                  <option value="">-- የትምህርት ዘርፍ (Stream) ይምረጡ --</option>
                  <option value="natural">🌱 ተፈጥሮ ሳይንስ (Natural Science - 11ኛ & 12ኛ)</option>
                  <option value="social">⚖️ ማህበራዊ ሳይንስ (Social Science - 11ኛ & 12ኛ)</option>
                  <option value="common">📚 አጠቃላይ / 1ኛ - 10ኛ ክፍል (Common Curriculum)</option>
                </select>
              </div>

              <input name="previousSchool" type="text" placeholder="የቀድሞ ት/ቤት (አዲስ ለሆኑ ብቻ)" style={styles.input} />

              {/* Searchable Parent Picker */}
              <div style={{ position: 'relative' }}>
                <label style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', display: 'block', marginBottom: '4px' }}>
                  ወላጅ ይፈልጉ እና ያገናኙ
                </label>
                <input 
                  type="text" 
                  placeholder="የወላጅ ስም ወይም ስልክ ይፈልጉ..." 
                  value={parentSearchTerm}
                  onChange={(e) => { setParentSearchTerm(e.target.value); setShowParentList(true); }}
                  onFocus={() => setShowParentList(true)}
                  style={styles.input}
                />
                <input type="hidden" name="parentId" value={selectedParent?.id || ''} />

                {selectedParent && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f0fdf4', padding: '6px 10px', borderRadius: '6px', marginTop: '4px', border: '1px solid #bbf7d0', fontSize: '12px' }}>
                    <span style={{ color: '#166534', fontWeight: '700' }}>
                      👤 {selectedParent.name} ({selectedParent.phone})
                    </span>
                    <button 
                      type="button" 
                      onClick={() => { setSelectedParent(null); setParentSearchTerm(''); }}
                      style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontWeight: 'bold' }}
                    >
                      ✕
                    </button>
                  </div>
                )}

                {showParentList && parentSearchTerm && !selectedParent && (
                  <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, maxHeight: '160px', overflowY: 'auto', backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', zIndex: 30, boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
                    {parents.filter(p => p.name.toLowerCase().includes(parentSearchTerm.toLowerCase()) || p.phone.includes(parentSearchTerm)).slice(0, 8).map(p => (
                      <div 
                        key={p.id}
                        onClick={() => { setSelectedParent(p); setParentSearchTerm(p.name); setShowParentList(false); }}
                        style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #f1f5f9', fontSize: '12.5px' }}
                      >
                        <strong>{p.name}</strong> • <span style={{ color: '#64748b' }}>{p.phone}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', display: 'block', marginBottom: '4px' }}>
                  የአደጋ ጊዜ ተጠሪ (Emergency Contact)
                </label>
                <input name="emergencyName" type="text" placeholder="የተጠሪው ሙሉ ስም" style={styles.input} />
                <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                  <input name="emergencyPhone" type="text" placeholder="ስልክ (09...)" style={{ ...styles.input, flex: 1 }} />
                  <input name="emergencyRel" type="text" placeholder="ዝምድና" style={{ ...styles.input, width: '100px' }} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <input name="guardianName" type="text" placeholder="የሞግዚት ስም (ካለ)" style={{ ...styles.input, flex: 1 }} />
                <input name="guardianPhone" type="text" placeholder="የሞግዚት ስልክ" style={{ ...styles.input, flex: 1 }} />
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', display: 'block', marginBottom: '4px' }}>
                  የተማሪው የግል ስልክ (አማራጭ - ለከፍተኛ ክፍል / High School)
                </label>
                <input 
                  name="studentPhone" 
                  type="text" 
                  placeholder="የተማሪው የግል ስልክ (09... / 07...)" 
                  style={styles.input} 
                />
              </div>
            </div>

            {/* Column 3: Health, Transport & Fees */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ fontSize: '13.5px', fontWeight: '800', color: '#0284c7', borderBottom: '2px solid #e0f2fe', paddingBottom: '6px' }}>
                3. ጤና፣ ትራንስፖርት እና ክፍያ (Health & Transport)
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <select name="blood" style={{ ...styles.input, width: '120px' }}>
                  <option value="">የደም አይነት</option>
                  <option value="A+">A+</option>
                  <option value="A-">A-</option>
                  <option value="B+">B+</option>
                  <option value="B-">B-</option>
                  <option value="O+">O+</option>
                  <option value="O-">O-</option>
                  <option value="AB+">AB+</option>
                  <option value="AB-">AB-</option>
                </select>

                <input 
                  name="monthlyFee" 
                  type="number" 
                  placeholder="ወርሃዊ የትምህርት ክፍያ (ብር) *" 
                  defaultValue="2500" 
                  required 
                  style={{ ...styles.input, flex: 1 }} 
                />
              </div>

              <input name="allergies" type="text" placeholder="አለርጂዎች (በኮማ የተለዩ - ካለ)" style={styles.input} />
              <input name="medicalNotes" type="text" placeholder="የህክምና ማስታወሻ (ምሳሌ፡ አስም አለበት...)" style={styles.input} />
              <input name="specialNeeds" type="text" placeholder="ልዩ ፍላጎት / የአካል ጉዳት (ካለ)" style={styles.input} />

              <div>
                <label style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', display: 'block', marginBottom: '4px' }}>
                  የትራንስፖርት ምደባ (School Bus Assignment)
                </label>
                <select name="busId" style={styles.input}>
                  <option value="none">በእግር / የግል ትራንስፖርት (No Bus)</option>
                  {buses.map(b => (
                    <option key={b.id} value={b.id}>
                      🚌 {b.busName || `Bus #${b.plateNumber}`} ({b.route || 'መስመር'})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ marginTop: 'auto', paddingTop: '10px' }}>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  style={{
                    width: '100%',
                    padding: '14px',
                    backgroundColor: '#10b981',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    fontSize: '14px',
                    fontWeight: '800',
                    cursor: 'pointer',
                    boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px'
                  }}
                >
                  <Sparkles size={18} />
                  <span>{isSubmitting ? 'በመመዝገብ ላይ...' : 'የተማሪ መታወቂያ እና ፒን ፍጠር (Generate Profile)'}</span>
                </button>
              </div>
            </div>

          </form>
        </div>
      )}

      {/* ─── Search & Multi-Filter Control Bar ─── */}
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        padding: '18px 24px',
        border: '1px solid #e2e8f0',
        boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
        marginBottom: '20px',
        display: 'flex',
        flexWrap: 'wrap',
        gap: '12px',
        alignItems: 'center',
        justifyContent: 'space-between'
      }}>
        {/* Left: Search & Filters */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', flex: 1 }}>
          
          {/* Search Input */}
          <div style={{ position: 'relative', minWidth: '260px', flex: 1 }}>
            <Search size={16} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
            <input 
              type="text" 
              placeholder="በተማሪ ስም፣ ID ወይም የወላጅ ስልክ ይፈልጉ..." 
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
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
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
              >
                ✕
              </button>
            )}
          </div>

          {/* Class Filter */}
          <select 
            value={filterClass} 
            onChange={(e) => { setFilterClass(e.target.value); setCurrentPage(1); }}
            style={{ padding: '9px 12px', borderRadius: '9px', border: '1px solid #cbd5e1', fontSize: '13px', outline: 'none', backgroundColor: '#ffffff', cursor: 'pointer' }}
          >
            <option value="">ሁሉም ክፍሎች (All Classes)</option>
            {classes.map(c => (
              <option key={c.id} value={c.id}>
                Grade {c.gradeLevel} - {c.section}
              </option>
            ))}
          </select>

          {/* Gender Filter */}
          <select 
            value={filterGender} 
            onChange={(e) => { setFilterGender(e.target.value); setCurrentPage(1); }}
            style={{ padding: '9px 12px', borderRadius: '9px', border: '1px solid #cbd5e1', fontSize: '13px', outline: 'none', backgroundColor: '#ffffff', cursor: 'pointer' }}
          >
            <option value="all">ሁሉም ጾታ</option>
            <option value="male">👦 ወንድ ብቻ</option>
            <option value="female">👧 ሴት ብቻ</option>
          </select>

          {/* Finance Filter */}
          <select 
            value={filterFinance} 
            onChange={(e) => { setFilterFinance(e.target.value); setCurrentPage(1); }}
            style={{ padding: '9px 12px', borderRadius: '9px', border: '1px solid #cbd5e1', fontSize: '13px', outline: 'none', backgroundColor: '#ffffff', cursor: 'pointer' }}
          >
            <option value="all">ሁሉም ክፍያ ሁኔታ</option>
            <option value="debt">⚠️ ዕዳ ያለባቸው ብቻ</option>
            <option value="paid">✅ ያጠናቀቁ ብቻ</option>
          </select>

          {/* Gate Filter */}
          <select 
            value={filterGate} 
            onChange={(e) => { setFilterGate(e.target.value); setCurrentPage(1); }}
            style={{ padding: '9px 12px', borderRadius: '9px', border: '1px solid #cbd5e1', fontSize: '13px', outline: 'none', backgroundColor: '#ffffff', cursor: 'pointer' }}
          >
            <option value="all">ሁሉም የበረኛ ሁኔታ</option>
            <option value="blocked">🛑 በር ላይ የታገዱ</option>
            <option value="active">🟢 ንቁ ተማሪዎች</option>
          </select>

        </div>

        {/* Right: Counter Badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '13px', color: '#64748b' }}>
            የተገኙ፡ <strong style={{ color: '#0f172a' }}>{filteredStudents.length}</strong> ተማሪዎች
          </span>
          {(searchTerm || filterClass || filterGender !== 'all' || filterFinance !== 'all' || filterGate !== 'all') && (
            <button
              onClick={() => {
                setSearchTerm('');
                setFilterClass('');
                setFilterGender('all');
                setFilterFinance('all');
                setFilterGate('all');
                setCurrentPage(1);
              }}
              style={{ background: 'none', border: 'none', color: '#0284c7', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer', textDecoration: 'underline' }}
            >
              ማጣሪያዎችን አፅዳ
            </button>
          )}
        </div>
      </div>

      {/* ─── Modern Student Roster Table ─── */}
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        border: '1px solid #e2e8f0',
        boxShadow: '0 4px 20px -4px rgba(15, 23, 42, 0.04)',
        overflow: 'hidden'
      }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                <th style={{ padding: '14px 18px', color: '#475569', fontWeight: '800' }}>ተማሪ (Student)</th>
                <th style={{ padding: '14px 18px', color: '#475569', fontWeight: '800' }}>ክፍል (Class)</th>
                <th style={{ padding: '14px 18px', color: '#475569', fontWeight: '800' }}>ወላጅ / ስልክ (Guardian)</th>
                <th style={{ padding: '14px 18px', color: '#475569', fontWeight: '800' }}>ክፍያ (Tuition & Debt)</th>
                <th style={{ padding: '14px 18px', color: '#475569', fontWeight: '800' }}>አቴንዳንስ (Attendance)</th>
                <th style={{ padding: '14px 18px', color: '#475569', fontWeight: '800', textAlign: 'right' }}>ተግባራት (Actions)</th>
              </tr>
            </thead>
            <tbody>
              {currentStudents.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                    ምንም ተማሪ አልተገኘም።
                  </td>
                </tr>
              ) : (
                currentStudents.map((s) => {
                  const cls = classes.find(c => c.id === s.classId);
                  const isBlocked = s.attendance?.needsDirectorClearance === true;
                  const hasDebt = (s.fees?.totalDebt || 0) > 0;
                  const isMenuOpen = activeActionMenu === s.id;

                  return (
                    <tr 
                      key={s.id} 
                      style={{ 
                        borderBottom: '1px solid #f1f5f9',
                        transition: 'background-color 0.15s ease',
                        backgroundColor: isBlocked ? '#fff5f5' : '#ffffff'
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = isBlocked ? '#fef2f2' : '#f8fafc'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = isBlocked ? '#fff5f5' : '#ffffff'; }}
                    >
                      {/* Student Info */}
                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <div 
                            style={{ 
                              width: '42px', 
                              height: '42px', 
                              borderRadius: '12px', 
                              backgroundColor: '#e2e8f0', 
                              backgroundImage: `url(${s.photoUrl || 'https://cdn-icons-png.flaticon.com/512/149/149071.png'})`, 
                              backgroundSize: 'cover',
                              backgroundPosition: 'center',
                              border: isBlocked ? '2px solid #ef4444' : '1px solid #cbd5e1',
                              flexShrink: 0
                            }} 
                          />
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span 
                                onClick={() => { setSelectedStudentDossier(s); setDossierTab('bio'); }}
                                style={{ fontWeight: '800', color: '#0f172a', fontSize: '13.5px', cursor: 'pointer', textDecoration: 'none' }}
                                onMouseEnter={(e) => e.currentTarget.style.color = '#0284c7'}
                                onMouseLeave={(e) => e.currentTarget.style.color = '#0f172a'}
                              >
                                {s.fullName}
                              </span>
                              {s.gender === 'Female' || s.gender === 'ሴት' ? '👧' : '👦'}
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px', flexWrap: 'wrap' }}>
                              <span style={{ fontFamily: 'monospace', fontSize: '11px', color: '#64748b', backgroundColor: '#f1f5f9', padding: '1px 6px', borderRadius: '4px' }}>
                                {s.id}
                              </span>

                              {isBlocked && (
                                <span style={{ fontSize: '10.5px', fontWeight: '800', color: '#dc2626', backgroundColor: '#fee2e2', padding: '1px 6px', borderRadius: '4px' }}>
                                  🛑 በር ላይ ታግዷል
                                </span>
                              )}

                              {s.isInSchool && (
                                <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#16a34a', backgroundColor: '#dcfce7', padding: '1px 6px', borderRadius: '4px' }}>
                                  🟢 ግቢ ውስጥ
                                </span>
                              )}

                              {s.busId && s.busId !== 'none' && (
                                <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#0284c7', backgroundColor: '#eff6ff', padding: '1px 6px', borderRadius: '4px' }}>
                                  🚌 አውቶቡስ
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Class */}
                      <td style={{ padding: '14px 18px' }}>
                        {cls ? (
                          <div>
                          <span style={{ 
                            display: 'inline-block',
                            padding: '4px 10px', 
                            borderRadius: '8px', 
                            backgroundColor: '#eff6ff', 
                            color: '#1d4ed8', 
                            fontWeight: '800',
                            fontSize: '12px' 
                          }}>
                            Grade {cls.gradeLevel} - {cls.section}
                          </span>
                          {s.stream && s.stream !== 'common' && (
                            <div style={{ marginTop: '4px' }}>
                              <span style={{
                                fontSize: '10.5px',
                                fontWeight: '800',
                                padding: '2px 6px',
                                borderRadius: '6px',
                                backgroundColor: s.stream === 'natural' ? '#ecfdf5' : '#fef3c7',
                                color: s.stream === 'natural' ? '#047857' : '#b45309',
                                border: s.stream === 'natural' ? '1px solid #a7f3d0' : '1px solid #fde68a'
                              }}>
                                {s.stream === 'natural' ? '🌱 ተፈጥሮ' : '⚖️ ማህበራዊ'}
                              </span>
                            </div>
                          )}
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '12px' }}>ያልተመደበ</span>
                        )}
                      </td>

                      {/* Parent & Phone */}
                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ fontWeight: '700', color: '#1e293b' }}>{s.parentName || 'ያልተመደበ'}</div>
                        {s.parentPhone && (
                          <a 
                            href={`tel:${s.parentPhone}`}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#0284c7', fontSize: '12px', textDecoration: 'none', marginTop: '2px' }}
                          >
                            <Phone size={12} />
                            <span>{s.parentPhone}</span>
                          </a>
                        )}
                      </td>

                      {/* Tuition & Debt */}
                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ fontSize: '12.5px', color: '#334155' }}>
                          {(s.fees?.monthlyFee || 0).toLocaleString()} ብር/ወር
                        </div>
                        {hasDebt ? (
                          <span style={{ display: 'inline-block', marginTop: '2px', fontSize: '11px', fontWeight: '800', color: '#b45309', backgroundColor: '#fef3c7', padding: '2px 8px', borderRadius: '6px' }}>
                            ⚠️ {s.fees.totalDebt.toLocaleString()} ብር ዕዳ
                          </span>
                        ) : (
                          <span style={{ display: 'inline-block', marginTop: '2px', fontSize: '11px', fontWeight: '700', color: '#15803d', backgroundColor: '#dcfce7', padding: '2px 8px', borderRadius: '6px' }}>
                            ✅ ተከፍሏል
                          </span>
                        )}
                      </td>

                      {/* Attendance */}
                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontWeight: '800', color: (s.attendance?.attendanceRate || 100) < 85 ? '#dc2626' : '#1e293b' }}>
                            {s.attendance?.attendanceRate ?? 100}%
                          </span>
                        </div>
                        <div style={{ width: '80px', height: '5px', backgroundColor: '#e2e8f0', borderRadius: '4px', overflow: 'hidden', marginTop: '4px' }}>
                          <div 
                            style={{ 
                              width: `${Math.min(100, s.attendance?.attendanceRate ?? 100)}%`, 
                              height: '100%', 
                              backgroundColor: (s.attendance?.attendanceRate || 100) < 85 ? '#ef4444' : '#10b981' 
                            }} 
                          />
                        </div>
                      </td>

                      {/* Clean Actions Column */}
                      <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                          
                          {/* Primary: View Dossier Button */}
                          <button
                            onClick={() => { setSelectedStudentDossier(s); setDossierTab('bio'); }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '7px 14px',
                              backgroundColor: '#0284c7',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '8px',
                              fontWeight: '800',
                              fontSize: '12px',
                              cursor: 'pointer',
                              boxShadow: '0 2px 6px rgba(2, 132, 199, 0.25)'
                            }}
                            title="የተማሪውን 360° ሙሉ ማህደር ይመልከቱ"
                          >
                            <Eye size={14} />
                            <span>ማህደር</span>
                          </button>

                          {/* Secondary Action Dropdown */}
                          <div className="action-menu-container" style={{ position: 'relative' }}>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveActionMenu(isMenuOpen ? null : s.id);
                              }}
                              style={{
                                padding: '7px 10px',
                                backgroundColor: isMenuOpen ? '#e2e8f0' : '#f1f5f9',
                                color: '#475569',
                                border: '1px solid #cbd5e1',
                                borderRadius: '8px',
                                fontWeight: '800',
                                fontSize: '13px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                              }}
                              title="ተጨማሪ አማራጮች"
                            >
                              •••
                            </button>

                            {isMenuOpen && (
                              <div style={{
                                position: 'absolute',
                                right: 0,
                                top: '100%',
                                marginTop: '4px',
                                width: '210px',
                                backgroundColor: '#ffffff',
                                borderRadius: '12px',
                                border: '1px solid #e2e8f0',
                                boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.15)',
                                zIndex: 40,
                                padding: '6px',
                                textAlign: 'left',
                                animation: 'fadeIn 0.15s ease-out'
                              }}>
                                {/* Print ID Card */}
                                <button
                                  onClick={() => { setStudentToPrint(s); setActiveActionMenu(null); }}
                                  style={styles.actionMenuItem}
                                >
                                  <Printer size={15} color="#0284c7" />
                                  <span>መታወቂያ አትም (ID Card)</span>
                                </button>

                                {/* Issue Pass */}
                                <button
                                  onClick={() => { setSelectedStudentForPass(s); setShowPassModal(true); setActiveActionMenu(null); }}
                                  style={styles.actionMenuItem}
                                >
                                  <Ticket size={15} color="#8b5cf6" />
                                  <span>ልዩ ፍቃድ ስጥ (Digital Pass)</span>
                                </button>

                                {/* Edit Student */}
                                <button
                                  onClick={() => { setEditingStudent(s); setActiveActionMenu(null); }}
                                  style={styles.actionMenuItem}
                                >
                                  <Edit size={15} color="#f59e0b" />
                                  <span>መረጃ አሻሽል (Edit)</span>
                                </button>

                                {/* Gate Clearance Override if blocked */}
                                {isBlocked && (
                                  <button
                                    onClick={() => { handleClearGateHold(s.id, s.fullName); setActiveActionMenu(null); }}
                                    style={{ ...styles.actionMenuItem, color: '#16a34a' }}
                                  >
                                    <Shield size={15} color="#16a34a" />
                                    <span>የበር ፍቃድ ስጥ (Clear Gate)</span>
                                  </button>
                                )}



                                <div style={{ borderTop: '1px solid #f1f5f9', margin: '4px 0' }}></div>

                                {/* Delete */}
                                <button
                                  onClick={() => { handleDeleteStudent(s.id, s.fullName, s.parentId); setActiveActionMenu(null); }}
                                  style={{ ...styles.actionMenuItem, color: '#dc2626' }}
                                >
                                  <Trash2 size={15} color="#dc2626" />
                                  <span>ተማሪውን ሰርዝ (Delete)</span>
                                </button>
                              </div>
                            )}
                          </div>

                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* ─── Pagination ─── */}
        {totalPages > 1 && (
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '16px 24px',
            backgroundColor: '#ffffff',
            borderTop: '1px solid #e2e8f0',
            fontSize: '13px',
            color: '#64748b'
          }}>
            <div>
              ገፅ <strong style={{ color: '#0f172a' }}>{currentPage}</strong> ከ <strong style={{ color: '#0f172a' }}>{totalPages}</strong>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                style={{
                  padding: '6px 14px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: currentPage === 1 ? '#f8fafc' : '#ffffff',
                  color: currentPage === 1 ? '#cbd5e1' : '#0f172a',
                  cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                  fontWeight: '700'
                }}
              >
                ‹ ቀዳሚ
              </button>
              
              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                style={{
                  padding: '6px 14px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: currentPage === totalPages ? '#f8fafc' : '#ffffff',
                  color: currentPage === totalPages ? '#cbd5e1' : '#0f172a',
                  cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                  fontWeight: '700'
                }}
              >
                ቀጣይ ›
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ─── 360° Student Dossier Slide-Over / Modal ─── */}
      {selectedStudentDossier && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 1100,
          padding: '20px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            width: '100%',
            maxWidth: '960px',
            maxHeight: '92vh',
            overflowY: 'auto',
            boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
            display: 'flex',
            flexDirection: 'column',
            animation: 'fadeIn 0.2s ease-out'
          }}>
            {/* Dossier Header */}
            <div style={{
              background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
              padding: '28px',
              color: '#ffffff',
              borderTopLeftRadius: '20px',
              borderTopRightRadius: '20px',
              position: 'relative'
            }}>
              <button
                onClick={() => setSelectedStudentDossier(null)}
                style={{
                  position: 'absolute',
                  top: '20px',
                  right: '20px',
                  background: 'rgba(255,255,255,0.1)',
                  border: 'none',
                  borderRadius: '50%',
                  width: '36px',
                  height: '36px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                  cursor: 'pointer',
                  fontSize: '16px'
                }}
              >
                ✕
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
                <div style={{
                  width: '84px',
                  height: '84px',
                  borderRadius: '16px',
                  backgroundColor: '#334155',
                  backgroundImage: `url(${selectedStudentDossier.photoUrl || 'https://cdn-icons-png.flaticon.com/512/149/149071.png'})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  border: '3px solid #38bdf8',
                  boxShadow: '0 4px 14px rgba(0,0,0,0.3)',
                  flexShrink: 0
                }} />

                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <h3 style={{ margin: 0, fontSize: '22px', fontWeight: '800' }}>
                      {selectedStudentDossier.fullName}
                    </h3>
                    {selectedStudentDossier.nameAmharic && (
                      <span style={{ fontSize: '15px', color: '#94a3b8', fontWeight: '600' }}>
                        ({selectedStudentDossier.nameAmharic})
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '6px', flexWrap: 'wrap', fontSize: '12.5px' }}>
                    <span style={{ backgroundColor: 'rgba(255,255,255,0.15)', padding: '2px 8px', borderRadius: '6px', fontFamily: 'monospace' }}>
                      {selectedStudentDossier.id}
                    </span>
                    <span style={{ backgroundColor: '#0284c7', color: 'white', padding: '2px 8px', borderRadius: '6px', fontWeight: '800' }}>
                      Grade {classes.find(c => c.id === selectedStudentDossier.classId)?.gradeLevel || selectedStudentDossier.currentGrade} - {classes.find(c => c.id === selectedStudentDossier.classId)?.section || selectedStudentDossier.currentSection}
                    </span>
                    <span style={{ color: '#cbd5e1' }}>
                      {selectedStudentDossier.gender === 'Female' || selectedStudentDossier.gender === 'ሴት' ? '👧 ሴት' : '👦 ወንድ'}
                    </span>
                    {selectedStudentDossier.bloodType && (
                      <span style={{ backgroundColor: '#dc2626', color: 'white', padding: '2px 6px', borderRadius: '4px', fontWeight: '800', fontSize: '11px' }}>
                        🩸 {selectedStudentDossier.bloodType}
                      </span>
                    )}
                    {selectedStudentDossier.stream && selectedStudentDossier.stream !== 'common' && (
                      <span style={{ backgroundColor: selectedStudentDossier.stream === 'natural' ? '#059669' : '#d97706', color: 'white', padding: '2px 8px', borderRadius: '6px', fontWeight: '800', fontSize: '11.5px' }}>
                        {selectedStudentDossier.stream === 'natural' ? '🌱 ተፈጥሮ ሳይንስ' : '⚖️ ማህበራዊ ሳይንስ'}
                      </span>
                    )}
                  </div>

                  {/* Quick Action Pills in Header */}
                  <div style={{ display: 'flex', gap: '8px', marginTop: '14px', flexWrap: 'wrap' }}>
                    <button
                      onClick={() => setStudentToPrint(selectedStudentDossier)}
                      style={{ padding: '6px 14px', borderRadius: '8px', backgroundColor: 'rgba(255,255,255,0.15)', color: 'white', border: '1px solid rgba(255,255,255,0.2)', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Printer size={13} /> መታወቂያ አትም
                    </button>
                    <button
                      onClick={() => { setSelectedStudentForPass(selectedStudentDossier); setShowPassModal(true); }}
                      style={{ padding: '6px 14px', borderRadius: '8px', backgroundColor: 'rgba(255,255,255,0.15)', color: 'white', border: '1px solid rgba(255,255,255,0.2)', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Ticket size={13} /> ልዩ ፍቃድ ስጥ
                    </button>
                    <button
                      onClick={() => setEditingStudent(selectedStudentDossier)}
                      style={{ padding: '6px 14px', borderRadius: '8px', backgroundColor: 'rgba(255,255,255,0.15)', color: 'white', border: '1px solid rgba(255,255,255,0.2)', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Edit size={13} /> መረጃ አሻሽል
                    </button>
                    {selectedStudentDossier.parentPhone && (
                      <a
                        href={`tel:${selectedStudentDossier.parentPhone}`}
                        style={{ padding: '6px 14px', borderRadius: '8px', backgroundColor: '#10b981', color: 'white', textDecoration: 'none', fontSize: '12px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px' }}
                      >
                        <Phone size={13} /> ለወላጅ ደውል
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Dossier Tabs */}
            <div style={{
              display: 'flex',
              backgroundColor: '#f8fafc',
              borderBottom: '1px solid #e2e8f0',
              padding: '0 20px',
              overflowX: 'auto'
            }}>
              {[
                { id: 'bio', label: '👤 አጠቃላይ መረጃ (Bio & Family)' },
                { id: 'academics', label: '🎓 የትምህርት ውጤት (Academics)' },
                { id: 'finance', label: '💰 ክፍያና ፋይናንስ (Finance)' },
                { id: 'attendance', label: '⏱️ አቴንዳንስና በረኛ (Gate)' },
                { id: 'discipline', label: '🛡️ ስነ-ምግባርና ፍቃዶች (Passes)' }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setDossierTab(tab.id)}
                  style={{
                    padding: '14px 18px',
                    border: 'none',
                    background: 'none',
                    color: dossierTab === tab.id ? '#0284c7' : '#64748b',
                    fontWeight: dossierTab === tab.id ? '800' : '600',
                    fontSize: '13px',
                    borderBottom: dossierTab === tab.id ? '3px solid #0284c7' : '3px solid transparent',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Dossier Content Body */}
            <div style={{ padding: '28px' }}>
              
              {/* Tab 1: Bio & Family */}
              {dossierTab === 'bio' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
                  {/* Identity Card */}
                  <div style={styles.dossierCard}>
                    <h4 style={styles.dossierSectionTitle}>መሰረታዊ መረጃ</h4>
                    <div style={styles.dossierRow}><span>ሙሉ ስም፡</span> <strong>{selectedStudentDossier.fullName}</strong></div>
                    <div style={styles.dossierRow}><span>የአማርኛ ስም፡</span> <strong>{selectedStudentDossier.nameAmharic || 'N/A'}</strong></div>
                    <div style={styles.dossierRow}><span>የተማሪ ID፡</span> <strong style={{ fontFamily: 'monospace' }}>{selectedStudentDossier.id}</strong></div>
                    <div style={styles.dossierRow}><span>የክፍል ተራ ቁጥር (Roll):</span> <strong>{selectedStudentDossier.rollNumber || 'N/A'}</strong></div>
                    <div style={styles.dossierRow}><span>እድሜ፡</span> <strong>{selectedStudentDossier.age || 'N/A'} ዓመት</strong></div>
                    <div style={styles.dossierRow}><span>ጾታ፡</span> <strong>{selectedStudentDossier.gender || 'N/A'}</strong></div>
                    <div style={styles.dossierRow}><span>የደም አይነት፡</span> <strong>{selectedStudentDossier.bloodType || 'N/A'}</strong></div>
                  </div>

                  {/* Family & Emergency */}
                  <div style={styles.dossierCard}>
                    <h4 style={styles.dossierSectionTitle}>ወላጅ እና የአደጋ ጊዜ ተጠሪ</h4>
                    <div style={styles.dossierRow}><span>ዋና ወላጅ፡</span> <strong>{selectedStudentDossier.parentName || 'N/A'}</strong></div>
                    <div style={styles.dossierRow}>
                      <span>የወላጅ ስልክ፡</span> 
                      <strong>
                        {selectedStudentDossier.parentPhone ? (
                          <a href={`tel:${selectedStudentDossier.parentPhone}`} style={{ color: '#0284c7' }}>{selectedStudentDossier.parentPhone}</a>
                        ) : 'N/A'}
                      </strong>
                    </div>
                    {selectedStudentDossier.studentPhone && (
                      <div style={styles.dossierRow}>
                        <span>የተማሪው የግል ስልክ፡</span>
                        <strong>
                          <a href={`tel:${selectedStudentDossier.studentPhone}`} style={{ color: '#0284c7' }}>{selectedStudentDossier.studentPhone}</a>
                        </strong>
                      </div>
                    )}
                    <div style={styles.dossierRow}><span>የአደጋ ጊዜ ተጠሪ፡</span> <strong>{selectedStudentDossier.emergencyContact?.name || 'N/A'}</strong></div>
                    <div style={styles.dossierRow}>
                      <span>የተጠሪ ስልክ፡</span> 
                      <strong>
                        {selectedStudentDossier.emergencyContact?.phone ? (
                          <a href={`tel:${selectedStudentDossier.emergencyContact.phone}`} style={{ color: '#0284c7' }}>{selectedStudentDossier.emergencyContact.phone}</a>
                        ) : 'N/A'}
                      </strong>
                    </div>
                    <div style={styles.dossierRow}><span>ዝምድና፡</span> <strong>{selectedStudentDossier.emergencyContact?.relationship || 'N/A'}</strong></div>
                  </div>

                  {/* Address & Health */}
                  <div style={styles.dossierCard}>
                    <h4 style={styles.dossierSectionTitle}>አድራሻ፣ ጤና እና ትራንስፖርት</h4>
                    <div style={styles.dossierRow}><span>ክፍለ ከተማ፡</span> <strong>{selectedStudentDossier.address?.subCity || 'N/A'}</strong></div>
                    <div style={styles.dossierRow}><span>ወረዳ / የቤት ቁጥር፡</span> <strong>{selectedStudentDossier.address?.wereda || 'N/A'} (ቤት.ቁ {selectedStudentDossier.address?.houseNo || 'N/A'})</strong></div>
                    <div style={styles.dossierRow}><span>አለርጂዎች፡</span> <strong>{selectedStudentDossier.allergies?.join(', ') || 'የለም'}</strong></div>
                    <div style={styles.dossierRow}><span>የህክምና ማስታወሻ፡</span> <strong>{selectedStudentDossier.medicalNotes || 'የለም'}</strong></div>
                    <div style={styles.dossierRow}><span>የትራንስፖርት አይነት፡</span> <strong>{selectedStudentDossier.busId && selectedStudentDossier.busId !== 'none' ? '🚌 የትምህርት ቤት አውቶቡስ' : 'በእግር / የግል'}</strong></div>
                  </div>
                </div>
              )}

              {/* Tab 2: Academics */}
              {dossierTab === 'academics' && (() => {
                // ── 1. Resolve Academic Data for Active Dossier Semester ──
                const semData = selectedStudentDossier.academicGrades?.[dossierSemester] || (dossierSemester === 'Semester1' ? selectedStudentDossier.subjectPerformance : {}) || {};

                const subjectList = Object.entries(semData).map(([subName, val]) => {
                  if (typeof val === 'object' && val !== null) {
                    return {
                      name: subName,
                      score: Number(val.finalScore) || 0,
                      midExam: val.midExam !== undefined && val.midExam !== null ? Number(val.midExam) : null,
                      finalExam: val.finalExam !== undefined && val.finalExam !== null ? Number(val.finalExam) : null,
                      breakdown: val.breakdown || {},
                      teacherName: val.teacherName || null,
                      submittedAt: val.submittedAt || null
                    };
                  }
                  return {
                    name: subName,
                    score: Number(val) || 0,
                    midExam: null,
                    finalExam: null,
                    breakdown: {},
                    teacherName: null,
                    submittedAt: null
                  };
                });

                const totalSubScore = subjectList.reduce((acc, curr) => acc + curr.score, 0);
                const semAverage = subjectList.length > 0 ? Math.round((totalSubScore / subjectList.length) * 10) / 10 : null;
                const topSubject = subjectList.length > 0 ? [...subjectList].sort((a, b) => b.score - a.score)[0] : null;

                // ── 2. Points Breakdown & Donut Chart Computation ──
                const categoryMeta = {
                  academic: { name: 'አካዳሚክ (Academic)', color: '#14b8a6' },
                  behavior: { name: 'ስነ-ምግባር (Behavior)', color: '#ef4444' },
                  participation: { name: 'ተሳትፎ (Participation)', color: '#5b6cf9' },
                  homework: { name: 'የቤት ስራ (Homework)', color: '#2dc97e' },
                  greatEffort: { name: 'ልዩ ጥረት (Great Effort)', color: '#a855f7' },
                  'great effort': { name: 'ልዩ ጥረት (Great Effort)', color: '#a855f7' },
                  teamwork: { name: 'የቡድን ስራ (Team Work)', color: '#f5a623' },
                  'team work': { name: 'የቡድን ስራ (Team Work)', color: '#f5a623' },
                  sport: { name: 'ስፖርትና ክበባት (Sport)', color: '#f97316' },
                  attendance: { name: 'መገኘት (Attendance)', color: '#059669' },
                };

                const rawBreakdown = selectedStudentDossier.pointsBreakdown || {};
                const breakdownItems = Object.entries(rawBreakdown)
                  .filter(([, v]) => Number(v) > 0)
                  .map(([k, v]) => {
                    const meta = categoryMeta[k] || categoryMeta[k.toLowerCase()] || { name: k, color: '#0284c7' };
                    return { key: k, name: meta.name, color: meta.color, points: Number(v) };
                  });

                const totalEffortXP = breakdownItems.reduce((acc, curr) => acc + curr.points, 0) || (selectedStudentDossier.totalPoints || 0);

                // Donut SVG circumference calculation
                const radius = 40;
                const circumference = 2 * Math.PI * radius;
                let accumulatedPercent = 0;

                // ── 3. Filter Activities ──
                const ACTIVITY_CATEGORIES = ['All', 'Academic', 'Behavior', 'Participation', 'Homework', 'Sport', 'Attendance'];
                const filteredActs = dossierActivityFilter === 'All'
                  ? dossierActivities
                  : dossierActivities.filter(a => (a.category || a.type || '').toLowerCase() === dossierActivityFilter.toLowerCase());

                return (
                  <div>
                    {/* Top Stats Overview */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px', marginBottom: '20px' }}>
                      <div style={{ backgroundColor: '#eff6ff', borderRadius: '12px', padding: '16px', border: '1px solid #bfdbfe', textAlign: 'center' }}>
                        <div style={{ fontSize: '11.5px', color: '#1d4ed8', fontWeight: '700' }}>የክፍል ደረጃ (Rank)</div>
                        <div style={{ fontSize: '26px', fontWeight: '800', color: '#1e40af', marginTop: '4px' }}>
                          #{selectedStudentDossier.rankInClass || '-'}
                        </div>
                      </div>

                      <div style={{ backgroundColor: '#f0fdf4', borderRadius: '12px', padding: '16px', border: '1px solid #bbf7d0', textAlign: 'center' }}>
                        <div style={{ fontSize: '11.5px', color: '#15803d', fontWeight: '700' }}>ጠቅላላ ነጥቦች (Total Points)</div>
                        <div style={{ fontSize: '26px', fontWeight: '800', color: '#166534', marginTop: '4px' }}>
                          {totalEffortXP} <span style={{ fontSize: '12px', fontWeight: '600' }}>XP</span>
                        </div>
                      </div>

                      <div style={{ backgroundColor: '#fdf4ff', borderRadius: '12px', padding: '16px', border: '1px solid #f5d0fe', textAlign: 'center' }}>
                        <div style={{ fontSize: '11.5px', color: '#86198f', fontWeight: '700' }}>የሴሚስተሩ አማካይ (Avg)</div>
                        <div style={{ fontSize: '26px', fontWeight: '800', color: semAverage !== null ? (semAverage >= 50 ? '#86198f' : '#dc2626') : '#94a3b8', marginTop: '4px' }}>
                          {semAverage !== null ? `${semAverage}%` : '-'}
                        </div>
                      </div>

                      <div style={{ backgroundColor: '#fef3c7', borderRadius: '12px', padding: '16px', border: '1px solid #fde68a', textAlign: 'center' }}>
                        <div style={{ fontSize: '11.5px', color: '#b45309', fontWeight: '700' }}>የትምህርት ሁኔታ (Status)</div>
                        <div style={{ fontSize: '17px', fontWeight: '800', color: '#92400e', marginTop: '8px' }}>
                          {selectedStudentDossier.academicStatus === 'active' ? '🟢 ንቁ (Active)' : selectedStudentDossier.academicStatus || 'Active'}
                        </div>
                      </div>
                    </div>

                    {/* ══════════════ 1. SUBJECT PERFORMANCE & GRANULAR EXAM BREAKDOWN ══════════════ */}
                    <div style={{ ...styles.dossierCard, marginBottom: '22px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <BookOpen size={18} color="#0284c7" />
                          <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
                            የትምህርት ውጤት እና የፈተና ዝርዝር (Subject Performance & Exam Breakdown)
                          </h4>
                        </div>

                        {/* Semester Selector Segmented Buttons */}
                        <div style={{ display: 'flex', backgroundColor: '#f1f5f9', padding: '3px', borderRadius: '8px', gap: '4px' }}>
                          <button
                            type="button"
                            onClick={() => setDossierSemester('Semester1')}
                            style={{
                              padding: '6px 12px',
                              border: 'none',
                              borderRadius: '6px',
                              fontSize: '12px',
                              fontWeight: '700',
                              cursor: 'pointer',
                              backgroundColor: dossierSemester === 'Semester1' ? '#ffffff' : 'transparent',
                              color: dossierSemester === 'Semester1' ? '#0284c7' : '#64748b',
                              boxShadow: dossierSemester === 'Semester1' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
                            }}
                          >
                            🗓️ 1ኛ መንፈቀ ዓመት
                          </button>
                          <button
                            type="button"
                            onClick={() => setDossierSemester('Semester2')}
                            style={{
                              padding: '6px 12px',
                              border: 'none',
                              borderRadius: '6px',
                              fontSize: '12px',
                              fontWeight: '700',
                              cursor: 'pointer',
                              backgroundColor: dossierSemester === 'Semester2' ? '#ffffff' : 'transparent',
                              color: dossierSemester === 'Semester2' ? '#0284c7' : '#64748b',
                              boxShadow: dossierSemester === 'Semester2' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
                            }}
                          >
                            🗓️ 2ኛ መንፈቀ ዓመት
                          </button>
                        </div>
                      </div>

                      {/* Best Subject Banner */}
                      {topSubject && topSubject.score > 0 && (
                        <div style={{
                          backgroundColor: '#f0fdf4',
                          border: '1px solid #bbf7d0',
                          borderRadius: '10px',
                          padding: '10px 14px',
                          marginBottom: '16px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          fontSize: '13px',
                          color: '#166534'
                        }}>
                          <span>🏆 <strong>ከፍተኛ ውጤት የተገኘበት ትምህርት፦</strong> {topSubject.name}</span>
                          <span style={{ fontWeight: '800', backgroundColor: '#dcfce7', padding: '2px 10px', borderRadius: '12px' }}>{topSubject.score}%</span>
                        </div>
                      )}

                      {/* Subjects Grid */}
                      {subjectList.length === 0 ? (
                        <div style={{ padding: '28px', textAlign: 'center', color: '#94a3b8', fontSize: '13px', backgroundColor: '#f8fafc', borderRadius: '10px' }}>
                          ለዚህ የትምህርት ጊዜ እስካሁን ምንም የትምህርት ውጤት በመምህራን አልተመዘገበም።
                        </div>
                      ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
                          {subjectList.map((sub, idx) => {
                            const isPassing = sub.score >= 50;
                            const scoreColor = sub.score >= 80 ? '#10b981' : (isPassing ? '#0284c7' : '#ef4444');
                            const barBg = sub.score >= 80 ? 'linear-gradient(90deg, #10b981, #059669)' : (isPassing ? 'linear-gradient(90deg, #0284c7, #0ea5e9)' : 'linear-gradient(90deg, #ef4444, #dc2626)');

                            return (
                              <div
                                key={idx}
                                style={{
                                  padding: '14px',
                                  backgroundColor: '#f8fafc',
                                  borderRadius: '12px',
                                  border: '1px solid #e2e8f0',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '8px'
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <span style={{ fontWeight: '800', fontSize: '13.5px', color: '#0f172a' }}>
                                    📚 {sub.name}
                                  </span>
                                  <span style={{
                                    fontSize: '12px',
                                    fontWeight: '800',
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    backgroundColor: isPassing ? '#ecfdf5' : '#fef2f2',
                                    color: scoreColor
                                  }}>
                                    {sub.score}%
                                  </span>
                                </div>

                                {/* Progress Bar */}
                                <div style={{ width: '100%', height: '7px', backgroundColor: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                                  <div style={{ width: `${Math.min(100, Math.max(0, sub.score))}%`, height: '100%', background: barBg, borderRadius: '4px', transition: 'width 0.4s ease' }} />
                                </div>

                                {/* Granular Exam Badges (Mid vs Final vs Continuous) */}
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                                  {sub.midExam !== null && (
                                    <span style={{ fontSize: '11px', fontWeight: '700', backgroundColor: '#e0f2fe', color: '#0369a1', padding: '2px 8px', borderRadius: '4px' }}>
                                      📘 ሚድ: {sub.midExam}
                                    </span>
                                  )}

                                  {sub.finalExam !== null && (
                                    <span style={{ fontSize: '11px', fontWeight: '700', backgroundColor: '#fae8ff', color: '#86198f', padding: '2px 8px', borderRadius: '4px' }}>
                                      📕 መጨረሻ: {sub.finalExam}
                                    </span>
                                  )}

                                  {Object.entries(sub.breakdown).map(([bKey, bVal], bIdx) => {
                                    const bNameLower = bKey.toLowerCase();
                                    if (bNameLower.includes('mid') || bNameLower.includes('final') || bNameLower.includes('ሚድ') || bNameLower.includes('መጨረሻ')) {
                                      return null;
                                    }
                                    const bScore = typeof bVal === 'object' ? bVal.score : bVal;
                                    return (
                                      <span key={bIdx} style={{ fontSize: '11px', fontWeight: '600', backgroundColor: '#f1f5f9', color: '#475569', padding: '2px 7px', borderRadius: '4px' }}>
                                        📝 {bKey}: {bScore}
                                      </span>
                                    );
                                  })}
                                </div>

                                {sub.teacherName && (
                                  <div style={{ fontSize: '10.5px', color: '#94a3b8', marginTop: '2px' }}>
                                    የመዘገበው መምህር፦ {sub.teacherName}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* ══════════════ 2. GAMIFICATION POINTS BREAKDOWN (DONUT CHART) ══════════════ */}
                    <div style={{ ...styles.dossierCard, marginBottom: '22px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
                        <Award size={18} color="#f59e0b" />
                        <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
                          የነጥብ ምድቦች ክፍፍል (Effort % Donut Breakdown)
                        </h4>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', flexWrap: 'wrap', gap: '20px' }}>
                        {/* SVG Donut Chart */}
                        {breakdownItems.length > 0 && totalEffortXP > 0 ? (
                          <div style={{ position: 'relative', width: '130px', height: '130px' }}>
                            <svg width="130" height="130" viewBox="0 0 100 100" style={{ transform: 'rotate(-90deg)' }}>
                              <circle cx="50" cy="50" r={radius} fill="transparent" stroke="#f1f5f9" strokeWidth="14" />
                              {breakdownItems.map((item, i) => {
                                const pct = item.points / totalEffortXP;
                                const strokeDasharray = `${pct * circumference} ${circumference}`;
                                const strokeDashoffset = -accumulatedPercent * circumference;
                                accumulatedPercent += pct;

                                return (
                                  <circle
                                    key={i}
                                    cx="50"
                                    cy="50"
                                    r={radius}
                                    fill="transparent"
                                    stroke={item.color}
                                    strokeWidth="14"
                                    strokeDasharray={strokeDasharray}
                                    strokeDashoffset={strokeDashoffset}
                                    strokeLinecap="round"
                                  />
                                );
                              })}
                            </svg>
                            <div style={{
                              position: 'absolute',
                              top: 0,
                              left: 0,
                              right: 0,
                              bottom: 0,
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              pointerEvents: 'none'
                            }}>
                              <span style={{ fontSize: '11px', color: '#64748b' }}>⚡ XP</span>
                              <span style={{ fontSize: '16px', fontWeight: '900', color: '#0f172a' }}>{totalEffortXP}</span>
                            </div>
                          </div>
                        ) : (
                          <div style={{ padding: '20px', color: '#94a3b8', fontSize: '12.5px' }}>ምንም ነጥብ አልተመዘገበም</div>
                        )}

                        {/* Category Badges Grid */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px', flex: 1 }}>
                          {breakdownItems.length > 0 ? (
                            breakdownItems.map((item, idx) => {
                              const pct = totalEffortXP > 0 ? Math.round((item.points / totalEffortXP) * 100) : 0;
                              return (
                                <div key={idx} style={{ padding: '10px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <div style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: item.color, flexShrink: 0 }} />
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: '11px', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.name}</div>
                                    <div style={{ fontSize: '13px', fontWeight: '800', color: '#0f172a' }}>
                                      {item.points} <span style={{ fontSize: '10px', color: item.color }}>({pct}%)</span>
                                    </div>
                                  </div>
                                </div>
                              );
                            })
                          ) : (
                            <div style={{ color: '#94a3b8', fontSize: '12px' }}>ምንም ዝርዝር የነጥብ መረጃ የለም።</div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* ══════════════ 3. LIVE ACTIVITY FEED ══════════════ */}
                    <div style={{ ...styles.dossierCard, marginBottom: '22px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Activity size={18} color="#6366f1" />
                          <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
                            የተማሪው የቅርብ ጊዜ እንቅስቃሴዎች (Live Activity Feed)
                          </h4>
                        </div>
                        <span style={{ fontSize: '11px', color: '#64748b', backgroundColor: '#f1f5f9', padding: '3px 8px', borderRadius: '6px' }}>
                          {dossierActivities.length} እንቅስቃሴዎች
                        </span>
                      </div>

                      {/* Category Filter Chips */}
                      <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '8px', marginBottom: '12px' }}>
                        {ACTIVITY_CATEGORIES.map(cat => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setDossierActivityFilter(cat)}
                            style={{
                              padding: '5px 12px',
                              borderRadius: '20px',
                              border: dossierActivityFilter === cat ? '1px solid #6366f1' : '1px solid #e2e8f0',
                              backgroundColor: dossierActivityFilter === cat ? '#e0e7ff' : '#ffffff',
                              color: dossierActivityFilter === cat ? '#4338ca' : '#64748b',
                              fontSize: '11.5px',
                              fontWeight: '700',
                              cursor: 'pointer',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>

                      {/* Activities Timeline */}
                      {loadingDossierActivities ? (
                        <div style={{ padding: '20px', textAlign: 'center', color: '#6366f1', fontSize: '13px' }}>
                          እንቅስቃሴዎችን በማምጣት ላይ...
                        </div>
                      ) : filteredActs.length === 0 ? (
                        <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8', fontSize: '12.5px', backgroundColor: '#f8fafc', borderRadius: '8px' }}>
                          ምንም የተመዘገበ እንቅስቃሴ አልተገኘም።
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '320px', overflowY: 'auto' }}>
                          {filteredActs.map((act, aIdx) => {
                            const isPositive = Number(act.pointsImpact) >= 0;
                            const dStr = act.createdAt?.toDate ? act.createdAt.toDate().toLocaleDateString('am-ET') : (act.date || 'የቅርብ ጊዜ');

                            return (
                              <div
                                key={aIdx}
                                style={{
                                  padding: '12px 14px',
                                  backgroundColor: '#f8fafc',
                                  borderRadius: '10px',
                                  border: '1px solid #e2e8f0',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '12px'
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  <div style={{
                                    width: '36px',
                                    height: '36px',
                                    borderRadius: '10px',
                                    backgroundColor: act.type === 'warning' ? '#fee2e2' : '#e0e7ff',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '16px'
                                  }}>
                                    {act.type === 'warning' ? '⚠️' : (act.emoji || '⭐')}
                                  </div>
                                  <div>
                                    <div style={{ fontSize: '13px', fontWeight: '800', color: '#0f172a' }}>
                                      {act.title || act.reason || act.category || 'እንቅስቃሴ'}
                                    </div>
                                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                                      {act.teacherName ? `መምህር፡ ${act.teacherName} · ` : ''}{dStr}
                                    </div>
                                  </div>
                                </div>

                                {act.pointsImpact !== undefined && (
                                  <span style={{
                                    fontSize: '12px',
                                    fontWeight: '800',
                                    padding: '3px 9px',
                                    borderRadius: '12px',
                                    backgroundColor: isPositive ? '#ecfdf5' : '#fef2f2',
                                    color: isPositive ? '#059669' : '#dc2626'
                                  }}>
                                    {isPositive ? `+${act.pointsImpact} XP` : `${act.pointsImpact} XP`}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* ══════════════ 4. CUMULATIVE ACADEMIC HISTORY TIMELINE ══════════════ */}
                    <div style={{ ...styles.dossierCard }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <BookOpen size={18} color="#0284c7" />
                          <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
                            ቋሚ የትምህርት ማህደር (Cumulative Academic History)
                          </h4>
                        </div>
                        <span style={{ fontSize: '11px', color: '#64748b', backgroundColor: '#f1f5f9', padding: '3px 8px', borderRadius: '6px' }}>
                          {selectedStudentDossier.academicHistory?.length || 0} የተመዘገቡ ዓመታት
                        </span>
                      </div>

                      {selectedStudentDossier.academicHistory && selectedStudentDossier.academicHistory.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          {selectedStudentDossier.academicHistory.map((hist, idx) => (
                            <div key={idx} style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <span style={{ fontWeight: '800', color: '#0f172a', fontSize: '14px' }}>
                                    {hist.academicYear}
                                  </span>
                                  <span style={{ fontSize: '12px', color: '#0369a1', backgroundColor: '#e0f2fe', padding: '2px 8px', borderRadius: '4px', fontWeight: '700' }}>
                                    {hist.grade ? `${hist.grade}ኛ ክፍል` : 'ክፍል ያልታወቀ'} {hist.section ? `"${hist.section}"` : ''}
                                  </span>
                                </div>
                                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                                  አማካይ ውጤት፦ <strong>{hist.annualAverage ? `${hist.annualAverage}%` : 'N/A'}</strong> · አቴንዳንስ፦ <strong>{hist.attendanceRate ? `${hist.attendanceRate}%` : '100%'}</strong>
                                  {hist.rank ? ` · ደረጃ፦ #${hist.rank}` : ''}
                                </div>
                              </div>
                              <div>
                                <span style={{
                                  fontSize: '11px',
                                  fontWeight: '800',
                                  padding: '4px 10px',
                                  borderRadius: '20px',
                                  backgroundColor: hist.status === 'PROMOTED' || hist.status === 'ያለፈ' ? '#ecfdf5' : hist.status === 'GRADUATED' ? '#eff6ff' : '#fef2f2',
                                  color: hist.status === 'PROMOTED' || hist.status === 'ያለፈ' ? '#065f46' : hist.status === 'GRADUATED' ? '#1e40af' : '#991b1b',
                                  border: `1px solid ${hist.status === 'PROMOTED' || hist.status === 'ያለፈ' ? '#a7f3d0' : hist.status === 'GRADUATED' ? '#bfdbfe' : '#fecaca'}`
                                }}>
                                  {hist.status === 'PROMOTED' ? '✅ ወደ ቀጣይ ያለፈ (Promoted)' : hist.status === 'GRADUATED' ? '🎓 ተመራቂ (Graduated)' : '⚠️ የደገመ (Retained)'}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: '13px', backgroundColor: '#f8fafc', borderRadius: '8px' }}>
                          ተማሪው በዚህ የትምህርት ዘመን ሲጠናቀቅ የነበረው ውጤትና ክፍል በማህደር ተይዞ እዚህ በዝርዝር ይታያል።
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Tab 3: Finance */}
              {dossierTab === 'finance' && (
                <div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                    <div style={{ backgroundColor: '#f8fafc', borderRadius: '12px', padding: '16px', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>ወርሃዊ የት/ቤት ክፍያ</div>
                      <div style={{ fontSize: '24px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                        {(selectedStudentDossier.fees?.monthlyFee || 0).toLocaleString()} ብር
                      </div>
                    </div>

                    <div style={{ backgroundColor: (selectedStudentDossier.fees?.totalDebt || 0) > 0 ? '#fef2f2' : '#f0fdf4', borderRadius: '12px', padding: '16px', border: (selectedStudentDossier.fees?.totalDebt || 0) > 0 ? '1px solid #fecaca' : '1px solid #bbf7d0' }}>
                      <div style={{ fontSize: '12px', color: (selectedStudentDossier.fees?.totalDebt || 0) > 0 ? '#dc2626' : '#16a34a', fontWeight: '700' }}>አጠቃላይ ቀሪ ዕዳ</div>
                      <div style={{ fontSize: '24px', fontWeight: '800', color: (selectedStudentDossier.fees?.totalDebt || 0) > 0 ? '#dc2626' : '#16a34a', marginTop: '4px' }}>
                        {(selectedStudentDossier.fees?.totalDebt || 0).toLocaleString()} ብር
                      </div>
                    </div>

                    <div style={{ backgroundColor: '#f0fdf4', borderRadius: '12px', padding: '16px', border: '1px solid #bbf7d0' }}>
                      <div style={{ fontSize: '12px', color: '#16a34a', fontWeight: '700' }}>ጠቅላላ የተከፈለ</div>
                      <div style={{ fontSize: '24px', fontWeight: '800', color: '#16a34a', marginTop: '4px' }}>
                        {(selectedStudentDossier.fees?.totalPaid || 0).toLocaleString()} ብር
                      </div>
                    </div>

                    <div style={{ backgroundColor: '#eff6ff', borderRadius: '12px', padding: '16px', border: '1px solid #bfdbfe' }}>
                      <div style={{ fontSize: '12px', color: '#1d4ed8', fontWeight: '700' }}>የካፌ ቦርሳ (Wallet) ቀሪ</div>
                      <div style={{ fontSize: '24px', fontWeight: '800', color: '#1d4ed8', marginTop: '4px' }}>
                        {(selectedStudentDossier.wallet?.balance || 0).toLocaleString()} ብር
                      </div>
                    </div>
                  </div>

                  <div style={styles.dossierCard}>
                    <h4 style={styles.dossierSectionTitle}>የክፍያ ሁኔታ ማጠቃለያ</h4>
                    <div style={styles.dossierRow}><span>የክፍያ ደረጃ፡</span> <strong>{selectedStudentDossier.fees?.paymentStatus || 'unpaid'}</strong></div>
                    <div style={styles.dossierRow}><span>የቅጣት ክፍያ (Penalty):</span> <strong>{(selectedStudentDossier.fees?.totalPenalty || 0).toLocaleString()} ብር</strong></div>
                    <div style={styles.dossierRow}><span>የመጨረሻ ክፍያ ቀን፡</span> <strong>{selectedStudentDossier.fees?.lastPaymentDate || 'ምንም አልተከፈለም'}</strong></div>
                  </div>
                </div>
              )}

              {/* Tab 4: Attendance & Gate */}
              {dossierTab === 'attendance' && (
                <div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                    <div style={{ backgroundColor: '#f8fafc', borderRadius: '12px', padding: '16px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                      <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>የመገኘት ምጣኔ</div>
                      <div style={{ fontSize: '28px', fontWeight: '800', color: (selectedStudentDossier.attendance?.attendanceRate || 100) < 85 ? '#dc2626' : '#16a34a', marginTop: '4px' }}>
                        {selectedStudentDossier.attendance?.attendanceRate ?? 100}%
                      </div>
                    </div>

                    <div style={{ backgroundColor: '#f8fafc', borderRadius: '12px', padding: '16px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                      <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>የቀረባቸው ቀናት</div>
                      <div style={{ fontSize: '28px', fontWeight: '800', color: '#dc2626', marginTop: '4px' }}>
                        {selectedStudentDossier.attendance?.absentDays || 0}
                      </div>
                    </div>

                    <div style={{ backgroundColor: '#f8fafc', borderRadius: '12px', padding: '16px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                      <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>ያረፈደባቸው ቀናት</div>
                      <div style={{ fontSize: '28px', fontWeight: '800', color: '#d97706', marginTop: '4px' }}>
                        {selectedStudentDossier.attendance?.lateDays || 0}
                      </div>
                    </div>

                    <div style={{ backgroundColor: selectedStudentDossier.isInSchool ? '#f0fdf4' : '#f8fafc', borderRadius: '12px', padding: '16px', border: selectedStudentDossier.isInSchool ? '1px solid #bbf7d0' : '1px solid #e2e8f0', textAlign: 'center' }}>
                      <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>የአሁን ሁኔታ</div>
                      <div style={{ fontSize: '18px', fontWeight: '800', color: selectedStudentDossier.isInSchool ? '#16a34a' : '#64748b', marginTop: '8px' }}>
                        {selectedStudentDossier.isInSchool ? '🟢 ግቢ ውስጥ ነው' : '⚪ ከግቢ ወጥቷል'}
                      </div>
                    </div>
                  </div>

                  {selectedStudentDossier.attendance?.needsDirectorClearance && (
                    <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '16px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <strong style={{ color: '#dc2626', display: 'block' }}>🛑 ተማሪው በረኛ በር ላይ ታግዷል!</strong>
                        <span style={{ fontSize: '12px', color: '#991b1b' }}>በተደጋጋሚ በማርፈድ ወይም በክፍያ ምክንያት የዳይሬክተር ፍቃድ ይጠይቃል።</span>
                      </div>
                      <button
                        onClick={() => handleClearGateHold(selectedStudentDossier.id, selectedStudentDossier.fullName)}
                        style={{ padding: '8px 16px', backgroundColor: '#dc2626', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '800', cursor: 'pointer', fontSize: '12.5px' }}
                      >
                        የበር ፍቃድ ስጥ (Clear Gate)
                      </button>
                    </div>
                  )}

                  <div style={styles.dossierCard}>
                    <h4 style={styles.dossierSectionTitle}>የበረኛ ስካን መረጃ (Telemetry)</h4>
                    <div style={styles.dossierRow}><span>የመጨረሻ መግቢያ ሰዓት፡</span> <strong>{selectedStudentDossier.lastScanIn ? new Date(selectedStudentDossier.lastScanIn.seconds ? selectedStudentDossier.lastScanIn.seconds * 1000 : selectedStudentDossier.lastScanIn).toLocaleString() : 'ምንም አልተመዘገበም'}</strong></div>
                    <div style={styles.dossierRow}><span>የመጨረሻ መውጫ ሰዓት፡</span> <strong>{selectedStudentDossier.lastScanOut ? new Date(selectedStudentDossier.lastScanOut.seconds ? selectedStudentDossier.lastScanOut.seconds * 1000 : selectedStudentDossier.lastScanOut).toLocaleString() : 'ምንም አልተመዘገበም'}</strong></div>
                  </div>
                </div>
              )}

              {/* Tab 5: Discipline & Passes */}
              {dossierTab === 'discipline' && (
                <div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                    <div style={{ backgroundColor: '#f8fafc', borderRadius: '12px', padding: '16px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                      <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>የስነ-ምግባር ነጥብ (Conduct)</div>
                      <div style={{ fontSize: '32px', fontWeight: '800', color: (selectedStudentDossier.behaviorScore || 100) < 70 ? '#dc2626' : '#16a34a', marginTop: '4px' }}>
                        {selectedStudentDossier.behaviorScore || 100} <span style={{ fontSize: '14px', color: '#64748b' }}>/ 100</span>
                      </div>
                    </div>
                  </div>

                  {/* Active Passes */}
                  <div style={styles.dossierCard}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px' }}>
                      <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>የተሰጡ ልዩ ፍቃዶች (Digital Passes)</h4>
                      <button
                        onClick={() => { setSelectedStudentForPass(selectedStudentDossier); setShowPassModal(true); }}
                        style={{ padding: '6px 12px', backgroundColor: '#8b5cf6', color: 'white', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                      >
                        + አዲስ ፍቃድ ስጥ
                      </button>
                    </div>

                    {(!selectedStudentDossier.activePasses || selectedStudentDossier.activePasses.length === 0) ? (
                      <div style={{ padding: '16px', textAlign: 'center', color: '#94a3b8', fontSize: '12.5px' }}>
                        ምንም የተሰጠ ልዩ ፍቃድ የለም።
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {selectedStudentDossier.activePasses.map((p, idx) => (
                          <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12.5px' }}>
                            <div>
                              <strong style={{ color: '#1e293b' }}>{p.label || p.type}</strong>
                              <span style={{ color: '#64748b', display: 'block', fontSize: '11px', marginTop: '2px' }}>ምክንያት፡ {p.reason} • በ{p.grantedBy} የተፈቀደ</span>
                            </div>
                            <span style={{ fontSize: '11px', fontWeight: '700', color: new Date(p.expiresAt) > new Date() ? '#16a34a' : '#94a3b8' }}>
                              {new Date(p.expiresAt) > new Date() ? '🟢 ንቁ ነው' : '⚪ ጊዜው አልፏል'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>
      )}

      {/* ─── Dual-Sided Printable Student ID Card Modal ─── */}
      {studentToPrint && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.75)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 1200,
          padding: '20px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            padding: '28px',
            maxWidth: '560px',
            width: '100%',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)',
            animation: 'fadeIn 0.2s ease-out'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                  🖨️ የተማሪ ኦፊሴላዊ መታወቂያ (Official Student ID)
                </h3>
                <span style={{ fontSize: '12px', color: '#64748b' }}>CR80 PVC Plastic Standard (Front & Back)</span>
              </div>
              <button
                onClick={() => setStudentToPrint(null)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '18px', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            {/* Side Toggle Selector */}
            <div style={{ display: 'flex', backgroundColor: '#f1f5f9', borderRadius: '10px', padding: '4px', marginBottom: '20px' }}>
              {[
                { id: 'both', label: 'ሁለቱንም ጎኖች እይ (Both Sides)' },
                { id: 'front', label: 'የፊት ገጽ (Front)' },
                { id: 'back', label: 'የጀርባ ገጽ (Back)' }
              ].map(side => (
                <button
                  key={side.id}
                  onClick={() => setIdCardSide(side.id)}
                  style={{
                    flex: 1,
                    padding: '8px',
                    border: 'none',
                    borderRadius: '8px',
                    backgroundColor: idCardSide === side.id ? '#ffffff' : 'transparent',
                    color: idCardSide === side.id ? '#0f172a' : '#64748b',
                    fontWeight: idCardSide === side.id ? '800' : '600',
                    fontSize: '12px',
                    cursor: 'pointer',
                    boxShadow: idCardSide === side.id ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
                  }}
                >
                  {side.label}
                </button>
              ))}
            </div>

            {/* Printable Container */}
            <div id="printable-id-card" style={{ display: 'flex', flexDirection: 'column', gap: '20px', alignItems: 'center' }}>
              
              {/* ── Front Side ── */}
              {(idCardSide === 'both' || idCardSide === 'front') && (
                <div style={{
                  width: '340px',
                  height: '215px',
                  borderRadius: '14px',
                  background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
                  border: '1px solid #cbd5e1',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.1)',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  position: 'relative'
                }}>
                  {/* Front Header */}
                  <div style={{
                    background: 'linear-gradient(135deg, #0f172a 0%, #0369a1 100%)',
                    color: '#ffffff',
                    padding: '10px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {schoolData?.logoUrl ? (
                        <img src={schoolData.logoUrl} alt="Logo" style={{ width: '28px', height: '28px', borderRadius: '6px', objectFit: 'contain' }} />
                      ) : (
                        <div style={{ width: '28px', height: '28px', borderRadius: '6px', backgroundColor: '#38bdf8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800', fontSize: '13px' }}>E</div>
                      )}
                      <div>
                        <div style={{ fontSize: '12px', fontWeight: '800', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                          {schoolData?.name || schoolName || 'SMART CAMPUS'}
                        </div>
                        <div style={{ fontSize: '9px', color: '#93c5fd' }}>STUDENT IDENTITY CARD • 2018 ዓ.ም</div>
                      </div>
                    </div>
                  </div>

                  {/* Front Body */}
                  <div style={{ padding: '12px 14px', display: 'flex', gap: '12px', flex: 1, alignItems: 'center' }}>
                    {/* Photo */}
                    <div style={{
                      width: '82px',
                      height: '92px',
                      borderRadius: '10px',
                      backgroundImage: `url(${studentToPrint.photoUrl || 'https://cdn-icons-png.flaticon.com/512/149/149071.png'})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      border: '2px solid #0284c7',
                      flexShrink: 0,
                      boxShadow: '0 2px 6px rgba(0,0,0,0.1)'
                    }} />

                    {/* Details */}
                    <div style={{ flex: 1, fontSize: '11px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      <div style={{ fontSize: '14px', fontWeight: '800', color: '#0f172a', lineHeight: '1.2' }}>
                        {studentToPrint.fullName}
                      </div>
                      {studentToPrint.nameAmharic && (
                        <div style={{ fontSize: '11.5px', color: '#475569', fontWeight: '700' }}>
                          {studentToPrint.nameAmharic}
                        </div>
                      )}

                      <div style={{ marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '2px', color: '#334155' }}>
                        <div><strong>ID:</strong> <span style={{ fontFamily: 'monospace' }}>{studentToPrint.id}</span></div>
                        <div><strong>ክፍል:</strong> <span style={{ color: '#0284c7', fontWeight: '800' }}>Grade {classes.find(c => c.id === studentToPrint.classId)?.gradeLevel || studentToPrint.currentGrade} - {classes.find(c => c.id === studentToPrint.classId)?.section || studentToPrint.currentSection}</span></div>
                        <div><strong>ጾታ:</strong> {studentToPrint.gender === 'Female' || studentToPrint.gender === 'ሴት' ? 'ሴት' : 'ወንድ'} {studentToPrint.bloodType && `• 🩸 ${studentToPrint.bloodType}`}</div>
                      </div>
                    </div>

                    {/* QR Code */}
                    <div style={{ textAlign: 'center', flexShrink: 0 }}>
                      <div style={{ backgroundColor: '#ffffff', padding: '3px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                        <QRCodeSVG 
                          value={JSON.stringify({ 
                            sid: studentToPrint.id, 
                            schoolId: schoolId, 
                            type: 'student',
                            name: studentToPrint.fullName 
                          })} 
                          size={64} 
                          level="M" 
                        />
                      </div>
                    </div>
                  </div>

                  {/* Front Footer */}
                  <div style={{ height: '6px', background: 'linear-gradient(90deg, #0284c7 0%, #38bdf8 100%)' }} />
                </div>
              )}

              {/* ── Back Side ── */}
              {(idCardSide === 'both' || idCardSide === 'back') && (
                <div style={{
                  width: '340px',
                  height: '215px',
                  borderRadius: '14px',
                  background: 'linear-gradient(135deg, #f8fafc 0%, #ffffff 100%)',
                  border: '1px solid #cbd5e1',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.1)',
                  overflow: 'hidden',
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  boxSizing: 'border-box'
                }}>
                  <div>
                    <div style={{ fontSize: '10px', fontWeight: '800', color: '#0369a1', textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: '1px solid #e2e8f0', paddingBottom: '4px', marginBottom: '8px' }}>
                      የአደጋ ጊዜ እና የትምህርት ቤት ደንብ (Terms & Emergency)
                    </div>

                    <div style={{ fontSize: '10.5px', color: '#334155', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <div><strong>የአደጋ ጊዜ ስልክ፡</strong> {studentToPrint.emergencyContact?.phone || studentToPrint.parentPhone || 'N/A'}</div>
                      <div><strong>የወላጅ ስልክ፡</strong> {studentToPrint.parentPhone || 'N/A'}</div>
                      <div><strong>የትራንስፖርት መስመር፡</strong> {studentToPrint.busId && studentToPrint.busId !== 'none' ? '🚌 የት/ቤት አውቶቡስ ተጠቃሚ' : 'በእግር / የግል'}</div>
                      <div><strong>አድራሻ፡</strong> {studentToPrint.address?.subCity ? `${studentToPrint.address.subCity}, ወረዳ ${studentToPrint.address.wereda || '-'}` : (schoolData?.address || 'አዲስ አበባ፣ ኢትዮጵያ')}</div>
                    </div>

                    <p style={{ margin: '8px 0 0 0', fontSize: '9px', color: '#64748b', lineHeight: '1.4' }}>
                      ይህ መታወቂያ የትምህርት ቤቱ ንብረት ነው። ያገኘ ሰው በስልክ ቁጥር {schoolData?.phone || '+251911000000'} ደውሎ እንዲመልስ በትህትና እንጠይቃለን።
                    </p>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderTop: '1px dashed #cbd5e1', paddingTop: '6px' }}>
                    <div>
                      <div style={{ fontSize: '8px', color: '#94a3b8' }}>የሚያበቃበት ቀን</div>
                      <div style={{ fontSize: '9.5px', fontWeight: '700', color: '#0f172a' }}>ሰኔ 30፣ 2018 ዓ.ም</div>
                    </div>

                    <div style={{ textAlign: 'center' }}>
                      <div style={{ width: '80px', borderBottom: '1px solid #0f172a', marginBottom: '2px', fontSize: '10px', fontStyle: 'italic', color: '#0f172a' }}>Director Sig.</div>
                      <div style={{ fontSize: '8px', color: '#64748b' }}>የዳይሬክተር ፊርማ እና ማህተም</div>
                    </div>
                  </div>
                </div>
              )}

            </div>

            {/* Print Action Buttons */}
            <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
              <button
                onClick={() => setStudentToPrint(null)}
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
                ዝጋ (Close)
              </button>

              <button
                onClick={() => window.print()}
                style={{
                  flex: 2,
                  padding: '12px',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  fontWeight: '800',
                  fontSize: '13.5px',
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(2, 132, 199, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px'
                }}
              >
                <Printer size={16} />
                <span>🖨️ መታወቂያውን አትም (Print ID Badge)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Digital Pass Modal ─── */}
      {showPassModal && selectedStudentForPass && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 1200
        }}>
          <div style={{
            backgroundColor: 'white',
            padding: '26px',
            borderRadius: '16px',
            width: '90%',
            maxWidth: '440px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)'
          }}>
            <h3 style={{ margin: '0 0 10px', color: '#8b5cf6', fontSize: '18px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Ticket size={20} /> ልዩ ፍቃድ ስጥ (Digital Pass)
            </h3>
            <p style={{ margin: '0 0 16px', fontSize: '13px', color: '#475569' }}>
              ተማሪ፡ <strong>{selectedStudentForPass.fullName}</strong>
            </p>
            
            <form onSubmit={handleGrantPass} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '4px' }}>የፍቃድ አይነት</label>
                <select value={passForm.type} onChange={e => setPassForm({...passForm, type: e.target.value})} style={styles.input} required>
                  <option value="exit_pass">🚪 የግቢ መውጫ ፍቃድ (Exit Pass)</option>
                  <option value="uniform_pass">👕 የደንብ ልብስ ፍቃድ (Uniform Pass)</option>
                  <option value="exam_pass">📝 የፈተና መግቢያ ማረጋገጫ (Exam Clearance)</option>
                  <option value="free_meal">🍛 ነፃ ምሳ / ካፌ (Free Meal)</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '4px' }}>የቆይታ ጊዜ</label>
                <select value={passForm.durationHours} onChange={e => setPassForm({...passForm, durationHours: e.target.value})} style={styles.input} required>
                  <option value="4">ለ 4 ሰዓታት ብቻ (Half-day)</option>
                  <option value="24">ለዛሬ ብቻ (24 Hours)</option>
                  <option value="168">ለ 1 ሳምንት (7 Days)</option>
                  <option value="720">ለ 1 ወር (30 Days)</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '4px' }}>ምክንያት</label>
                <input 
                  type="text" 
                  placeholder="ምክንያት (ምሳሌ፡ አሞት፣ የልብስ መበላሸት...)" 
                  value={passForm.reason} 
                  onChange={e => setPassForm({...passForm, reason: e.target.value})} 
                  style={styles.input} 
                  required 
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button 
                  type="button" 
                  onClick={() => setShowPassModal(false)} 
                  style={{ flex: 1, padding: '11px', backgroundColor: '#f1f5f9', color: '#475569', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  ሰርዝ
                </button>
                <button 
                  type="submit" 
                  disabled={isSubmittingPass} 
                  style={{ flex: 1, padding: '11px', backgroundColor: '#8b5cf6', color: 'white', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  {isSubmittingPass ? 'በመላክ ላይ...' : 'ፍቃድ ስጥ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── Edit Student Modal ─── */}
      {editingStudent && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.7)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 1200,
          padding: '20px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            padding: '28px',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '920px',
            maxHeight: '90vh',
            overflowY: 'auto',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px' }}>
              <h3 style={{ margin: 0, color: '#f59e0b', fontSize: '20px', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Edit size={22} /> የተማሪ መረጃ ማስተካከያ (Edit Student Profile)
              </h3>
              <button 
                onClick={() => { setEditingStudent(null); setEditPhotoBase64(''); }} 
                style={{ background: 'transparent', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdateStudent} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: '20px' }}>
              {/* Col 1 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <h4 style={{ margin: '0 0 6px 0', color: '#0284c7', fontSize: '14px' }}>1. የግል መረጃ</h4>
                <input name="fName" type="text" defaultValue={editingStudent.firstName} placeholder="ስም" required style={styles.input} />
                <input name="mName" type="text" defaultValue={editingStudent.middleName} placeholder="የአባት ስም" required style={styles.input} />
                <input name="lName" type="text" defaultValue={editingStudent.lastName} placeholder="የአያት ስም" required style={styles.input} />
                <input name="nameAmharic" type="text" defaultValue={editingStudent.nameAmharic} placeholder="ስም በአማርኛ" style={styles.input} />
                
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input name="age" type="number" defaultValue={editingStudent.age} placeholder="እድሜ" style={{ ...styles.input, flex: 1 }} />
                  <select name="gender" defaultValue={editingStudent.gender} style={{ ...styles.input, flex: 1 }}>
                    <option value="Male">ወንድ</option>
                    <option value="Female">ሴት</option>
                  </select>
                </div>

                <label style={{ fontSize: '11.5px', color: '#64748b' }}>አዲስ ፎቶ መጫኛ (አማራጭ)</label>
                <input type="file" accept="image/*" onChange={handleEditPhotoCapture} style={{ fontSize: '12px' }} />
                {(editPhotoBase64 || editingStudent.photoUrl) && (
                  <img src={editPhotoBase64 || editingStudent.photoUrl} alt="Preview" style={{ width: '44px', height: '44px', borderRadius: '8px', objectFit: 'cover' }} />
                )}

                <input name="subCity" type="text" defaultValue={editingStudent.address?.subCity} placeholder="ክፍለ ከተማ" style={styles.input} />
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input name="wereda" type="text" defaultValue={editingStudent.address?.wereda} placeholder="ወረዳ" style={{ ...styles.input, flex: 1 }} />
                  <input name="houseNo" type="text" defaultValue={editingStudent.address?.houseNo} placeholder="የቤት.ቁ" style={{ ...styles.input, width: '90px' }} />
                </div>
              </div>

              {/* Col 2 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <h4 style={{ margin: '0 0 6px 0', color: '#0284c7', fontSize: '14px' }}>2. ትምህርት እና ቤተሰብ</h4>
                <select name="classId" defaultValue={editingStudent.classId} style={styles.input} required>
                  <option value="">-- ክፍል ይምረጡ --</option>
                  {classes.map(c => <option key={c.id} value={c.id}>Grade {c.gradeLevel} - {c.section}</option>)}
                </select>

                <div>
                  <label style={{ fontSize: '11.5px', color: '#64748b', display: 'block', marginBottom: '4px' }}>
                    የትምህርት ዘርፍ (Stream)
                  </label>
                  <select name="stream" defaultValue={editingStudent.stream || ""} style={styles.input}>
                    <option value="">-- የትምህርት ዘርፍ (Stream) --</option>
                    <option value="natural">🌱 ተፈጥሮ ሳይንስ (Natural Science - 11ኛ & 12ኛ)</option>
                    <option value="social">⚖️ ማህበራዊ ሳይንስ (Social Science - 11ኛ & 12ኛ)</option>
                    <option value="common">📚 አጠቃላይ / 1ኛ - 10ኛ ክፍል (Common Curriculum)</option>
                  </select>
                </div>

                <select name="parentId" defaultValue={editingStudent.parentId} style={styles.input}>
                  <option value="">-- ወላጅ ይምረጡ --</option>
                  {parents.map(p => <option key={p.id} value={p.id}>{p.name} ({p.phone})</option>)}
                </select>

                <input name="emergencyName" type="text" defaultValue={editingStudent.emergencyContact?.name} placeholder="የአደጋ ጊዜ ተጠሪ ስም" style={styles.input} />
                <input name="emergencyPhone" type="text" defaultValue={editingStudent.emergencyContact?.phone} placeholder="የአደጋ ጊዜ ስልክ" style={styles.input} />
                <input name="emergencyRel" type="text" defaultValue={editingStudent.emergencyContact?.relationship} placeholder="ዝምድና" style={styles.input} />
                <input name="guardianName" type="text" defaultValue={editingStudent.guardianName} placeholder="የሞግዚት ስም" style={styles.input} />
                <input name="guardianPhone" type="text" defaultValue={editingStudent.guardianPhone} placeholder="የሞግዚት ስልክ" style={styles.input} />
                
                <div>
                  <label style={{ fontSize: '11px', color: '#64748b', fontWeight: 'bold' }}>የተማሪው የግል ስልክ (አማራጭ - ለከፍተኛ ክፍል):</label>
                  <input name="studentPhone" type="text" defaultValue={editingStudent.studentPhone || ''} placeholder="የተማሪው የግል ስልክ (09...)" style={styles.input} />
                </div>
              </div>

              {/* Col 3 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <h4 style={{ margin: '0 0 6px 0', color: '#0284c7', fontSize: '14px' }}>3. ጤና፣ ትራንስፖርት እና ክፍያ</h4>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <select name="blood" defaultValue={editingStudent.bloodType} style={{ ...styles.input, width: '120px' }}>
                    <option value="">የደም አይነት</option>
                    <option value="A+">A+</option><option value="A-">A-</option>
                    <option value="B+">B+</option><option value="B-">B-</option>
                    <option value="O+">O+</option><option value="O-">O-</option>
                    <option value="AB+">AB+</option><option value="AB-">AB-</option>
                  </select>
                  <input name="monthlyFee" type="number" defaultValue={editingStudent.fees?.monthlyFee} placeholder="ወርሃዊ ክፍያ" required style={{ ...styles.input, flex: 1 }} />
                </div>

                <input name="allergies" type="text" defaultValue={editingStudent.allergies?.join(', ')} placeholder="አለርጂዎች" style={styles.input} />
                <input name="medicalNotes" type="text" defaultValue={editingStudent.medicalNotes} placeholder="የህክምና ማስታወሻ" style={styles.input} />
                <input name="specialNeeds" type="text" defaultValue={editingStudent.specialNeeds} placeholder="ልዩ ፍላጎት" style={styles.input} />

                <div>
                  <label style={{ fontSize: '12px', color: '#475569', fontWeight: 'bold' }}>የትራንስፖርት ምደባ፡</label>
                  <select name="busId" defaultValue={editingStudent.busId || 'none'} style={{ ...styles.input, marginTop: '4px' }}>
                    <option value="none">በእግር / የግል ትራንስፖርት</option>
                    {buses.map(b => (
                      <option key={b.id} value={b.id}>🚌 {b.busName || `Bus #${b.plateNumber}`}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Buttons */}
              <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '14px', marginTop: '10px' }}>
                <button 
                  type="button" 
                  onClick={() => { setEditingStudent(null); setEditPhotoBase64(''); }} 
                  style={{ flex: 1, padding: '14px', backgroundColor: '#f1f5f9', color: '#475569', border: 'none', borderRadius: '10px', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  ሰርዝ (Cancel)
                </button>
                <button 
                  type="submit" 
                  disabled={isUpdating} 
                  style={{ flex: 2, padding: '14px', backgroundColor: '#f59e0b', color: 'white', border: 'none', borderRadius: '10px', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  {isUpdating ? 'በማስተካከል ላይ...' : 'መረጃውን አስተካክል (Save Changes)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── Mobile Camera QR Modal ─── */}
      {pendingPhotoStudent && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 1200
        }}>
          <div style={{
            backgroundColor: 'white',
            padding: '28px',
            borderRadius: '16px',
            textAlign: 'center',
            maxWidth: '400px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)'
          }}>
            <h3 style={{ margin: '0 0 10px', color: '#0284c7', fontSize: '18px' }}>📸 የተማሪውን ፎቶ በስልክ ያንሱ</h3>
            <p style={{ margin: '0 0 16px', fontSize: '13px', color: '#64748b' }}>
              በስልክዎ ካሜራ የዚህን QR ኮድ ስካን በማድረግ ፎቶውን በቀጥታ ይጫኑ፡
            </p>
            
            <div style={{ display: 'inline-block', padding: '10px', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '12px' }}>
              <QRCodeSVG value={pendingPhotoStudent.link} size={180} level="H" />
            </div>

            <div style={{ marginTop: '20px' }}>
              <button
                onClick={() => setPendingPhotoStudent(null)}
                style={{ padding: '10px 20px', backgroundColor: '#f1f5f9', color: '#475569', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}
              >
                ዝጋ (Close)
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// ─── Styles Object ───
const styles = {
  input: {
    padding: '10px 12px',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    fontSize: '13px',
    outline: 'none',
    boxSizing: 'border-box',
    width: '100%',
    backgroundColor: '#ffffff'
  },
  actionMenuItem: {
    width: '100%',
    padding: '8px 10px',
    border: 'none',
    background: 'none',
    borderRadius: '6px',
    fontSize: '12.5px',
    fontWeight: '700',
    color: '#334155',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    textAlign: 'left',
    transition: 'background-color 0.15s ease'
  },
  dossierCard: {
    backgroundColor: '#ffffff',
    borderRadius: '14px',
    padding: '20px',
    border: '1px solid #e2e8f0',
    boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
  },
  dossierSectionTitle: {
    margin: '0 0 14px 0',
    fontSize: '14px',
    fontWeight: '800',
    color: '#0f172a',
    borderBottom: '1px solid #e2e8f0',
    paddingBottom: '8px'
  },
  dossierRow: {
    display: 'flex',
    justifyContent: 'space-between',
    padding: '8px 0',
    borderBottom: '1px solid #f8fafc',
    fontSize: '12.5px',
    color: '#475569'
  }
};