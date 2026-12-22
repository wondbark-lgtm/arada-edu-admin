import React, { useEffect, useState } from 'react';
import HomeroomPortal from './HomeroomPortal';
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import SecurityService from './SecurityService';

export default function HomeroomAuth() {
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [authData, setAuthData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const verify = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const token = params.get('token');
        const schoolId = params.get('school');
        const classId = params.get('class');

        if (!token || !schoolId || !classId) {
          setIsAuthorized(false);
          setErrorMessage('ያልተሟላ መረጃ። እባክዎ በትምህርት ቤቱ መተግበሪያ በኩል ይግቡ።');
          setLoading(false);
          return;
        }

        // 1. መምህሩ እውነተኛ እና በዚህ ት/ቤት ውስጥ መሆኑን ከዳታቤዝ እናረጋግጣለን
        const userRef = doc(db, 'users', token);
        const userSnap = await getDoc(userRef);

        if (!userSnap.exists()) {
          setIsAuthorized(false);
          setErrorMessage('ይህ የመምህር አካውንት አልተገኘም!');
          setLoading(false);
          return;
        }

        const userData = userSnap.data();
        if (userData.role !== 'teacher' && userData.role !== 'director') {
          setIsAuthorized(false);
          setErrorMessage('ይህንን ገፅ የማየት ፈቃድ የለዎትም!');
          setLoading(false);
          return;
        }

        if (userData.schoolId && userData.schoolId !== schoolId) {
          setIsAuthorized(false);
          setErrorMessage('የትምህርት ቤት መረጃ አይዛመድም!');
          setLoading(false);
          return;
        }

        // 2. የተፈረመበት ደህንነቱ የተጠበቀ Session እናስቀምጣለን
        const sessionPayload = {
          userId: token,
          name: userData.name || 'Homeroom Teacher',
          role: userData.role,
          schoolId: schoolId,
          timestamp: Date.now()
        };
        const signedSession = SecurityService.signSession(sessionPayload);
        localStorage.setItem('userSession', JSON.stringify(signedSession));

        setAuthData({ token, schoolId, classId });
        setIsAuthorized(true);
      } catch (err) {
        console.error('Homeroom auth error:', err);
        setIsAuthorized(false);
        setErrorMessage('ማረጋገጥ አልተቻለም። የኢንተርኔት ግንኙነትዎን ያረጋግጡ።');
      } finally {
        setLoading(false);
      }
    };

    verify();
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', backgroundColor: '#F8FAFC', fontFamily: 'sans-serif' }}>
        <p style={{ color: '#64748B', fontSize: '18px' }}>⏳ ፈቃድዎን በማረጋገጥ ላይ...</p>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', backgroundColor: '#F8FAFC', fontFamily: 'sans-serif' }}>
        <h1 style={{ fontSize: '60px', margin: '0' }}>🔒</h1>
        <h2 style={{ color: '#EF4444', fontSize: '24px' }}>የተከለከለ (Access Denied)</h2>
        <p style={{ color: '#64748B' }}>{errorMessage || 'ወደዚህ ገፅ ለመግባት በትምህርት ቤቱ መተግበሪያ (App) በኩል መምጣት አለብዎት።'}</p>
      </div>
    );
  }

  return (
    <div style={{ backgroundColor: '#F8FAFC', minHeight: '100vh' }}>
      <HomeroomPortal assignedClassId={authData.classId} />
    </div>
  );
}