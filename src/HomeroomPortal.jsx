import React, { useState, useRef, useEffect } from 'react';
import { doc, updateDoc, setDoc, query, where, getDocs, getDoc, collection, writeBatch } from 'firebase/firestore';
import { db } from './firebase'; 
import SecurityService from './SecurityService';
import AcademicEngine from './AcademicEngine';


export default function HomeroomPortal({ assignedClassId }) {
  const [selectedSemester, setSelectedSemester] = useState('Semester1');
  const [isGenerating, setIsGenerating] = useState(true); 
  const [rosterData, setRosterData] = useState(null);
  const [dynamicSubjects, setDynamicSubjects] = useState([]);
  const [approvalInfo, setApprovalInfo] = useState({ isLocked: false, approvedBy: '', approvedAt: '' });
  const [passingMark, setPassingMark] = useState(50); // መነሻው 50 ነው
  // 🚨 አዳዲስ የስም እና የፊርማ State 🚨
  const [showSignModal, setShowSignModal] = useState(false);
  const [teacherName, setTeacherName] = useState('');
  // 🚨 የፊርማውን ሰሌዳ (Canvas) ለመቆጣጠር 🚨

  
  const queryParams = new URLSearchParams(window.location.search);
const schoolId = queryParams.get('school');

  // 🚨 የሞባይሉን ሊንክ ማፅዳት (ትክክለኛውን የክፍል መታወቂያ ብቻ ለማውጣት)
  let baseClassId = assignedClassId || '';
  if (baseClassId.startsWith(schoolId + '_')) baseClassId = baseClassId.replace(schoolId + '_', '');
  if (baseClassId.endsWith('_Semester1')) baseClassId = baseClassId.replace('_Semester1', '');
  if (baseClassId.endsWith('_Semester2')) baseClassId = baseClassId.replace('_Semester2', '');

  // 🚨 የጥበቃ በር (Auth Guard): ያለ ሎግ-ኢን እና ያለ መምህርነት መብት ማንም ሊንኩን ይዞ እንዳይገባ ያግዳል 🚨
  useEffect(() => {
    const verifyAccess = async () => {
      try {
        const rawSession = localStorage.getItem('userSession') || localStorage.getItem('directorSession');
        if (!rawSession) {
          alert("ይህንን ገፅ ለማየት አልተፈቀደልዎትም! እባክዎ መጀመሪያ ሎግ-ኢን ያድርጉ።");
          window.location.href = '/';
          return;
        }

        const sessionData = JSON.parse(rawSession);
        // 1. Session ትክክለኛ መሆኑን በ HMAC ፊርማ እናረጋግጣለን
        if (!SecurityService.verifySession(sessionData)) {
          alert("የተበላሸ ወይም ያልተፈቀደ Session! እባክዎ እንደገና ይግቡ።");
          localStorage.removeItem('userSession');
          window.location.href = '/';
          return;
        }

        if (!sessionData.userId) {
          alert("ይህንን ገፅ ለማየት አልተፈቀደልዎትም! እባክዎ መጀመሪያ ሎግ-ኢን ያድርጉ።");
          window.location.href = '/';
          return;
        }

        // 2. እውነተኛ መምህር ወይም ዳይሬክተር መሆኑን ከዳታቤዝ ያረጋግጣል
        const userRef = doc(db, 'users', sessionData.userId);
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists() || (userSnap.data().role !== 'teacher' && userSnap.data().role !== 'director')) {
          alert("የደህንነት ማስጠንቀቂያ ❌፡ ይህንን ገፅ ለማየት የክፍል ሃላፊ መሆን አለብዎት!");
          window.location.href = '/'; 
        }
      } catch (error) {
        console.error("Auth Guard Error:", error);
      }
    };
    
    verifyAccess();
  }, []);
  
  useEffect(() => {
    if (baseClassId) {
      generateRoster();
    }
  }, [baseClassId, selectedSemester]);

  const generateRoster = async () => {
    setIsGenerating(true);
    try {
      if (selectedSemester === 'Yearly') {
        // 🌟 ሎጂክ 1፡ የዓመቱ አጠቃላይ ስሌት (1ኛ እና 2ኛ መንፈቀ ዓመት ሲደመር) 🌟
        const sem1Ref = doc(db, 'rosters', `${schoolId}_${baseClassId}_Semester1`);
        const sem2Ref = doc(db, 'rosters', `${schoolId}_${baseClassId}_Semester2`);
        
        const [snap1, snap2] = await Promise.all([getDoc(sem1Ref), getDoc(sem2Ref)]);
        
        if (!snap1.exists() && !snap2.exists()) {
          setRosterData(null);
          setApprovalInfo({ isLocked: false });
          alert("ለዚህ ክፍል ምንም የ1ኛም ሆነ የ2ኛ መንፈቀ ዓመት ውጤት አልተገኘም!");
          setIsGenerating(false);
          return;
        }

        const data1 = snap1.exists() ? snap1.data() : {};
        const data2 = snap2.exists() ? snap2.data() : {};

        setApprovalInfo({
          isLocked: true, // አጠቃላይ ስሌት ስለሆነ ማንም አያፀድቀውም (Auto Locked ነው)
          approvedBy: 'ሲስተም (Auto-Calculated)',
          approvedAt: 'የ 1ኛ እና 2ኛ መንፈቀ ዓመት ጥምር ስሌት'
        });

        const sem1Students = {};
        const sem2Students = {};

        const parseRosterStudents = (data, targetObj) => {
          Object.keys(data).forEach(key => {
            if (key.startsWith('students.')) {
              const parts = key.split('.'); 
              const studentId = parts[1];
              if (!targetObj[studentId]) targetObj[studentId] = { id: studentId, name: '', grades: {} };
              if (parts[2] === 'name') targetObj[studentId].name = data[key];
              else if (parts[2] === 'grades' && parts[3]) {
                targetObj[studentId].grades[parts[3]] = data[key];
              }
            }
          });
        };

        parseRosterStudents(data1, sem1Students);
        parseRosterStudents(data2, sem2Students);

        const { ranked, subjectsList } = AcademicEngine.computeYearlyRoster(
          sem1Students,
          sem2Students,
          passingMark
        );

        setDynamicSubjects(subjectsList);
        setRosterData(ranked);

      } else {
        // 🌟 ሎጂክ 2፡ መደበኛው (የ 1ኛው ወይም የ 2ኛው) መንፈቀ ዓመት ስሌት 🌟
        const fullRosterId = `${schoolId}_${baseClassId}_${selectedSemester}`;
        const rosterRef = doc(db, 'rosters', fullRosterId);
        const docSnap = await getDoc(rosterRef);

        if (!docSnap.exists()) {
          setRosterData(null);
          setApprovalInfo({ isLocked: false });
          alert(`ለዚህ ክፍል ${selectedSemester === 'Semester1' ? 'በ 1ኛው' : 'በ 2ኛው'} መንፈቀ ዓመት የተመዘገበ ውጤት የለም!`);
          setIsGenerating(false);
          return;
        }

        const data = docSnap.data();
        setApprovalInfo({
          isLocked: data.isLocked || false,
          approvedBy: data.approvedBy || '',
          approvedAt: data.approvedAt || ''
        });

        const studentsObj = {};
        Object.keys(data).forEach(key => {
          if (key.startsWith('students.')) {
            const parts = key.split('.'); 
            const studentId = parts[1];
            if (!studentsObj[studentId]) studentsObj[studentId] = { id: studentId, grades: {} };
            if (parts[2] === 'name') studentsObj[studentId].name = data[key];
            else if (parts[2] === 'grades' && parts[3]) studentsObj[studentId].grades[parts[3]] = data[key];
          }
        });

        const studentsArray = Object.values(studentsObj);
        if (studentsArray.length === 0) {
          alert("በዚህ ክፍል ውስጥ የተመዘገበ የተማሪ ውጤት የለም!");
          setIsGenerating(false);
          return;
        }

        let allSubjects = new Set();
        studentsArray.forEach(student => {
          if (student.grades) Object.keys(student.grades).forEach(subj => allSubjects.add(subj));
        });
        const subjectsList = Array.from(allSubjects);
        setDynamicSubjects(subjectsList);

        const calculated = studentsArray.map(student => {
          const scoreMetrics = AcademicEngine.calculateStudentScore(
            student.grades || {},
            subjectsList,
            passingMark
          );
          return {
            ...student,
            ...scoreMetrics
          };
        });

        const ranked = AcademicEngine.computeClassRanks(calculated);
        setRosterData(ranked);
      }
    } catch (error) {
      console.error("Error generating roster:", error);
      alert("ዳታውን ማምጣት አልተቻለም።");
    } finally {
      setIsGenerating(false);
    }
  };

  // 🚨 እውነተኛ ዲጂታል ፊርማ በ PIN ማረጋገጫ (Digital Signature) 🚨
  const handleFinalApprove = async () => {
    // 1. መምህሩ ስም ሳይሆን የራሱን PIN እንዲያስገባ እንጠይቀዋለን
    const enteredPin = prompt("እባክዎ ማንነትዎን ለማረጋገጥ ሚስጥራዊ ቁጥርዎን (PIN) ያስገቡ:");
    if (!enteredPin) return;

    try {
      const rawSession = localStorage.getItem('directorSession') || localStorage.getItem('userSession');
      if (!rawSession) {
        alert("የእርስዎ መረጃ አልተገኘም! እባክዎ እንደገና ሎግ-ኢን ያድርጉ።");
        return;
      }

      const sessionData = JSON.parse(rawSession);
      if (!SecurityService.verifySession(sessionData)) {
        alert("❌ የተበላሸ ወይም ያልተፈቀደ Session! እባክዎ እንደገና ይግቡ።");
        return;
      }

      // 2. የገባውን PIN ከፋየርቤዝ ጋር እናመሳክራለን (ከ users collection)
      const userRef = doc(db, 'users', sessionData.userId);
      const userSnap = await getDoc(userRef);
      
      if (!userSnap.exists()) {
        alert("የተጠቃሚ መረጃ አልተገኘም!");
        return;
      }

      const userData = userSnap.data();

      // Lockout check
      const lockCheck = SecurityService.isAccountLocked(userData);
      if (lockCheck.locked) {
        alert(`❌ ይህ አካውንት በብዙ የተሳሳተ ሙከራ ምክንያት ለ${lockCheck.remainingMinutes} ደቂቃ ታግዷል!`);
        return;
      }

      const isPinValid = SecurityService.verifyPin(enteredPin, userData.pinHash, userData.pin, sessionData.userId);
      if (!isPinValid) {
        const failedAttempts = (userData.failedLoginAttempts || 0) + 1;
        let lockoutUpdates = { failedLoginAttempts: failedAttempts };
        if (failedAttempts >= 5) {
          lockoutUpdates.accountLockedUntil = Date.now() + 30 * 60 * 1000;
          alert("❌ 5 ጊዜ የተሳሳተ PIN አስገብተዋል! አካውንትዎ ለ30 ደቂቃ ታግዷል!");
        } else if (failedAttempts >= 3) {
          lockoutUpdates.accountLockedUntil = Date.now() + 5 * 60 * 1000;
          alert("❌ 3 ጊዜ የተሳሳተ PIN አስገብተዋል! አካውንትዎ ለ5 ደቂቃ ታግዷል!");
        } else {
          alert(`❌ ያስገቡት PIN ትክክል አይደለም! የቀረዎት ሙከራ: ${5 - failedAttempts}`);
        }
        await updateDoc(userRef, lockoutUpdates);
        return;
      }

      // PIN ትክክል ከሆነ - Lockout እና Failed attempts ያፅዳል እንዲሁም አሮጌ PIN ካለ ያሻሽላል
      let authUpdates = { failedLoginAttempts: 0, accountLockedUntil: null };
      if (userData.pin && !userData.pinHash) {
        authUpdates.pinHash = SecurityService.hashPin(enteredPin, sessionData.userId);
        authUpdates.pin = null;
      }
      await updateDoc(userRef, authUpdates);

      const verifiedTeacherName = userData.name || 'Homeroom Teacher';

      // 3. ሁሉም ነገር ትክክል ከሆነ ሮስተሩን ይቆልፈዋል
      const fullRosterId = `${schoolId}_${baseClassId}_${selectedSemester}`;
      const rosterRef = doc(db, 'rosters', fullRosterId);
      const now = new Date().toLocaleString('en-US', { timeZone: 'Africa/Addis_Ababa' }); 
      const tamperHash = AcademicEngine.computeRosterHash(rosterData);

      const rosterUpdates = {
        isLocked: true, 
        approvedBy: verifiedTeacherName, // 👈 ከ ዳታቤዝ የተረጋገጠው ስም!
        approvedByUid: sessionData.userId, // የደህንነት መዝገብ
        approvedAt: now,
        tamperHash: tamperHash, // 👈 በ SHA-256 የተቆለፈ ይፋዊ ማህተም
        stats: {
          totalStudents: rosterData.length,
          passedCount: rosterData.filter(s => s.status === 'Pass').length,
          conditionalCount: rosterData.filter(s => s.status === 'Conditional').length,
          failedCount: rosterData.filter(s => s.status === 'Fail').length,
          passingMark: passingMark
        }
      };

      // የተማሪዎችን ድምር፣ አማካይ፣ ደረጃ እና ውጤት በሮስተሩ ላይ እናስቀምጣለን
      rosterData.forEach(student => {
        rosterUpdates[`students.${student.id}.total`] = student.total;
        rosterUpdates[`students.${student.id}.average`] = student.average;
        rosterUpdates[`students.${student.id}.rank`] = student.rank;
        rosterUpdates[`students.${student.id}.status`] = student.status;
        rosterUpdates[`students.${student.id}.statusLabelAm`] = student.statusLabelAm || '';
        rosterUpdates[`students.${student.id}.failedCount`] = student.failedCount || 0;
      });

      await setDoc(rosterRef, rosterUpdates, { merge: true });

      // ለእያንዳንዱ ተማሪ ይፋዊ የሪፖርት ካርድ ወደ ተማሪው ማህደር በ Batch እናስቀምጣለን
      try {
        const batch = writeBatch(db);
        rosterData.forEach(student => {
          const studentRef = doc(db, 'students', student.id);
          batch.update(studentRef, {
            [`academicReport.${selectedSemester}`]: {
              total: student.total,
              maxPossibleTotal: student.maxPossibleTotal || (dynamicSubjects.length * 100),
              average: student.average,
              rank: student.rank,
              status: student.status,
              statusLabelAm: student.statusLabelAm || '',
              statusLabelEn: student.statusLabelEn || '',
              failedCount: student.failedCount || 0,
              totalStudents: rosterData.length,
              approvedBy: verifiedTeacherName,
              approvedAt: now,
              isLocked: true
            }
          });
        });
        await batch.commit();
      } catch (batchErr) {
        console.warn("Student report card batch sync notice:", batchErr);
      }

      setApprovalInfo({ isLocked: true, approvedBy: verifiedTeacherName, approvedAt: now });
      setShowSignModal(false); 
      alert(`ተሳክቷል ✅ ሮስተሩ በ ${verifiedTeacherName} ዲጂታል ፊርማ ፀድቆ ይፋዊ የሪፖርት ካርዶች ተልከዋል!`);
    } catch (error) {
      console.error("Error approving roster:", error);
      alert("ሮስተሩን ማፅደቅ አልተቻለም። የኢንተርኔት ግንኙነትዎን ያረጋግጡ።");
    }
  };



  const exportToExcel = () => {
    if (!rosterData || rosterData.length === 0) return alert("የሚወርድ ዳታ የለም!");

    let csvContent = "data:text/csv;charset=utf-8,\uFEFF"; 
    
    // 🚨 የኤክሴል ማህተም (Digital Watermark) 🚨
    csvContent += "ARADA EDU-TECH - OFFICIAL ROSTER\r\n";
    csvContent += `የትምህርት ቤት ID:,${schoolId}\r\n`;
    csvContent += `ክፍል:,${baseClassId}\r\n`;
    csvContent += `መንፈቀ ዓመት:,${selectedSemester}\r\n`;
    csvContent += `ያፀደቀው ሀላፊ:,${approvalInfo.approvedBy || 'እስካሁን አልፀደቀም'}\r\n`;
    csvContent += `የፀደቀበት ጊዜ:,${approvalInfo.approvedAt || '-'}\r\n`;
    csvContent += "--------------------------------------------------------\r\n\r\n";

    // ... (የቀረው የድሮው የ Excel ኮድ ይቀጥላል)

  // 1. የሰንጠረዡ ራስጌዎች
  const headers = ["የተማሪው ስም", ...dynamicSubjects, "ድምር", `ከ ${dynamicSubjects.length * 100}`, "አማካይ (%)", "ደረጃ", "ይፋዊ ውጤት"];
  csvContent += headers.join(",") + "\r\n";

  // 2. የተማሪዎቹን ዳታ ወደ CSV መቀየር
  rosterData.forEach(student => {
    const row = [
      student.name,
      ...dynamicSubjects.map(subj => student.grades[subj] !== undefined ? student.grades[subj] : '-'),
      student.total,
      dynamicSubjects.length * 100,
      `${student.average}%`,
      `${student.rank}ኛ`,
      student.statusLabelAm || (student.status === 'Pass' ? 'አልፏል' : 'ወድቋል')
    ];
    csvContent += row.join(",") + "\r\n";
  });

  // 3. ዳታውን ወደ ፋይል ቀይሮ ማውረድ (Download)
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `Roster_${selectedSemester}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

  const styles = {
    container: { padding: '24px', backgroundColor: '#F8FAFC', minHeight: '100vh', fontFamily: 'sans-serif' },
    header: { marginBottom: '24px' },
    title: { fontSize: '24px', fontWeight: 'bold', color: '#1E293B' },
    subTitle: { fontSize: '16px', color: '#64748B', marginTop: '5px' },
    controls: { display: 'flex', gap: '16px', backgroundColor: '#FFFFFF', padding: '16px', borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', marginBottom: '24px' },
    select: { padding: '10px 16px', borderRadius: '8px', border: '1px solid #E2E8F0', flex: 1, fontSize: '15px', fontWeight: 'bold' },
    tableWrapper: { backgroundColor: '#FFFFFF', borderRadius: '12px', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', marginBottom: '24px' },
    table: { width: '100%', borderCollapse: 'collapse', textAlign: 'left' },
    th: { backgroundColor: '#F1F5F9', padding: '16px', fontWeight: 'bold', color: '#475569', borderBottom: '2px solid #E2E8F0' },
    td: { padding: '16px', borderBottom: '1px solid #E2E8F0', color: '#1E293B' },
    pass: { color: '#10B981', fontWeight: 'bold', backgroundColor: '#D1FAE5', padding: '4px 12px', borderRadius: '20px', fontSize: '13px' },
    fail: { color: '#EF4444', fontWeight: 'bold', backgroundColor: '#FEE2E2', padding: '4px 12px', borderRadius: '20px', fontSize: '13px' },
    rankBadge: { backgroundColor: '#3B82F6', color: 'white', padding: '4px 10px', borderRadius: '8px', fontWeight: 'bold' },
    lockBanner: { backgroundColor: '#D1FAE5', color: '#065F46', padding: '16px', borderRadius: '8px', marginBottom: '20px', border: '1px solid #34D399', display: 'flex', alignItems: 'center', gap: '10px' },
    yearlyBanner: { backgroundColor: '#E0F2FE', color: '#0369A1', padding: '16px', borderRadius: '8px', marginBottom: '20px', border: '1px solid #7DD3FC', display: 'flex', alignItems: 'center', gap: '10px' },
    approveBtn: { backgroundColor: '#3B82F6', color: 'white', padding: '16px 32px', borderRadius: '8px', fontSize: '18px', fontWeight: 'bold', border: 'none', cursor: 'pointer', width: '100%', boxShadow: '0 4px 6px rgba(59, 130, 246, 0.3)' }
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h1 style={styles.title}>የክፍል ሃላፊ ፖርታል (Homeroom Portal)</h1>
        <p style={styles.subTitle}>የተመደቡበት ክፍል: <strong>{baseClassId}</strong></p>
      </div>

      {/* ── የመንፈቀ ዓመት መምረጫ (ለክፍል ሃላፊው ብቻ) ── */}
      <div style={styles.controls}>
        <select style={styles.select} value={selectedSemester} onChange={(e) => setSelectedSemester(e.target.value)}>
          <option value="Semester1">1ኛ መንፈቀ ዓመት ሮስተር</option>
          <option value="Semester2">2ኛ መንፈቀ ዓመት ሮስተር</option>
          <option value="Yearly">የዓመቱ አጠቃላይ ውጤት (ድምር)</option>
        </select>
      </div>
      {/* የመንፈቀ ዓመት መምረጫው አጠገብ ይሄንን ጨምር */}
<div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
  <label style={{ fontSize: '14px', color: '#475569', fontWeight: 'bold' }}>ማለፊያ ነጥብ፡</label>
  <input 
    type="number" 
    value={passingMark} 
    onChange={(e) => setPassingMark(Number(e.target.value))} 
    style={{ width: '60px', padding: '8px', borderRadius: '8px', border: '1px solid #E2E8F0', fontWeight: 'bold' }} 
  />
</div>

      {isGenerating ? (
        <div style={{ textAlign: 'center', padding: '50px', fontSize: '18px', color: '#64748B' }}>
          ⏳ የክፍልዎን ሮስተር በማስላት ላይ...
        </div>
      ) : rosterData && (
        <>
          {/* ማሳወቂያዎች (Banners) */}
          {selectedSemester === 'Yearly' ? (
            <div style={styles.yearlyBanner}>
              <span style={{ fontSize: '24px' }}>📊</span>
              <div>
                <strong>ይህ የአመቱ አጠቃላይ ስሌት ነው</strong>
                <div style={{ fontSize: '14px', marginTop: '4px' }}>የ 1ኛ እና 2ኛ መንፈቀ ዓመት ውጤቶች ተደምረው የተሰሩ ናቸው።</div>
              </div>
            </div>
          ) : approvalInfo.isLocked ? (
            <div style={styles.lockBanner}>
              <span style={{ fontSize: '24px' }}>🔒</span>
              <div>
                <strong>ይህ ሮስተር ፀድቆ ተቆልፏል!</strong>
                <div style={{ fontSize: '14px', marginTop: '4px' }}>
                  በ {approvalInfo.approvedBy} (ቀን: {approvalInfo.approvedAt}) ተረጋግጦ ወደ ዲሬክተሩ ተልኳል። ምንም አይነት ውጤት ማስተካከል አይቻልም!
                </div>
              </div>
            </div>
          ) : null}

          {/* ከ <table> በላይ ወይም ሮስተሩን ከሚያፀድቀው በተን አጠገብ አስቀምጠው */}
<button 
  onClick={exportToExcel} 
  style={{ backgroundColor: '#10B981', color: 'white', padding: '12px 24px', borderRadius: '8px', fontSize: '15px', fontWeight: 'bold', border: 'none', cursor: 'pointer', marginBottom: '16px' }}
>
  📥 ወደ Excel አውርድ (Export)
</button>

          {/* የውጤት ሰንጠረዥ */}
          <div style={styles.tableWrapper}>
            <table style={styles.table}>
              <thead>
                <tr>
                  
                  <th style={styles.th}>የተማሪው ስም</th>
                  {dynamicSubjects.map(subj => (
                    <th key={subj} style={styles.th}>{subj}</th>
                  ))}
                  <th style={styles.th}>ድምር</th>
                  <th style={styles.th}>አማካይ</th>
                  <th style={styles.th}>ደረጃ</th>
                  <th style={styles.th}>ውጤት</th>
                </tr>
              </thead>
              <tbody>
                {rosterData.map((student, index) => (
                  <tr key={student.id} style={{ backgroundColor: index % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }}>
                    
                    <td style={styles.td}><strong>{student.name}</strong></td>
                    {dynamicSubjects.map(subj => (
                      <td key={subj} style={styles.td}>
                        {student.grades && student.grades[subj] !== undefined ? student.grades[subj] : '-'}
                      </td>
                    ))}
                    <td style={styles.td}>
                      <strong>{student.total}</strong>
                      <span style={{ fontSize: '11px', color: '#64748B', marginLeft: '4px' }}>/ {dynamicSubjects.length * 100}</span>
                    </td>
                    <td style={styles.td}><strong>{student.average}%</strong></td>
                    <td style={styles.td}><span style={styles.rankBadge}>{student.rank}ኛ</span></td>
                    <td style={styles.td}>
                      <span style={{
                        color: student.statusColor || (student.status === 'Pass' ? '#10B981' : '#EF4444'),
                        backgroundColor: student.statusBg || (student.status === 'Pass' ? '#D1FAE5' : '#FEE2E2'),
                        fontWeight: 'bold',
                        padding: '4px 12px',
                        borderRadius: '20px',
                        fontSize: '13px',
                        display: 'inline-block'
                      }}>
                        {student.statusLabelAm || (student.status === 'Pass' ? 'አልፏል' : 'ወድቋል')}
                      </span>
                      {student.failedCount > 0 && student.status !== 'Pass' && (
                        <div style={{ fontSize: '11px', color: '#EF4444', marginTop: '2px', fontWeight: 'bold' }}>
                          ({student.failedCount} የወደቀባቸው)
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 🚨 የማፅደቂያ በተን 🚨 */}
          {!approvalInfo.isLocked && selectedSemester !== 'Yearly' && !showSignModal && (
            <button style={styles.approveBtn} onClick={() => setShowSignModal(true)}>
              ✍️ የ {selectedSemester === 'Semester1' ? '1ኛ' : '2ኛ'} መንፈቀ ዓመት ሮስተርን ፈርመው ያፅድቁ
            </button>
          )}

{/* 🚨 የስም ማረጋገጫ ፎርም 🚨 */}
          {showSignModal && (
            <div style={{ backgroundColor: '#F8FAFC', padding: '24px', borderRadius: '12px', border: '2px solid #3B82F6', marginTop: '20px', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
              <h3 style={{ marginTop: 0, color: '#1E293B' }}>🔐 የሮስተር ማረጋገጫ</h3>
              <p style={{ color: '#64748B', fontSize: '14px', marginBottom: '16px' }}>
                ይህንን ሮስተር አንዴ ካፀደቁ በኋላ ወደኋላ ተመልሰው ማስተካከል አይችሉም። እባክዎ ሙሉ ስምዎን ያስገቡ እና ያፅድቁ።
              </p>
              
              <div style={{ marginBottom: '20px' }}>
                <input 
                  type="text" 
                  placeholder="የክፍል ሃላፊው ሙሉ ስም" 
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '15px', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '12px' }}>
                <button 
                  onClick={handleFinalApprove}
                  style={{ flex: 1, backgroundColor: '#10B981', color: 'white', padding: '12px', borderRadius: '8px', border: 'none', fontWeight: 'bold', cursor: 'pointer', fontSize: '16px' }}>
                  ✅ አፀድቃለሁ
                </button>
                <button 
                  onClick={() => setShowSignModal(false)}
                  style={{ flex: 1, backgroundColor: '#EF4444', color: 'white', padding: '12px', borderRadius: '8px', border: 'none', fontWeight: 'bold', cursor: 'pointer', fontSize: '16px' }}>
                  ❌ ሰርዝ
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}