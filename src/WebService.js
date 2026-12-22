import { db } from './firebase';
import { collection, doc, setDoc, getDocs, query, where, serverTimestamp } from 'firebase/firestore';

export const WebService = {
  
  // ==========================================
  // የሱፐር አድሚን ተግባራት (SuperAdmin Operations)
  // ==========================================
  
  getAllSchools: async () => {
    try {
      const snap = await getDocs(collection(db, 'schools'));
      return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
      console.error("Error fetching schools:", error);
      throw error;
    }
  },

  // ==========================================
  // የዳይሬክተር ተግባራት (Director Operations)
  // ==========================================

  getStudentsBySchool: async (schoolId) => {
    try {
      const q = query(collection(db, 'students'), where("schoolId", "==", schoolId));
      const snap = await getDocs(q);
      return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
      console.error("Error fetching students:", error);
      throw error;
    }
  },

  getUsersBySchoolAndRole: async (schoolId, role) => {
    try {
      const q = query(collection(db, 'users'), where("schoolId", "==", schoolId), where("role", "==", role));
      const snap = await getDocs(q);
      return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
      console.error(`Error fetching ${role}s:`, error);
      throw error;
    }
  },

  createStudent: async (studentData) => {
    try {
      const year = new Date().getFullYear();
      const random4Digit = Math.floor(1000 + Math.random() * 9000); 
      const studentId = `STU-${year}-${random4Digit}`;

      await setDoc(doc(db, 'students', studentId), {
        ...studentData,
        id: studentId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      return studentId;
    } catch (error) {
      console.error("Error creating student:", error);
      throw error;
    }
  },

  createClass: async (classData) => {
    try {
      const classId = `class_${Math.random().toString(36).substr(2, 9)}`;
      await setDoc(doc(db, 'classes', classId), {
        ...classData,
        id: classId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      return classId;
    } catch (error) {
      console.error("Error creating class:", error);
      throw error;
    }
  },

  // ==========================================
  // የካሸር ተግባራት (Cashier Operations) - ለወደፊት
  // ==========================================

  recordFeePayment: async (paymentData) => {
    try {
      const paymentId = `pay_${Math.random().toString(36).substr(2, 9)}`;
      await setDoc(doc(db, 'fee_payments', paymentId), {
        ...paymentData,
        id: paymentId,
        status: 'completed',
        createdAt: serverTimestamp()
      });
      return paymentId;
    } catch (error) {
      console.error("Error recording payment:", error);
      throw error;
    }
  }
};