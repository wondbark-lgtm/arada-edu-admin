import React, { useState, useEffect } from 'react';
import { collection, getDocs, doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase'; 
import AcademicEngine from './AcademicEngine';
import SecurityService from './SecurityService';

// 🚨 1. እዚህ ጋር 'schoolId' ን በ props መልክ እንዲቀበል አድርገነዋል 🚨
export default function DirectorRosterView({ schoolId }) {
  const [availableClasses, setAvailableClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  
  const [isGenerating, setIsGenerating] = useState(false); 
  const [rosterData, setRosterData] = useState(null);
  const [dynamicSubjects, setDynamicSubjects] = useState([]);
  const [selectedSemester, setSelectedSemester] = useState('Semester1');
  const [passingMark, setPassingMark] = useState(50); 
  
  const [approvalInfo, setApprovalInfo] = useState({ isLocked: false, approvedBy: '', signature: '', approvedAt: '', tamperHash: '', isTampered: false });
  
  // 🚨 2. የድሮው የሌላ ት/ቤት አይዲ (const schoolId = "school_bemib-academy";) ሙሉ በሙሉ ጠፍቷል 🚨
  // ምክንያቱም አሁን ትክክለኛው የዳይሬክተሩ ት/ቤት አይዲ ከላይ (Props) ስለሚመጣ ነው!

  // 🚨 የጥበቃ በር (Auth Guard): ለዳይሬክተር ብቻ 🚨
  useEffect(() => {
    const verifyDirectorAccess = async () => {
      try {
        const sessionData = JSON.parse(localStorage.getItem('directorSession') || localStorage.getItem('userSession'));
        
        if (!sessionData || !sessionData.userId) {
          alert("እባክዎ መጀመሪያ ሎግ-ኢን ያድርጉ!");
          window.location.href = '/'; 
          return;
        }

        const userRef = doc(db, 'users', sessionData.userId);
        const userSnap = await getDoc(userRef);
        
        const role = userSnap.exists() ? userSnap.data().role : '';
        if (role !== 'director' && role !== 'admin') {
          alert("የደህንነት ማስጠንቀቂያ ❌፡ ይህ ማዕከላዊ ሮስተር ለትምህርት ቤቱ ዳይሬክተር ብቻ የተፈቀደ ነው!");
          window.location.href = '/'; 
        }
      } catch (error) {
        console.error("Auth Guard Error:", error);
      }
    };
    
    verifyDirectorAccess();
  }, []);

  // ─── 1. ገፁ ሲከፈት ክፍሎቹን ፈልጎ Dropdown ላይ ይደረድራል ───
  useEffect(() => {
    const fetchClasses = async () => {
      if (!schoolId) return; // 🚨 3. schoolId ከሌለ ሎጂኩን እንዳይሰራ ይከለክለዋል (Safety Guard) 🚨

      try {
        const querySnapshot = await getDocs(collection(db, 'classes'));
        const classesList = [];
        querySnapshot.forEach((doc) => {
          const data = doc.data();
          // የዚህን ትምህርት ቤት ክፍሎች ብቻ አውጣ
          if (data.schoolId === schoolId) {
            classesList.push({ 
              id: doc.id, 
              name: data.className || data.classId || doc.id 
            });
          }
        });
        setAvailableClasses(classesList);
      } catch (error) {
        console.error("Error fetching classes:", error);
      }
    };
    fetchClasses();
  }, [schoolId]); // 🚨 4. schoolId ሲመጣ ወይም ሲቀየር ብቻ እንዲሰራ አድርገነዋል 🚨

  // ─── 2. ዲሬክተሩ ክፍል ሲመርጥ ሮስተሩን እና የፀደቀበትን ሁኔታ ያመጣል ───
  // ... የተቀረው የሮስተር ማውጫ ሎጂክህ፣ ኤክሴል እና የዌብ ዲዛይኑ ያለ ምንም ለውጥ ከዚህ በታች ይቀጥላል ...

  // ─── 2. ዲሬክተሩ ክፍል ሲመርጥ ሮስተሩን እና የፀደቀበትን ሁኔታ ያመጣል ───
  const generateRoster = async () => {
    if (!selectedClassId) return alert("እባክዎ መጀመሪያ ክፍል ይምረጡ!");
    setIsGenerating(true);

    try {
      if (selectedSemester === 'Yearly') {
        // 🌟 ሎጂክ 1፡ የዓመቱ አጠቃላይ ስሌት (1ኛ እና 2ኛ መንፈቀ ዓመት ሲደመር) 🌟
        const sem1Ref = doc(db, 'rosters', `${schoolId}_${selectedClassId}_Semester1`);
        const sem2Ref = doc(db, 'rosters', `${schoolId}_${selectedClassId}_Semester2`);
        
        // ሁለቱንም ዶክመንቶች በፍጥነት በአንድ ጊዜ ማምጣት (Promise.all)
        const [snap1, snap2] = await Promise.all([getDoc(sem1Ref), getDoc(sem2Ref)]);
        
        if (!snap1.exists() && !snap2.exists()) {
          setRosterData(null);
          setApprovalInfo(null);
          alert("ለዚህ ክፍል ምንም የ1ኛም ሆነ የ2ኛ መንፈቀ ዓመት ውጤት አልተገኘም!");
          setIsGenerating(false);
          return;
        }

        const data1 = snap1.exists() ? snap1.data() : {};
        const data2 = snap2.exists() ? snap2.data() : {};

        const isSem1Locked = data1.isLocked || false;
        const isSem2Locked = data2.isLocked || false;
        
        setApprovalInfo({
          isLocked: isSem1Locked && isSem2Locked,
          approvedBy: 'ሲስተም (Auto-Calculated)',
          approvedAt: 'የ 1ኛ እና 2ኛ መንፈቀ ዓመት ጥምር ስሌት',
          tamperHash: '',
          isTampered: false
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
        const fullRosterId = `${schoolId}_${selectedClassId}_${selectedSemester}`;
        const rosterRef = doc(db, 'rosters', fullRosterId);
        const docSnap = await getDoc(rosterRef);

        if (!docSnap.exists()) {
          setRosterData(null);
          setApprovalInfo(null);
          alert(`ለዚህ ክፍል ${selectedSemester === 'Semester1' ? 'በ 1ኛው' : 'በ 2ኛው'} መንፈቀ ዓመት የተመዘገበ ውጤት የለም!`);
          setIsGenerating(false);
          return;
        }

        const data = docSnap.data();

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

        // 🛡️ የ Tamper Hash ማረጋገጫ (ከተፈረመ በኋላ ተቀይሯል ወይስ ንፁህ ነው?) 🛡️
        const computedHash = AcademicEngine.computeRosterHash(ranked);
        const isTampered = Boolean(data.isLocked && data.tamperHash && data.tamperHash !== computedHash);

        setApprovalInfo({
          isLocked: data.isLocked || false,
          approvedBy: data.approvedBy || '',
          tamperHash: data.tamperHash || '',
          approvedAt: data.approvedAt || '',
          isTampered: isTampered,
          computedHash: computedHash
        });

        setRosterData(ranked);
      }
    } catch (error) {
      console.error("Error generating roster:", error);
      alert("ዳታውን ማምጣት አልተቻለም።");
    } finally {
      setIsGenerating(false);
    }
  };

  // 🚨 የዳይሬክተር የሮስተር መቆለፊያ ማንሻ/መቆለፊያ (Administrative Lock/Unlock) 🚨
  const handleToggleRosterLock = async () => {
    if (!selectedClassId || selectedSemester === 'Yearly') return;
    const fullRosterId = `${schoolId}_${selectedClassId}_${selectedSemester}`;
    const rosterRef = doc(db, 'rosters', fullRosterId);

    const confirmPin = prompt("የዳይሬክተር 6-ዲጂት PIN ቁጥርዎን በማስገባት እርምጃዎን ያረጋግጡ፦");
    if (!confirmPin) return;

    try {
      const sessionData = JSON.parse(localStorage.getItem('directorSession') || localStorage.getItem('userSession'));
      if (!sessionData?.userId) return alert("እባክዎ እንደገና ሎግ-ኢን ያድርጉ!");

      const userRef = doc(db, 'users', sessionData.userId);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) return alert("የተጠቃሚ መረጃ አልተገኘም!");

      const userData = userSnap.data();
      const pinCheck = SecurityService.verifyPin(confirmPin, userData.pinHash, userData.pin, sessionData.userId);
      if (!pinCheck.valid) {
        return alert("❌ ያስገቡት PIN ትክክል አይደለም!");
      }

      const newLockStatus = !approvalInfo?.isLocked;
      const now = new Date().toLocaleString('en-US', { timeZone: 'Africa/Addis_Ababa' });

      await updateDoc(rosterRef, {
        isLocked: newLockStatus,
        unlockedAt: newLockStatus ? null : now,
        unlockedBy: newLockStatus ? null : (userData.name || 'Director')
      });

      setApprovalInfo(prev => ({ ...prev, isLocked: newLockStatus }));
      alert(newLockStatus ? "🔒 ሮስተሩ በዳይሬክተሩ ተቆልፏል!" : "🔓 ሮስተሩ ለመምህራን እርማት ክፍት ሆኗል!");
      generateRoster();
    } catch (error) {
      console.error("Error toggling roster lock:", error);
      alert("እርምጃውን ማጠናቀቅ አልተቻለም። የኢንተርኔት ግንኙነትዎን ያረጋግጡ።");
    }
  };

  const exportToExcel = () => {
    if (!rosterData || rosterData.length === 0) return alert("የሚወርድ ዳታ የለም!");

    // አማርኛ በኤክሴል ላይ በትክክል እንዲነበብ UTF-8 ራስጌ እንጨምራለን
    let csvContent = "data:text/csv;charset=utf-8,\uFEFF"; 

    // 1. የሰንጠረዡ ራስጌዎች
    const maxPossibleTotal = dynamicSubjects.length * 100;
    const headers = ["የተማሪው ስም", ...dynamicSubjects, "ድምር", `ከ ${maxPossibleTotal}`, "አማካይ (%)", "ደረጃ", "ይፋዊ ውጤት", "ያላለፋቸው"];
    csvContent += headers.join(",") + "\r\n";

    // 2. የተማሪዎቹን ዳታ ወደ CSV መቀየር
    rosterData.forEach(student => {
      const failedSubs = (student.failedSubjects && student.failedSubjects.length > 0)
        ? student.failedSubjects.join(" / ")
        : "-";
      const row = [
        `"${student.name}"`,
        ...dynamicSubjects.map(subj => (student.grades && student.grades[subj] !== undefined) ? student.grades[subj] : '-'),
        student.total,
        maxPossibleTotal,
        `${student.average}%`,
        `${student.rank}ኛ`,
        `"${student.statusLabelAm || (student.status === 'Pass' ? 'አልፏል' : 'ወድቋል')}"`,
        `"${failedSubs}"`
      ];
      csvContent += row.join(",") + "\r\n";
    });

    // 3. ዳታውን ወደ ፋይል ቀይሮ ማውረድ (Download)
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Master_Roster_${selectedClassId}_${selectedSemester}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // ─── 3. የ ዌብ ዲዛይን ───
  const styles = {
    container: { padding: '24px', backgroundColor: '#F8FAFC', minHeight: '100vh', fontFamily: 'sans-serif' },
    header: { marginBottom: '24px' },
    title: { fontSize: '24px', fontWeight: 'bold', color: '#1E293B' },
    controls: { display: 'flex', gap: '16px', backgroundColor: '#FFFFFF', padding: '16px', borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', marginBottom: '24px' },
    select: { padding: '10px 16px', borderRadius: '8px', border: '1px solid #E2E8F0', flex: 1, fontSize: '15px' },
    btn: { padding: '10px 24px', backgroundColor: '#1E293B', color: 'white', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '15px' },
    tableWrapper: { backgroundColor: '#FFFFFF', borderRadius: '12px', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' },
    table: { width: '100%', borderCollapse: 'collapse', textAlign: 'left' },
    th: { backgroundColor: '#F1F5F9', padding: '16px', fontWeight: 'bold', color: '#475569', borderBottom: '2px solid #E2E8F0' },
    td: { padding: '16px', borderBottom: '1px solid #E2E8F0', color: '#1E293B' },
    pass: { color: '#10B981', fontWeight: 'bold', backgroundColor: '#D1FAE5', padding: '4px 12px', borderRadius: '20px', fontSize: '13px' },
    fail: { color: '#EF4444', fontWeight: 'bold', backgroundColor: '#FEE2E2', padding: '4px 12px', borderRadius: '20px', fontSize: '13px' },
    rankBadge: { backgroundColor: '#3B82F6', color: 'white', padding: '4px 10px', borderRadius: '8px', fontWeight: 'bold' },
    
    // Status Banners (ለዲሬክተሩ እይታ የተሰሩ)
    approvedBanner: { backgroundColor: '#D1FAE5', color: '#065F46', padding: '16px', borderRadius: '8px', marginBottom: '20px', border: '1px solid #34D399', display: 'flex', alignItems: 'center', gap: '10px' },
    pendingBanner: { backgroundColor: '#FEF3C7', color: '#92400E', padding: '16px', borderRadius: '8px', marginBottom: '20px', border: '1px solid #FBBF24', display: 'flex', alignItems: 'center', gap: '10px' }
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h1 style={styles.title}>የዲሬክተር ማዕከላዊ ሮስተር (Master Roster)</h1>
      </div>

      <div style={styles.controls}>
        <select style={styles.select} value={selectedClassId} onChange={(e) => setSelectedClassId(e.target.value)}>
          <option value="">-- ክፍል ይምረጡ --</option>
          {availableClasses.map((cls) => (
            <option key={cls.id} value={cls.id}>{cls.name}</option>
          ))}
        </select>
        
        {/* 👇 አዲሱ የመንፈቀ ዓመት መምረጫ 👇 */}
        <select style={styles.select} value={selectedSemester} onChange={(e) => setSelectedSemester(e.target.value)}>
          <option value="Semester1">1ኛ መንፈቀ ዓመት</option>
          <option value="Semester2">2ኛ መንፈቀ ዓመት</option>
          <option value="Yearly">የዓመቱ አጠቃላይ ውጤት</option>
        </select>

        <button style={styles.btn} onClick={generateRoster} disabled={isGenerating}>
          {isGenerating ? 'በማስላት ላይ...' : 'ሮስተር አሳይ'}
        </button>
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

      {rosterData && approvalInfo && (
        <>
          {/* 🚨 የዲጂታል ታማኝነት ማረጋገጫ (Tamper Detection Alert) 🚨 */}
          {approvalInfo?.isTampered && (
            <div style={{ backgroundColor: '#FEF2F2', border: '2px solid #EF4444', borderRadius: '10px', padding: '16px', marginBottom: '20px', color: '#991B1B', display: 'flex', alignItems: 'center', gap: '14px', boxShadow: '0 4px 6px -1px rgba(239, 68, 68, 0.1)' }}>
              <span style={{ fontSize: '32px' }}>🚨</span>
              <div>
                <h3 style={{ margin: '0 0 4px 0', fontSize: '16px', fontWeight: 'bold' }}>
                  የደህንነት ማስጠንቀቂያ፡ ይህ ሮስተር ከተፈረመ በኋላ ተቀይሯል! (Tamper Detected)
                </h3>
                <p style={{ margin: 0, fontSize: '13px', lineHeight: '1.5' }}>
                  በሮስተሩ ውስጥ የተቀመጠው ይፋዊ የዲጂታል ፊርማ (Hash) ከአሁኑ የተማሪ ውጤቶች ጋር አልገጠመም። አንድ ሰው ዳታቤዙን በቀጥታ አርሞት ሊሆን ይችላል።
                </p>
              </div>
            </div>
          )}

          {/* 🚨 የዲሬክተሩ ሮስተር ማረጋገጫ ማሳወቂያ (Banner) 🚨 */}
          {approvalInfo?.isLocked ? (
            <div style={{ backgroundColor: '#F0FDF4', border: '1px solid #86EFAC', borderRadius: '8px', padding: '16px', marginBottom: '20px', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '15px' }}>
                
                {/* የግራ ክፍል፡ ፅሁፍ እና ማረጋገጫ */}
                <div>
                  <h3 style={{ margin: '0 0 8px 0', color: '#166534', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '18px' }}>
                    <span>✅</span> ሮስተሩ በክፍል ሃላፊው ፀድቋል (Approved & Locked)
                  </h3>
                  <p style={{ margin: 0, color: '#15803D', fontSize: '14px', lineHeight: '1.6' }}>
                    <strong>ያፀደቀው መምህር፡</strong> {approvalInfo.approvedBy} <br/>
                    <strong>የፀደቀበት ጊዜ፡</strong> {approvalInfo.approvedAt}
                  </p>
                </div>
                
                {/* የቀኝ ክፍል፡ ዲጂታል ማህተም ማሳያ (Secure Digital Stamp) */}
                {approvalInfo.tamperHash && (
                  <div style={{ backgroundColor: '#FFFFFF', padding: '10px 20px', borderRadius: '8px', border: '1px dashed #22C55E', textAlign: 'center' }}>
                    <span style={{ fontSize: '12px', color: '#166534', fontWeight: 'bold' }}>ኦፊሴላዊ ዲጂታል ማህተም</span>
                    <div style={{ marginTop: '5px', padding: '6px', backgroundColor: '#F0FDF4', borderRadius: '4px', border: '1px solid #DCFCE7' }}>
                      <span style={{ fontFamily: 'monospace', fontSize: '11px', color: '#15803D' }}>
                        ID: {approvalInfo.tamperHash}
                      </span>
                    </div>
                    <span style={{ fontSize: '10px', color: '#22C55E', display: 'block', marginTop: '4px' }}>
                      {approvalInfo.isTampered ? '❌ Integrity Failed' : 'Verified ✓'}
                    </span>
                  </div>
                )}

              </div>
            </div>
          ) : (
            <div style={{ backgroundColor: '#FEF9C3', border: '1px solid #FEF08A', borderRadius: '8px', padding: '16px', marginBottom: '20px' }}>
              <h3 style={{ margin: '0 0 5px 0', color: '#854D0E', fontSize: '15px' }}>⏳ ይህ ሮስተር ገና አልፀደቀም (Pending)</h3>
              <p style={{ margin: 0, color: '#A16207', fontSize: '13px' }}>
                መምህራን ውጤት መሙላት አላጠናቀቁም ወይም የክፍል ሃላፊው ፊርማውን አላረጋገጠም።
              </p>
            </div>
          )}

          {/* የአስተዳደር አዝራሮች (Action Buttons) */}
          <div style={{ display: 'flex', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
            <button 
              onClick={exportToExcel} 
              style={{ backgroundColor: '#10B981', color: 'white', padding: '12px 24px', borderRadius: '8px', fontSize: '15px', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}
            >
              📥 ወደ Excel አውርድ (Export)
            </button>

            {selectedSemester !== 'Yearly' && (
              <button
                onClick={handleToggleRosterLock}
                style={{
                  backgroundColor: approvalInfo.isLocked ? '#D97706' : '#1E293B',
                  color: 'white',
                  padding: '12px 24px',
                  borderRadius: '8px',
                  fontSize: '15px',
                  fontWeight: 'bold',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                {approvalInfo.isLocked ? '🔓 ሮስተሩን ለመምህራን እርማት ክፈት (Director Unlock)' : '🔒 ሮስተሩን ቆልፍ (Director Lock)'}
              </button>
            )}
          </div>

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
        </>
      )}
    </div>
  );
}