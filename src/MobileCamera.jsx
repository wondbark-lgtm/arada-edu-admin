import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { db } from './firebase';
import { doc, updateDoc } from 'firebase/firestore';

export default function MobileCamera() {
  const { studentId } = useParams();
  const [isUploading, setIsUploading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleCapture = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setIsUploading(true);

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 400; // ለ ID Card በቂ የሆነ ጥራት
        const scaleSize = MAX_WIDTH / img.width;
        canvas.width = MAX_WIDTH;
        canvas.height = img.height * scaleSize;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        
        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.7);

        try {
          await updateDoc(doc(db, 'students', studentId), {
            photoUrl: compressedBase64
          });
          setSuccess(true);
        } catch (error) {
          alert("ፎቶውን መላክ አልተቻለም!");
        }
        setIsUploading(false);
      };
    };
  };

  if (success) {
    return (
      <div style={{ textAlign: 'center', marginTop: '50px', padding: '20px', fontFamily: 'sans-serif' }}>
        <h1 style={{ fontSize: '50px', margin: '0' }}>✅</h1>
        <h2 style={{ color: '#10b981' }}>ፎቶው በትክክል ገብቷል!</h2>
        <p style={{ color: '#64748b' }}>ኮምፒውተሩ ላይ መታወቂያው አሁን ይወጣል፣ ይህን ስክሪን መዝጋት ይችላሉ።</p>
      </div>
    );
  }

  return (
    <div style={{ padding: '20px', textAlign: 'center', fontFamily: 'sans-serif' }}>
      <h2 style={{ color: '#3b82f6' }}>📸 የተማሪ ፎቶ ማንሻ</h2>
      <p>ተማሪ መታወቂያ: <strong style={{ color: '#0f172a' }}>{studentId}</strong></p>
      
      <div style={{ marginTop: '40px' }}>
        <label style={{ backgroundColor: '#3b82f6', color: 'white', padding: '20px 40px', borderRadius: '12px', fontSize: '20px', fontWeight: 'bold', display: 'inline-block', cursor: 'pointer', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
          📷 ካሜራ ክፈት (Take Photo)
          <input type="file" accept="image/*" capture="user" onChange={handleCapture} style={{ display: 'none' }} />
        </label>
      </div>
      
      {isUploading && <p style={{ marginTop: '30px', color: '#f59e0b', fontWeight: 'bold' }}>ፎቶው ወደ ኮምፒውተሩ እየተላከ ነው... እባክዎ ይጠብቁ! ⏳</p>}
    </div>
  );
}