import React, { useState, useMemo } from 'react';
import { 
  GraduationCap, Plus, Edit, Trash2, Users, BookOpen, Clock, 
  Calendar, CheckCircle, AlertTriangle, Search, FileSpreadsheet,
  X, MapPin, Building, UserCheck, Shield, ChevronRight, Sparkles,
  Award, Eye, Printer
} from 'lucide-react';
import { db } from './firebase';
import { 
  doc, setDoc, updateDoc, arrayUnion, arrayRemove, getDoc, 
  deleteDoc, serverTimestamp 
} from 'firebase/firestore';
import * as XLSX from 'xlsx';

export default function ClassManager({ 
  schoolId, 
  classes = [], 
  teachers = [], 
  students = [], 
  fetchAllData,
  schoolData,
  schoolName = 'Smart Academy'
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Edit Class State
  const [editingClass, setEditingClass] = useState(null);
  const [isUpdatingClass, setIsUpdatingClass] = useState(false);

  // Class Roster Modal State
  const [selectedClassForRoster, setSelectedClassForRoster] = useState(null);

  // Timetable Modal State
  const [selectedClassForTimetable, setSelectedClassForTimetable] = useState(null);
  const [isSavingTimetable, setIsSavingTimetable] = useState(false);

  // Filters
  const [searchFilter, setSearchFilter] = useState('');
  const [gradeFilter, setGradeFilter] = useState('all');

  // Subject Assignment State
  const [selectedAssignmentClass, setSelectedAssignmentClass] = useState('');
  const [selectedSubjectCategory, setSelectedSubjectCategory] = useState('all');
  const [customSubjectName, setCustomSubjectName] = useState('');

  // ─── Standard Ethiopian Curriculum Subjects ───
  const curriculumSubjects = [
    // Languages
    { name: 'Amharic', labelAm: 'አማርኛ (Amharic)', category: 'languages', core: true },
    { name: 'English', labelAm: 'እንግሊዘኛ (English)', category: 'languages', core: true },
    { name: 'Afaan Oromoo', labelAm: 'አፋን ኦሮሞ (Afaan Oromoo)', category: 'languages', core: false },
    { name: 'Tigrigna', labelAm: 'ትግርኛ (Tigrigna)', category: 'languages', core: false },

    // Natural Sciences
    { name: 'Mathematics', labelAm: 'ሒሳብ (Mathematics)', category: 'sciences', core: true },
    { name: 'General Science', labelAm: 'አጠቃላይ ሳይንስ (General Science)', category: 'sciences', core: true },
    { name: 'Physics', labelAm: 'ፊዚክስ (Physics)', category: 'sciences', core: true },
    { name: 'Chemistry', labelAm: 'ኬሚስትሪ (Chemistry)', category: 'sciences', core: true },
    { name: 'Biology', labelAm: 'ባዮሎጂ (Biology)', category: 'sciences', core: true },

    // Social Sciences
    { name: 'Social Studies', labelAm: 'ህብረተሰብ ሳይንስ (Social Studies)', category: 'social', core: true },
    { name: 'Citizenship', labelAm: 'ዜግነት (Citizenship)', category: 'social', core: true },
    { name: 'History', labelAm: 'ታሪክ (History)', category: 'social', core: false },
    { name: 'Geography', labelAm: 'ጂኦግራፊ (Geography)', category: 'social', core: false },
    { name: 'Economics', labelAm: 'ኢኮኖሚክስ (Economics)', category: 'social', core: false },

    // Technical & Practical
    { name: 'Information Technology', labelAm: 'ኢንፎርሜሽን ቴክኖሎጂ (IT)', category: 'technical', core: true },
    { name: 'Career & Technical (CTE)', labelAm: 'የሙያና ቴክኒክ (CTE)', category: 'technical', core: false },
    { name: 'Physical Education', labelAm: 'ስፖርት (Physical Education)', category: 'practical', core: false },
    { name: 'Performing Arts', labelAm: 'ስነ-ጥበብ (Visual & Performing Arts)', category: 'practical', core: false }
  ];

  // ─── 1. Create New Class ───
  const handleAddClass = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    
    const grade = e.target.grade.value;
    const section = e.target.section.value.trim().toUpperCase();
    const classId = `class_${grade}${section}_${Math.random().toString(36).substr(2, 6)}`.toUpperCase();
    const teacherId = e.target.teacher.value;
    const selectedTeacher = teachers.find(t => t.id === teacherId);
    const academicYear = e.target.academicYear.value || schoolData?.academicYear || "2018 ዓ.ም";

    try {
      await setDoc(doc(db, 'classes', classId), {
        classId: classId,
        id: classId,
        schoolId: schoolId,
        gradeLevel: parseInt(grade),
        section: section,
        className: `Grade ${grade} - Section ${section}`,
        classNameAmharic: `${grade}ኛ ክፍል - ${section}`,
        homeroomTeacherId: teacherId || "",
        homeroomTeacherName: selectedTeacher ? selectedTeacher.name : "ያልተመደበ (Unassigned)",
        academicYear: academicYear,
        roomNumber: e.target.roomNumber.value || "",
        building: e.target.building.value || "Main Building",
        floor: parseInt(e.target.floor.value) || 1,
        totalStudents: 0,
        maxCapacity: parseInt(e.target.maxCapacity.value) || 40,
        studentList: [], 
        subjects: [],
        weeklySchedule: {},
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      
      e.target.reset(); 
      setShowCreateForm(false);
      fetchAllData && fetchAllData(); 
      alert(`🎉 ${grade}ኛ ክፍል - ${section} በተሳካ ሁኔታ ተፈጥሯል!`);
    } catch (error) {
      console.error(error);
      alert('ክፍል መፍጠር አልተቻለም!');
    }
    setIsSubmitting(false); 
  };

  // ─── 2. Update Existing Class ───
  const handleUpdateClass = async (e) => {
    e.preventDefault();
    setIsUpdatingClass(true);
    
    try {
      const classRef = doc(db, 'classes', editingClass.classId || editingClass.id);
      
      const grade = e.target.grade.value;
      const section = e.target.section.value.trim().toUpperCase();
      const teacherId = e.target.teacher.value;
      const selectedTeacher = teachers.find(t => t.id === teacherId);

      await updateDoc(classRef, {
        gradeLevel: parseInt(grade),
        section: section,
        className: `Grade ${grade} - Section ${section}`,
        classNameAmharic: `${grade}ኛ ክፍል - ${section}`,
        homeroomTeacherId: teacherId || "",
        homeroomTeacherName: selectedTeacher ? selectedTeacher.name : "ያልተመደበ (Unassigned)",
        academicYear: e.target.academicYear.value || editingClass.academicYear || "2018 ዓ.ም",
        roomNumber: e.target.roomNumber.value || "",
        building: e.target.building.value || "Main Building",
        floor: parseInt(e.target.floor.value) || 1,
        maxCapacity: parseInt(e.target.maxCapacity.value) || 40,
        updatedAt: serverTimestamp()
      });
      
      alert("✅ የክፍሉ መረጃ በትክክል ተስተካክሏል!");
      setEditingClass(null);
      fetchAllData && fetchAllData();
    } catch (error) {
      console.error(error);
      alert("ማስተካከል አልተቻለም! እባክዎ እንደገና ይሞክሩ።");
    }
    setIsUpdatingClass(false);
  };

  // ─── 3. Delete Class with Safety Check ───
  const handleDeleteClass = async (cls) => {
    const enrolledStudents = students.filter(s => s.classId === (cls.classId || cls.id));
    if (enrolledStudents.length > 0) {
      alert(
        `⚠️ ማስጠንቀቂያ!\
\
በዚህ ክፍል (${cls.className}) ውስጥ ${enrolledStudents.length} ተማሪዎች ተመዝግበው ይገኛሉ።\
\
ክፍሉን ከመሰረዝዎ በፊት መጀመሪያ ተማሪዎቹን ወደ ሌላ ክፍል ያዛውሩ።`
      );
      return;
    }

    const isConfirmed = window.confirm(
      `⚠️ ክፍል: "${cls.className}" ሙሉ ለሙሉ እንዲሰረዝ እርግጠኛ ነዎት?\
\
ይህ እርምጃ ክፍሉን እና የተመደቡትን የትምህርት መርሃግብሮች ያጠፋል።`
    );
    if (!isConfirmed) return;

    try {
      await deleteDoc(doc(db, 'classes', cls.classId || cls.id));
      alert(`✅ ክፍል ${cls.className} ተሰርዟል!`);
      fetchAllData && fetchAllData();
    } catch (err) {
      console.error(err);
      alert("ክፍሉን መሰረዝ አልተቻለም!");
    }
  };

  // ─── 4. Assign Subject and Teacher ───
  const handleAssignTeacher = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    
    const targetClassId = e.target.classToAssign.value;
    const rawSubject = e.target.subjectName.value;
    const finalSubjectName = rawSubject === 'CUSTOM' ? customSubjectName.trim() : rawSubject;
    const assignedTeacherId = e.target.assignedTeacher.value;
    
    const selectedClass = classes.find(c => (c.classId || c.id) === targetClassId);
    const selectedTeacher = teachers.find(t => t.id === assignedTeacherId);

    if (!targetClassId || !finalSubjectName || !assignedTeacherId) {
      alert("እባክዎ ሁሉንም መረጃዎች በትክክል ይምረጡ!");
      setIsSubmitting(false);
      return;
    }

    try {
      const classRef = doc(db, 'classes', targetClassId);
      const subjectId = `sub_${Math.random().toString(36).substr(2, 6)}`;

      // 1. Update Class Subjects
      await updateDoc(classRef, {
        subjects: arrayUnion({
          subjectId: subjectId,
          subjectName: finalSubjectName,
          teacherId: assignedTeacherId,
          teacherName: selectedTeacher.name,
          assignedAt: new Date().toISOString()
        })
      });

      // 2. Update Teacher's teachingAssignments (Crucial for Mobile App!)
      const teacherRef = doc(db, 'users', assignedTeacherId);
      const newAssignment = {
        classId: targetClassId,
        className: selectedClass.className, 
        subjectName: finalSubjectName,          
        assignedAt: new Date().toISOString()
      };

      await updateDoc(teacherRef, {
        teachingAssignments: arrayUnion(newAssignment) 
      });

      e.target.reset();
      setCustomSubjectName('');
      fetchAllData && fetchAllData(); 
      alert(`✅ መምህር ${selectedTeacher.name} ለ ${selectedClass.className} በ ${finalSubjectName} ትምህርት በተሳካ ሁኔታ ተመድበዋል!`);
    } catch (error) {
      console.error(error);
      alert("መምህር መመደብ አልተቻለም!");
    }
    setIsSubmitting(false);
  };

  // ─── 5. Remove Subject Assignment ───
  const handleRemoveAssignment = async (classData, subjectData) => {
    const confirmRemove = window.confirm(
      `ማስጠንቀቂያ ⚠️\
\
እርግጠኛ ነዎት የ "${subjectData.subjectName}" ትምህርት ምደባን ከ "${classData.className}" ማጥፋት ይፈልጋሉ?\
\
ይህ እርምጃ ከመምህሩ የሞባይል አፕሊኬሽን ላይም ክፍሉን ያነሳዋል።`
    );
    if (!confirmRemove) return;

    setIsSubmitting(true);
    try {
      const classRef = doc(db, 'classes', classData.classId || classData.id);
      const updatedSubjects = (classData.subjects || []).filter(sub => sub.subjectId !== subjectData.subjectId);
      await updateDoc(classRef, { subjects: updatedSubjects });

      // Remove from teacher
      const teacherRef = doc(db, 'users', subjectData.teacherId);
      const teacherSnap = await getDoc(teacherRef);
      if (teacherSnap.exists()) {
        const teacherInfo = teacherSnap.data();
        if (teacherInfo.teachingAssignments) {
          const updatedAssignments = teacherInfo.teachingAssignments.filter(
            assignment => !(assignment.classId === (classData.classId || classData.id) && assignment.subjectName === subjectData.subjectName)
          );
          await updateDoc(teacherRef, { teachingAssignments: updatedAssignments });
        }
      }

      alert("✅ የምደባ መረጃው በትክክል ተሰርዟል!");
      fetchAllData && fetchAllData();
    } catch (error) {
      console.error(error);
      alert("ስህተት አጋጥሟል! እባክዎ እንደገና ይሞክሩ።");
    }
    setIsSubmitting(false);
  };

  // ─── 6. Save Timetable Slot ───
  const handleSaveTimetableSlot = async (day, periodIdx, subjectName, teacherName) => {
    if (!selectedClassForTimetable) return;
    setIsSavingTimetable(true);

    try {
      const classRef = doc(db, 'classes', selectedClassForTimetable.classId || selectedClassForTimetable.id);
      const currentSchedule = selectedClassForTimetable.weeklySchedule || {};
      const daySlots = currentSchedule[day] || {};
      
      if (subjectName === 'EMPTY') {
        delete daySlots[periodIdx];
      } else {
        daySlots[periodIdx] = {
          subjectName,
          teacherName,
          period: periodIdx + 1
        };
      }

      const updatedSchedule = {
        ...currentSchedule,
        [day]: daySlots
      };

      await updateDoc(classRef, {
        weeklySchedule: updatedSchedule,
        updatedAt: serverTimestamp()
      });

      setSelectedClassForTimetable(prev => ({ ...prev, weeklySchedule: updatedSchedule }));
      fetchAllData && fetchAllData();
    } catch (err) {
      console.error(err);
      alert("መርሃግብሩን ማስቀመጥ አልተቻለም!");
    } finally {
      setIsSavingTimetable(false);
    }
  };

  // ─── 7. Export Class Roster to Excel ───
  const handleExportClassRoster = (cls) => {
    const classStudents = students.filter(s => s.classId === (cls.classId || cls.id));
    if (classStudents.length === 0) {
      alert("በዚህ ክፍል ውስጥ የተመዘገበ ተማሪ የለም!");
      return;
    }

    const dataToExport = classStudents.map((s, idx) => ({
      "ተ.ቁ": idx + 1,
      "የተማሪ ID": s.id,
      "ሙሉ ስም": s.fullName,
      "ስም በአማርኛ": s.nameAmharic || "N/A",
      "ጾታ": s.gender === 'Female' || s.gender === 'ሴት' ? 'ሴት' : 'ወንድ',
      "እድሜ": s.age || "N/A",
      "የደም አይነት": s.bloodType || "N/A",
      "የወላጅ ስም": s.parentName || "N/A",
      "የወላጅ ስልክ": s.parentPhone || "N/A",
      "የአደጋ ጊዜ ስልክ": s.emergencyContact?.phone || "N/A",
      "የመገኘት ምጣኔ (%)": `${s.attendance?.attendanceRate || 100}%`,
      "ወርሃዊ ክፍያ (ብር)": s.fees?.monthlyFee || 0,
      "ቀሪ ዕዳ (ብር)": s.fees?.totalDebt || 0
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, `Grade_${cls.gradeLevel}_${cls.section}`);
    XLSX.writeFile(workbook, `Class_Roster_Grade_${cls.gradeLevel}_${cls.section}_${new Date().toISOString().slice(0,10)}.xlsx`);
  };

  // ─── Filtered Classes ───
  const filteredClasses = useMemo(() => {
    return classes.filter(cls => {
      const matchesSearch = !searchFilter || 
        cls.className?.toLowerCase().includes(searchFilter.toLowerCase()) ||
        cls.homeroomTeacherName?.toLowerCase().includes(searchFilter.toLowerCase()) ||
        cls.section?.toLowerCase().includes(searchFilter.toLowerCase());

      const matchesGrade = gradeFilter === 'all' || 
        (gradeFilter === 'primary_low' && cls.gradeLevel >= 1 && cls.gradeLevel <= 4) ||
        (gradeFilter === 'primary_high' && cls.gradeLevel >= 5 && cls.gradeLevel <= 8) ||
        (gradeFilter === 'secondary' && cls.gradeLevel >= 9 && cls.gradeLevel <= 12) ||
        String(cls.gradeLevel) === gradeFilter;

      return matchesSearch && matchesGrade;
    });
  }, [classes, searchFilter, gradeFilter]);

  // ─── Overall Metric HUD ───
  const metrics = useMemo(() => {
    const totalClasses = classes.length;
    const totalEnrolled = students.length;
    const homeroomAssigned = classes.filter(c => c.homeroomTeacherId && c.homeroomTeacherId !== "").length;
    const avgClassSize = totalClasses > 0 ? Math.round(totalEnrolled / totalClasses) : 0;
    return { totalClasses, totalEnrolled, homeroomAssigned, avgClassSize };
  }, [classes, students]);

  const schoolDays = ['ሰኞ (Mon)', 'ማክሰኞ (Tue)', 'ረቡዕ (Wed)', 'ሐሙስ (Thu)', 'አርብ (Fri)'];
  const dayKeys = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
  const periodSlots = [
    { num: 1, time: '08:30 - 09:15' },
    { num: 2, time: '09:15 - 10:00' },
    { num: 3, time: '10:15 - 11:00' },
    { num: 4, time: '11:00 - 11:45' },
    { num: 5, time: '12:45 - 01:30' },
    { num: 6, time: '01:30 - 02:15' },
    { num: 7, time: '02:15 - 03:00' }
  ];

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
              <GraduationCap size={22} />
            </span>
            <h2 style={{ margin: 0, fontSize: '21px', fontWeight: '800', color: '#0f172a' }}>
              የክፍሎች እና የስርዓተ-ትምህርት ማዕከል (Classes & Curriculum Master)
            </h2>
          </div>
          <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
            የክፍል ደረጃዎች፣ የክፍል ሃላፊዎች፣ የተማሪዎች ምደባ፣ የስርዓተ-ትምህርት ሽፋን እና የሳምንቱ የክፍለ-ጊዜ መርሃ-ግብር ማስተዳደሪያ
          </p>
        </div>

        <div>
          <button
            onClick={() => setShowCreateForm(prev => !prev)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 20px',
              backgroundColor: showCreateForm ? '#64748b' : '#0284c7',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              fontSize: '13.5px',
              fontWeight: '700',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)'
            }}
          >
            {showCreateForm ? <X size={17} /> : <Plus size={17} />}
            <span>{showCreateForm ? 'ቅጹን ዝጋ' : '+ አዲስ ክፍል ፍጠር'}</span>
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
            <GraduationCap size={22} />
          </div>
          <div>
            <div style={styles.hudLabel}>ጠቅላላ ክፍሎች</div>
            <div style={styles.hudValue}>{metrics.totalClasses} <span style={styles.hudSub}>ክፍሎች</span></div>
          </div>
        </div>

        <div style={styles.hudCard}>
          <div style={{ ...styles.hudIconBox, backgroundColor: '#f0fdf4', color: '#16a34a' }}>
            <Users size={22} />
          </div>
          <div>
            <div style={styles.hudLabel}>ጠቅላላ ተማሪዎች</div>
            <div style={styles.hudValue}>{metrics.totalEnrolled} <span style={styles.hudSub}>ተማሪዎች</span></div>
          </div>
        </div>

        <div style={styles.hudCard}>
          <div style={{ ...styles.hudIconBox, backgroundColor: '#fffbeb', color: '#d97706' }}>
            <UserCheck size={22} />
          </div>
          <div>
            <div style={styles.hudLabel}>የክፍል ሃላፊ የተመደበላቸው</div>
            <div style={styles.hudValue}>
              {metrics.homeroomAssigned} <span style={styles.hudSub}>/ {metrics.totalClasses}</span>
            </div>
          </div>
        </div>

        <div style={styles.hudCard}>
          <div style={{ ...styles.hudIconBox, backgroundColor: '#faf5ff', color: '#9333ea' }}>
            <Award size={22} />
          </div>
          <div>
            <div style={styles.hudLabel}>አማካይ የክፍል ጥግግት</div>
            <div style={styles.hudValue}>{metrics.avgClassSize} <span style={styles.hudSub}>ተማሪዎች/ክፍል</span></div>
          </div>
        </div>
      </div>

      {/* ─── Collapsible Create Class Form ─── */}
      {showCreateForm && (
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
              አዲስ ክፍል መመዝገቢያ ቅጽ (Create New Class Profile)
            </h3>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold' }}
            >
              ዝጋ ✕
            </button>
          </div>

          <form onSubmit={handleAddClass} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
            
            {/* Basic Info */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={styles.sectionHeader}>1. የክፍል መለያ (Basic Info)</div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <div style={{ flex: 1 }}>
                  <label style={styles.inputLabel}>የክፍል ደረጃ (Grade Level) *</label>
                  <input name="grade" type="number" min="1" max="12" placeholder="ምሳሌ፡ 8" required style={styles.input} />
                </div>

                <div style={{ flex: 1 }}>
                  <label style={styles.inputLabel}>ሴክሽን (Section) *</label>
                  <input name="section" type="text" placeholder="ምሳሌ፡ A" maxLength="4" required style={styles.input} />
                </div>
              </div>

              <div>
                <label style={styles.inputLabel}>የክፍል ሃላፊ መምህር (Homeroom Teacher)</label>
                <select name="teacher" style={styles.input}>
                  <option value="">-- የክፍል ሃላፊ ይምረጡ (አማራጭ) --</option>
                  {teachers.map(t => (
                    <option key={t.id} value={t.id}>
                      👨‍🏫 {t.name} ({t.phone || 'ስልክ የለም'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={styles.inputLabel}>የትምህርት ዘመን (Academic Year)</label>
                <input 
                  name="academicYear" 
                  type="text" 
                  defaultValue={schoolData?.academicYear || "2018 ዓ.ም"} 
                  style={styles.input} 
                />
              </div>
            </div>

            {/* Capacity & Facility */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={styles.sectionHeader}>2. አቅም እና ህንፃ (Facility & Capacity)</div>

              <div>
                <label style={styles.inputLabel}>ከፍተኛ የተማሪዎች አቅም (Max Capacity) *</label>
                <input name="maxCapacity" type="number" defaultValue="40" min="10" max="80" required style={styles.input} />
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <div style={{ flex: 2 }}>
                  <label style={styles.inputLabel}>የህንፃ ስም (Building)</label>
                  <input name="building" type="text" defaultValue="Main Campus" placeholder="ምሳሌ፡ Main Building" style={styles.input} />
                </div>

                <div style={{ flex: 1 }}>
                  <label style={styles.inputLabel}>ፎቅ (Floor)</label>
                  <input name="floor" type="number" defaultValue="1" min="0" max="10" style={styles.input} />
                </div>
              </div>

              <div>
                <label style={styles.inputLabel}>የክፍል ቁጥር (Room Number)</label>
                <input name="roomNumber" type="text" placeholder="ምሳሌ፡ Room 104" style={styles.input} />
              </div>

              <div style={{ marginTop: 'auto', paddingTop: '10px' }}>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  style={{
                    width: '100%',
                    padding: '13px',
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
                  <Plus size={18} />
                  <span>{isSubmitting ? 'በመመዝገብ ላይ...' : 'ክፍሉን ፍጠር (Create Class Profile)'}</span>
                </button>
              </div>
            </div>

          </form>
        </div>
      )}

      {/* ─── Search & Class Level Filter Bar ─── */}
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
          <div style={{ position: 'relative', minWidth: '240px', flex: 1 }}>
            <Search size={16} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
            <input 
              type="text" 
              placeholder="ክፍል ወይም የመምህር ስም ይፈልጉ..." 
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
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
          </div>

          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            style={{ padding: '9px 12px', borderRadius: '9px', border: '1px solid #cbd5e1', fontSize: '13px', outline: 'none', backgroundColor: '#ffffff', cursor: 'pointer' }}
          >
            <option value="all">ሁሉም ደረጃዎች (All Grades)</option>
            <option value="primary_low">1ኛ - 4ኛ ክፍል (Lower Primary)</option>
            <option value="primary_high">5ኛ - 8ኛ ክፍል (Upper Primary)</option>
            <option value="secondary">9ኛ - 12ኛ ክፍል (High School)</option>
          </select>
        </div>

        <div style={{ fontSize: '13px', color: '#64748b' }}>
          የተገኙ፡ <strong style={{ color: '#0f172a' }}>{filteredClasses.length}</strong> ክፍሎች
        </div>
      </div>

      {/* ─── Active Classes Grid ─── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
        gap: '20px',
        marginBottom: '36px'
      }}>
        {filteredClasses.length === 0 ? (
          <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '50px', backgroundColor: '#ffffff', borderRadius: '16px', border: '1px dashed #cbd5e1', color: '#94a3b8' }}>
            ምንም የተመዘገበ ክፍል አልተገኘም። ከላይ «+ አዲስ ክፍል ፍጠር» የሚለውን ይጫኑ።
          </div>
        ) : (
          filteredClasses.map((cls) => {
            const classStudents = students.filter(s => s.classId === (cls.classId || cls.id));
            const studentCount = classStudents.length;
            const maxCap = cls.maxCapacity || 40;
            const fillPct = Math.min(100, Math.round((studentCount / maxCap) * 100));
            const maleCount = classStudents.filter(s => s.gender === 'Male' || s.gender === 'ወንድ' || s.gender === 'M').length;
            const femaleCount = classStudents.filter(s => s.gender === 'Female' || s.gender === 'ሴት' || s.gender === 'F').length;
            const assignedSubjectsCount = (cls.subjects || []).length;

            return (
              <div 
                key={cls.classId || cls.id}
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
                  {/* Top Badge & Edit/Delete */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ 
                          fontSize: '11px', 
                          fontWeight: '800', 
                          color: '#0284c7', 
                          backgroundColor: '#eff6ff', 
                          padding: '3px 8px', 
                          borderRadius: '6px' 
                        }}>
                          {cls.academicYear || "2018 ዓ.ም"}
                        </span>
                        {cls.roomNumber && (
                          <span style={{ fontSize: '11px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '3px' }}>
                            <MapPin size={12} /> {cls.roomNumber}
                          </span>
                        )}
                      </div>
                      
                      <h3 style={{ margin: '6px 0 2px', fontSize: '17px', fontWeight: '800', color: '#0f172a' }}>
                        {cls.className}
                      </h3>
                      <span style={{ fontSize: '13px', color: '#64748b', fontWeight: '600' }}>
                        {cls.classNameAmharic || `${cls.gradeLevel}ኛ ክፍል - ${cls.section}`}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        onClick={() => setEditingClass(cls)}
                        style={{
                          padding: '6px 10px',
                          backgroundColor: '#fffbeb',
                          color: '#d97706',
                          border: '1px solid #fde68a',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontSize: '12px',
                          fontWeight: '700'
                        }}
                        title="ክፍሉን አሻሽል"
                      >
                        <Edit size={14} />
                      </button>

                      <button
                        onClick={() => handleDeleteClass(cls)}
                        style={{
                          padding: '6px 10px',
                          backgroundColor: '#fef2f2',
                          color: '#dc2626',
                          border: '1px solid #fecaca',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontSize: '12px',
                          fontWeight: '700'
                        }}
                        title="ክፍሉን ሰርዝ"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Homeroom Teacher */}
                  <div style={{
                    backgroundColor: '#f8fafc',
                    borderRadius: '10px',
                    padding: '10px 12px',
                    marginBottom: '14px',
                    border: '1px solid #f1f5f9',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px'
                  }}>
                    <div style={{ width: '34px', height: '34px', borderRadius: '50%', backgroundColor: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0284c7', fontWeight: '800', fontSize: '13px' }}>
                      👨‍🏫
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '10.5px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' }}>የክፍል ሃላፊ (Homeroom)</div>
                      <div style={{ fontSize: '13px', fontWeight: '800', color: '#1e293b' }}>
                        {cls.homeroomTeacherName || 'ያልተመደበ'}
                      </div>
                    </div>
                  </div>

                  {/* Real-Time Live Capacity Progress Bar */}
                  <div style={{ marginBottom: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', marginBottom: '6px' }}>
                      <span style={{ color: '#64748b', fontWeight: '700' }}>የተማሪዎች ብዛት፡</span>
                      <span style={{ fontWeight: '800', color: studentCount >= maxCap ? '#dc2626' : '#0f172a' }}>
                        <strong>{studentCount}</strong> / {maxCap} ({fillPct}%)
                      </span>
                    </div>

                    <div style={{ width: '100%', height: '7px', backgroundColor: '#e2e8f0', borderRadius: '6px', overflow: 'hidden' }}>
                      <div 
                        style={{ 
                          width: `${fillPct}%`, 
                          height: '100%', 
                          backgroundColor: fillPct > 95 ? '#ef4444' : fillPct > 80 ? '#f59e0b' : '#10b981',
                          transition: 'width 0.3s ease'
                        }} 
                      />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', fontSize: '11px', color: '#64748b' }}>
                      <span>👦 {maleCount} ወንድ • 👧 {femaleCount} ሴት</span>
                      <span style={{ color: '#0284c7', fontWeight: '700' }}>
                        {assignedSubjectsCount} ትምህርቶች
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Action Buttons */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', borderTop: '1px solid #f1f5f9', paddingTop: '12px' }}>
                  <button
                    onClick={() => setSelectedClassForRoster(cls)}
                    style={{
                      padding: '8px 12px',
                      backgroundColor: '#eff6ff',
                      color: '#0284c7',
                      border: '1px solid #bfdbfe',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: '800',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    <Users size={14} />
                    <span>የተማሪዎች ዝርዝር</span>
                  </button>

                  <button
                    onClick={() => setSelectedClassForTimetable(cls)}
                    style={{
                      padding: '8px 12px',
                      backgroundColor: '#f8fafc',
                      color: '#334155',
                      border: '1px solid #cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: '800',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    <Clock size={14} />
                    <span>የጊዜ ሰሌዳ</span>
                  </button>
                </div>

              </div>
            );
          })
        )}
      </div>

      {/* ─── Subject & Teacher Assignment Center ─── */}
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        padding: '28px',
        border: '1px solid #e2e8f0',
        boxShadow: '0 4px 20px -4px rgba(15, 23, 42, 0.05)',
        marginBottom: '36px'
      }}>
        <div style={{ marginBottom: '20px', borderBottom: '1px solid #e2e8f0', paddingBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ padding: '6px', backgroundColor: '#fef3c7', color: '#d97706', borderRadius: '8px' }}>
              <BookOpen size={20} />
            </span>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
              የስርዓተ-ትምህርት እና የመምህራን ምደባ ማዕከል (Curriculum & Teacher Assignment)
            </h3>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: '12.5px', color: '#64748b' }}>
            ይህ ምደባ መምህራን በሞባይል አፕሊኬሽናቸው ሲገቡ የትኛውን ክፍል ማየት እንዳለባቸው እና በምን የትምህርት አይነት ውጤት መመዝገብ እንደሚችሉ ፈቃድ ይሰጣል (Access Restriction)።
          </p>
        </div>

        {/* Assignment Form */}
        <form onSubmit={handleAssignTeacher} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr)) auto', gap: '14px', alignItems: 'flex-end', marginBottom: '24px' }}>
          <div>
            <label style={styles.inputLabel}>1. ክፍል ይምረጡ (Class) *</label>
            <select name="classToAssign" required style={styles.input} onChange={(e) => setSelectedAssignmentClass(e.target.value)}>
              <option value="">-- ክፍል ይምረጡ --</option>
              {classes.map(cls => (
                <option key={cls.classId || cls.id} value={cls.classId || cls.id}>
                  {cls.className} ({cls.classNameAmharic || ''})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={styles.inputLabel}>2. የትምህርት አይነት (Subject) *</label>
            <select 
              name="subjectName" 
              required 
              style={styles.input}
              onChange={(e) => {
                if (e.target.value !== 'CUSTOM') setCustomSubjectName('');
              }}
            >
              <option value="">-- ትምህርት ይምረጡ --</option>
              <optgroup label="ቋንቋዎች (Languages)">
                {curriculumSubjects.filter(s => s.category === 'languages').map(s => (
                  <option key={s.name} value={s.name}>{s.labelAm}</option>
                ))}
              </optgroup>
              <optgroup label="የተፈጥሮ ሳይንስ (Natural Sciences)">
                {curriculumSubjects.filter(s => s.category === 'sciences').map(s => (
                  <option key={s.name} value={s.name}>{s.labelAm}</option>
                ))}
              </optgroup>
              <optgroup label="ማህበራዊ ሳይንስ (Social Sciences)">
                {curriculumSubjects.filter(s => s.category === 'social').map(s => (
                  <option key={s.name} value={s.name}>{s.labelAm}</option>
                ))}
              </optgroup>
              <optgroup label="ተግባራዊና ሙያዊ (Technical & Arts)">
                {curriculumSubjects.filter(s => s.category === 'technical' || s.category === 'practical').map(s => (
                  <option key={s.name} value={s.name}>{s.labelAm}</option>
                ))}
              </optgroup>
              <option value="CUSTOM">+ አዲስ ልዩ ትምህርት (Custom Subject)...</option>
            </select>
          </div>

          <div>
            <label style={styles.inputLabel}>3. የሚያስተምረው መምህር (Teacher) *</label>
            <select name="assignedTeacher" required style={styles.input}>
              <option value="">-- መምህር ይምረጡ --</option>
              {teachers.map(t => (
                <option key={t.id} value={t.id}>
                  👨‍🏫 {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <button
              type="submit"
              disabled={isSubmitting}
              style={{
                padding: '10px 20px',
                backgroundColor: '#0284c7',
                color: '#ffffff',
                border: 'none',
                borderRadius: '9px',
                fontWeight: '800',
                fontSize: '13px',
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(2, 132, 199, 0.3)',
                whiteSpace: 'nowrap'
              }}
            >
              {isSubmitting ? 'በመመደብ ላይ...' : '+ መምህር መድብ'}
            </button>
          </div>
        </form>

        {/* Custom Subject Input if selected */}
        {customSubjectName !== undefined && (
          <div style={{ marginBottom: '16px' }}>
            <input 
              type="text" 
              placeholder="የልዩ ትምህርቱን ስም ያስገቡ (ምሳሌ፡ Coding / ሮቦቲክስ)..." 
              value={customSubjectName}
              onChange={(e) => setCustomSubjectName(e.target.value)}
              style={{ ...styles.input, maxWidth: '320px', display: customSubjectName === '' ? 'none' : 'block' }}
            />
          </div>
        )}

        {/* Dynamic Curriculum Matrix per Class */}
        <div style={{ marginTop: '16px' }}>
          <h4 style={{ margin: '0 0 12px 0', fontSize: '13.5px', fontWeight: '800', color: '#334155' }}>
            የትምህርቶች እና የመምህራን የምደባ ሰሌዳ (Assigned Subjects Matrix):
          </h4>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {classes.map(cls => {
              const assigned = cls.subjects || [];
              return (
                <div 
                  key={cls.classId || cls.id}
                  style={{
                    padding: '14px 18px',
                    backgroundColor: '#f8fafc',
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '16px',
                    flexWrap: 'wrap'
                  }}
                >
                  <div style={{ minWidth: '160px' }}>
                    <strong style={{ fontSize: '14px', color: '#0f172a', display: 'block' }}>{cls.className}</strong>
                    <span style={{ fontSize: '11px', color: '#64748b' }}>{cls.classNameAmharic}</span>
                  </div>

                  <div style={{ flex: 1, display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                    {assigned.length === 0 ? (
                      <span style={{ fontSize: '12px', color: '#dc2626', backgroundColor: '#fee2e2', padding: '3px 8px', borderRadius: '6px', fontWeight: '700' }}>
                        ⚠️ እስካሁን ምንም ትምህርት አልተመደበለትም
                      </span>
                    ) : (
                      assigned.map((sub, i) => (
                        <div 
                          key={i}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            backgroundColor: '#ffffff',
                            padding: '4px 10px',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            fontSize: '12px',
                            boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                          }}
                        >
                          <strong style={{ color: '#0f172a' }}>{sub.subjectName}</strong>
                          <span style={{ color: '#0284c7', fontSize: '11px' }}>({sub.teacherName})</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveAssignment(cls, sub)}
                            style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '0 2px', fontWeight: 'bold', fontSize: '12px' }}
                            title="ምደባውን ሰርዝ"
                          >
                            ✕
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>

      {/* ─── Class Roster Modal ─── */}
      {selectedClassForRoster && (
        <div style={styles.modalBackdrop}>
          <div style={{ ...styles.modalContainer, maxWidth: '850px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                  👥 የክፍሉ የተማሪዎች ዝርዝር (Class Roster) — {selectedClassForRoster.className}
                </h3>
                <span style={{ fontSize: '12px', color: '#64748b' }}>
                  የክፍል ሃላፊ፡ <strong>{selectedClassForRoster.homeroomTeacherName}</strong> • {students.filter(s => s.classId === (selectedClassForRoster.classId || selectedClassForRoster.id)).length} ተማሪዎች
                </span>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={() => handleExportClassRoster(selectedClassForRoster)}
                  style={{
                    padding: '8px 14px',
                    backgroundColor: '#10b981',
                    color: 'white',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '700',
                    fontSize: '12px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <FileSpreadsheet size={14} />
                  <span>Excel አውርድ</span>
                </button>

                <button
                  onClick={() => setSelectedClassForRoster(null)}
                  style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '18px', cursor: 'pointer' }}
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Roster Table */}
            <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
              {students.filter(s => s.classId === (selectedClassForRoster.classId || selectedClassForRoster.id)).length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                  በዚህ ክፍል እስካሁን የተመዘገበ ተማሪ የለም።
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                      <th style={{ padding: '10px 14px', color: '#475569' }}>ተ.ቁ</th>
                      <th style={{ padding: '10px 14px', color: '#475569' }}>ተማሪ (Full Name)</th>
                      <th style={{ padding: '10px 14px', color: '#475569' }}>ጾታ</th>
                      <th style={{ padding: '10px 14px', color: '#475569' }}>የወላጅ ስም</th>
                      <th style={{ padding: '10px 14px', color: '#475569' }}>የወላጅ ስልክ</th>
                      <th style={{ padding: '10px 14px', color: '#475569' }}>አቴንዳንስ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.filter(s => s.classId === (selectedClassForRoster.classId || selectedClassForRoster.id)).map((s, idx) => (
                      <tr key={s.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px 14px', color: '#64748b' }}>{idx + 1}</td>
                        <td style={{ padding: '10px 14px' }}>
                          <strong style={{ color: '#0f172a' }}>{s.fullName}</strong>
                          <span style={{ fontSize: '10.5px', color: '#64748b', display: 'block', fontFamily: 'monospace' }}>{s.id}</span>
                        </td>
                        <td style={{ padding: '10px 14px' }}>
                          {s.gender === 'Female' || s.gender === 'ሴት' ? '👧 ሴት' : '👦 ወንድ'}
                        </td>
                        <td style={{ padding: '10px 14px', color: '#334155' }}>{s.parentName || 'N/A'}</td>
                        <td style={{ padding: '10px 14px' }}>
                          {s.parentPhone ? <a href={`tel:${s.parentPhone}`} style={{ color: '#0284c7', textDecoration: 'none' }}>{s.parentPhone}</a> : 'N/A'}
                        </td>
                        <td style={{ padding: '10px 14px' }}>
                          <span style={{ fontWeight: '800', color: (s.attendance?.attendanceRate || 100) < 85 ? '#dc2626' : '#16a34a' }}>
                            {s.attendance?.attendanceRate ?? 100}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div style={{ marginTop: '16px', textAlign: 'right' }}>
              <button
                onClick={() => setSelectedClassForRoster(null)}
                style={{ padding: '8px 18px', backgroundColor: '#f1f5f9', color: '#475569', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}
              >
                ዝጋ (Close)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Weekly Timetable / Schedule Builder Modal ─── */}
      {selectedClassForTimetable && (
        <div style={styles.modalBackdrop}>
          <div style={{ ...styles.modalContainer, maxWidth: '1020px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                  📅 የሳምንቱ የክፍለ-ጊዜ መርሃ-ግብር (Weekly Timetable) — {selectedClassForTimetable.className}
                </h3>
                <span style={{ fontSize: '12px', color: '#64748b' }}>
                  ለእያንዳንዱ ቀን እና ክፍለ-ጊዜ ተገቢውን ትምህርት ይመድቡ (በሞባይል አፑ ላይም ይታያል)
                </span>
              </div>

              <button
                onClick={() => setSelectedClassForTimetable(null)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '18px', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            {/* Timetable Grid */}
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'center' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #cbd5e1' }}>
                    <th style={{ padding: '12px 10px', width: '120px', color: '#475569', fontWeight: '800' }}>ቀን (Day)</th>
                    {periodSlots.map(p => (
                      <th key={p.num} style={{ padding: '10px 8px', color: '#475569', fontWeight: '800' }}>
                        <div>ክፍለ-ጊዜ {p.num}</div>
                        <div style={{ fontSize: '10px', color: '#94a3b8', fontWeight: '500' }}>{p.time}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dayKeys.map((dayKey, dayIdx) => {
                    const daySchedule = (selectedClassForTimetable.weeklySchedule || {})[dayKey] || {};
                    return (
                      <tr key={dayKey} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={{ padding: '12px 10px', fontWeight: '800', color: '#0f172a', backgroundColor: '#f8fafc' }}>
                          {schoolDays[dayIdx]}
                        </td>

                        {periodSlots.map((p, pIdx) => {
                          const slot = daySchedule[pIdx];
                          const assignedSubjects = selectedClassForTimetable.subjects || [];

                          return (
                            <td key={pIdx} style={{ padding: '6px', border: '1px solid #f1f5f9' }}>
                              <select
                                value={slot?.subjectName || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (!val) {
                                    handleSaveTimetableSlot(dayKey, pIdx, 'EMPTY', '');
                                  } else {
                                    const match = assignedSubjects.find(s => s.subjectName === val);
                                    handleSaveTimetableSlot(dayKey, pIdx, val, match ? match.teacherName : '');
                                  }
                                }}
                                style={{
                                  width: '100%',
                                  padding: '6px 4px',
                                  fontSize: '11px',
                                  borderRadius: '6px',
                                  border: slot ? '1px solid #0284c7' : '1px dashed #cbd5e1',
                                  backgroundColor: slot ? '#eff6ff' : '#ffffff',
                                  color: slot ? '#1d4ed8' : '#94a3b8',
                                  fontWeight: slot ? '800' : '500',
                                  cursor: 'pointer'
                                }}
                              >
                                <option value="">-- ባዶ --</option>
                                {assignedSubjects.map(s => (
                                  <option key={s.subjectId} value={s.subjectName}>
                                    {s.subjectName} ({s.teacherName})
                                  </option>
                                ))}
                              </select>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '12px', color: '#64748b' }}>
                💡 እያንዳንዱ ክፍለ-ጊዜ ሲመረጥ ወዲያውኑ ዳታቤዝ ላይ ሴቭ ይሆናል።
              </div>
              <button
                onClick={() => setSelectedClassForTimetable(null)}
                style={{ padding: '8px 20px', backgroundColor: '#0284c7', color: 'white', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}
              >
                ተጠናቋል (Done)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Edit Class Modal ─── */}
      {editingClass && (
        <div style={styles.modalBackdrop}>
          <div style={{ ...styles.modalContainer, maxWidth: '560px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#d97706', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Edit size={18} /> የክፍል መረጃ ማስተካከያ (Edit Class)
              </h3>
              <button 
                onClick={() => setEditingClass(null)} 
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '18px', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdateClass} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', gap: '10px' }}>
                <div style={{ flex: 1 }}>
                  <label style={styles.inputLabel}>የክፍል ደረጃ</label>
                  <input name="grade" type="number" defaultValue={editingClass.gradeLevel} required style={styles.input} />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={styles.inputLabel}>ሴክሽን</label>
                  <input name="section" type="text" defaultValue={editingClass.section} required style={styles.input} />
                </div>
              </div>

              <div>
                <label style={styles.inputLabel}>የክፍል ሃላፊ መምህር</label>
                <select name="teacher" defaultValue={editingClass.homeroomTeacherId} style={styles.input}>
                  <option value="">-- ያልተመደበ --</option>
                  {teachers.map(t => (
                    <option key={t.id} value={t.id}>👨‍🏫 {t.name}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <div style={{ flex: 1 }}>
                  <label style={styles.inputLabel}>የትምህርት ዘመን</label>
                  <input name="academicYear" type="text" defaultValue={editingClass.academicYear || "2018 ዓ.ም"} style={styles.input} />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={styles.inputLabel}>ከፍተኛ አቅም</label>
                  <input name="maxCapacity" type="number" defaultValue={editingClass.maxCapacity || 40} style={styles.input} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <div style={{ flex: 2 }}>
                  <label style={styles.inputLabel}>ህንፃ</label>
                  <input name="building" type="text" defaultValue={editingClass.building || "Main Building"} style={styles.input} />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={styles.inputLabel}>ፎቅ</label>
                  <input name="floor" type="number" defaultValue={editingClass.floor || 1} style={styles.input} />
                </div>
              </div>

              <div>
                <label style={styles.inputLabel}>የክፍል ቁጥር</label>
                <input name="roomNumber" type="text" defaultValue={editingClass.roomNumber || ""} style={styles.input} />
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
                <button
                  type="button"
                  onClick={() => setEditingClass(null)}
                  style={{ flex: 1, padding: '11px', backgroundColor: '#f1f5f9', color: '#475569', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  ሰርዝ
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingClass}
                  style={{ flex: 2, padding: '11px', backgroundColor: '#d97706', color: 'white', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  {isUpdatingClass ? 'በማስተካከል ላይ...' : 'መረጃውን አስተካክል (Save)'}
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
  sectionHeader: {
    fontSize: '13.5px',
    fontWeight: '800',
    color: '#0284c7',
    borderBottom: '2px solid #e0f2fe',
    paddingBottom: '6px'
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