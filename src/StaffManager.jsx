import React, { useState, useEffect, useMemo, useRef } from 'react';
import { db, realtimeDb } from './firebase';
import { 
  doc, 
  setDoc, 
  updateDoc,
  serverTimestamp, 
  collection, 
  query, 
  where, 
  getDocs, 
  addDoc,
  deleteDoc,
  onSnapshot 
} from 'firebase/firestore';
import { ref, push, set, onValue, serverTimestamp as rtdbTimestamp } from 'firebase/database';
import { QRCodeSVG } from 'qrcode.react';
import { CloudinaryService } from './CloudinaryService';
import html2canvas from 'html2canvas';
import * as XLSX from 'xlsx';
import { SecurityService } from './SecurityService';
import { NotificationSender } from './NotificationSender';
import { 
  Users, UserPlus, Phone, Search, FileSpreadsheet, Edit, Trash2, 
  Key, MessageSquare, AlertTriangle, CheckCircle, Clock, Shield, 
  Heart, Plus, X, Copy, Check, Send, Sparkles, ExternalLink,
  Activity, Award, BookOpen, GraduationCap, ChevronLeft, ChevronRight, 
  Printer, Download, Eye, EyeOff, RefreshCw, Calendar, Smartphone,
  CheckCircle2, AlertCircle
} from 'lucide-react';

