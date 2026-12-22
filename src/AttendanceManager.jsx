import React, { useState, useEffect } from 'react';
import { db } from './firebase';
import {
  collection,
  doc,
  query,
  where,
  onSnapshot,
  getDocs,
  updateDoc,
  arrayUnion,
  orderBy,
  limit
} from 'firebase/firestore';
import { PUSH_GATEWAY_URL } from './config';

export default function AttendanceManager({ schoolId }) {
  const [activeTab, setActiveTab] = useState('gate'); // 'gate' | 'blocked' | 'passes' | 'homeroom'
  const [gateScans, setGateScans] = useState([]);
  const [loadingGate, setLoadingGate] = useState(true);
  const [gateFilter, setGateFilter] = useState('all'); // 'all' | 'On-Time' | 'Late' | 'Blocked' | 'Exit Pass'
  const [gateSearch, setGateSearch] = useState('');

  // Blocked students state
  const [blockedStudents, setBlockedStudents] = useState([]);
  const [loadingBlocked, setLoadingBlocked] = useState(true);
  const [unblockingId, setUnblockingId] = useState(null);

  // Pass Generator state
  const [studentsList, setStudentsList] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [passType, setPassType] = useState('exit_pass');
  const [passReason, setPassReason] = useState('');
  const [passDurationHours, setPassDurationHours] = useState(8);
  const [isIssuingPass, setIsIssuingPass] = useState(false);
  const [passStudentSearch, setPassStudentSearch] = useState('');

  // Homeroom Daily Submissions state
  const [classesList, setClassesList] = useState([]);
  const [todayAttendanceDocs, setTodayAttendanceDocs] = useState([]);
  const [loadingHomeroom, setLoadingHomeroom] = useState(true);

  const todayStr = new Date().toISOString().split('T')[0];

  // 1. Real-time Gate Scans Listener
  useEffect(() => {
    if (!schoolId) return;
    setLoadingGate(true);

    const gateQ = query(
      collection(db, 'gate_scans'),
      where('schoolId', '==', schoolId)
    );

    const unsubGate = onSnapshot(gateQ, (snap) => {
      let list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      // Sort in memory by recordedAt or timestamp descending (avoids requiring composite indexes)
      list.sort((a, b) => {
        const timeA = new Date(b.recordedAt || b.timestamp || 0).getTime();
        const timeB = new Date(a.recordedAt || a.timestamp || 0).getTime();
        return timeA - timeB;
      });
      setGateScans(list.slice(0, 100));
      setLoadingGate(false);
    }, (err) => {
      console.error("Gate scans listener error:", err);
      setLoadingGate(false);
    });

    return () => unsubGate();
  }, [schoolId]);

  // 2. Fetch Blocked Students & Students List & Classes
  useEffect(() => {
    if (!schoolId) return;
    fetchBlockedStudents();
    fetchStudentsAndClasses();
    fetchTodayHomeroomSubmissions();
  }, [schoolId]);

  const fetchBlockedStudents = async () => {
    setLoadingBlocked(true);
    try {
      const q = query(
        collection(db, 'students'),
        where('schoolId', '==', schoolId),
        where('attendance.needsDirectorClearance', '==', true)
      );
      const snap = await getDocs(q);
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setBlockedStudents(list);
    } catch (err) {
      console.error("Error fetching blocked students:", err);
    }
    setLoadingBlocked(false);
  };

  const fetchStudentsAndClasses = async () => {
    try {
      // Fetch students for pass generator
      const sq = query(collection(db, 'students'), where('schoolId', '==', schoolId));
      const sSnap = await getDocs(sq);
      const sList = sSnap.docs.map(d => ({
        id: d.id,
        fullName: d.data().fullName || `${d.data().firstName || ''} ${d.data().lastName || ''}`.trim(),
        studentId: d.data().studentId || d.id,
        className: d.data().className || '',
        classId: d.data().classId || '',
        parentId: d.data().parentId || '',
        expoPushToken: d.data().expoPushToken || null,
        webPushSubscription: d.data().webPushSubscription || null
      }));
      setStudentsList(sList);

      // Fetch classes
      const cq = query(collection(db, 'classes'), where('schoolId', '==', schoolId));
      const cSnap = await getDocs(cq);
      const cList = cSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      setClassesList(cList);
    } catch (err) {
      console.error("Error fetching students/classes:", err);
    }
  };

  const fetchTodayHomeroomSubmissions = async () => {
    setLoadingHomeroom(true);
    try {
      const attQ = query(
        collection(db, 'attendance'),
        where('schoolId', '==', schoolId),
        where('date', '==', todayStr)
      );
      const snap = await getDocs(attQ);
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setTodayAttendanceDocs(list);
    } catch (err) {
      console.error("Error fetching today homeroom attendance:", err);
    }
    setLoadingHomeroom(false);
  };

  // 3. Unblock Student Clearance Action
  const handleUnblockStudent = async (student) => {
    if (!window.confirm(`እርግጠኛ ኖት የተማሪ ${student.fullName || student.firstName} እገዳ ማንሳት ይፈልጋሉ?`)) {
      return;
    }

    setUnblockingId(student.id);
    try {
      const studentRef = doc(db, 'students', student.id);
      await updateDoc(studentRef, {
        "attendance.needsDirectorClearance": false,
        "attendance.weeklyLateCount": 0
      });

      // Send push notification to parent
      try {
        const recipientIds = [];
        if (student.parentId) recipientIds.push(student.parentId);
        if (student.id) recipientIds.push(student.id);

        const subscriptions = student.webPushSubscription ? [student.webPushSubscription] : [];
        const expoTokens = student.expoPushToken ? [student.expoPushToken] : [];

        if (recipientIds.length > 0 || subscriptions.length > 0 || expoTokens.length > 0) {
          await fetch(PUSH_GATEWAY_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: "ትምህርት ቤት • የእገዳ መነሳት ማሳወቂያ ✅",
              body: `ውድ ወላጅ፣ የልጅዎ (${student.fullName || student.firstName}) የበር እገዳ በዳይሬክተሩ ተነስቷል። ተማሪው ወደ ክፍል መግባት ይችላል።`,
              recipientIds,
              subscriptions,
              expoTokens
            })
          });
        }
      } catch (_pushErr) {
        console.log("Push notice skip:", _pushErr);
      }

      alert(`✅ የተማሪ ${student.fullName || student.firstName} እገዳ በተሳካ ሁኔታ ተነስቷል!`);
      fetchBlockedStudents();
    } catch (err) {
      console.error("Error unblocking student:", err);
      alert("እገዳውን ማንሳት አልተቻለም።");
    }
    setUnblockingId(null);
  };

  // 4. Issue Digital Pass Action
  const handleIssuePass = async (e) => {
    e.preventDefault();
    if (!selectedStudentId || !passReason.trim()) {
      alert("እባክዎ ተማሪ እና ምክንያቱን በትክክል ያስገቡ!");
      return;
    }

    const studentObj = studentsList.find(s => s.id === selectedStudentId);
    if (!studentObj) {
      alert("የተመረጠው ተማሪ አልተገኘም!");
      return;
    }

    setIsIssuingPass(true);
    try {
      const studentRef = doc(db, 'students', selectedStudentId);
      const expiresAt = new Date(Date.now() + passDurationHours * 3600 * 1000).toISOString();

      const passPayload = {
        type: passType,
        reason: passReason.trim(),
        grantedBy: 'ዳይሬክተር (Director)',
        grantedAt: new Date().toISOString(),
        expiresAt
      };

      await updateDoc(studentRef, {
        activePasses: arrayUnion(passPayload),
        "attendance.needsDirectorClearance": false
      });

      // Send Parent Push Notification
      try {
        const recipientIds = [];
        if (studentObj.parentId) recipientIds.push(studentObj.parentId);
        if (studentObj.id) recipientIds.push(studentObj.id);

        const subscriptions = studentObj.webPushSubscription ? [studentObj.webPushSubscription] : [];
        const expoTokens = studentObj.expoPushToken ? [studentObj.expoPushToken] : [];

        const passNameAmharic = passType === 'exit_pass' 
          ? 'የግቢ መውጫ ፍቃድ (Exit Pass)' 
          : passType === 'uniform_pass' 
          ? 'የደንብ ልብስ ፍቃድ (Uniform Pass)' 
          : 'የፈተና መግቢያ ፈቃድ';

        if (recipientIds.length > 0 || subscriptions.length > 0 || expoTokens.length > 0) {
          await fetch(PUSH_GATEWAY_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: `ትምህርት ቤት • 🎟️ ${passNameAmharic} ተሰጥቷል`,
              body: `ውድ ወላጅ፣ ለልጅዎ ${studentObj.fullName} በ "${passReason.trim()}" ምክንያት ልዩ ፈቃድ ተሰጥቷል።`,
              recipientIds,
              subscriptions,
              expoTokens
            })
          });
        }
      } catch (_pErr) {}

      alert(`✅ ለተማሪ ${studentObj.fullName} ልዩ ፈቃድ ተሰጥቷል! ጥበቃው በር ላይ ማሳለፍ ይችላል።`);
      setPassReason('');
      setSelectedStudentId('');
      setPassStudentSearch('');
    } catch (err) {
      console.error("Error issuing pass:", err);
      alert("ፈቃድ መመዝገብ አልተቻለም።");
    }
    setIsIssuingPass(false);
  };

  // 5. Export Gate Attendance to Amharic UTF-8 CSV
  const handleExportCSV = () => {
    if (gateScans.length === 0) {
      alert("ለማውረድ ምንም የአቴንዳንስ መረጃ የለም።");
      return;
    }

    const headers = ["ተ.ቁ", "ስም", "አይነት", "ክፍል", "ሰዓት", "ሁኔታ", "ቀን"];
    const rows = gateScans.map((s, idx) => [
      idx + 1,
      `"${s.studentName || s.staffName || s.studentId || '-'}"`,
      s.type === 'staff' ? 'መምህር/ሰራተኛ' : 'ተማሪ',
      `"${s.className || '-'}"`,
      `"${s.time || '-'}"`,
      s.status === 'On-Time' ? 'በሰዓቱ' : s.status === 'Late' ? 'ያረፈደ' : s.status === 'Blocked' ? 'የታገደ' : s.status || '-',
      `"${s.date || todayStr}"`
    ]);

    const csvContent = "\uFEFF" + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Gate_Attendance_${todayStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Stats calculation for gate scans
  const todayScans = gateScans.filter(s => s.date === todayStr || !s.date);
  const totalEntered = todayScans.length;
  const onTimeCount = todayScans.filter(s => s.status === 'On-Time').length;
  const lateCount = todayScans.filter(s => s.status === 'Late').length;
  const blockedCount = todayScans.filter(s => s.status === 'Blocked').length;
  const passCount = todayScans.filter(s => s.status === 'Exit Pass').length;

  // Filtered gate scans
  const filteredGateScans = todayScans.filter(scan => {
    const matchFilter = gateFilter === 'all' || scan.status === gateFilter;
    const name = (scan.studentName || scan.staffName || scan.studentId || '').toLowerCase();
    const cls = (scan.className || '').toLowerCase();
    const matchSearch = name.includes(gateSearch.toLowerCase()) || cls.includes(gateSearch.toLowerCase());
    return matchFilter && matchSearch;
  });

  // Homeroom submission stats
  const submittedClassIds = new Set(todayAttendanceDocs.map(d => d.classId));
  let totalHomeroomP = 0;
  let totalHomeroomA = 0;
  let totalHomeroomL = 0;
  let totalHomeroomE = 0;

  todayAttendanceDocs.forEach(d => {
    if (d.records && typeof d.records === 'object') {
      Object.values(d.records).forEach(val => {
        if (val === 'P') totalHomeroomP++;
        else if (val === 'A') totalHomeroomA++;
        else if (val === 'L') totalHomeroomL++;
        else if (val === 'E') totalHomeroomE++;
      });
    }
  });

  const totalHomeroomStudents = totalHomeroomP + totalHomeroomA + totalHomeroomL + totalHomeroomE;
  const overallPresentPct = totalHomeroomStudents > 0 
    ? Math.round(((totalHomeroomP + totalHomeroomL) / totalHomeroomStudents) * 100) 
    : 0;

  return (
    <div style={styles.container}>
      {/* ── Header Bar ── */}
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>🚪 የአቴንዳንስ እና የበር ቁጥጥር ማዕከል (Gate & Attendance)</h2>
          <p style={styles.subtitle}>የጥበቃ የቀጥታ በር ስካን፣ የክፍል አቴንዳንስ፣ እገዳ ማንሳት እና ዲጂታል ፈቃዶች</p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button onClick={handleExportCSV} style={styles.btnExport}>
            📥 CSV አውርድ (Excel)
          </button>
          <button onClick={() => { fetchBlockedStudents(); fetchTodayHomeroomSubmissions(); }} style={styles.btnRefresh}>
            🔄 አድስ (Refresh)
          </button>
        </div>
      </div>

      {/* ── Sub Navigation Tabs ── */}
      <div style={styles.tabsNav}>
        <button
          style={activeTab === 'gate' ? styles.tabBtnActive : styles.tabBtn}
          onClick={() => setActiveTab('gate')}
        >
          🚪 የቀጥታ የበር እንቅስቃሴ ({totalEntered})
        </button>
        <button
          style={activeTab === 'blocked' ? styles.tabBtnActive : styles.tabBtn}
          onClick={() => setActiveTab('blocked')}
        >
          🛑 የታገዱ ተማሪዎች ({blockedStudents.length})
        </button>
        <button
          style={activeTab === 'passes' ? styles.tabBtnActive : styles.tabBtn}
          onClick={() => setActiveTab('passes')}
        >
          🎟️ ዲጂታል ፍቃድ መስጫ (Pass)
        </button>
        <button
          style={activeTab === 'homeroom' ? styles.tabBtnActive : styles.tabBtn}
          onClick={() => setActiveTab('homeroom')}
        >
          📋 የክፍል አቴንዳንስ ክትትል ({submittedClassIds.size}/{classesList.length})
        </button>
      </div>

      {/* TAB 1: LIVE GATE SCANS FEED */}
      {activeTab === 'gate' && (
        <div>
          <div style={styles.metricsGrid}>
            <div style={{ ...styles.metricCard, borderLeft: '4px solid #0284c7' }}>
              <span style={styles.metricLabel}>ጠቅላላ የገቡ (Total In)</span>
              <span style={{ ...styles.metricValue, color: '#0284c7' }}>{totalEntered}</span>
              <span style={styles.metricSub}>የዛሬ ቀን {todayStr}</span>
            </div>
            <div style={{ ...styles.metricCard, borderLeft: '4px solid #10b981' }}>
              <span style={styles.metricLabel}>በሰዓቱ (On-Time)</span>
              <span style={{ ...styles.metricValue, color: '#10b981' }}>{onTimeCount}</span>
              <span style={styles.metricSub}>{totalEntered ? Math.round((onTimeCount/totalEntered)*100) : 0}% በሰዓቱ</span>
            </div>
            <div style={{ ...styles.metricCard, borderLeft: '4px solid #f59e0b' }}>
              <span style={styles.metricLabel}>ያረፈዱ (Late)</span>
              <span style={{ ...styles.metricValue, color: '#f59e0b' }}>{lateCount}</span>
              <span style={styles.metricSub}>ከ 8:15 በኋላ</span>
            </div>
            <div style={{ ...styles.metricCard, borderLeft: '4px solid #ef4444' }}>
              <span style={styles.metricLabel}>የታገዱ (Blocked)</span>
              <span style={{ ...styles.metricValue, color: '#ef4444' }}>{blockedCount}</span>
              <span style={styles.metricSub}>ሳምንታዊ ገደብ ያለፉ</span>
            </div>
            <div style={{ ...styles.metricCard, borderLeft: '4px solid #8b5cf6' }}>
              <span style={styles.metricLabel}>የወጡ (Exit Pass)</span>
              <span style={{ ...styles.metricValue, color: '#8b5cf6' }}>{passCount}</span>
              <span style={styles.metricSub}>በፈቃድ የወጡ</span>
            </div>
          </div>

          <div style={styles.filterBar}>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {['all', 'On-Time', 'Late', 'Blocked', 'Exit Pass'].map((f) => (
                <button
                  key={f}
                  style={gateFilter === f ? styles.filterBtnActive : styles.filterBtn}
                  onClick={() => setGateFilter(f)}
                >
                  {f === 'all' ? 'ሁሉም' : f === 'On-Time' ? '🟢 በሰዓቱ' : f === 'Late' ? '🟠 ያረፈዱ' : f === 'Blocked' ? '🔴 የታገዱ' : '🎟️ ልዩ ፍቃድ'}
                </button>
              ))}
            </div>
            <input
              type="text"
              placeholder="🔍 በተማሪ/መምህር ስም ወይም ክፍል ፈልግ..."
              value={gateSearch}
              onChange={(e) => setGateSearch(e.target.value)}
              style={styles.searchInput}
            />
          </div>

          <div style={styles.tableCard}>
            {loadingGate ? (
              <p style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>የበር መረጃ በማምጣት ላይ...</p>
            ) : filteredGateScans.length === 0 ? (
              <p style={{ textAlign: 'center', padding: '30px', color: '#94a3b8', fontStyle: 'italic' }}>ምንም የተመዘገበ እንቅስቃሴ የለም።</p>
            ) : (
              <table style={styles.table}>
                <thead>
                  <tr style={styles.theadRow}>
                    <th style={styles.th}>ሰዓት</th>
                    <th style={styles.th}>የተጠቃሚ ስም</th>
                    <th style={styles.th}>አይነት</th>
                    <th style={styles.th}>ክፍል</th>
                    <th style={styles.th}>ሁኔታ (Status)</th>
                    <th style={styles.th}>ምክንያት / ማስታወሻ</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredGateScans.map((scan) => {
                    const isLate = scan.status === 'Late';
                    const isBlocked = scan.status === 'Blocked';
                    const isPass = scan.status === 'Exit Pass';
                    return (
                      <tr key={scan.id} style={styles.tr}>
                        <td style={{ ...styles.td, fontWeight: 'bold', color: '#0f172a' }}>
                          ⏰ {scan.time || '--:--'}
                        </td>
                        <td style={{ ...styles.td, fontWeight: '700', color: '#1e293b' }}>
                          {scan.studentName || scan.staffName || scan.studentId || 'ያልታወቀ'}
                        </td>
                        <td style={styles.td}>
                          <span style={scan.type === 'staff' ? styles.badgeStaff : styles.badgeStudent}>
                            {scan.type === 'staff' ? '👨‍🏫 መምህር' : '🎒 ተማሪ'}
                          </span>
                        </td>
                        <td style={styles.td}>{scan.className || '-'}</td>
                        <td style={styles.td}>
                          <span style={
                            isBlocked ? styles.pillBlocked :
                            isLate ? styles.pillLate :
                            isPass ? styles.pillPass :
                            styles.pillOnTime
                          }>
                            {isBlocked ? '🔴 የታገደ' : isLate ? '🟠 ያረፈደ' : isPass ? '🎟️ መውጫ ፍቃድ' : '🟢 በሰዓቱ'}
                          </span>
                        </td>
                        <td style={{ ...styles.td, color: '#64748b', fontSize: '12px' }}>
                          {scan.reason || (isLate ? 'የትምህርት መግቢያ ሰዓት ማለፍ' : '-')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: BLOCKED STUDENTS CLEARANCE */}
      {activeTab === 'blocked' && (
        <div style={styles.sectionContainer}>
          <div style={styles.infoAlert}>
            <strong>ℹ️ የበር እገዳ ደንብ:</strong> አንድ ተማሪ በሳምንት ውስጥ ከተፈቀደው በላይ (ከ 3 ጊዜ በላይ) ካረፈደ ሲስተሙ በሩ ላይ ያግደዋል። ዳይሬክተሩ ምክንያቱን አጣርቶ እገዳ ሲያነሳለት ወዲያውኑ ወደ ትምህርት ቤት መግባት ይችላል።
          </div>

          <div style={styles.tableCard}>
            {loadingBlocked ? (
              <p style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>የታገዱ ተማሪዎችን በማምጣት ላይ...</p>
            ) : blockedStudents.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px' }}>
                <span style={{ fontSize: '40px' }}>🎉</span>
                <h4 style={{ color: '#10b981', marginTop: '10px' }}>ምንም የታገደ ተማሪ የለም!</h4>
                <p style={{ color: '#64748b', fontSize: '13px' }}>ሁሉም ተማሪዎች በሰዓታቸው ገብተዋል ወይም ፈቃድ ተሰጥቷቸዋል።</p>
              </div>
            ) : (
              <table style={styles.table}>
                <thead>
                  <tr style={styles.theadRow}>
                    <th style={styles.th}>የተማሪ ስም</th>
                    <th style={styles.th}>የተማሪ መታወቂያ</th>
                    <th style={styles.th}>ክፍል</th>
                    <th style={styles.th}>በዚህ ሳምንት ያረፈደበት</th>
                    <th style={styles.th}>የወላጅ ስልክ</th>
                    <th style={styles.th}>እርምጃ</th>
                  </tr>
                </thead>
                <tbody>
                  {blockedStudents.map((s) => (
                    <tr key={s.id} style={styles.tr}>
                      <td style={{ ...styles.td, fontWeight: 'bold', color: '#0f172a' }}>
                        {s.fullName || `${s.firstName || ''} ${s.lastName || ''}`.trim()}
                      </td>
                      <td style={styles.td}>{s.studentId || s.id}</td>
                      <td style={styles.td}>{s.className || '-'}</td>
                      <td style={{ ...styles.td, color: '#ef4444', fontWeight: 'bold' }}>
                        ⚠️ {s.attendance?.weeklyLateCount || 3} ጊዜ
                      </td>
                      <td style={styles.td}>{s.phone || s.parentPhone || '-'}</td>
                      <td style={styles.td}>
                        <button
                          disabled={unblockingId === s.id}
                          onClick={() => handleUnblockStudent(s)}
                          style={styles.btnUnblock}
                        >
                          {unblockingId === s.id ? 'በማንሳት ላይ...' : '✅ እገዳ አንሳ (Clear & Unblock)'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: DIGITAL PASS GENERATOR */}
      {activeTab === 'passes' && (
        <div style={styles.splitGrid}>
          <div style={styles.cardForm}>
            <h3 style={{ marginTop: 0, color: '#0f172a', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
              🎟️ አዲስ ዲጂታል ልዩ ፍቃድ ስጥ
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b' }}>
              ለተማሪው እዚህ የሚሰጠው ፈቃድ ወዲያውኑ የጥበቃው ስልኮች ላይ አረንጓዴ ያበራል። ለወላጅም የፑሽ ማሳወቂያ ይደርሳል።
            </p>

            <form onSubmit={handleIssuePass} style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginTop: '15px' }}>
              <div>
                <label style={styles.label}>ተማሪ ፈልግና ምረጥ (Student)</label>
                <input
                  type="text"
                  placeholder="የተማሪ ስም ፈልግ..."
                  value={passStudentSearch}
                  onChange={(e) => setPassStudentSearch(e.target.value)}
                  style={{ ...styles.input, marginBottom: '8px' }}
                />
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  style={styles.input}
                  required
                >
                  <option value="">-- ተማሪ ይምረጡ --</option>
                  {studentsList
                    .filter(s => s.fullName.toLowerCase().includes(passStudentSearch.toLowerCase()))
                    .slice(0, 30)
                    .map(s => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.className || 'ክፍል የሌለው'}) - ID: {s.studentId}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label style={styles.label}>የፈቃዱ አይነት (Pass Type)</label>
                <select
                  value={passType}
                  onChange={(e) => setPassType(e.target.value)}
                  style={styles.input}
                >
                  <option value="exit_pass">🚪 የግቢ መውጫ ፍቃድ (Exit Pass)</option>
                  <option value="uniform_pass">👕 የደንብ ልብስ ፍቃድ (Uniform Pass)</option>
                  <option value="exam_pass">📝 የፈተና መግቢያ ፈቃድ (Exam Clearance)</option>
                </select>
              </div>

              <div>
                <label style={styles.label}>የሚያገለግልበት ቆይታ (Validity)</label>
                <select
                  value={passDurationHours}
                  onChange={(e) => setPassDurationHours(Number(e.target.value))}
                  style={styles.input}
                >
                  <option value={4}>4 ሰዓታት</option>
                  <option value={8}>8 ሰዓታት (የዛሬ ሙሉ ቀን)</option>
                  <option value={24}>24 ሰዓታት (ለ 1 ቀን)</option>
                </select>
              </div>

              <div>
                <label style={styles.label}>ምክንያት (Reason)</label>
                <textarea
                  rows={3}
                  value={passReason}
                  onChange={(e) => setPassReason(e.target.value)}
                  placeholder="ምሳሌ: በህመም ምክንያት ወደ ቤት እንዲሄድ ተፈቅዷል..."
                  style={styles.textarea}
                  required
                />
              </div>

              <button
                type="submit"
                disabled={isIssuingPass}
                style={styles.btnPrimary}
              >
                {isIssuingPass ? 'ፈቃድ በመፍጠር ላይ...' : '🎟️ ፍቃድ አጽድቅ እና ላክ (Issue Pass)'}
              </button>
            </form>
          </div>

          <div style={styles.cardInfo}>
            <h3 style={{ marginTop: 0, color: '#0f172a' }}>📖 የፈቃድ አሰጣጥ መመሪያዎች</h3>
            <ul style={{ color: '#475569', lineHeight: '24px', fontSize: '13px' }}>
              <li><strong>የግቢ መውጫ ፍቃድ (Exit Pass):</strong> ተማሪው ከትምህርት ቤት ግቢ በሰዓት ውጭ እንዲወጣ ሲፈለግ ይሰጣል። ጥበቃው ስካን ሲያደርግ አረንጓዴ ያሳየዋል፤ ለወላጅም "ልጅዎ ወጥቷል" ተብሎ ኖቲፊኬሽን ይላካል።</li>
              <li><strong>የደንብ ልብስ ፍቃድ (Uniform Pass):</strong> የደንብ ልብስ ያላሟላ ተማሪ በር ላይ እንዳይመለስ በዳይሬክተሩ የሚሰጥ ጊዜያዊ ፈቃድ ነው።</li>
              <li><strong>የፈተና መግቢያ ፈቃድ (Exam Clearance):</strong> ክፍያ ወይም እዳ የነበረበት ተማሪ ፈተናውን እንዳያመልጠው የሚሰጥ ፈቃድ ነው።</li>
            </ul>
          </div>
        </div>
      )}

      {/* TAB 4: HOMEROOM DAILY SUBMISSION GRID */}
      {activeTab === 'homeroom' && (
        <div>
          <div style={styles.homeroomOverview}>
            <div style={{ flex: 1 }}>
              <h3 style={{ margin: '0 0 5px 0', color: '#0f172a' }}>የዛሬ አጠቃላይ የት/ቤት አቴንዳንስ ሁኔታ ({todayStr})</h3>
              <p style={{ margin: 0, color: '#64748b', fontSize: '13px' }}>
                ከ {classesList.length} ክፍሎች ውስጥ {submittedClassIds.size} ክፍሎች አቴንዳንስ ልከዋል።
              </p>
            </div>
            <div style={{ display: 'flex', gap: '20px', textAlign: 'center' }}>
              <div>
                <span style={{ fontSize: '22px', fontWeight: '900', color: '#10b981' }}>{overallPresentPct}%</span>
                <span style={{ display: 'block', fontSize: '11px', color: '#64748b' }}>የመገኘት ምጣኔ</span>
              </div>
              <div>
                <span style={{ fontSize: '22px', fontWeight: '900', color: '#0284c7' }}>{totalHomeroomP}</span>
                <span style={{ display: 'block', fontSize: '11px', color: '#64748b' }}>ተገኝተዋል (P)</span>
              </div>
              <div>
                <span style={{ fontSize: '22px', fontWeight: '900', color: '#ef4444' }}>{totalHomeroomA}</span>
                <span style={{ display: 'block', fontSize: '11px', color: '#64748b' }}>ቀሪ (A)</span>
              </div>
              <div>
                <span style={{ fontSize: '22px', fontWeight: '900', color: '#f59e0b' }}>{totalHomeroomL}</span>
                <span style={{ display: 'block', fontSize: '11px', color: '#64748b' }}>አርፍደዋል (L)</span>
              </div>
              <div>
                <span style={{ fontSize: '22px', fontWeight: '900', color: '#8b5cf6' }}>{totalHomeroomE}</span>
                <span style={{ display: 'block', fontSize: '11px', color: '#64748b' }}>በፍቃድ (E)</span>
              </div>
            </div>
          </div>

          <div style={styles.classesGrid}>
            {loadingHomeroom ? (
              <p style={{ textAlign: 'center', padding: '30px', color: '#64748b', gridColumn: '1/-1' }}>የክፍል አቴንዳንስ በማምጣት ላይ...</p>
            ) : classesList.length === 0 ? (
              <p style={{ textAlign: 'center', padding: '30px', color: '#94a3b8', gridColumn: '1/-1' }}>ምንም የተመዘገበ ክፍል የለም።</p>
            ) : (
              classesList.map((cls) => {
                const isSubmitted = submittedClassIds.has(cls.id);
                const attDoc = todayAttendanceDocs.find(d => d.classId === cls.id);
                let p = 0, a = 0, l = 0, e = 0;
                if (attDoc?.records && typeof attDoc.records === 'object') {
                  Object.values(attDoc.records).forEach(v => {
                    if (v === 'P') p++;
                    else if (v === 'A') a++;
                    else if (v === 'L') l++;
                    else if (v === 'E') e++;
                  });
                }

                return (
                  <div key={cls.id} style={isSubmitted ? styles.classCardSubmitted : styles.classCardPending}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <h4 style={{ margin: 0, color: '#0f172a', fontSize: '15px' }}>{cls.name || cls.className}</h4>
                      <span style={isSubmitted ? styles.badgeSubmitted : styles.badgePending}>
                        {isSubmitted ? '✅ ተልኳል' : '⏳ አልተላከም'}
                      </span>
                    </div>
                    <p style={{ margin: '0 0 10px 0', fontSize: '12px', color: '#64748b' }}>
                      የክፍል ሀላፊ: <strong>{cls.homeroomTeacherName || 'አልተመደበም'}</strong>
                    </p>

                    {isSubmitted ? (
                      <div style={styles.classStatsRow}>
                        <span style={{ color: '#10b981', fontWeight: 'bold' }}>{p} ተገኝተዋል</span>
                        <span style={{ color: '#ef4444', fontWeight: 'bold' }}>{a} ቀሪ</span>
                        <span style={{ color: '#f59e0b', fontWeight: 'bold' }}>{l} አርፍደዋል</span>
                        <span style={{ color: '#0284c7', fontWeight: 'bold' }}>{e} ፍቃድ</span>
                      </div>
                    ) : (
                      <p style={{ margin: 0, fontSize: '12px', color: '#ef4444', fontStyle: 'italic' }}>
                        የክፍል ሀላፊው የዛሬውን አቴንዳንስ እስካሁን አልላከም!
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const styles = {
  container: { padding: '20px', fontFamily: 'system-ui, -apple-system, sans-serif' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '2px solid #f1f5f9', paddingBottom: '15px' },
  title: { margin: '0 0 5px 0', color: '#0f172a', fontSize: '20px', fontWeight: '800' },
  subtitle: { margin: 0, color: '#64748b', fontSize: '13px' },
  btnExport: { backgroundColor: '#10b981', color: '#fff', border: 'none', padding: '9px 16px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px' },
  btnRefresh: { backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', padding: '9px 14px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px' },

  tabsNav: { display: 'flex', gap: '10px', marginBottom: '20px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px', flexWrap: 'wrap' },
  tabBtn: { backgroundColor: 'transparent', border: 'none', padding: '8px 16px', borderRadius: '8px', fontWeight: '600', color: '#64748b', cursor: 'pointer', fontSize: '13px' },
  tabBtnActive: { backgroundColor: '#0284c7', color: '#ffffff', border: 'none', padding: '8px 16px', borderRadius: '8px', fontWeight: '700', cursor: 'pointer', fontSize: '13px' },

  metricsGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '15px', marginBottom: '20px' },
  metricCard: { backgroundColor: '#ffffff', padding: '15px', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column' },
  metricLabel: { fontSize: '12px', color: '#64748b', fontWeight: 'bold' },
  metricValue: { fontSize: '26px', fontWeight: '900', margin: '4px 0' },
  metricSub: { fontSize: '11px', color: '#94a3b8' },

  filterBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '15px', flexWrap: 'wrap' },
  filterBtn: { backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', padding: '6px 12px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer', fontWeight: '600', color: '#475569' },
  filterBtnActive: { backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #0f172a', padding: '6px 12px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer', fontWeight: '700' },
  searchInput: { padding: '8px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', width: '280px' },

  tableCard: { backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', overflow: 'hidden' },
  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' },
  theadRow: { backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' },
  th: { padding: '12px 16px', color: '#475569', fontWeight: '700' },
  tr: { borderBottom: '1px solid #f1f5f9' },
  td: { padding: '12px 16px' },

  badgeStudent: { backgroundColor: '#eff6ff', color: '#1d4ed8', padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: '700' },
  badgeStaff: { backgroundColor: '#fef3c7', color: '#b45309', padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: '700' },

  pillOnTime: { backgroundColor: '#dcfce7', color: '#15803d', padding: '4px 10px', borderRadius: '12px', fontSize: '11px', fontWeight: 'bold' },
  pillLate: { backgroundColor: '#fef3c7', color: '#b45309', padding: '4px 10px', borderRadius: '12px', fontSize: '11px', fontWeight: 'bold' },
  pillBlocked: { backgroundColor: '#fee2e2', color: '#b91c1c', padding: '4px 10px', borderRadius: '12px', fontSize: '11px', fontWeight: 'bold' },
  pillPass: { backgroundColor: '#ede9fe', color: '#6d28d9', padding: '4px 10px', borderRadius: '12px', fontSize: '11px', fontWeight: 'bold' },

  sectionContainer: { display: 'flex', flexDirection: 'column', gap: '15px' },
  infoAlert: { backgroundColor: '#eff6ff', borderLeft: '4px solid #3b82f6', padding: '12px 16px', borderRadius: '8px', color: '#1e3a8a', fontSize: '13px' },
  btnUnblock: { backgroundColor: '#10b981', color: '#ffffff', border: 'none', padding: '7px 14px', borderRadius: '6px', fontWeight: 'bold', fontSize: '12px', cursor: 'pointer' },

  splitGrid: { display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '20px' },
  cardForm: { backgroundColor: '#ffffff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' },
  cardInfo: { backgroundColor: '#f8fafc', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' },
  label: { display: 'block', fontSize: '12px', fontWeight: 'bold', color: '#334155', marginBottom: '4px' },
  input: { width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' },
  textarea: { width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' },
  btnPrimary: { backgroundColor: '#0284c7', color: '#ffffff', border: 'none', padding: '12px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '14px', marginTop: '10px' },

  homeroomOverview: { backgroundColor: '#ffffff', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '15px' },
  classesGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '15px' },
  classCardSubmitted: { backgroundColor: '#ffffff', padding: '15px', borderRadius: '10px', border: '1px solid #10b981', borderLeft: '4px solid #10b981' },
  classCardPending: { backgroundColor: '#ffffff', padding: '15px', borderRadius: '10px', border: '1px solid #fed7aa', borderLeft: '4px solid #f97316' },
  badgeSubmitted: { backgroundColor: '#dcfce7', color: '#15803d', padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold' },
  badgePending: { backgroundColor: '#ffedd5', color: '#c2410c', padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold' },
  classStatsRow: { display: 'flex', justifyContent: 'space-between', fontSize: '12px', backgroundColor: '#f8fafc', padding: '6px 8px', borderRadius: '6px' }
};
