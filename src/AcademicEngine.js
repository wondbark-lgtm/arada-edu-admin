import CryptoJS from 'crypto-js';

export const AcademicEngine = {
  DEFAULT_PASSING_MARK: 50,
  MAX_ALLOWED_FAILS: 2,

  // Status Labels in Amharic and English
  STATUS_LABELS: {
    Pass: { en: 'Pass / Promoted', am: 'አልፏል', code: 'Pass', color: '#10B981', bg: '#D1FAE5' },
    Conditional: { en: 'Conditional / Re-exam', am: 'በማካካሻ አልፏል', code: 'Conditional', color: '#F59E0B', bg: '#FEF3C7' },
    Fail: { en: 'Detained / Repeat', am: 'ወድቋል', code: 'Fail', color: '#EF4444', bg: '#FEE2E2' },
    Incomplete: { en: 'Incomplete', am: 'ያልተሟላ', code: 'Incomplete', color: '#64748B', bg: '#F1F5F9' },
  },

  /**
   * Calculates individual student metrics for a single semester
   */
  calculateStudentScore: (studentGrades = {}, subjectsList = [], passingMark = 50, maxAllowedFails = 2) => {
    const pMark = Number(passingMark) || 50;
    const maxFails = Number(maxAllowedFails) || 2;

    let total = 0;
    const failedSubjects = [];
    const passedSubjects = [];
    const incompleteSubjects = [];
    const cleanGrades = {};

    subjectsList.forEach((subject) => {
      const rawScore = studentGrades[subject];
      if (rawScore === undefined || rawScore === null || rawScore === '' || rawScore === '-') {
        incompleteSubjects.push(subject);
        cleanGrades[subject] = '-';
      } else {
        const num = parseFloat(rawScore);
        if (isNaN(num)) {
          incompleteSubjects.push(subject);
          cleanGrades[subject] = '-';
        } else {
          // Clamp score strictly between 0 and 100
          const clamped = Math.min(100, Math.max(0, Math.round(num * 100) / 100));
          cleanGrades[subject] = clamped;
          total += clamped;

          if (clamped < pMark) {
            failedSubjects.push({ subject, score: clamped });
          } else {
            passedSubjects.push({ subject, score: clamped });
          }
        }
      }
    });

    const subjectsCount = subjectsList.length;
    const maxPossibleTotal = subjectsCount * 100;
    const cleanTotal = Math.round(total * 100) / 100;
    const average = subjectsCount > 0 ? Math.round((cleanTotal / subjectsCount) * 100) / 100 : 0;

    // Determine Ethiopian MoE Status
    let statusCode = 'Pass';
    if (incompleteSubjects.length > 0 && incompleteSubjects.length === subjectsCount) {
      statusCode = 'Incomplete';
    } else if (average < pMark) {
      statusCode = 'Fail';
    } else if (failedSubjects.length > maxFails) {
      statusCode = 'Fail';
    } else if (failedSubjects.length > 0) {
      statusCode = 'Conditional';
    } else {
      statusCode = 'Pass';
    }

    const statusMeta = AcademicEngine.STATUS_LABELS[statusCode] || AcademicEngine.STATUS_LABELS.Pass;

    return {
      grades: cleanGrades,
      total: cleanTotal,
      maxPossibleTotal,
      average,
      failedSubjects,
      failedCount: failedSubjects.length,
      passedCount: passedSubjects.length,
      incompleteSubjects,
      incompleteCount: incompleteSubjects.length,
      status: statusCode,
      statusLabelAm: statusMeta.am,
      statusLabelEn: statusMeta.en,
      statusColor: statusMeta.color,
      statusBg: statusMeta.bg,
    };
  },

  /**
   * Sorts and assigns standard competition ranks (1, 1, 3...)
   * with floating-point rounding precision.
   */
  computeClassRanks: (studentsArray = []) => {
    if (!studentsArray || studentsArray.length === 0) return [];

    // Sort descending by total score, then by name for stable sort
    const sorted = [...studentsArray].sort((a, b) => {
      const diff = (b.total || 0) - (a.total || 0);
      if (Math.abs(diff) > 0.001) return diff;
      return (a.name || '').localeCompare(b.name || '');
    });

    for (let i = 0; i < sorted.length; i++) {
      // If student has 0 total or is completely incomplete, handle rank
      if (i > 0) {
        const prev = sorted[i - 1];
        const curr = sorted[i];
        // Standard competition ranking: if total matches to 2 decimal places, tie
        if (Math.round((prev.total || 0) * 100) === Math.round((curr.total || 0) * 100)) {
          curr.rank = prev.rank;
        } else {
          curr.rank = i + 1; // e.g. 1, 1, 3
        }
      } else {
        sorted[0].rank = 1;
      }
    }

    return sorted;
  },

  /**
   * Combines Semester 1 and Semester 2 for Ethiopian Yearly Calculation:
   * Yearly Subject Score = (Sem1 + Sem2) / 2
   */
  computeYearlyRoster: (sem1StudentsObj = {}, sem2StudentsObj = {}, passingMark = 50) => {
    const studentIds = new Set([
      ...Object.keys(sem1StudentsObj || {}),
      ...Object.keys(sem2StudentsObj || {})
    ]);

    const allSubjects = new Set();

    // Collect all subjects
    Object.values(sem1StudentsObj || {}).forEach((s) => {
      if (s.grades) Object.keys(s.grades).forEach((sub) => allSubjects.add(sub));
    });
    Object.values(sem2StudentsObj || {}).forEach((s) => {
      if (s.grades) Object.keys(s.grades).forEach((sub) => allSubjects.add(sub));
    });

    const subjectsList = Array.from(allSubjects);

    const yearlyStudents = Array.from(studentIds).map((id) => {
      const s1 = sem1StudentsObj[id] || {};
      const s2 = sem2StudentsObj[id] || {};
      const name = s1.name || s2.name || 'ተማሪ';

      const yearlyGrades = {};
      subjectsList.forEach((subj) => {
        const mark1 = s1.grades && s1.grades[subj] !== undefined && s1.grades[subj] !== '-' ? parseFloat(s1.grades[subj]) : null;
        const mark2 = s2.grades && s2.grades[subj] !== undefined && s2.grades[subj] !== '-' ? parseFloat(s2.grades[subj]) : null;

        if (mark1 !== null && mark2 !== null) {
          yearlyGrades[subj] = Math.round(((mark1 + mark2) / 2) * 100) / 100;
        } else if (mark1 !== null) {
          yearlyGrades[subj] = mark1;
        } else if (mark2 !== null) {
          yearlyGrades[subj] = mark2;
        } else {
          yearlyGrades[subj] = '-';
        }
      });

      const metrics = AcademicEngine.calculateStudentScore(yearlyGrades, subjectsList, passingMark);

      return {
        id,
        name,
        sem1Grades: s1.grades || {},
        sem2Grades: s2.grades || {},
        grades: metrics.grades,
        total: metrics.total,
        maxPossibleTotal: metrics.maxPossibleTotal,
        average: metrics.average,
        failedSubjects: metrics.failedSubjects,
        failedCount: metrics.failedCount,
        incompleteSubjects: metrics.incompleteSubjects,
        status: metrics.status,
        statusLabelAm: metrics.statusLabelAm,
        statusLabelEn: metrics.statusLabelEn,
        statusColor: metrics.statusColor,
        statusBg: metrics.statusBg,
      };
    });

    const ranked = AcademicEngine.computeClassRanks(yearlyStudents);
    return { ranked, subjectsList };
  },

  /**
   * Deterministic SHA-256 Hash of roster grades to detect tampering
   */
  computeRosterHash: (rosterStudentsArray = []) => {
    if (!rosterStudentsArray || rosterStudentsArray.length === 0) return '';
    // Create stable stringified representation
    const signaturePayload = rosterStudentsArray
      .map((s) => `${s.id}:${s.total}:${s.average}:${s.rank}:${s.status}`)
      .sort()
      .join('|');

    return CryptoJS.SHA256(signaturePayload).toString().substring(0, 32);
  },
};

export default AcademicEngine;