export default function StaffManager({ 
  schoolId, 
  schoolName, 
  schoolData,
  teachers = [], 
  students = [],
  fetchAllData, 
  feedbacks = [], 
  classes = [],
  directorId = 'director_admin',
  directorName = 'የግቢ ዳይሬክተር'
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  
  // Registration Form State
  const [newStaff, setNewStaff] = useState({
    name: '',
    nameAmharic: '',
    phone: '',
    department: 'ቋንቋዎች',
    subjectSpecialty: 'አማርኛ',
    homeroomClassId: '',
    emergencyContact: '',
    qualification: 'BEd / የመጀመሪያ ዲግሪ'
  });
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);

  // Search, Filter & Pagination State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'present' | 'onTime' | 'late' | 'absent' | 'active_app' | 'homeroom' | 'rollcall_pending'
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(12);

  // ID Card Modal State
  const [selectedTeacherForID, setSelectedTeacherForID] = useState(null);
  const [idCardSide, setIdCardSide] = useState('both'); // 'both' | 'front' | 'back'

  // Expanded teacher state for historical attendance drawer
  const [expandedTeacherId, setExpandedTeacherId] = useState(null);
  const [attendanceHistory, setAttendanceHistory] = useState([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [teacherHistoryStats, setTeacherHistoryStats] = useState({ total: 0, onTime: 0, late: 0, rate: 100 });

  // Feedbacks state
  const [teacherFeedbacks, setTeacherFeedbacks] = useState(feedbacks || []);
  const [selectedTeacherComments, setSelectedTeacherComments] = useState(null);

  // Real-time Staff Gate Scans state
  const [todayGateScans, setTodayGateScans] = useState([]);
  const [isListeningScans, setIsListeningScans] = useState(true);

  // Real-time Homeroom Class Attendance Submissions for Today
  const [todayClassAttendance, setTodayClassAttendance] = useState([]);

  // Teacher Edit & PIN Reset state
  const [editingTeacher, setEditingTeacher] = useState(null);
  const [editName, setEditName] = useState('');
  const [editNameAmharic, setEditNameAmharic] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editHomeroom, setEditHomeroom] = useState('');
  const [editSubjectSpecialty, setEditSubjectSpecialty] = useState('');
  const [editEmergencyPhone, setEditEmergencyPhone] = useState('');
  const [editIsActive, setEditIsActive] = useState(true);
  const [isUpdatingTeacher, setIsUpdatingTeacher] = useState(false);
  // Clipboard copy states
  const [copiedPhone, setCopiedPhone] = useState(null);

  // Realtime Chat Drawer State
  const [activeChatTeacher, setActiveChatTeacher] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [newChatMessage, setNewChatMessage] = useState('');
  const [isSendingChat, setIsSendingChat] = useState(false);
  const chatBottomRef = useRef(null);

  // Today string in YYYY-MM-DD format
  const todayStr = useMemo(() => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }, []);

  // 1. Fetch direct feedbacks from Firestore
  useEffect(() => {
    if (!schoolId) return;
    const fetchDirectFeedbacks = async () => {
      try {
        const q = query(collection(db, 'feedbacks'), where('schoolId', '==', schoolId));
        const snap = await getDocs(q);
        const fbData = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setTeacherFeedbacks(fbData);
      } catch (error) {
        console.error("Error fetching feedbacks:", error);
      }
    };
    fetchDirectFeedbacks();
  }, [schoolId]);

  // 2. Real-time Listener for Staff Gate Scans
  useEffect(() => {
    if (!schoolId) return;
    setIsListeningScans(true);

    const q = query(
      collection(db, 'gate_scans'),
      where('schoolId', '==', schoolId),
      where('type', '==', 'staff')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const scans = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setTodayGateScans(scans);
      setIsListeningScans(false);
    }, (error) => {
      console.error("Staff gate scans listener error:", error);
      setIsListeningScans(false);
    });

    return () => unsubscribe();
  }, [schoolId]);

  // 3. Real-time Listener for Today's Class Attendance Records (Roll-Call Compliance)
  useEffect(() => {
    if (!schoolId) return;
    try {
      const q = query(
        collection(db, 'attendance'),
        where('schoolId', '==', schoolId),
        where('date', '==', todayStr)
      );
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const records = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setTodayClassAttendance(records);
      }, (err) => {
        console.warn("Attendance listener warning:", err);
      });
      return () => unsubscribe();
    } catch (e) {
      console.warn("Class attendance query error:", e);
    }
  }, [schoolId, todayStr]);

  // 4. Realtime Chat Listener when activeChatTeacher changes
  useEffect(() => {
    if (!activeChatTeacher) return;
    const myId = directorId || 'director_admin';
    const targetTeacherId = activeChatTeacher.id || activeChatTeacher.userId;
    const chatId = [myId, targetTeacherId].sort().join('_');

    const messagesRef = ref(realtimeDb, `messages/${chatId}`);
    const unsubscribe = onValue(messagesRef, (snapshot) => {
      if (snapshot.exists()) {
        const val = snapshot.val();
        const list = Object.entries(val).map(([key, msg]) => ({
          id: key,
          ...msg
        }));
        list.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
        setChatMessages(list);
      } else {
        setChatMessages([]);
      }
    });

    return () => unsubscribe();
  }, [activeChatTeacher, directorId]);

  useEffect(() => {
    if (chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages]);

  // ─── Helper: Get today's scan record for a teacher ───
  const getTeacherTodayScan = (teacher) => {
    if (!teacher) return null;
    const teacherId = teacher.id || teacher.userId;

    const scan = todayGateScans.find(s => 
      (s.staffId === teacherId || s.staffId === teacher.userId || s.uid === teacherId) && 
      (s.date === todayStr || (s.recordedAt && s.recordedAt.startsWith(todayStr)))
    );

    if (scan) {
      return {
        present: true,
        isLate: scan.isLate === true || scan.status === 'Late',
        time: scan.time || scan.checkInTime || 'N/A',
        statusText: scan.status || (scan.isLate ? 'Late' : 'On-Time'),
        source: 'gate'
      };
    }

    if (teacher.lastAttendanceDate === todayStr && teacher.lastAttendanceCheck) {
      const isLate = teacher.lastAttendanceStatus === 'Late';
      return {
        present: true,
        isLate: isLate,
        time: teacher.lastAttendanceCheck,
        statusText: isLate ? 'Late' : 'On-Time',
        source: 'direct'
      };
    }

    return null;
  };

  // ─── Helper: Check Homeroom Roll-Call Status ───
  const getTeacherHomeroomRollCall = (teacher) => {
    const teacherId = teacher.id || teacher.userId;
    const homeroomClass = classes.find(c => 
      c.homeroomTeacherId === teacherId || 
      c.id === teacher.homeroomClassId || 
      c.homeroomTeacherName === teacher.name
    );

    if (!homeroomClass) return null; // Not a homeroom teacher

    const hasSubmitted = todayClassAttendance.some(a => 
      a.classId === homeroomClass.id || 
      a.takenBy === teacherId || 
      a.takenBy === teacher.userId
    );

    return {
      isHomeroom: true,
      classId: homeroomClass.id,
      className: homeroomClass.classNameAmharic || homeroomClass.className || homeroomClass.section,
      hasSubmitted: hasSubmitted
    };
  };

  // ─── Helper: Teacher Mobile App Activity ───
  const getTeacherAppActivity = (teacher) => {
    const isAppActive = Boolean(teacher.lastActive || teacher.lastLogin || teacher.fcmToken);
    let lastActiveText = 'አልገቡም';

    if (teacher.lastActive) {
      try {
        const d = new Date(teacher.lastActive);
        if (!isNaN(d.getTime())) {
          const isToday = d.toISOString().startsWith(todayStr);
          lastActiveText = isToday 
            ? `ዛሬ ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : d.toLocaleDateString();
        }
      } catch (e) {}
    } else if (teacher.lastLogin) {
      try {
        const d = new Date(teacher.lastLogin);
        if (!isNaN(d.getTime())) {
          const isToday = d.toISOString().startsWith(todayStr);
          lastActiveText = isToday 
            ? `ዛሬ ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : d.toLocaleDateString();
        }
      } catch (e) {}
    }

    return { isAppActive, lastActiveText };
  };

  // ─── Send Direct Realtime Chat Message ───
  const handleSendChatMessage = async (presetText = null) => {
    const textToSend = (presetText || newChatMessage).trim();
    if (!textToSend || !activeChatTeacher) return;

    setIsSendingChat(true);
    try {
      const myId = directorId || 'director_admin';
      const targetTeacherId = activeChatTeacher.id || activeChatTeacher.userId;
      const chatId = [myId, targetTeacherId].sort().join('_');

      const messagesRef = ref(realtimeDb, `messages/${chatId}`);
      const newMsgRef = push(messagesRef);

      const messagePayload = {
        text: textToSend,
        senderId: myId,
        senderName: directorName || 'የግቢ ዳይሬክተር',
        timestamp: rtdbTimestamp(),
        status: 'sent'
      };

      const updates = {};
      updates[`messages/${chatId}/${newMsgRef.key}`] = messagePayload;
      updates[`userChats/${targetTeacherId}/${chatId}`] = {
        contactId: myId,
        contactName: directorName || 'የግቢ ዳይሬክተር',
        lastMessage: textToSend,
        timestamp: rtdbTimestamp(),
        unreadCount: 1
      };
      updates[`userChats/${myId}/${chatId}`] = {
        contactId: targetTeacherId,
        contactName: activeChatTeacher.name || activeChatTeacher.fullName,
        lastMessage: textToSend,
        timestamp: rtdbTimestamp(),
        unreadCount: 0
      };

      await update(ref(realtimeDb), updates);
      setNewChatMessage('');

      // 🔔 Dispatch Mobile Push & In-App Notification to Teacher's Phone
      NotificationSender.sendNotification({
        title: `${schoolName || 'Arada Edu'} • 💬 አዲስ መልዕክት ከ ${directorName || 'የግቢ ዳይሬክተር'}`,
        body: `${textToSend}\n\n👉 መልስ ለመስጠት እና ውይይቱን ለመክፈት ይጫኑ! 👆`,
        data: { 
          route: 'Community', 
          tab: 'chats', 
          chatId, 
          senderId: myId,
          type: 'chat'
        },
        recipientIds: [targetTeacherId],
        schoolId: schoolId,
        senderId: myId,
        senderName: directorName || 'የግቢ ዳይሬክተር',
        type: 'chat'
      }).catch(notifErr => console.log("Teacher Push notification notice:", notifErr.message));
    } catch (err) {
      console.error("Chat send error:", err);
      alert("መልእክት መላክ አልተቻለም!");
    } finally {
      setIsSendingChat(false);
    }
  };

  // ─── Photo Selection for New Staff ───
  const handlePhotoSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        alert("የፎቶ መጠን ከ 5MB መብለጥ የለበትም!");
        return;
      }
      setSelectedPhoto(file);
      const reader = new FileReader();
      reader.onloadend = () => setPhotoPreview(reader.result);
      reader.readAsDataURL(file);
    }
  };

  // ─── Register New Teacher / Staff ───
  const handleRegisterStaff = async (e) => {
    e.preventDefault();
    if (!newStaff.name.trim() || !newStaff.phone.trim()) {
      alert("እባክዎ የመምህሩን ሙሉ ስም እና ስልክ ቁጥር ያስገቡ!");
      return;
    }

    setIsSubmitting(true);
    try {
      let avatarUrl = '';
      if (selectedPhoto) {
        try {
          avatarUrl = await CloudinaryService.uploadImage(selectedPhoto);
        } catch (uploadErr) {
          console.warn("Photo upload warning:", uploadErr);
        }
      }

      const staffDocRef = doc(collection(db, 'users'));
      const staffId = staffDocRef.id;

      const staffPayload = {
        name: newStaff.name.trim(),
        nameAmharic: newStaff.nameAmharic.trim() || newStaff.name.trim(),
        phone: newStaff.phone.trim(),
        role: 'teacher',
        schoolId: schoolId,
        department: newStaff.department,
        subjectSpecialty: newStaff.subjectSpecialty,
        homeroomClassId: newStaff.homeroomClassId || null,
        emergencyContact: newStaff.emergencyContact.trim(),
        qualification: newStaff.qualification,
        avatarUrl: avatarUrl || 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png',
        isActive: true,
        performanceMetrics: {
          punctualityScore: 100,
          pointsGivenCount: 0,
          messagesSentCount: 0,
          attendanceCount: 0
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      await setDoc(staffDocRef, staffPayload);

      // If assigned as homeroom teacher, link in classes collection
      if (newStaff.homeroomClassId) {
        try {
          await updateDoc(doc(db, 'classes', newStaff.homeroomClassId), {
            homeroomTeacherId: staffId,
            homeroomTeacherName: newStaff.name.trim()
          });
        } catch (clsErr) {
          console.warn("Class homeroom link warning:", clsErr);
        }
      }

      alert(`✅ መምህር ${newStaff.name} በተሳካ ሁኔታ ተመዝግቧል!\n\nመምህሩ በስልክ ቁጥራቸው በ SMS OTP በቀጥታ መግባት ይችላሉ።`);
      
      setShowAddForm(false);
      setNewStaff({
        name: '',
        nameAmharic: '',
        phone: '',
        department: 'ቋንቋዎች',
        subjectSpecialty: 'አማርኛ',
        homeroomClassId: '',
        emergencyContact: '',
        qualification: 'BEd / የመጀመሪያ ዲግሪ'
      });
      setSelectedPhoto(null);
      setPhotoPreview(null);
      fetchAllData && fetchAllData();
    } catch (err) {
      console.error("Register staff error:", err);
      alert("መምህሩን መመዝገብ አልተቻለም!");
    } finally {
      setIsSubmitting(false);
    }
  };



  // ─── Manual Check-in Action ───
  const handleManualCheckIn = async (teacher, markAsLate = false) => {
    const statusAmharic = markAsLate ? 'አርፍደዋል (Late)' : 'በሰዓቱ (On-Time)';
    const confirmMsg = `የመምህር ${teacher.name} የዛሬ መግቢያ ወደ "${statusAmharic}" እንዲመዘገብ ይፈልጋሉ?`;
    if (!window.confirm(confirmMsg)) return;

    try {
      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const statusText = markAsLate ? 'Late' : 'On-Time';

      // 1. Add to central gate_scans collection
      const gateRecord = {
        schoolId,
        staffId: teacher.id || teacher.userId,
        staffName: teacher.name,
        date: todayStr,
        time: timeStr,
        isLate: markAsLate,
        status: statusText,
        type: 'staff',
        manualBy: 'Director',
        recordedAt: now.toISOString()
      };
      await addDoc(collection(db, 'gate_scans'), gateRecord);

      // 2. Add to teacher subcollection users/{id}/attendance/{date}
      const attendanceRef = doc(db, 'users', teacher.id, 'attendance', todayStr);
      await setDoc(attendanceRef, {
        date: todayStr,
        checkInTime: timeStr,
        status: statusText,
        manualBy: 'Director',
        timestamp: serverTimestamp()
      }, { merge: true });

      // 3. Update teacher root doc
      const teacherRef = doc(db, 'users', teacher.id);
      await updateDoc(teacherRef, {
        lastAttendanceCheck: timeStr,
        lastAttendanceDate: todayStr,
        lastAttendanceStatus: statusText,
        updatedAt: serverTimestamp()
      });

      alert(`✅ የመምህር ${teacher.name} መግቢያ ወደ "${statusAmharic}" ተመዝግቧል!`);
      fetchAllData && fetchAllData();
    } catch (error) {
      console.error("Manual check-in error:", error);
      alert("መግቢያውን መመዝገብ አልተቻለም!");
    }
  };

  // ─── Open Edit Modal ───
  const openEditModal = (teacher) => {
    setEditingTeacher(teacher);
    setEditName(teacher.name || '');
    setEditNameAmharic(teacher.nameAmharic || teacher.name || '');
    setEditPhone(teacher.phone || '');
    setEditHomeroom(teacher.homeroomClassId || '');
    setEditSubjectSpecialty(teacher.subjectSpecialty || '');
    setEditEmergencyPhone(teacher.emergencyContact || '');
    setEditIsActive(teacher.isActive !== false);
    setNewPinGenerated('');
  };

  // ─── Save Teacher Edit ───
  const handleSaveTeacherEdit = async (e) => {
    e.preventDefault();
    if (!editingTeacher) return;
    setIsUpdatingTeacher(true);

    try {
      const teacherId = editingTeacher.id || editingTeacher.userId;
      const teacherRef = doc(db, 'users', teacherId);

      const updatePayload = {
        name: editName.trim(),
        nameAmharic: editNameAmharic.trim(),
        phone: editPhone.trim(),
        homeroomClassId: editHomeroom || null,
        subjectSpecialty: editSubjectSpecialty.trim(),
        emergencyContact: editEmergencyPhone.trim(),
        isActive: editIsActive,
        updatedAt: serverTimestamp()
      };

      await updateDoc(teacherRef, updatePayload);

      // Sync homeroom class assignment
      if (editHomeroom) {
        try {
          await updateDoc(doc(db, 'classes', editHomeroom), {
            homeroomTeacherId: teacherId,
            homeroomTeacherName: editName.trim()
          });
        } catch (err) {}
      }

      alert("✅ የመምህር መረጃ በተሳካ ሁኔታ ተስተካክሏል!");
      setEditingTeacher(null);
      fetchAllData && fetchAllData();
    } catch (err) {
      console.error(err);
      alert("ማስተካከል አልተቻለም!");
    } finally {
      setIsUpdatingTeacher(false);
    }
  };

  // ─── Historical Attendance Drawer Toggle ───
  const toggleExpand = async (teacherId) => {
    if (expandedTeacherId === teacherId) {
      setExpandedTeacherId(null);
      setAttendanceHistory([]);
      return;
    }

    setExpandedTeacherId(teacherId);
    setIsLoadingHistory(true);

    try {
      const q = query(
        collection(db, 'gate_scans'),
        where('staffId', '==', teacherId),
        where('type', '==', 'staff')
      );
      const snap = await getDocs(q);
      const history = snap.docs.map(doc => doc.data());
      history.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

      setAttendanceHistory(history);

      const total = history.length;
      const onTime = history.filter(h => !h.isLate && h.status !== 'Late').length;
      const late = total - onTime;
      const rate = total > 0 ? Math.round((onTime / total) * 100) : 100;
      setTeacherHistoryStats({ total, onTime, late, rate });
    } catch (err) {
      console.error(err);
      setAttendanceHistory([]);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  // ─── Download ID as PNG ───
  const handleDownloadID = async () => {
    const cardEl = document.getElementById('printable-teacher-id-card');
    if (!cardEl) return;
    try {
      const canvas = await html2canvas(cardEl, { scale: 3, useCORS: true, backgroundColor: null });
      const link = document.createElement('a');
      link.download = `Teacher_ID_${(selectedTeacherForID.name || 'staff').replace(/\s+/g, '_')}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      console.error("Failed to generate image:", err);
      alert("መታወቂያውን ማውረድ አልተቻለም!");
    }
  };

  // ─── Export Staff Directory to Excel ───
  const handleExportStaffToExcel = () => {
    if (!teachers || teachers.length === 0) {
      alert("የሚወጣ የመምህራን ዳታ የለም!");
      return;
    }

    const dataToExport = filteredTeachers.map((t, idx) => {
      const scan = getTeacherTodayScan(t);
      const hr = getTeacherHomeroomRollCall(t);
      const act = getTeacherAppActivity(t);
      const teacherId = t.id || t.userId;

      return {
        "ተ.ቁ": idx + 1,
        "ሙሉ ስም": t.name || t.fullName,
        "ስም (አማርኛ)": t.nameAmharic || t.name,
        "ስልክ ቁጥር": t.phone,
        "የትምህርት ዘርፍ (Department)": t.department || 'N/A',
        "የማስተማር ስፔሻሊቲ": t.subjectSpecialty || 'N/A',
        "የክፍል ኃላፊነት (Homeroom)": hr ? hr.className : 'የለም',
        "የዛሬ በር መግቢያ": scan ? `${scan.time} (${scan.statusText})` : 'አልገቡም',
        "የዛሬ አቴንዳንስ ወስደዋል?": hr ? (hr.hasSubmitted ? 'ተጠናቋል' : 'አልተወሰደም') : 'ክፍል የለም',
        "የሞባይል አፕ ተሳትፎ": act.isAppActive ? `ንቁ (${act.lastActiveText})` : 'አልገቡም',
        "ሰዓት አክብሮት ነጥብ (%)": t.performanceMetrics?.punctualityScore || 100,
        "የተመዘገበ ID": teacherId
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Faculty_Staff_Directory");
    XLSX.writeFile(workbook, `Staff_Directory_${todayStr}.xlsx`);
  };

  // ─── Executive Attendance & Compliance Metrics HUD ───
  const executiveMetrics = useMemo(() => {
    const totalStaff = teachers.length;
    let presentCount = 0;
    let onTimeCount = 0;
    let lateCount = 0;
    let activeAppCount = 0;
    let homeroomTotal = 0;
    let homeroomRollCallDone = 0;

    teachers.forEach(t => {
      const scan = getTeacherTodayScan(t);
      if (scan && scan.present) {
        presentCount++;
        if (scan.isLate) lateCount++;
        else onTimeCount++;
      }

      if (t.lastActive || t.lastLogin || t.fcmToken) {
        activeAppCount++;
      }

      const hr = getTeacherHomeroomRollCall(t);
      if (hr) {
        homeroomTotal++;
        if (hr.hasSubmitted) homeroomRollCallDone++;
      }
    });

    const absentCount = Math.max(0, totalStaff - presentCount);
    const punctualityRate = presentCount > 0 ? Math.round((onTimeCount / presentCount) * 100) : 100;

    return {
      totalStaff,
      presentCount,
      onTimeCount,
      lateCount,
      absentCount,
      punctualityRate,
      activeAppCount,
      homeroomTotal,
      homeroomRollCallDone
    };
  }, [teachers, todayGateScans, todayClassAttendance, todayStr]);

  // ─── Filtered Teachers ───
  const filteredTeachers = useMemo(() => {
    return teachers.filter(t => {
      const name = (t.name || '').toLowerCase();
      const nameAmh = (t.nameAmharic || '').toLowerCase();
      const phone = (t.phone || '').toLowerCase();
      const uid = (t.userId || t.id || '').toLowerCase();
      const dept = (t.department || '').toLowerCase();
      const subj = (t.subjectSpecialty || '').toLowerCase();
      const q = searchQuery.toLowerCase().trim();

      const matchesSearch = !q || name.includes(q) || nameAmh.includes(q) || phone.includes(q) || uid.includes(q) || dept.includes(q) || subj.includes(q);
      if (!matchesSearch) return false;

      const scan = getTeacherTodayScan(t);
      const hr = getTeacherHomeroomRollCall(t);
      const isAppActive = Boolean(t.lastActive || t.lastLogin || t.fcmToken);

      if (statusFilter === 'all') return true;
      if (statusFilter === 'present') return scan && scan.present;
      if (statusFilter === 'onTime') return scan && scan.present && !scan.isLate;
      if (statusFilter === 'late') return scan && scan.present && scan.isLate;
      if (statusFilter === 'absent') return !scan || !scan.present;
      if (statusFilter === 'active_app') return isAppActive;
      if (statusFilter === 'homeroom') return Boolean(hr);
      if (statusFilter === 'rollcall_pending') return hr && !hr.hasSubmitted;

      return true;
    });
  }, [teachers, searchQuery, statusFilter, todayGateScans, todayClassAttendance, todayStr]);

  // ─── Pagination Calculations ───
  const totalPages = useMemo(() => {
    if (itemsPerPage === -1) return 1;
    return Math.max(1, Math.ceil(filteredTeachers.length / itemsPerPage));
  }, [filteredTeachers.length, itemsPerPage]);

  const paginatedTeachers = useMemo(() => {
    if (itemsPerPage === -1) return filteredTeachers;
    const startIdx = (currentPage - 1) * itemsPerPage;
    return filteredTeachers.slice(startIdx, startIdx + itemsPerPage);
  }, [filteredTeachers, currentPage, itemsPerPage]);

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
            <h2 style={{ margin: 0, fontSize: '22px', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.5px' }}>
              የመምህራን እና የሰራተኞች ኮማንድ ሴንተር
            </h2>
            <span style={{
              backgroundColor: '#f0fdf4',
              color: '#166534',
              border: '1px solid #bbf7d0',
              padding: '2px 10px',
              borderRadius: '20px',
              fontSize: '11px',
              fontWeight: '800',
              letterSpacing: '0.5px'
            }}>
              FACULTY LIVE HUB
            </span>
          </div>
          <p style={{ margin: 0, color: '#64748b', fontSize: '13px' }}>
            የመምህራን የቀጥታ የበር መግቢያ፣ የሞባይል አፕ ተሳትፎ፣ የተማሪዎች አቴንዳንስ ክትትልና ዲጂታል መታወቂያ
          </p>
        </div>

        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <button
            onClick={handleExportStaffToExcel}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              backgroundColor: '#ffffff',
              color: '#047857',
              border: '1px solid #10b981',
              padding: '10px 18px',
              borderRadius: '10px',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <FileSpreadsheet size={16} />
            <span>Excel አውርድ</span>
          </button>

          <button
            onClick={() => setShowAddForm(!showAddForm)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              border: 'none',
              padding: '10px 20px',
              borderRadius: '10px',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)',
              transition: 'all 0.15s ease'
            }}
          >
            <UserPlus size={16} />
            <span>{showAddForm ? 'ቅጹን ዝጋ' : '+ አዲስ መምህር መዝግብ'}</span>
          </button>
        </div>
      </div>

      {/* ─── Executive Metrics HUD ─── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
        gap: '16px',
        marginBottom: '24px'
      }}>
        {/* Total Faculty */}
        <div style={styles.hudCard}>
          <div style={styles.hudCardHeader}>
            <span style={styles.hudLabel}>ጠቅላላ መምህራን</span>
            <div style={{ ...styles.hudIconBox, backgroundColor: '#eff6ff', color: '#0284c7' }}>
              <Users size={18} />
            </div>
          </div>
          <div style={styles.hudValue}>{executiveMetrics.totalStaff}</div>
          <div style={styles.hudSubtitle}>የተመዘገቡ የትምህርት ክፍሉ ሰራተኞች</div>
        </div>

        {/* Present & On-Time Today */}
        <div style={styles.hudCard}>
          <div style={styles.hudCardHeader}>
            <span style={styles.hudLabel}>ዛሬ በሰዓቱ የገቡ</span>
            <div style={{ ...styles.hudIconBox, backgroundColor: '#ecfdf5', color: '#10b981' }}>
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div style={{ ...styles.hudValue, color: '#10b981' }}>{executiveMetrics.onTimeCount}</div>
          <div style={styles.hudSubtitle}>
            {executiveMetrics.presentCount} ገብተዋል ({executiveMetrics.punctualityRate}% ሰዓት አክብሮት)
          </div>
        </div>

        {/* Late / Absent Today */}
        <div style={styles.hudCard}>
          <div style={styles.hudCardHeader}>
            <span style={styles.hudLabel}>ያረፈዱ / የቀሩ</span>
            <div style={{ ...styles.hudIconBox, backgroundColor: '#fff1f2', color: '#ef4444' }}>
              <AlertCircle size={18} />
            </div>
          </div>
          <div style={{ ...styles.hudValue, color: executiveMetrics.lateCount > 0 || executiveMetrics.absentCount > 0 ? '#ef4444' : '#10b981' }}>
            {executiveMetrics.lateCount} አርፍደዋል • {executiveMetrics.absentCount} ቀርተዋል
          </div>
          <div style={styles.hudSubtitle}>ዛሬ በር ላይ ያልተገኙ ወይም ያረፈዱ</div>
        </div>

        {/* Active on Mobile App */}
        <div style={styles.hudCard}>
          <div style={styles.hudCardHeader}>
            <span style={styles.hudLabel}>በሞባይል አፕ ንቁ</span>
            <div style={{ ...styles.hudIconBox, backgroundColor: '#f0fdfa', color: '#0d9488' }}>
              <Smartphone size={18} />
            </div>
          </div>
          <div style={{ ...styles.hudValue, color: '#0d9488' }}>
            {executiveMetrics.activeAppCount} <span style={{ fontSize: '13px', fontWeight: '500', color: '#64748b' }}>/ {executiveMetrics.totalStaff}</span>
          </div>
          <div style={styles.hudSubtitle}>አፑን በቅርብ የተጠቀሙ ወይም የገቡ</div>
        </div>

        {/* Homeroom Roll-Call Completed */}
        <div style={styles.hudCard}>
          <div style={styles.hudCardHeader}>
            <span style={styles.hudLabel}>የክፍል አቴንዳንስ ክትትል</span>
            <div style={{ ...styles.hudIconBox, backgroundColor: '#faf5ff', color: '#9333ea' }}>
              <BookOpen size={18} />
            </div>
          </div>
          <div style={{ ...styles.hudValue, color: '#9333ea' }}>
            {executiveMetrics.homeroomRollCallDone} <span style={{ fontSize: '13px', fontWeight: '500', color: '#64748b' }}>/ {executiveMetrics.homeroomTotal} ክፍሎች</span>
          </div>
          <div style={styles.hudSubtitle}>
            {executiveMetrics.homeroomTotal - executiveMetrics.homeroomRollCallDone > 0 
              ? `⚠️ ${executiveMetrics.homeroomTotal - executiveMetrics.homeroomRollCallDone} ክፍል አቴንዳንስ አልተወሰደም` 
              : '✅ ሁሉም ክፍሎች ተወስደዋል'}
          </div>
        </div>
      </div>

      {/* ─── Add Staff Collapsible Drawer ─── */}
      {showAddForm && (
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          padding: '24px',
          border: '1px solid #bfdbfe',
          boxShadow: '0 10px 25px -5px rgba(2, 132, 199, 0.1)',
          marginBottom: '24px',
          animation: 'fadeIn 0.2s ease-out'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', borderBottom: '1px solid #f1f5f9', paddingBottom: '12px' }}>
            <h3 style={{ margin: 0, fontSize: '16.5px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Sparkles size={18} color="#0284c7" />
              አዲስ መምህር መመዝገቢያ ቅጽ (Register Teaching Staff)
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold' }}
            >
              ዝጋ ✕
            </button>
          </div>

          <form onSubmit={handleRegisterStaff} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '18px' }}>
            <div>
              <label style={styles.inputLabel}>የመምህሩ ሙሉ ስም (English) *</label>
              <input 
                type="text" 
                placeholder="Abebe Kebede" 
                required 
                value={newStaff.name}
                onChange={(e) => setNewStaff(prev => ({ ...prev, name: e.target.value }))}
                style={styles.input} 
              />
            </div>

            <div>
              <label style={styles.inputLabel}>ሙሉ ስም (በአማርኛ)</label>
              <input 
                type="text" 
                placeholder="አበበ ከበደ" 
                value={newStaff.nameAmharic}
                onChange={(e) => setNewStaff(prev => ({ ...prev, nameAmharic: e.target.value }))}
                style={styles.input} 
              />
            </div>

            <div>
              <label style={styles.inputLabel}>ስልክ ቁጥር (Mobile Login) *</label>
              <input 
                type="text" 
                placeholder="09... ወይም +251..." 
                required 
                value={newStaff.phone}
                onChange={(e) => setNewStaff(prev => ({ ...prev, phone: e.target.value }))}
                style={styles.input} 
              />
            </div>

            <div>
              <label style={styles.inputLabel}>የትምህርት ዘርፍ (Department)</label>
              <select 
                value={newStaff.department}
                onChange={(e) => setNewStaff(prev => ({ ...prev, department: e.target.value }))}
                style={styles.input}
              >
                <option value="ቋንቋዎች">ቋንቋዎች (Languages)</option>
                <option value="የተፈጥሮ ሳይንስ">የተፈጥሮ ሳይንስ (Natural Science)</option>
                <option value="ማህበራዊ ሳይንስ">ማህበራዊ ሳይንስ (Social Science)</option>
                <option value="ተግባራዊና ሙያዊ">ተግባራዊና ሙያዊ (Technical & Arts)</option>
                <option value="የአንደኛ ደረጃ">የአንደኛ ደረጃ (Primary General)</option>
              </select>
            </div>

            <div>
              <label style={styles.inputLabel}>የማስተማር ስፔሻሊቲ (Subject Specialty)</label>
              <input 
                type="text" 
                placeholder="ምሳሌ፡ ሂሳብ (Mathematics)" 
                value={newStaff.subjectSpecialty}
                onChange={(e) => setNewStaff(prev => ({ ...prev, subjectSpecialty: e.target.value }))}
                style={styles.input} 
              />
            </div>

            <div>
              <label style={styles.inputLabel}>የክፍል ኃላፊነት (Homeroom Assignment)</label>
              <select 
                value={newStaff.homeroomClassId}
                onChange={(e) => setNewStaff(prev => ({ ...prev, homeroomClassId: e.target.value }))}
                style={styles.input}
              >
                <option value="">ክፍል አልተመደበም (None)</option>
                {classes.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.classNameAmharic || c.className || c.section || c.id}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={styles.inputLabel}>የአደጋ ጊዜ ተጠሪ ስልክ (Emergency Contact)</label>
              <input 
                type="text" 
                placeholder="09... (የትዳር አጋር / ቤተሰብ)" 
                value={newStaff.emergencyContact}
                onChange={(e) => setNewStaff(prev => ({ ...prev, emergencyContact: e.target.value }))}
                style={styles.input} 
              />
            </div>

            <div>
              <label style={styles.inputLabel}>የትምህርት ደረጃ (Qualification)</label>
              <select 
                value={newStaff.qualification}
                onChange={(e) => setNewStaff(prev => ({ ...prev, qualification: e.target.value }))}
                style={styles.input}
              >
                <option value="BEd / የመጀመሪያ ዲግሪ">BEd / የመጀመሪያ ዲግሪ (Bachelor's)</option>
                <option value="MSc/MA / የማስተርስ ዲግሪ">MSc/MA / የማስተርስ ዲግሪ (Master's)</option>
                <option value="ዲፕሎማ">ዲፕሎማ (Diploma)</option>
                <option value="ዶክትሬት / PhD">ዶክትሬት / PhD</option>
              </select>
            </div>

            {/* Photo Upload */}
            <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ width: '60px', height: '60px', borderRadius: '12px', overflow: 'hidden', border: '2px solid #cbd5e1', backgroundColor: '#f1f5f9' }}>
                <img 
                  src={photoPreview || 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png'} 
                  alt="Preview" 
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                />
              </div>
              <div>
                <label style={styles.inputLabel}>የመምህሩ ፎቶ (ለመታወቂያ ካርድ)</label>
                <input type="file" accept="image/*" onChange={handlePhotoSelect} style={{ fontSize: '12px' }} />
              </div>
            </div>

            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
              <button
                type="submit"
                disabled={isSubmitting}
                style={{
                  padding: '12px 28px',
                  backgroundColor: '#10b981',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  fontSize: '13.5px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <Plus size={16} />
                <span>{isSubmitting ? 'በመመዝገብ ላይ...' : 'መምህሩን መዝግብ እና ፒን ፍጠር'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ─── Search, Multi-Filter & Page-Size Control Bar ─── */}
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
              placeholder="በመምህሩ ስም፣ ስልክ፣ ዲፓርትመንት ወይም ስፔሻሊቲ ይፈልጉ..." 
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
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
            {searchQuery && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
              >
                ✕
              </button>
            )}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            style={{ padding: '9px 12px', borderRadius: '9px', border: '1px solid #cbd5e1', fontSize: '13px', outline: 'none', backgroundColor: '#ffffff', cursor: 'pointer' }}
          >
            <option value="all">ሁሉም መምህራን (All Staff)</option>
            <option value="present">🚪 ዛሬ የገቡ (Present Today)</option>
            <option value="onTime">🟢 በሰዓቱ የገቡ (On-Time)</option>
            <option value="late">🟠 ያረፈዱ (Late Today)</option>
            <option value="absent">🔴 እስካሁን ያልገቡ (Absent Today)</option>
            <option value="active_app">📱 በሞባይል አፕ ንቁ (Active in App)</option>
            <option value="homeroom">🏫 የክፍል ኃላፊዎች (Homeroom Teachers)</option>
            <option value="rollcall_pending">⚠️ አቴንዳንስ ያልወሰዱ (Roll-call Pending)</option>
          </select>

          <select
            value={itemsPerPage}
            onChange={(e) => {
              setItemsPerPage(Number(e.target.value));
              setCurrentPage(1);
            }}
            style={{ padding: '9px 12px', borderRadius: '9px', border: '1px solid #cbd5e1', fontSize: '13px', outline: 'none', backgroundColor: '#ffffff', cursor: 'pointer' }}
          >
            <option value={12}>12 በገጽ (12 per page)</option>
            <option value={24}>24 በገጽ (24 per page)</option>
            <option value={48}>48 በገጽ (48 per page)</option>
            <option value={-1}>ሁሉንም አሳይ (Show All)</option>
          </select>
        </div>

        <div style={{ fontSize: '13px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span>የተገኙ፡ <strong style={{ color: '#0f172a' }}>{filteredTeachers.length}</strong> መምህራን</span>
          {totalPages > 1 && (
            <span style={{ backgroundColor: '#f1f5f9', padding: '3px 8px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', color: '#475569' }}>
              ገጽ {currentPage}/{totalPages}
            </span>
          )}
        </div>
      </div>

      {/* ─── Faculty & Staff Profile Cards Grid ─── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
        gap: '20px',
        marginBottom: '28px'
      }}>
        {filteredTeachers.length === 0 ? (
          <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '50px', backgroundColor: '#ffffff', borderRadius: '16px', border: '1px dashed #cbd5e1', color: '#94a3b8' }}>
            ምንም የተመዘገበ መምህር አልተገኘም። ከላይ «+ አዲስ መምህር መዝግብ» የሚለውን ይጫኑ።
          </div>
        ) : (
          paginatedTeachers.map((teacher) => {
            const teacherId = teacher.id || teacher.userId;
            const scan = getTeacherTodayScan(teacher);
            const hr = getTeacherHomeroomRollCall(teacher);
            const appAct = getTeacherAppActivity(teacher);
            const isExpanded = expandedTeacherId === teacherId;

            // Compute feedback rating
            const tFeeds = (teacherFeedbacks || []).filter(f => f.targetId === teacherId || f.teacherId === teacherId);
            const totalFeeds = tFeeds.length;
            const tExcellent = totalFeeds > 0 ? Math.round((tFeeds.filter(f => f.rating === 'Excellent').length / totalFeeds) * 100) : 0;
            const tAverage = totalFeeds > 0 ? Math.round((tFeeds.filter(f => f.rating === 'Average').length / totalFeeds) * 100) : 0;
            const tNeedsImp = totalFeeds > 0 ? Math.round((tFeeds.filter(f => f.rating === 'Needs Improvement').length / totalFeeds) * 100) : 0;

            const punctualityScore = teacher.performanceMetrics?.punctualityScore || 100;
            const scoreColor = punctualityScore >= 90 ? '#10b981' : punctualityScore >= 75 ? '#f59e0b' : '#ef4444';

            return (
              <div
                key={teacherId}
                style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '16px',
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 4px 16px -4px rgba(15, 23, 42, 0.05)',
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '14px',
                  transition: 'all 0.2s ease'
                }}
              >
                {/* Card Top: Avatar, Name, Gate Status, App Activity */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                    <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                      <div style={{
                        width: '52px',
                        height: '52px',
                        borderRadius: '14px',
                        backgroundImage: `url(${teacher.avatarUrl || 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png'})`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        border: '2px solid #0284c7',
                        flexShrink: 0
                      }} />
                      <div>
                        <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: '800', color: '#0f172a' }}>
                          {teacher.name}
                        </h3>
                        {teacher.nameAmharic && teacher.nameAmharic !== teacher.name && (
                          <span style={{ fontSize: '12px', color: '#475569', fontWeight: '600' }}>
                            {teacher.nameAmharic}
                          </span>
                        )}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '3px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '11px', color: '#64748b' }}>
                            📞 {teacher.phone}
                          </span>
                          <span style={{ fontSize: '10px', backgroundColor: '#f1f5f9', padding: '1px 6px', borderRadius: '4px', color: '#475569', fontFamily: 'monospace' }}>
                            ID: {teacherId.substring(0, 8)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Today's Gate Status Badge */}
                    <div>
                      {scan ? (
                        scan.isLate ? (
                          <div style={{ ...styles.statusBadge, backgroundColor: '#fffbeb', color: '#92400e', borderColor: '#fde68a' }}>
                            <span>🟠</span>
                            <div>
                              <span style={{ fontWeight: '800', display: 'block', fontSize: '11px' }}>አርፍደዋል</span>
                              <span style={{ fontSize: '10px', opacity: 0.9 }}>{scan.time}</span>
                            </div>
                          </div>
                        ) : (
                          <div style={{ ...styles.statusBadge, backgroundColor: '#ecfdf5', color: '#065f46', borderColor: '#a7f3d0' }}>
                            <span>🟢</span>
                            <div>
                              <span style={{ fontWeight: '800', display: 'block', fontSize: '11px' }}>በሰዓቱ ገብተዋል</span>
                              <span style={{ fontSize: '10px', opacity: 0.9 }}>{scan.time}</span>
                            </div>
                          </div>
                        )
                      ) : (
                        <div style={{ ...styles.statusBadge, backgroundColor: '#fef2f2', color: '#991b1b', borderColor: '#fecaca' }}>
                          <span>🔴</span>
                          <div>
                            <span style={{ fontWeight: '800', display: 'block', fontSize: '11px' }}>እስካሁን አልገቡም</span>
                            <span style={{ fontSize: '9.5px', opacity: 0.8 }}>በር ላይ አልተመዘገቡም</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Badges: Department, Homeroom, Mobile App Activity */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '12px' }}>
                    {/* Specialty */}
                    <span style={{ fontSize: '11px', backgroundColor: '#eff6ff', color: '#0284c7', padding: '3px 8px', borderRadius: '6px', fontWeight: '700' }}>
                      📚 {teacher.subjectSpecialty || teacher.department || 'አጠቃላይ መምህር'}
                    </span>

                    {/* Homeroom Assignment */}
                    {hr ? (
                      <span style={{ fontSize: '11px', backgroundColor: '#faf5ff', color: '#7e22ce', padding: '3px 8px', borderRadius: '6px', fontWeight: '700' }}>
                        🏫 ክፍል ኃላፊ: {hr.className}
                      </span>
                    ) : (
                      <span style={{ fontSize: '11px', backgroundColor: '#f8fafc', color: '#64748b', padding: '3px 8px', borderRadius: '6px' }}>
                        ክፍል አልተመደበም
                      </span>
                    )}

                    {/* Mobile App Activity Status */}
                    {appAct.isAppActive ? (
                      <span style={{ fontSize: '11px', backgroundColor: '#ecfdf5', color: '#065f46', padding: '3px 8px', borderRadius: '6px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span className="live-pulse-dot" style={{ width: '6px', height: '6px' }} />
                        <span>ሞባይል አፕ: {appAct.lastActiveText}</span>
                      </span>
                    ) : (
                      <span style={{ fontSize: '11px', backgroundColor: '#f1f5f9', color: '#94a3b8', padding: '3px 8px', borderRadius: '6px' }}>
                        ⚪ አፕ አልገቡም
                      </span>
                    )}

                    {/* Daily Homeroom Roll-Call Compliance Badge */}
                    {hr && (
                      hr.hasSubmitted ? (
                        <span style={{ fontSize: '11px', backgroundColor: '#ecfdf5', color: '#047857', padding: '3px 8px', borderRadius: '6px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <CheckCircle2 size={12} />
                          <span>የዛሬ አቴንዳንስ ተወስዷል</span>
                        </span>
                      ) : (
                        <span style={{ fontSize: '11px', backgroundColor: '#fff1f2', color: '#b91c1c', padding: '3px 8px', borderRadius: '6px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span className="danger-pulse-dot" style={{ width: '6px', height: '6px' }} />
                          <span>የዛሬ አቴንዳንስ አልተወሰደም!</span>
                        </span>
                      )
                    )}
                  </div>

                  {/* Middle Section: Metrics Bar */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: '8px',
                    backgroundColor: '#f8fafc',
                    padding: '10px',
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    marginTop: '12px',
                    textAlign: 'center'
                  }}>
                    <div>
                      <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 'bold' }}>ሰዓት አክብሮት</div>
                      <div style={{ fontSize: '14px', fontWeight: '800', color: scoreColor }}>{punctualityScore}%</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 'bold' }}>የሰጡት ነጥብ</div>
                      <div style={{ fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
                        {teacher.performanceMetrics?.pointsGivenCount || 0}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 'bold' }}>የወላጅ ግምገማ</div>
                      <div style={{ fontSize: '14px', fontWeight: '800', color: '#0284c7' }}>
                        {totalFeeds > 0 ? `${tExcellent}% ⭐` : 'N/A'}
                      </div>
                    </div>
                  </div>

                  {/* Feedback Comments reader strip */}
                  {totalFeeds > 0 && (
                    <div style={{
                      marginTop: '8px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      backgroundColor: '#f0fdfa',
                      padding: '6px 10px',
                      borderRadius: '8px',
                      border: '1px dashed #5eead4'
                    }}>
                      <span style={{ fontSize: '11px', color: '#0f766e', fontWeight: 'bold' }}>
                        {totalFeeds} የወላጆች/ተማሪዎች አስተያየት
                      </span>
                      <button
                        onClick={() => setSelectedTeacherComments({ name: teacher.name, feeds: tFeeds })}
                        style={{
                          backgroundColor: '#ffffff',
                          color: '#0284c7',
                          border: '1px solid #7dd3fc',
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontSize: '11px',
                          fontWeight: 'bold',
                          cursor: 'pointer'
                        }}
                      >
                        ኮመንቶች ({totalFeeds})
                      </button>
                    </div>
                  )}
                </div>

                {/* Card Footer Actions */}
                <div>
                  {/* Manual Gate Check-in if absent */}
                  {!scan && (
                    <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
                      <button
                        onClick={() => handleManualCheckIn(teacher, false)}
                        style={{
                          flex: 1,
                          padding: '6px',
                          backgroundColor: '#ecfdf5',
                          color: '#047857',
                          border: '1px solid #a7f3d0',
                          borderRadius: '6px',
                          fontSize: '11.5px',
                          fontWeight: '700',
                          cursor: 'pointer'
                        }}
                        title="ካርዳቸውን እቤት ለረሱ መምህራን በሰዓቱ መግባታቸውን መዝግብ"
                      >
                        ✅ በሰዓቱ አስገባ
                      </button>
                      <button
                        onClick={() => handleManualCheckIn(teacher, true)}
                        style={{
                          flex: 1,
                          padding: '6px',
                          backgroundColor: '#fffbeb',
                          color: '#b45309',
                          border: '1px solid #fde68a',
                          borderRadius: '6px',
                          fontSize: '11.5px',
                          fontWeight: '700',
                          cursor: 'pointer'
                        }}
                        title="ካርዳቸውን እቤት ለረሱ መምህራን አርፍደው መግባታቸውን መዝግብ"
                      >
                        ⏰ አርፍደው አስገባ
                      </button>
                    </div>
                  )}

                  {/* Action Buttons Grid */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '6px',
                    borderTop: '1px solid #f1f5f9',
                    paddingTop: '10px'
                  }}>
                    {/* Direct Realtime Chat with Teacher */}
                    <button
                      onClick={() => setActiveChatTeacher(teacher)}
                      style={{
                        padding: '8px',
                        backgroundColor: '#eff6ff',
                        color: '#0284c7',
                        border: '1px solid #bfdbfe',
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '5px'
                      }}
                      title="ለመምህሩ በሞባይል አፑ የኮሚኒቲ ገጽ ውስጥ የቀጥታ ቻት ይላኩ"
                    >
                      <MessageSquare size={13} />
                      <span>💬 ቻት ላክ</span>
                    </button>

                    {/* Dual-Sided Printable Staff ID */}
                    <button
                      onClick={() => {
                        setSelectedTeacherForID(teacher);
                        setIdCardSide('both');
                      }}
                      style={{
                        padding: '8px',
                        backgroundColor: '#f8fafc',
                        color: '#0f172a',
                        border: '1px solid #cbd5e1',
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '5px'
                      }}
                      title="ባለ ሁለት ገጽ የመምህራን ዲጂታል መታወቂያ ካርድ አትም"
                    >
                      <Printer size={13} color="#0284c7" />
                      <span>🪪 Print ID</span>
                    </button>

                    {/* Edit Profile */}
                    <button
                      onClick={() => openEditModal(teacher)}
                      style={{
                        padding: '8px',
                        backgroundColor: '#f8fafc',
                        color: '#475569',
                        border: '1px solid #cbd5e1',
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '5px'
                      }}
                    >
                      <Edit size={13} />
                      <span>ማስተካከያ</span>
                    </button>
                  </div>

                  {/* Attendance Log Drawer Trigger */}
                  <div style={{ marginTop: '8px' }}>
                    <button
                      onClick={() => toggleExpand(teacherId)}
                      style={{
                        width: '100%',
                        padding: '6px',
                        backgroundColor: isExpanded ? '#0f172a' : '#f1f5f9',
                        color: isExpanded ? '#ffffff' : '#475569',
                        border: 'none',
                        borderRadius: '6px',
                        fontSize: '11.5px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px'
                      }}
                    >
                      <Calendar size={13} />
                      <span>{isExpanded ? '🔼 የክትትል ታሪክ ደብቅ' : '📅 የ 30 ቀን የበር ክትትል ታሪክ'}</span>
                    </button>
                  </div>

                  {/* Expanded Attendance Drawer */}
                  {isExpanded && (
                    <div style={{
                      marginTop: '10px',
                      padding: '12px',
                      backgroundColor: '#f8fafc',
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0',
                      animation: 'fadeIn 0.2s ease-out'
                    }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px', textAlign: 'center', marginBottom: '10px' }}>
                        <div style={{ backgroundColor: '#ffffff', padding: '6px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                          <div style={{ fontSize: '10px', color: '#64748b' }}>የተገኙበት</div>
                          <strong style={{ fontSize: '12.5px', color: '#0f172a' }}>{teacherHistoryStats.total} ቀናት</strong>
                        </div>
                        <div style={{ backgroundColor: '#ffffff', padding: '6px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                          <div style={{ fontSize: '10px', color: '#047857' }}>በሰዓቱ</div>
                          <strong style={{ fontSize: '12.5px', color: '#047857' }}>{teacherHistoryStats.onTime}</strong>
                        </div>
                        <div style={{ backgroundColor: '#ffffff', padding: '6px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                          <div style={{ fontSize: '10px', color: '#b45309' }}>ያረፈዱ</div>
                          <strong style={{ fontSize: '12.5px', color: '#b45309' }}>{teacherHistoryStats.late}</strong>
                        </div>
                        <div style={{ backgroundColor: '#ffffff', padding: '6px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                          <div style={{ fontSize: '10px', color: '#6d28d9' }}>አክብሮት</div>
                          <strong style={{ fontSize: '12.5px', color: '#6d28d9' }}>{teacherHistoryStats.rate}%</strong>
                        </div>
                      </div>

                      {isLoadingHistory ? (
                        <div style={{ textAlign: 'center', padding: '15px', color: '#0284c7', fontSize: '12px', fontWeight: 'bold' }}>
                          ⏳ የክትትል ታሪክ በማምጣት ላይ...
                        </div>
                      ) : attendanceHistory.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '12px', color: '#94a3b8', fontSize: '12px' }}>
                          📭 እስካሁን ምንም የበር ክትትል አልተመዘገበም።
                        </div>
                      ) : (
                        <div style={{ maxHeight: '160px', overflowY: 'auto', fontSize: '11.5px' }}>
                          {attendanceHistory.slice(0, 10).map((rec, idx) => (
                            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid #f1f5f9' }}>
                              <span style={{ color: '#334155', fontWeight: '600' }}>{rec.date}</span>
                              <span style={{ color: '#64748b' }}>{rec.checkInTime || rec.time || 'N/A'}</span>
                              <span style={{ 
                                color: rec.status === 'Late' || rec.isLate ? '#ef4444' : '#10b981',
                                fontWeight: '700'
                              }}>
                                {rec.status === 'Late' || rec.isLate ? '🟠 አርፍደዋል' : '🟢 በሰዓቱ'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

              </div>
            );
          })
        )}
      </div>

      {/* ─── Bottom Pagination Controls ─── */}
      {filteredTeachers.length > 0 && (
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
              <span>ሁሉንም <strong>{filteredTeachers.length}</strong> መምህራን እያሳየ ነው</span>
            ) : (
              <span>
                ከ <strong>{filteredTeachers.length}</strong> መምህራን ውስጥ{' '}
                <strong style={{ color: '#0f172a' }}>
                  {(currentPage - 1) * itemsPerPage + 1} - {Math.min(currentPage * itemsPerPage, filteredTeachers.length)}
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

      {/* ─── DUAL-SIDED PRINTABLE TEACHER ID CARD MODAL (CR80 PVC Standard) ─── */}
      {selectedTeacherForID && (
        <div style={styles.modalBackdrop} onClick={() => setSelectedTeacherForID(null)}>
          <div 
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              padding: '24px',
              width: '95%',
              maxWidth: '780px',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
              maxHeight: '90vh',
              overflowY: 'auto'
            }} 
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header & Side Toggles */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                  የመምህራን መታወቂያ ካርድ (Staff Identity Card)
                </h3>
                <span style={{ fontSize: '12px', color: '#64748b' }}>
                  አለም አቀፍ የ CR80 PVC ስታንዳርድ • ለቀለም ፕሪንት እና ላሚኔሽን የተዘጋጀ
                </span>
              </div>

              {/* Side Toggles */}
              <div style={{ display: 'flex', backgroundColor: '#f1f5f9', padding: '3px', borderRadius: '10px', gap: '2px' }} className="no-print">
                <button
                  onClick={() => setIdCardSide('both')}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: idCardSide === 'both' ? '#0284c7' : 'transparent',
                    color: idCardSide === 'both' ? '#ffffff' : '#64748b',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  ሁለቱንም እይ (Both)
                </button>
                <button
                  onClick={() => setIdCardSide('front')}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: idCardSide === 'front' ? '#0284c7' : 'transparent',
                    color: idCardSide === 'front' ? '#ffffff' : '#64748b',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  የፊት ገጽ (Front)
                </button>
                <button
                  onClick={() => setIdCardSide('back')}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: idCardSide === 'back' ? '#0284c7' : 'transparent',
                    color: idCardSide === 'back' ? '#ffffff' : '#64748b',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  የጀርባ ገጽ (Back)
                </button>
              </div>
            </div>

            {/* Printable Area */}
            <div 
              id="printable-teacher-id-card"
              style={{
                display: 'flex',
                gap: '24px',
                justifyContent: 'center',
                alignItems: 'center',
                flexWrap: 'wrap',
                padding: '16px 0'
              }}
            >
              {/* ─── FRONT SIDE ─── */}
              {(idCardSide === 'both' || idCardSide === 'front') && (
                <div style={{
                  width: '340px',
                  height: '215px',
                  borderRadius: '14px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #cbd5e1',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.1)',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  boxSizing: 'border-box',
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
                        <div style={{ fontSize: '11px', fontWeight: '800', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                          {schoolData?.name || schoolName || 'SMART CAMPUS'}
                        </div>
                        <div style={{ fontSize: '8.5px', color: '#93c5fd' }}>STAFF IDENTITY CARD • 2018 ዓ.ም</div>
                      </div>
                    </div>
                    <span style={{ fontSize: '9px', backgroundColor: 'rgba(255,255,255,0.15)', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>
                      FACULTY
                    </span>
                  </div>

                  {/* Front Body */}
                  <div style={{ padding: '10px 14px', display: 'flex', gap: '12px', flex: 1, alignItems: 'center' }}>
                    {/* Photo */}
                    <div style={{
                      width: '82px',
                      height: '92px',
                      borderRadius: '10px',
                      backgroundImage: `url(${selectedTeacherForID.avatarUrl || 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png'})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      border: '2px solid #0284c7',
                      flexShrink: 0,
                      boxShadow: '0 2px 6px rgba(0,0,0,0.1)'
                    }} />

                    {/* Details */}
                    <div style={{ flex: 1, fontSize: '11px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <div style={{ fontSize: '13.5px', fontWeight: '800', color: '#0f172a', lineHeight: '1.2' }}>
                        {selectedTeacherForID.name}
                      </div>
                      {selectedTeacherForID.nameAmharic && (
                        <div style={{ fontSize: '11px', color: '#475569', fontWeight: '700' }}>
                          {selectedTeacherForID.nameAmharic}
                        </div>
                      )}

                      <div style={{ marginTop: '3px', display: 'flex', flexDirection: 'column', gap: '2px', color: '#334155' }}>
                        <div><strong>ID:</strong> <span style={{ fontFamily: 'monospace' }}>{(selectedTeacherForID.userId || selectedTeacherForID.id).substring(0, 10).toUpperCase()}</span></div>
                        <div><strong>ድርሻ:</strong> <span style={{ color: '#0284c7', fontWeight: '800' }}>{selectedTeacherForID.subjectSpecialty || 'መምህር / Teaching Staff'}</span></div>
                        <div><strong>ስልክ:</strong> {selectedTeacherForID.phone}</div>
                        <div><strong>ክፍል ኃላፊ:</strong> {classes.find(c => c.homeroomTeacherId === (selectedTeacherForID.id || selectedTeacherForID.userId))?.className || 'የለም'}</div>
                      </div>
                    </div>

                    {/* QR Code for Gate Scanner */}
                    <div style={{ textAlign: 'center', flexShrink: 0 }}>
                      <div style={{ backgroundColor: '#ffffff', padding: '3px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                        <QRCodeSVG 
                          value={JSON.stringify({ 
                            type: 'staff',
                            uid: selectedTeacherForID.id || selectedTeacherForID.userId, 
                            schoolId: schoolId, 
                            name: selectedTeacherForID.name 
                          })} 
                          size={64} 
                          level="M" 
                        />
                      </div>
                      <span style={{ fontSize: '8px', color: '#94a3b8', display: 'block', marginTop: '2px' }}>Gate Scan</span>
                    </div>
                  </div>

                  {/* Front Footer Gradient */}
                  <div style={{ height: '6px', background: 'linear-gradient(90deg, #0284c7 0%, #10b981 100%)' }} />
                </div>
              )}

              {/* ─── BACK SIDE ─── */}
              {(idCardSide === 'both' || idCardSide === 'back') && (
                <div style={{
                  width: '340px',
                  height: '215px',
                  borderRadius: '14px',
                  background: 'linear-gradient(135deg, #f8fafc 0%, #ffffff 100%)',
                  border: '1px solid #cbd5e1',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.1)',
                  overflow: 'hidden',
                  padding: '12px 14px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  boxSizing: 'border-box'
                }}>
                  <div>
                    <div style={{ fontSize: '9.5px', fontWeight: '800', color: '#0369a1', textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: '1px solid #e2e8f0', paddingBottom: '4px', marginBottom: '6px' }}>
                      የመምህራን እና የሰራተኞች ደንብ (Terms & Security)
                    </div>

                    <div style={{ fontSize: '10px', color: '#334155', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      <div><strong>የአደጋ ጊዜ ተጠሪ ስልክ፡</strong> {selectedTeacherForID.emergencyContact || 'የት/ቤት ዋና ቢሮ'}</div>
                      <div><strong>የፍቃድ ደረጃ፡</strong> ደረጃ 1 (ሙሉ ግቢ ፍቃድ / Full Campus Clearance)</div>
                      <div><strong>የትምህርት ዘርፍ፡</strong> {selectedTeacherForID.department || 'ቋንቋዎችና ሳይንስ'}</div>
                      <div><strong>አድራሻ፡</strong> {schoolData?.address || 'አዲስ አበባ፣ ኢትዮጵያ'}</div>
                    </div>

                    <p style={{ margin: '6px 0 0 0', fontSize: '8.5px', color: '#64748b', lineHeight: '1.4' }}>
                      ይህ መታወቂያ የትምህርት ቤቱ ህጋዊ ሰራተኛ መለያ ነው። ያገኘ ሰው በስልክ ቁጥር {schoolData?.phone || '+251911000000'} ደውሎ እንዲመልስ በትህትና እንጠይቃለን።
                    </p>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderTop: '1px dashed #cbd5e1', paddingTop: '6px' }}>
                    <div>
                      <div style={{ fontSize: '7.5px', color: '#94a3b8' }}>የሚያበቃበት ቀን</div>
                      <div style={{ fontSize: '9px', fontWeight: '800', color: '#0f172a' }}>ሰኔ 30፣ 2018 ዓ.ም</div>
                    </div>

                    <div style={{ textAlign: 'center' }}>
                      <div style={{ width: '85px', borderBottom: '1px solid #0f172a', marginBottom: '2px', fontSize: '9.5px', fontStyle: 'italic', color: '#0f172a' }}>Director Sig.</div>
                      <div style={{ fontSize: '7.5px', color: '#64748b' }}>የዳይሬክተር ፊርማ እና ማህተም</div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Print & Action Buttons */}
            <div style={{ display: 'flex', gap: '12px', marginTop: '20px' }} className="no-print">
              <button
                onClick={() => setSelectedTeacherForID(null)}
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
                onClick={handleDownloadID}
                style={{
                  flex: 1,
                  padding: '12px',
                  backgroundColor: '#ffffff',
                  color: '#0284c7',
                  border: '1px solid #0284c7',
                  borderRadius: '10px',
                  fontWeight: '700',
                  fontSize: '13px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                <Download size={16} />
                <span>PNG አውርድ</span>
              </button>

              <button
                onClick={() => window.print()}
                style={{
                  flex: 1.2,
                  padding: '12px',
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
                  gap: '8px',
                  boxShadow: '0 4px 14px rgba(2, 132, 199, 0.35)'
                }}
              >
                <Printer size={16} />
                <span>መታወቂያውን አትም (Print ID)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── INTEGRATED COMMUNITY REALTIME CHAT MODAL ─── */}
      {activeChatTeacher && (
        <div style={styles.modalBackdrop}>
          <div style={{ ...styles.modalContainer, maxWidth: '520px', height: '620px', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
            {/* Chat Header */}
            <div style={{
              background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
              color: '#ffffff',
              padding: '16px 20px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '50%', backgroundColor: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800', fontSize: '15px' }}>
                  👨‍🏫
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: '800' }}>
                    {activeChatTeacher.name}
                  </h3>
                  <span style={{ fontSize: '11px', color: '#bae6fd' }}>
                    የመምህራን የቀጥታ ሞባይል ቻት • {activeChatTeacher.phone}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setActiveChatTeacher(null)}
                style={{ background: 'none', border: 'none', color: '#ffffff', fontSize: '20px', cursor: 'pointer', opacity: 0.8 }}
              >
                ✕
              </button>
            </div>

            {/* Quick Templates */}
            <div style={{
              backgroundColor: '#f8fafc',
              borderBottom: '1px solid #e2e8f0',
              padding: '8px 16px',
              display: 'flex',
              gap: '6px',
              overflowX: 'auto'
            }}>
              {[
                "ሰላም መምህር፣ እባክዎ የዛሬውን የክፍል አቴንዳንስ በአፑ ይመዝግቡ።",
                "ሰላም፣ ዛሬ በቢሮ እንድናገኝዎት በትህትና እንጠይቃለን።",
                "ውድ መምህር፣ የወርሀዊ ፈተና ውጤት ማስገቢያ ቀን መቃረቡን እናሳስባለን።"
              ].map((template, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSendChatMessage(template)}
                  style={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #cbd5e1',
                    borderRadius: '16px',
                    padding: '4px 10px',
                    fontSize: '11px',
                    color: '#334155',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    fontWeight: '600'
                  }}
                >
                  ⚡ {template.substring(0, 24)}...
                </button>
              ))}
            </div>

            {/* Message Thread */}
            <div style={{
              flex: 1,
              padding: '16px 20px',
              overflowY: 'auto',
              backgroundColor: '#f1f5f9',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}>
              {chatMessages.length === 0 ? (
                <div style={{ textAlign: 'center', marginTop: '50px', color: '#94a3b8' }}>
                  <MessageSquare size={36} color="#cbd5e1" style={{ margin: '0 auto 10px' }} />
                  <p style={{ margin: 0, fontSize: '13px' }}>እስካሁን ምንም መልዕክት አልተላላኩም።</p>
                  <span style={{ fontSize: '11.5px' }}>ከዚህ የሚልኩት መልዕክት ወዲያውኑ በመምህሩ ሞባይል አፕ ውስጥ ይደርሳል!</span>
                </div>
              ) : (
                chatMessages.map((msg) => {
                  const isFromMe = msg.senderId === (directorId || 'director_admin');
                  let timeStr = '';
                  if (msg.timestamp) {
                    try {
                      timeStr = new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    } catch (e) {}
                  }

                  return (
                    <div
                      key={msg.id}
                      style={{
                        alignSelf: isFromMe ? 'flex-end' : 'flex-start',
                        maxWidth: '80%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: isFromMe ? 'flex-end' : 'flex-start'
                      }}
                    >
                      <div style={{
                        backgroundColor: isFromMe ? '#0284c7' : '#ffffff',
                        color: isFromMe ? '#ffffff' : '#0f172a',
                        padding: '10px 14px',
                        borderRadius: isFromMe ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                        fontSize: '13px',
                        lineHeight: '1.4'
                      }}>
                        {msg.text}
                      </div>
                      <span style={{ fontSize: '10px', color: '#94a3b8', marginTop: '3px', padding: '0 4px' }}>
                        {isFromMe ? 'እኔ (ዳይሬክተር)' : (msg.senderName || activeChatTeacher.name)} • {timeStr}
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={chatBottomRef} />
            </div>

            {/* Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChatMessage();
              }}
              style={{
                padding: '12px 16px',
                backgroundColor: '#ffffff',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                gap: '8px'
              }}
            >
              <input
                type="text"
                placeholder="መልዕክትዎን እዚህ ይጻፉ..."
                value={newChatMessage}
                onChange={(e) => setNewChatMessage(e.target.value)}
                style={{
                  flex: 1,
                  padding: '10px 14px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  fontSize: '13px',
                  outline: 'none'
                }}
              />
              <button
                type="submit"
                disabled={isSendingChat || !newChatMessage.trim()}
                style={{
                  padding: '10px 18px',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: isSendingChat || !newChatMessage.trim() ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  opacity: isSendingChat || !newChatMessage.trim() ? 0.6 : 1
                }}
              >
                <Send size={15} />
                <span>ላክ</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ─── TEACHER EDIT MODAL ─── */}
      {editingTeacher && (
        <div style={styles.modalBackdrop} onClick={() => setEditingTeacher(null)}>
          <div style={{ ...styles.modalContainer, maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: '12px', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                ✏️ የመምህር መረጃ ማስተካከያ
              </h3>
              <button onClick={() => setEditingTeacher(null)} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: '#64748b' }}>✕</button>
            </div>

            <form onSubmit={handleSaveTeacherEdit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={styles.inputLabel}>ሙሉ ስም (English)</label>
                <input 
                  type="text" 
                  value={editName} 
                  onChange={(e) => setEditName(e.target.value)} 
                  required 
                  style={styles.input} 
                />
              </div>

              <div>
                <label style={styles.inputLabel}>ሙሉ ስም (አማርኛ)</label>
                <input 
                  type="text" 
                  value={editNameAmharic} 
                  onChange={(e) => setEditNameAmharic(e.target.value)} 
                  style={styles.input} 
                />
              </div>

              <div>
                <label style={styles.inputLabel}>ስልክ ቁጥር (Mobile Login)</label>
                <input 
                  type="text" 
                  value={editPhone} 
                  onChange={(e) => setEditPhone(e.target.value)} 
                  required 
                  style={styles.input} 
                />
              </div>

              <div>
                <label style={styles.inputLabel}>የማስተማር ስፔሻሊቲ</label>
                <input 
                  type="text" 
                  value={editSubjectSpecialty} 
                  onChange={(e) => setEditSubjectSpecialty(e.target.value)} 
                  style={styles.input} 
                />
              </div>

              <div>
                <label style={styles.inputLabel}>የክፍል ኃላፊነት (Homeroom Class)</label>
                <select 
                  value={editHomeroom} 
                  onChange={(e) => setEditHomeroom(e.target.value)}
                  style={styles.input}
                >
                  <option value="">ክፍል አልተመደበም (None)</option>
                  {classes.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.classNameAmharic || c.className || c.section || c.id}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={styles.inputLabel}>የአደጋ ጊዜ ተጠሪ ስልክ</label>
                <input 
                  type="text" 
                  value={editEmergencyPhone} 
                  onChange={(e) => setEditEmergencyPhone(e.target.value)} 
                  style={styles.input} 
                />
              </div>



              {/* Active Status Toggle */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <input 
                  type="checkbox" 
                  id="isActiveStaffToggle" 
                  checked={editIsActive} 
                  onChange={(e) => setEditIsActive(e.target.checked)} 
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
                <label htmlFor="isActiveStaffToggle" style={{ fontSize: '13px', color: '#334155', fontWeight: '700', cursor: 'pointer' }}>
                  ይህ መምህር በስራ ላይ ነው (Active Staff)
                </label>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button 
                  type="submit" 
                  disabled={isUpdatingTeacher} 
                  style={{ 
                    flex: 1, 
                    padding: '12px', 
                    backgroundColor: '#10b981', 
                    color: '#ffffff', 
                    border: 'none', 
                    borderRadius: '10px', 
                    fontWeight: '800', 
                    fontSize: '13px', 
                    cursor: 'pointer' 
                  }}
                >
                  {isUpdatingTeacher ? 'በማስቀመጥ ላይ...' : '💾 መረጃውን አድስ (Save)'}
                </button>
                <button 
                  type="button" 
                  onClick={() => setEditingTeacher(null)} 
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
                  ሰርዝ (Cancel)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── FEEDBACK COMMENTS READER MODAL ─── */}
      {selectedTeacherComments && (
        <div style={styles.modalBackdrop} onClick={() => setSelectedTeacherComments(null)}>
          <div style={{ ...styles.modalContainer, maxWidth: '520px', maxHeight: '80vh' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: '12px', marginBottom: '15px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                የመምህር {selectedTeacherComments.name} አስተያየቶች
              </h3>
              <button onClick={() => setSelectedTeacherComments(null)} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: '#64748b' }}>✕</button>
            </div>
            
            {selectedTeacherComments.feeds.length === 0 ? (
              <p style={{ color: '#94a3b8', textAlign: 'center', padding: '30px' }}>ምንም የተሰጠ አስተያየት የለም።</p>
            ) : (
              selectedTeacherComments.feeds
                .filter(f => (f.comment && f.comment.trim() !== '') || (f.tags && f.tags.length > 0))
                .sort((a, b) => (b.createdAt?.toMillis ? b.createdAt.toMillis() : 0) - (a.createdAt?.toMillis ? a.createdAt.toMillis() : 0))
                .map((comment, idx) => (
                  <div key={idx} style={{ backgroundColor: '#f8fafc', padding: '12px', borderRadius: '10px', marginBottom: '10px', borderLeft: `4px solid ${comment.rating === 'Excellent' ? '#10b981' : comment.rating === 'Average' ? '#f59e0b' : '#ef4444'}` }}>
                    {comment.comment && (
                      <p style={{ margin: '0 0 6px 0', fontSize: '13px', color: '#334155', fontStyle: 'italic' }}>"{comment.comment}"</p>
                    )}
                    
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                      {comment.tags?.map(tag => (
                        <span key={tag} style={{ fontSize: '10.5px', backgroundColor: '#e2e8f0', padding: '2px 6px', borderRadius: '8px', color: '#475569', fontWeight: 'bold' }}>{tag}</span>
                      ))}
                    </div>
                    
                    <div style={{ textAlign: 'right', marginTop: '4px', fontSize: '10px', color: '#94a3b8' }}>
                      {comment.createdAt?.toMillis ? new Date(comment.createdAt.toMillis()).toLocaleDateString() : 'አሁን'}
                    </div>
                  </div>
              ))
            )}
          </div>
        </div>
      )}

    </div>
  );
}

// ─── STYLES OBJECT ───
const styles = {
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
  statusBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '4px 10px',
    borderRadius: '8px',
    border: '1px solid transparent'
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
