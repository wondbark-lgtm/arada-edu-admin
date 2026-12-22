import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Users, UserPlus, Phone, Search, FileSpreadsheet, Edit, Trash2, 
  Key, MessageSquare, AlertTriangle, CheckCircle, Clock, Shield, 
  Heart, Plus, X, Copy, Check, Send, Sparkles, ExternalLink,
  Activity, DollarSign, ChevronRight, ChevronLeft, UserCheck, AlertCircle
} from 'lucide-react';
import { db, realtimeDb } from './firebase';
import { 
  doc, updateDoc, arrayUnion, arrayRemove, deleteDoc, 
  serverTimestamp, setDoc 
} from 'firebase/firestore';
import { ref, push, set, onValue, serverTimestamp as rtdbTimestamp, update } from 'firebase/database';
import * as XLSX from 'xlsx';
import { SecurityService } from './SecurityService';
import { NotificationSender } from './NotificationSender';

export default function DirectorParentsManager({
  parents = [],
  schoolId,
  students = [],
  classes = [],
  directorId = 'director_admin',
  directorName = 'የግቢ ዳይሬክተር',
  schoolName = 'Smart Academy',
  schoolData,
  fetchAllData,
  handleAddUser,
  isSubmitting,
  styles: propStyles
}) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all'); // 'all' | 'has_children' | 'no_children' | 'has_debt' | 'active_app'
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(12); // default 12 per page (clean 3x4 grid)

  // Modals
  const [editingParent, setEditingParent] = useState(null);
  const [isUpdatingParent, setIsUpdatingParent] = useState(false);
  const [linkingParent, setLinkingParent] = useState(null);
  const [studentSearchForLink, setStudentSearchForLink] = useState('');
  
  // Realtime Chat Modal
  const [activeChatParent, setActiveChatParent] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [newChatMessage, setNewChatMessage] = useState('');
  const [isSendingChat, setIsSendingChat] = useState(false);
  const chatBottomRef = useRef(null);

  // Action states
  const [copiedPhone, setCopiedPhone] = useState(null);

  // ─── Realtime Chat Listener when activeChatParent changes ───
  useEffect(() => {
    if (!activeChatParent) return;
    const myId = directorId || 'director_admin';
    const targetParentId = activeChatParent.id || activeChatParent.userId;
    const chatId = [myId, targetParentId].sort().join('_');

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
  }, [activeChatParent, directorId]);

  useEffect(() => {
    if (chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages]);

  // ─── Send Realtime Chat Message to Parent ───
  const handleSendChatMessage = async (presetText = null) => {
    const textToSend = (presetText || newChatMessage).trim();
    if (!textToSend || !activeChatParent) return;

    setIsSendingChat(true);
    try {
      const myId = directorId || 'director_admin';
      const parentId = activeChatParent.id || activeChatParent.userId;
      const chatId = [myId, parentId].sort().join('_');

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
      updates[`userChats/${parentId}/${chatId}`] = {
        contactId: myId,
        contactName: directorName || 'የግቢ ዳይሬክተር',
        lastMessage: textToSend,
        timestamp: rtdbTimestamp(),
        unreadCount: 1
      };
      updates[`userChats/${myId}/${chatId}`] = {
        contactId: parentId,
        contactName: activeChatParent.name || activeChatParent.fullName,
        lastMessage: textToSend,
        timestamp: rtdbTimestamp(),
        unreadCount: 0
      };

      await update(ref(realtimeDb), updates);
      setNewChatMessage('');

      // 🔔 Dispatch Mobile Push & In-App Notification to Parent's Phone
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
        recipientIds: [parentId],
        schoolId: schoolId,
        senderId: myId,
        senderName: directorName || 'የግቢ ዳይሬክተር',
        type: 'chat'
      }).catch(notifErr => console.log("Parent Push notification notice:", notifErr.message));
    } catch (err) {
      console.error(err);
      alert("መልዕክቱን መላክ አልተቻለም!");
    } finally {
      setIsSendingChat(false);
    }
  };

  // ─── Add Parent ───
  const handleRegisterParent = async (e) => {
    e.preventDefault();
    const fName = e.target.fullName.value.trim();
    let phone = e.target.phone.value.trim();
    const secondaryPhone = e.target.secondaryPhone?.value.trim() || '';
    const relationship = e.target.relationship?.value || 'አባት / እናት';
    const address = e.target.address?.value.trim() || '';

    const formatPhone = (p) => {
      if (!p) return "";
      let clean = p.replace(/\s+/g, '');
      if (clean.startsWith('0')) return '+251' + clean.substring(1);
      if (clean.startsWith('9') || clean.startsWith('7')) return '+251' + clean;
      return clean;
    };

    phone = formatPhone(phone);

    const nameRegex = /^[a-zA-Z\u1200-\u137F\s]{2,50}$/; 
    if (!nameRegex.test(fName)) {
      alert("ስህተት: የወላጅ ስም ቁጥር ወይም ልዩ ምልክቶችን መያዝ አይችልም!");
      return;
    }

    const phoneRegex = /^\+251[79]\d{8}$/; 
    if (!phoneRegex.test(phone)) {
      alert("ስህተት: የስልክ ቁጥሩ ትክክል አይደለም! እባክዎ በ 09... ወይም 07... ጀምረው ያስገቡ።");
      return;
    }

    try {
      const uid = `uid_parent_${Math.random().toString(36).substr(2, 9)}`;

      const parentData = {
        userId: uid,
        id: uid, 
        schoolId: schoolId,
        role: 'parent',
        name: fName,
        fullName: fName,
        phone: phone,
        secondaryPhone: secondaryPhone,
        relationship: relationship,
        address: address,
        childrenIds: [],
        failedLoginAttempts: 0,
        accountLockedUntil: null,
        isActive: true,
        lastActive: new Date().toISOString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      await setDoc(doc(db, 'users', uid), parentData);
      e.target.reset();
      setShowAddForm(false);
      fetchAllData && fetchAllData();
      alert(`✅ ወላጅ ${fName} በተሳካ ሁኔታ ተመዝግቧል!\n\n📱 ስልክ: ${phone}\n\nወላጁ በስልክ ቁጥራቸው በ SMS OTP በቀጥታ መግባት ይችላሉ።`);
    } catch (err) {
      console.error(err);
      alert("ወላጁን መመዝገብ አልተቻለም!");
    }
  };

  // ─── Update Parent Profile ───
  const handleUpdateParent = async (e) => {
    e.preventDefault();
    if (!editingParent) return;
    setIsUpdatingParent(true);

    try {
      const parentRef = doc(db, 'users', editingParent.id || editingParent.userId);
      const updatedName = e.target.fullName.value.trim();
      const updatedPhone = e.target.phone.value.trim();
      const secondaryPhone = e.target.secondaryPhone?.value.trim() || '';
      const relationship = e.target.relationship?.value || editingParent.relationship || 'ወላጅ';
      const address = e.target.address?.value.trim() || '';

      await updateDoc(parentRef, {
        name: updatedName,
        fullName: updatedName,
        phone: updatedPhone,
        secondaryPhone: secondaryPhone,
        relationship: relationship,
        address: address,
        updatedAt: serverTimestamp()
      });

      // Update parent phone in linked children
      const linkedChildIds = editingParent.childrenIds || [];
      for (const cid of linkedChildIds) {
        try {
          await updateDoc(doc(db, 'students', cid), {
            parentName: updatedName,
            parentPhone: updatedPhone
          });
        } catch (error) {
          // ignore individual sync errors
        }
      }

      alert("✅ የወላጅ መረጃ በተሳካ ሁኔታ ተስተካክሏል!");
      setEditingParent(null);
      fetchAllData && fetchAllData();
    } catch (err) {
      console.error(err);
      alert("ማስተካከል አልተቻለም!");
    } finally {
      setIsUpdatingParent(false);
    }
  };



  // ─── Link Student to Parent ───
  const handleLinkStudent = async (parent, student) => {
    try {
      const parentId = parent.id || parent.userId;
      // 1. Add to parent's childrenIds
      await updateDoc(doc(db, 'users', parentId), {
        childrenIds: arrayUnion(student.id)
      });

      // 2. Add to student doc
      await updateDoc(doc(db, 'students', student.id), {
        parentId: parentId,
        parentName: parent.name || parent.fullName,
        parentPhone: parent.phone
      });

      alert(`✅ ተማሪ ${student.fullName} ከወላጅ ${parent.name || parent.fullName} ጋር በተሳካ ሁኔታ ተገናኝቷል!`);
      setLinkingParent(null);
      setStudentSearchForLink('');
      fetchAllData && fetchAllData();
    } catch (err) {
      console.error(err);
      alert("ተማሪውን ማገናኘት አልተቻለም!");
    }
  };

  // ─── Unlink Student from Parent ───
  const handleUnlinkStudent = async (parent, studentId, studentName) => {
    const isConfirmed = window.confirm(
      `ማስጠንቀቂያ ⚠️\n\nተማሪ "${studentName}" ከወላጅ "${parent.name || parent.fullName}" አካውንት እንዲላቀቅ እርግጠኛ ነዎት?`
    );
    if (!isConfirmed) return;

    try {
      const parentId = parent.id || parent.userId;
      // 1. Remove from parent
      await updateDoc(doc(db, 'users', parentId), {
        childrenIds: arrayRemove(studentId)
      });

      // 2. Remove parent from student
      await updateDoc(doc(db, 'students', studentId), {
        parentId: null,
        parentName: 'ያልተመደበ',
        parentPhone: ''
      });

      alert(`✅ ተማሪ ${studentName} ተላቋል!`);
      fetchAllData && fetchAllData();
    } catch (err) {
      console.error(err);
      alert("ተማሪውን ማላቀቅ አልተቻለም!");
    }
  };

  // ─── Delete Parent ───
  const handleDeleteParent = async (parent) => {
    const parentId = parent.id || parent.userId;
    const pName = parent.name || parent.fullName;
    const isConfirmed = window.confirm(
      `⚠️ ማስጠንቀቂያ!\n\nወላጅ: "${pName}" ሙሉ ለሙሉ እንዲሰረዝ እርግጠኛ ነዎት?\n\nይህ እርምጃ የወላጁን የሞባይል አፕ አካውንት ያጠፋል።`
    );
    if (!isConfirmed) return;

    try {
      await deleteDoc(doc(db, 'users', parentId));
      alert(`✅ ወላጅ ${pName} ተሰርዟል!`);
      fetchAllData && fetchAllData();
    } catch (err) {
      console.error(err);
      alert("ወላጁን መሰረዝ አልተቻለም!");
    }
  };

  // ─── Export Parents Directory to Excel ───
  const handleExportParentsToExcel = () => {
    if (!parents || parents.length === 0) {
      alert("የሚወጣ የወላጅ ዳታ የለም!");
      return;
    }

    const dataToExport = filteredParents.map((p, idx) => {
      const parentId = p.id || p.userId;
      const linkedStudents = students.filter(s => 
        (p.childrenIds || []).includes(s.id) || s.parentId === parentId
      );
      const childrenInfo = linkedStudents.map(s => {
        const cls = classes.find(c => c.id === s.classId);
        return `${s.fullName} (${cls ? cls.className : 'ክፍል የለም'})`;
      }).join(', ') || 'የለም';

      const totalFamilyDebt = linkedStudents.reduce((sum, s) => sum + (s.fees?.totalDebt || 0), 0);

      return {
        "ተ.ቁ": idx + 1,
        "የወላጅ ስም": p.name || p.fullName,
        "ዋና ስልክ": p.phone,
        "ተጠባባቂ ስልክ": p.secondaryPhone || "N/A",
        "ዝምድና": p.relationship || "ወላጅ",
        "የተገናኙ ልጆች ብዛት": linkedStudents.length,
        "የልጆች ዝርዝር እና ክፍል": childrenInfo,
        "ጠቅላላ የቤተሰብ ዕዳ (ብር)": totalFamilyDebt,
        "የመኖሪያ አድራሻ": p.address || "N/A",
        "የመለያ ID": parentId
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Parents_Directory");
    XLSX.writeFile(workbook, `Parents_Directory_${new Date().toISOString().slice(0,10)}.xlsx`);
  };

  // ─── Filtered Parents List ───
  const filteredParents = useMemo(() => {
    return parents.filter(p => {
      const search = searchTerm.toLowerCase();
      const parentId = p.id || p.userId;
      const linkedChildren = students.filter(s => 
        (p.childrenIds || []).includes(s.id) || s.parentId === parentId
      );

      // Search matching parent name, phone, or any of their children's names
      const matchesSearch = !searchTerm || 
        (p.name && p.name.toLowerCase().includes(search)) ||
        (p.fullName && p.fullName.toLowerCase().includes(search)) ||
        (p.phone && p.phone.includes(searchTerm)) ||
        linkedChildren.some(c => c.fullName?.toLowerCase().includes(search));

      // Filters
      const totalFamilyDebt = linkedChildren.reduce((sum, s) => sum + (s.fees?.totalDebt || 0), 0);
      const hasChildren = linkedChildren.length > 0;

      const matchesFilter = filterType === 'all' ||
        (filterType === 'has_children' && hasChildren) ||
        (filterType === 'no_children' && !hasChildren) ||
        (filterType === 'has_debt' && totalFamilyDebt > 0) ||
        (filterType === 'active_app' && (p.lastActive || p.isActive));

      return matchesSearch && matchesFilter;
    });
  }, [parents, students, searchTerm, filterType]);

  // ─── Pagination Calculations ───
  const totalPages = useMemo(() => {
    if (itemsPerPage === -1) return 1;
    return Math.max(1, Math.ceil(filteredParents.length / itemsPerPage));
  }, [filteredParents.length, itemsPerPage]);

  const paginatedParents = useMemo(() => {
    if (itemsPerPage === -1) return filteredParents;
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredParents.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredParents, currentPage, itemsPerPage]);

  // ─── Metrics HUD ───
  const metrics = useMemo(() => {
    const totalParents = parents.length;
    let parentsWithChildren = 0;
    let parentsWithDebt = 0;
    let totalFamilyDebtAmount = 0;

    parents.forEach(p => {
      const parentId = p.id || p.userId;
      const linked = students.filter(s => (p.childrenIds || []).includes(s.id) || s.parentId === parentId);
      if (linked.length > 0) parentsWithChildren++;
      const debt = linked.reduce((sum, s) => sum + (s.fees?.totalDebt || 0), 0);
      if (debt > 0) {
        parentsWithDebt++;
        totalFamilyDebtAmount += debt;
      }
    });

    const unlinkedParents = totalParents - parentsWithChildren;
    return { totalParents, parentsWithChildren, parentsWithDebt, totalFamilyDebtAmount, unlinkedParents };
  }, [parents, students]);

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
              የወላጆች እና የቤተሰብ ማስተዳደሪያ ማዕከል (Parents & Family Command Center)
            </h2>
          </div>
          <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
            የወላጆች ዝርዝር፣ የልጆች ትስስር፣ የቤተሰብ የክፍያ ሁኔታ፣ የሞባይል አፕሊኬሽን ክትትል እና የቀጥታ ቻት መላኪያ
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            onClick={handleExportParentsToExcel}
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
            <span>Excel አውርድ (Directory)</span>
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
            <span>{showAddForm ? 'ቅጹን ዝጋ' : '+ አዲስ ወላጅ መዝግብ'}</span>
          </button>
        </div>
      </div>

      {/* ─── Metric HUD Cards ─── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: '16px',
        marginBottom: '24px'
      }}>
        <div style={styles.hudCard}>
          <div style={{ ...styles.hudIconBox, backgroundColor: '#eff6ff', color: '#0284c7' }}>
            <Users size={22} />
          </div>
          <div>
            <div style={styles.hudLabel}>ጠቅላላ ወላጆች</div>
            <div style={styles.hudValue}>{metrics.totalParents} <span style={styles.hudSub}>ወላጆች</span></div>
          </div>
        </div>

        <div style={styles.hudCard}>
          <div style={{ ...styles.hudIconBox, backgroundColor: '#f0fdf4', color: '#16a34a' }}>
            <UserCheck size={22} />
          </div>
          <div>
            <div style={styles.hudLabel}>ልጅ የተገናኘላቸው</div>
            <div style={styles.hudValue}>
              {metrics.parentsWithChildren} <span style={styles.hudSub}>/ {metrics.totalParents}</span>
            </div>
          </div>
        </div>

        <div style={styles.hudCard}>
          <div style={{ ...styles.hudIconBox, backgroundColor: '#fffbeb', color: '#d97706' }}>
            <DollarSign size={22} />
          </div>
          <div>
            <div style={styles.hudLabel}>የክፍያ ዕዳ ያለባቸው ቤተሰቦች</div>
            <div style={styles.hudValue}>
              {metrics.parentsWithDebt} <span style={{ fontSize: '12px', fontWeight: '600', color: '#d97706' }}>({metrics.totalFamilyDebtAmount.toLocaleString()} ብር)</span>
            </div>
          </div>
        </div>

        <div style={styles.hudCard}>
          <div style={{ ...styles.hudIconBox, backgroundColor: metrics.unlinkedParents > 0 ? '#fef2f2' : '#f8fafc', color: metrics.unlinkedParents > 0 ? '#dc2626' : '#94a3b8' }}>
            <AlertCircle size={22} />
          </div>
          <div>
            <div style={styles.hudLabel}>ልጅ ያልተገናኘላቸው</div>
            <div style={{ fontSize: '20px', fontWeight: '800', color: metrics.unlinkedParents > 0 ? '#dc2626' : '#0f172a' }}>
              {metrics.unlinkedParents} <span style={styles.hudSub}>ወላጆች</span>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Collapsible Parent Registration Form ─── */}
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
              አዲስ ወላጅ መመዝገቢያ ቅጽ (Register Parent Profile)
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold' }}
            >
              ዝጋ ✕
            </button>
          </div>

          <form onSubmit={handleRegisterParent} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '18px' }}>
            <div>
              <label style={styles.inputLabel}>የወላጅ ሙሉ ስም *</label>
              <input name="fullName" type="text" placeholder="ምሳሌ፡ አቶ አበበ ከበደ" required style={styles.input} />
            </div>

            <div>
              <label style={styles.inputLabel}>ዋና ስልክ ቁጥር (Mobile Login) *</label>
              <input name="phone" type="text" placeholder="09... ወይም +251..." required style={styles.input} />
            </div>

            <div>
              <label style={styles.inputLabel}>ተጠባባቂ ስልክ (Secondary Phone)</label>
              <input name="secondaryPhone" type="text" placeholder="አማራጭ ስልክ" style={styles.input} />
            </div>

            <div>
              <label style={styles.inputLabel}>ዝምድና (Relationship)</label>
              <select name="relationship" style={styles.input}>
                <option value="አባት">አባት (Father)</option>
                <option value="እናት">እናት (Mother)</option>
                <option value="ህጋዊ ሞግዚት">ህጋዊ ሞግዚት (Guardian)</option>
                <option value="አያት">አያት (Grandparent)</option>
              </select>
            </div>

            <div style={{ gridColumn: '1 / -1' }}>
              <label style={styles.inputLabel}>የመኖሪያ አድራሻ (Residential Address)</label>
              <input name="address" type="text" placeholder="ክፍለ ከተማ፣ ወረዳ፣ የቤት ቁጥር" style={styles.input} />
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
                <span>{isSubmitting ? 'በመመዝገብ ላይ...' : 'ወላጁን መዝግብ እና ፒን ፍጠር'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ─── Search & Multi-Filter Control Bar ─── */}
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
              placeholder="በወላጅ ስም፣ ስልክ ወይም በልጅ ስም ይፈልጉ..." 
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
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
            {searchTerm && (
              <button
                onClick={() => {
                  setSearchTerm('');
                  setCurrentPage(1);
                }}
                style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
              >
                ✕
              </button>
            )}
          </div>

          <select
            value={filterType}
            onChange={(e) => {
              setFilterType(e.target.value);
              setCurrentPage(1);
            }}
            style={{ padding: '9px 12px', borderRadius: '9px', border: '1px solid #cbd5e1', fontSize: '13px', outline: 'none', backgroundColor: '#ffffff', cursor: 'pointer' }}
          >
            <option value="all">ሁሉም ወላጆች (All Parents)</option>
            <option value="has_children">👨‍👧‍👦 ልጅ የተገናኘላቸው (Linked)</option>
            <option value="no_children">⚠️ ልጅ ያልተገናኘላቸው (Unlinked)</option>
            <option value="has_debt">💰 የክፍያ ዕዳ ያለባቸው (With Debt)</option>
            <option value="active_app">📱 የሞባይል አፕ ተጠቃሚዎች (Active in App)</option>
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
          <span>የተገኙ፡ <strong style={{ color: '#0f172a' }}>{filteredParents.length}</strong> ወላጆች</span>
          {totalPages > 1 && (
            <span style={{ backgroundColor: '#f1f5f9', padding: '3px 8px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', color: '#475569' }}>
              ገጽ {currentPage}/{totalPages}
            </span>
          )}
        </div>
      </div>

      {/* ─── Parents & Family Profile Cards Grid ─── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
        gap: '20px',
        marginBottom: '28px'
      }}>
        {filteredParents.length === 0 ? (
          <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '50px', backgroundColor: '#ffffff', borderRadius: '16px', border: '1px dashed #cbd5e1', color: '#94a3b8' }}>
            ምንም የተመዘገበ ወላጅ አልተገኘም። ከላይ «+ አዲስ ወላጅ መዝግብ» የሚለውን ይጫኑ።
          </div>
        ) : (
          paginatedParents.map((parent) => {
            const parentId = parent.id || parent.userId;
            const linkedChildren = students.filter(s => 
              (parent.childrenIds || []).includes(s.id) || s.parentId === parentId
            );
            const totalFamilyDebt = linkedChildren.reduce((sum, s) => sum + (s.fees?.totalDebt || 0), 0);

            return (
              <div 
                key={parentId}
                style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '16px',
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 4px 16px -4px rgba(15, 23, 42, 0.05)',
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease'
                }}
              >
                <div>
                  {/* Card Header: Parent Info & Action Icons */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{
                        width: '46px',
                        height: '46px',
                        borderRadius: '14px',
                        backgroundColor: '#eff6ff',
                        color: '#0284c7',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '18px',
                        fontWeight: '800'
                      }}>
                        {parent.name ? parent.name.charAt(0).toUpperCase() : 'P'}
                      </div>

                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                            {parent.name || parent.fullName}
                          </h3>
                          <span style={{ 
                            fontSize: '11px', 
                            fontWeight: '700', 
                            color: '#0284c7', 
                            backgroundColor: '#eff6ff', 
                            padding: '2px 7px', 
                            borderRadius: '6px' 
                          }}>
                            {parent.relationship || 'ወላጅ'}
                          </span>
                        </div>

                        {/* Phone with call link */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                          <a 
                            href={`tel:${parent.phone}`}
                            style={{ color: '#0284c7', textDecoration: 'none', fontSize: '12.5px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '4px' }}
                          >
                            <Phone size={13} /> {parent.phone}
                          </a>
                          
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(parent.phone);
                              setCopiedPhone(parentId);
                              setTimeout(() => setCopiedPhone(null), 2000);
                            }}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#94a3b8' }}
                            title="ስልክ ቁጥር ኮፒ አድርግ"
                          >
                            {copiedPhone === parentId ? <Check size={13} color="#16a34a" /> : <Copy size={13} />}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        onClick={() => setEditingParent(parent)}
                        style={styles.iconBtn}
                        title="መረጃ አሻሽል"
                      >
                        <Edit size={14} color="#f59e0b" />
                      </button>

                      <button
                        onClick={() => handleDeleteParent(parent)}
                        style={styles.iconBtn}
                        title="ወላጅ ሰርዝ"
                      >
                        <Trash2 size={14} color="#ef4444" />
                      </button>
                    </div>
                  </div>

                  {/* App Follow-up & Engagement Pill */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    backgroundColor: '#f8fafc',
                    borderRadius: '10px',
                    border: '1px solid #f1f5f9',
                    marginBottom: '14px',
                    fontSize: '12px'
                  }}>
                    <span style={{ color: '#64748b', fontWeight: '600' }}>የሞባይል አፕ ክትትል፡</span>
                    <span style={{ 
                      fontWeight: '800', 
                      color: parent.lastActive ? '#16a34a' : '#d97706',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: parent.lastActive ? '#16a34a' : '#d97706' }} />
                      {parent.lastActive ? '🟢 ንቁ ተከታታይ' : '🟡 መካከለኛ ክትትል'}
                    </span>
                  </div>

                  {/* Linked Children Roster in this Family */}
                  <div style={{ marginBottom: '14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '12px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>
                        የተገናኙ ልጆች ({linkedChildren.length})፡
                      </span>

                      <button
                        onClick={() => { setLinkingParent(parent); setStudentSearchForLink(''); }}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#0284c7',
                          fontSize: '12px',
                          fontWeight: '800',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '3px'
                        }}
                      >
                        <Plus size={13} /> ልጅ አገናኝ
                      </button>
                    </div>

                    {linkedChildren.length === 0 ? (
                      <div style={{ padding: '12px', backgroundColor: '#fef2f2', borderRadius: '10px', border: '1px dashed #fecaca', fontSize: '12px', color: '#dc2626', textAlign: 'center' }}>
                        ⚠️ እስካሁን ምንም ልጅ አልተገናኘለትም። ከላይ «ልጅ አገናኝ» የሚለውን ይጫኑ።
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {linkedChildren.map(child => {
                          const cls = classes.find(c => c.id === child.classId);
                          const childDebt = child.fees?.totalDebt || 0;
                          return (
                            <div 
                              key={child.id}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '8px 12px',
                                backgroundColor: '#f8fafc',
                                borderRadius: '10px',
                                border: '1px solid #e2e8f0',
                                fontSize: '12px'
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <div style={{
                                  width: '28px',
                                  height: '28px',
                                  borderRadius: '8px',
                                  backgroundColor: '#e2e8f0',
                                  backgroundImage: `url(${child.photoUrl || 'https://cdn-icons-png.flaticon.com/512/149/149071.png'})`,
                                  backgroundSize: 'cover'
                                }} />
                                <div>
                                  <strong style={{ color: '#0f172a', display: 'block' }}>{child.fullName}</strong>
                                  <span style={{ fontSize: '11px', color: '#64748b' }}>
                                    Grade {cls ? `${cls.gradeLevel} - ${cls.section}` : child.currentGrade}
                                  </span>
                                </div>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {childDebt > 0 ? (
                                  <span style={{ fontSize: '11px', fontWeight: '800', color: '#b45309', backgroundColor: '#fef3c7', padding: '2px 6px', borderRadius: '4px' }}>
                                    {childDebt.toLocaleString()} ብር ዕዳ
                                  </span>
                                ) : (
                                  <span style={{ fontSize: '11px', fontWeight: '700', color: '#16a34a', backgroundColor: '#dcfce7', padding: '2px 6px', borderRadius: '4px' }}>
                                    ከፍሏል
                                  </span>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleUnlinkStudent(parent, child.id, child.fullName)}
                                  style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '2px', fontSize: '13px' }}
                                  title="ልጁን ከወላጅ አላቅቅ"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Family Financial Status */}
                  <div style={{
                    padding: '10px 14px',
                    borderRadius: '10px',
                    backgroundColor: totalFamilyDebt > 0 ? '#fffbeb' : '#f0fdf4',
                    border: totalFamilyDebt > 0 ? '1px solid #fde68a' : '1px solid #bbf7d0',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '14px',
                    fontSize: '12.5px'
                  }}>
                    <span style={{ color: totalFamilyDebt > 0 ? '#92400e' : '#166534', fontWeight: '700' }}>
                      ጠቅላላ የቤተሰብ ቀሪ ዕዳ፡
                    </span>
                    <strong style={{ fontSize: '14px', color: totalFamilyDebt > 0 ? '#b45309' : '#15803d' }}>
                      {totalFamilyDebt > 0 ? `${totalFamilyDebt.toLocaleString()} ብር` : '✅ ዕዳ የለበትም'}
                    </strong>
                  </div>
                </div>

                {/* Bottom Card Action Bar */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '8px',
                  borderTop: '1px solid #f1f5f9',
                  paddingTop: '12px'
                }}>
                  {/* Chat with Parent (Community Hub Integration) */}
                  <button
                    onClick={() => setActiveChatParent(parent)}
                    style={{
                      padding: '8px 12px',
                      backgroundColor: '#eff6ff',
                      color: '#0284c7',
                      border: '1px solid #bfdbfe',
                      borderRadius: '8px',
                      fontSize: '12.5px',
                      fontWeight: '800',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                    title="በሞባይል አፑ የኮሚኒቲ ቻት መልዕክት ይላኩ"
                  >
                    <MessageSquare size={14} />
                    <span>💬 ቻት ላክ</span>
                  </button>
                </div>

              </div>
            );
          })
        )}
      </div>

      {/* ─── Bottom Pagination Controls ─── */}
      {filteredParents.length > 0 && (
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
              <span>ሁሉንም <strong>{filteredParents.length}</strong> ወላጆች እያሳየ ነው</span>
            ) : (
              <span>
                ከ <strong>{filteredParents.length}</strong> ወላጆች ውስጥ{' '}
                <strong style={{ color: '#0f172a' }}>
                  {(currentPage - 1) * itemsPerPage + 1} - {Math.min(currentPage * itemsPerPage, filteredParents.length)}
                </strong>{' '}
                እያሳየ ነው (ገጽ <strong style={{ color: '#0284c7' }}>{currentPage}</strong> ከ <strong>{totalPages}</strong>)
              </span>
            )}
          </div>

          {totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {/* Previous Page Button */}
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

              {/* Numbered Page Buttons */}
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter(pageNum => {
                  return (
                    pageNum === 1 ||
                    pageNum === totalPages ||
                    Math.abs(pageNum - currentPage) <= 2
                  );
                })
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

              {/* Next Page Button */}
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

      {/* ─── Integrated Community Realtime Chat Modal ─── */}
      {activeChatParent && (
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
                <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800', fontSize: '15px' }}>
                  💬
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: '800' }}>
                    {activeChatParent.name || activeChatParent.fullName}
                  </h3>
                  <span style={{ fontSize: '11px', color: '#bae6fd' }}>
                    📱 {activeChatParent.phone} • የሞባይል አፕ ኮሚኒቲ ቻት
                  </span>
                </div>
              </div>

              <button
                onClick={() => setActiveChatParent(null)}
                style={{ background: 'none', border: 'none', color: '#ffffff', fontSize: '18px', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            {/* Quick Template Pills */}
            <div style={{ padding: '8px 16px', backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', gap: '6px', overflowX: 'auto', whiteSpace: 'nowrap' }}>
              <button
                onClick={() => handleSendChatMessage('ሰላም ወላጅ፣ የተማሪው የዚህ ሳምንት አቴንዳንስ ቀንሷል፤ እባክዎ በትምህርት ቤቱ ቢሮ ያነጋግሩን።')}
                style={styles.templatePill}
              >
                ⏱️ የአቴንዳንስ ማሳሰቢያ
              </button>
              <button
                onClick={() => handleSendChatMessage('ሰላም ወላጅ፣ የዚህ ወር የትምህርት ክፍያ መክፈያ ጊዜ ደርሷል፤ እባክዎ ክፍያዎን ያጠናቁ።')}
                style={styles.templatePill}
              >
                💰 የክፍያ ማስታወሻ
              </button>
              <button
                onClick={() => handleSendChatMessage('ሰላም ወላጅ፣ በመጪው ቅዳሜ የወላጆች አስቸኳይ ስብሰባ ስላለ በአካል እንዲገኙ እንጠይቃለን።')}
                style={styles.templatePill}
              >
                📅 የስብሰባ ጥሪ
              </button>
            </div>

            {/* Chat Messages Body */}
            <div style={{ flex: 1, padding: '16px', overflowY: 'auto', backgroundColor: '#f1f5f9', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {chatMessages.length === 0 ? (
                <div style={{ margin: 'auto', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>
                  👋 እስካሁን ምንም የተላከ መልዕክት የለም። ከታች መልዕክት ይፃፉ ወይም ከላይ ካሉት ፈጣን ቴምፕሌቶች አንዱን ይጫኑ።
                </div>
              ) : (
                chatMessages.map(msg => {
                  const isDirector = msg.senderId === (directorId || 'director_admin');
                  return (
                    <div 
                      key={msg.id}
                      style={{
                        alignSelf: isDirector ? 'flex-end' : 'flex-start',
                        maxWidth: '80%',
                        padding: '10px 14px',
                        borderRadius: isDirector ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                        backgroundColor: isDirector ? '#0284c7' : '#ffffff',
                        color: isDirector ? '#ffffff' : '#0f172a',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                        fontSize: '13px',
                        lineHeight: '1.4'
                      }}
                    >
                      <div>{msg.text}</div>
                      <div style={{ 
                        fontSize: '9.5px', 
                        color: isDirector ? '#bae6fd' : '#94a3b8', 
                        textAlign: 'right', 
                        marginTop: '4px' 
                      }}>
                        {msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'አሁን'}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatBottomRef} />
            </div>

            {/* Chat Input Bar */}
            <form 
              onSubmit={(e) => { e.preventDefault(); handleSendChatMessage(); }}
              style={{ padding: '12px 16px', backgroundColor: '#ffffff', borderTop: '1px solid #e2e8f0', display: 'flex', gap: '8px' }}
            >
              <input 
                type="text" 
                placeholder="ለወላጁ መልዕክት ይፃፉ..." 
                value={newChatMessage}
                onChange={(e) => setNewChatMessage(e.target.value)}
                style={{ ...styles.input, flex: 1, borderRadius: '24px', padding: '10px 16px' }}
              />
              <button
                type="submit"
                disabled={isSendingChat || !newChatMessage.trim()}
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '50%',
                  backgroundColor: '#0284c7',
                  color: 'white',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 2px 6px rgba(2, 132, 199, 0.3)'
                }}
              >
                <Send size={16} />
              </button>
            </form>

          </div>
        </div>
      )}

      {/* ─── Child Linker Modal ─── */}
      {linkingParent && (
        <div style={styles.modalBackdrop}>
          <div style={{ ...styles.modalContainer, maxWidth: '520px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '16.5px', fontWeight: '800', color: '#0f172a' }}>
                  🔗 ልጅ ከወላጅ ጋር ማገናኛ
                </h3>
                <span style={{ fontSize: '12px', color: '#64748b' }}>
                  ወላጅ፡ <strong>{linkingParent.name || linkingParent.fullName}</strong>
                </span>
              </div>
              <button 
                onClick={() => setLinkingParent(null)} 
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '18px', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <div style={{ marginBottom: '14px' }}>
              <input 
                type="text" 
                placeholder="የተማሪውን ስም ወይም ID ይፈልጉ..." 
                value={studentSearchForLink}
                onChange={(e) => setStudentSearchForLink(e.target.value)}
                style={styles.input}
              />
            </div>

            <div style={{ maxHeight: '280px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {students.filter(s => {
                const search = studentSearchForLink.toLowerCase();
                return !studentSearchForLink || 
                  s.fullName?.toLowerCase().includes(search) || 
                  s.id?.toLowerCase().includes(search);
              }).slice(0, 15).map(student => {
                const cls = classes.find(c => c.id === student.classId);
                const isAlreadyLinked = (linkingParent.childrenIds || []).includes(student.id);

                return (
                  <div 
                    key={student.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '10px 14px',
                      backgroundColor: isAlreadyLinked ? '#f0fdf4' : '#f8fafc',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12.5px'
                    }}
                  >
                    <div>
                      <strong style={{ color: '#0f172a' }}>{student.fullName}</strong>
                      <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>
                        ID: {student.id} • Grade {cls ? `${cls.gradeLevel} - ${cls.section}` : student.currentGrade}
                      </span>
                    </div>

                    {isAlreadyLinked ? (
                      <span style={{ fontSize: '11px', fontWeight: '800', color: '#16a34a' }}>
                        ✅ ተገናኝቷል
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleLinkStudent(linkingParent, student)}
                        style={{
                          padding: '6px 12px',
                          backgroundColor: '#0284c7',
                          color: 'white',
                          border: 'none',
                          borderRadius: '6px',
                          fontWeight: '800',
                          fontSize: '11.5px',
                          cursor: 'pointer'
                        }}
                      >
                        + አገናኝ
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: '16px', textAlign: 'right' }}>
              <button
                onClick={() => setLinkingParent(null)}
                style={{ padding: '8px 16px', backgroundColor: '#f1f5f9', color: '#475569', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}
              >
                ዝጋ (Close)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Edit Parent Profile Modal ─── */}
      {editingParent && (
        <div style={styles.modalBackdrop}>
          <div style={{ ...styles.modalContainer, maxWidth: '520px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Edit size={18} /> የወላጅ መረጃ ማስተካከያ (Edit Parent)
              </h3>
              <button 
                onClick={() => setEditingParent(null)} 
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '18px', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdateParent} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={styles.inputLabel}>የወላጅ ሙሉ ስም *</label>
                <input name="fullName" type="text" defaultValue={editingParent.name || editingParent.fullName} required style={styles.input} />
              </div>

              <div>
                <label style={styles.inputLabel}>ዋና ስልክ ቁጥር *</label>
                <input name="phone" type="text" defaultValue={editingParent.phone} required style={styles.input} />
              </div>

              <div>
                <label style={styles.inputLabel}>ተጠባባቂ ስልክ (Secondary Phone)</label>
                <input name="secondaryPhone" type="text" defaultValue={editingParent.secondaryPhone || ''} style={styles.input} />
              </div>

              <div>
                <label style={styles.inputLabel}>ዝምድና (Relationship)</label>
                <select name="relationship" defaultValue={editingParent.relationship || 'አባት'} style={styles.input}>
                  <option value="አባት">አባት (Father)</option>
                  <option value="እናት">እናት (Mother)</option>
                  <option value="ህጋዊ ሞግዚት">ህጋዊ ሞግዚት (Guardian)</option>
                  <option value="አያት">አያት (Grandparent)</option>
                </select>
              </div>

              <div>
                <label style={styles.inputLabel}>የመኖሪያ አድራሻ</label>
                <input name="address" type="text" defaultValue={editingParent.address || ''} style={styles.input} />
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setEditingParent(null)}
                  style={{ flex: 1, padding: '11px', backgroundColor: '#f1f5f9', color: '#475569', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  ሰርዝ
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingParent}
                  style={{ flex: 2, padding: '11px', backgroundColor: '#f59e0b', color: 'white', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  {isUpdatingParent ? 'በማስተካከል ላይ...' : 'መረጃውን አስተካክል (Save)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

// ─── Styles Object ───
const styles = {
  hudCard: {
    backgroundColor: '#ffffff',
    borderRadius: '14px',
    padding: '16px 20px',
    border: '1px solid #e2e8f0',
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
    boxShadow: '0 2px 6px rgba(0,0,0,0.02)'
  },
  hudIconBox: {
    width: '44px',
    height: '44px',
    borderRadius: '12px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  hudLabel: {
    fontSize: '11.5px',
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase'
  },
  hudValue: {
    fontSize: '20px',
    fontWeight: '800',
    color: '#0f172a'
  },
  hudSub: {
    fontSize: '12px',
    fontWeight: '600',
    color: '#94a3b8'
  },
  inputLabel: {
    fontSize: '11.5px',
    fontWeight: '700',
    color: '#475569',
    display: 'block',
    marginBottom: '4px'
  },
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
  iconBtn: {
    padding: '6px 10px',
    backgroundColor: '#f8fafc',
    border: '1px solid #e2e8f0',
    borderRadius: '8px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  templatePill: {
    padding: '4px 10px',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    borderRadius: '16px',
    fontSize: '11px',
    fontWeight: '700',
    color: '#334155',
    cursor: 'pointer',
    flexShrink: 0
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
    padding: '26px',
    width: '100%',
    maxHeight: '90vh',
    overflowY: 'auto',
    boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
    animation: 'fadeIn 0.2s ease-out'
  }
};