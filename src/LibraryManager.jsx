import React, { useState, useEffect } from 'react';
import { db } from './firebase'; 
import { collection, addDoc, query, where, getDocs, serverTimestamp, deleteDoc, doc } from 'firebase/firestore';
import { supabase, BUCKET_NAME } from './supabase';

const ETHIOPIAN_SUBJECTS = [
  { id: 'Science', label: 'General Science (????? ????)' },
  { id: 'Physics', label: 'Physics (????)' },
  { id: 'Chemistry', label: 'Chemistry (?????)' },
  { id: 'Biology', label: 'Biology (????)' },
  { id: 'Mathematics', label: 'Mathematics (???)' },
  { id: 'English', label: 'English (??????)' },
  { id: 'Amharic', label: 'Amharic (????)' },
  { id: 'Information Tech', label: 'Information Technology (IT)' },
  { id: 'Geography', label: 'Geography (?????)' },
  { id: 'History', label: 'History (???)' },
  { id: 'Citizenship', label: 'Citizenship (??-??)' },
  { id: 'Social Studies', label: 'Social Studies (?????? ???)' },
  { id: 'Economics', label: 'Economics (??????)' },
  { id: 'PVA', label: 'PVA (??-???)' },
  { id: 'Other', label: 'Other (??)' }
];

export default function LibraryManager({ schoolId }) {
  const [books, setBooks] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadMode, setUploadMode] = useState('file'); // 'file' | 'link'

  useEffect(() => {
    if (schoolId) fetchBooks();
  }, [schoolId]);

  const fetchBooks = async () => {
    try {
      const q = query(collection(db, 'libraries'), where("schoolId", "==", schoolId));
      const snap = await getDocs(q);
      setBooks(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (error) {
      console.error("?????? ???? ??????:", error);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.type !== 'application/pdf' && !file.name.endsWith('.pdf')) {
        alert("???? ? PDF ??? ?? ????!");
        return;
      }
      setSelectedFile(file);
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    const title = e.target.title.value.trim();
    const gradeLevel = e.target.grade.value;
    const subject = e.target.subject.value;

    let finalPdfUrl = '';
    let fileName = '';

    setIsSubmitting(true);
    setUploadProgress(10);

    try {
      if (uploadMode === 'file') {
        if (!selectedFile) {
          alert("???? ????? ? PDF ??? ????!");
          setIsSubmitting(false);
          return;
        }

        // Generate safe unique filename
        const safeSub = subject.toLowerCase().replace(/[^a-z0-9]/g, '_');
        const timestamp = Date.now();
        const cleanName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storagePath = `grade_${gradeLevel}_${safeSub}_${timestamp}_${cleanName}`;

        setUploadProgress(30);

        // 1. Upload to Supabase Storage Bucket
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from(BUCKET_NAME)
          .upload(storagePath, selectedFile, {
            contentType: 'application/pdf',
            upsert: true
          });

        if (uploadError) {
          throw new Error("Supabase Upload Error: " + uploadError.message);
        }

        setUploadProgress(70);

        // 2. Get Public URL from Supabase
        const { data: urlData } = supabase.storage
          .from(BUCKET_NAME)
          .getPublicUrl(storagePath);

        finalPdfUrl = urlData.publicUrl;
        fileName = selectedFile.name;
      } else {
        const pdfLink = e.target.pdfLink?.value?.trim();
        if (!pdfLink || !pdfLink.startsWith('http')) {
          alert("???? ????? ??????? ??? (URL) ????!");
          setIsSubmitting(false);
          return;
        }
        finalPdfUrl = pdfLink;
        fileName = "External Link";
      }

      setUploadProgress(90);

      // 3. Save to Firestore (dual compatibility: grade/gradeLevel, pdfUrl/fileUrl)
      await addDoc(collection(db, 'libraries'), {
        schoolId: schoolId,
        title: title,
        grade: String(gradeLevel),
        gradeLevel: String(gradeLevel),
        subject: subject,
        pdfUrl: finalPdfUrl,
        fileUrl: finalPdfUrl,
        fileName: fileName,
        fileSize: selectedFile ? selectedFile.size : 0,
        uploadedAt: serverTimestamp()
      });

      setUploadProgress(100);
      alert("?? ???? ???? ??? ????! ????? ????? ???? ?????");
      e.target.reset();
      setSelectedFile(null);
      setIsSubmitting(false);
      setUploadProgress(0);
      fetchBooks();
    } catch (error) {
      console.error(error);
      alert("??? ??????? " + (error.message || "??????? ??????? ?????"));
      setIsSubmitting(false);
      setUploadProgress(0);
    }
  };

  const handleDelete = async (book) => {
    if (!window.confirm(`"${book.title}" ????? ???? ????? ????? ????? ????`)) return;
    try {
      // 1. If it was a Supabase file, delete from storage
      const url = book.pdfUrl || book.fileUrl || '';
      if (url.includes(BUCKET_NAME)) {
        const pathParts = url.split(`/${BUCKET_NAME}/`);
        if (pathParts[1]) {
          await supabase.storage.from(BUCKET_NAME).remove([pathParts[1]]);
        }
      }

      // 2. Delete Firestore record
      await deleteDoc(doc(db, 'libraries', book.id));
      alert("???? ???? ??? ?????!");
      fetchBooks();
    } catch (error) {
      console.error(error);
      alert("???? ??????!");
    }
  };

  return (
    <div style={{ display: 'flex', gap: '30px', alignItems: 'flex-start' }}>
      
      {/* 1. Upload Form */}
      <div style={{ flex: 1, backgroundColor: 'white', padding: '25px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
        <h3 style={{ color: '#0f172a', marginBottom: '8px', fontSize: '18px', fontWeight: '800' }}>?? ??? ???? ??? (Library Upload)</h3>
        <p style={{ color: '#64748b', fontSize: '13px', marginBottom: '20px' }}>
          ? 1? - 12? ??? ?????? ? PDF ???? ???? ?? ???? Study Hub ???????
        </p>

        {/* Upload Mode Selector */}
        <div style={{ display: 'flex', gap: '10px', marginBottom: '16px' }}>
          <button
            type="button"
            onClick={() => setUploadMode('file')}
            style={{
              flex: 1,
              padding: '8px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              backgroundColor: uploadMode === 'file' ? '#3b82f6' : '#f8fafc',
              color: uploadMode === 'file' ? '#fff' : '#475569',
              fontWeight: '700',
              fontSize: '13px',
              cursor: 'pointer'
            }}
          >
            ?? PDF ??? ?? (???)
          </button>
          <button
            type="button"
            onClick={() => setUploadMode('link')}
            style={{
              flex: 1,
              padding: '8px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              backgroundColor: uploadMode === 'link' ? '#3b82f6' : '#f8fafc',
              color: uploadMode === 'link' ? '#fff' : '#475569',
              fontWeight: '700',
              fontSize: '13px',
              cursor: 'pointer'
            }}
          >
            ?? ??????? ??? (URL)
          </button>
        </div>
        
        <form onSubmit={handleUpload} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <div>
            <label style={{ fontSize: '12px', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '4px' }}>????? ??? (Book Title)</label>
            <input name="title" type="text" placeholder="???? Grade 8 General Science" required style={styles.input} />
          </div>
          
          <div style={{ display: 'flex', gap: '12px' }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: '12px', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '4px' }}>???? ??? (Grade)</label>
              <select name="grade" required style={styles.input}>
                <option value="">-- ??? --</option>
                {[1,2,3,4,5,6,7,8,9,10,11,12].map(g => (
                  <option key={g} value={g}>{g}? ??? (Grade {g})</option>
                ))}
                <option value="all">???? ????? (General)</option>
              </select>
            </div>

            <div style={{ flex: 1 }}>
              <label style={{ fontSize: '12px', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '4px' }}>?????? ???? (Subject)</label>
              <select name="subject" required style={styles.input}>
                <option value="">-- ??? --</option>
                {ETHIOPIAN_SUBJECTS.map(s => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </div>
          </div>

          {uploadMode === 'file' ? (
            <div style={{ border: '2px dashed #94a3b8', padding: '20px', borderRadius: '10px', backgroundColor: '#f8fafc', textAlign: 'center' }}>
              <input 
                type="file" 
                id="pdfFileInput"
                accept="application/pdf,.pdf" 
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />
              <label htmlFor="pdfFileInput" style={{ cursor: 'pointer', display: 'block' }}>
                <div style={{ fontSize: '32px', marginBottom: '8px' }}>??</div>
                <span style={{ fontSize: '14px', fontWeight: '700', color: '#2563eb' }}>
                  {selectedFile ? selectedFile.name : "???????? PDF ???? ????"}
                </span>
                {selectedFile ? (
                  <p style={{ fontSize: '12px', color: '#16a34a', marginTop: '4px', fontWeight: '600' }}>
                    ???: {(selectedFile.size / 1024 / 1024).toFixed(2)} MB • ???? ??? ??
                  </p>
                ) : (
                  <p style={{ fontSize: '12px', color: '#94a3b8', marginTop: '4px' }}>
                    ??? 50MB ??? ???? ????? ???? ?? Supabase ?????
                  </p>
                )}
              </label>
            </div>
          ) : (
            <div>
              <label style={{ fontSize: '12px', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '4px' }}>? PDF ??? (Public URL)</label>
              <input 
                name="pdfLink" 
                type="url" 
                placeholder="https://.../book.pdf" 
                required 
                style={styles.input} 
              />
            </div>
          )}

          {isSubmitting && uploadProgress > 0 && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#2563eb', fontWeight: '700', marginBottom: '4px' }}>
                <span>???? ??...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div style={{ height: '8px', width: '100%', backgroundColor: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                <div style={{ width: `${uploadProgress}%`, height: '100%', backgroundColor: '#2563eb', transition: 'width 0.3s' }} />
              </div>
            </div>
          )}

          <button 
            type="submit" 
            disabled={isSubmitting} 
            style={{ 
              padding: '14px', 
              backgroundColor: isSubmitting ? '#94a3b8' : '#2563eb', 
              color: 'white', 
              border: 'none', 
              borderRadius: '8px', 
              cursor: isSubmitting ? 'not-allowed' : 'pointer', 
              fontWeight: '800',
              fontSize: '15px',
              transition: 'background 0.2s'
            }}
          >
            {isSubmitting ? '???? ??...' : '????? ?? (Upload to Library) ??'}
          </button>
        </form>
      </div>

      {/* 2. Uploaded Books List */}
      <div style={{ flex: 1.5, backgroundColor: 'white', padding: '25px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <div>
            <h3 style={{ color: '#0f172a', margin: 0, fontSize: '18px', fontWeight: '800' }}>?? ?????? ????? (Digital Library)</h3>
            <p style={{ color: '#64748b', fontSize: '12px', margin: '4px 0 0 0' }}>??? ????? ?? ?? ?? ????? ?????</p>
          </div>
          <span style={{ backgroundColor: '#eff6ff', color: '#1d4ed8', fontWeight: '800', fontSize: '12px', padding: '4px 10px', borderRadius: '20px' }}>
            {books.length} ?????
          </span>
        </div>
        
        {books.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: '#94a3b8' }}>
            <div style={{ fontSize: '36px', marginBottom: '8px' }}>??</div>
            <p style={{ fontStyle: 'italic', margin: 0 }}>??? ?????? ???? ???? ??? ??? ??? ??? ????</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '12px', maxHeight: '550px', overflowY: 'auto', paddingRight: '4px' }}>
            {books.map(book => {
              const url = book.pdfUrl || book.fileUrl || '';
              return (
                <div key={book.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 16px', border: '1px solid #e2e8f0', borderRadius: '10px', backgroundColor: '#f8fafc' }}>
                  <div style={{ flex: 1, marginRight: '10px' }}>
                    <h4 style={{ margin: '0 0 6px 0', color: '#0f172a', fontSize: '15px', fontWeight: '700' }}>{book.title}</h4>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '11px', color: '#1e293b', backgroundColor: '#e2e8f0', padding: '2px 8px', borderRadius: '6px', fontWeight: '700' }}>
                        {book.grade === 'all' || book.gradeLevel === 'all' ? 'General' : `${book.grade || book.gradeLevel}? ???`}
                      </span>
                      <span style={{ fontSize: '11px', color: '#2563eb', backgroundColor: '#dbeafe', padding: '2px 8px', borderRadius: '6px', fontWeight: '700' }}>
                        {book.subject}
                      </span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    {url && (
                      <a 
                        href={url} 
                        target="_blank" 
                        rel="noopener noreferrer" 
                        style={{ padding: '7px 12px', backgroundColor: '#10b981', color: 'white', textDecoration: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: '700' }}
                      >
                        ??? ??
                      </a>
                    )}
                    <button 
                      onClick={() => handleDelete(book)} 
                      style={{ padding: '7px 12px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: '700' }}
                    >
                      ??? Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

const styles = {
  input: { 
    width: '100%', 
    padding: '11px 12px', 
    border: '1px solid #cbd5e1', 
    borderRadius: '8px', 
    fontSize: '14px', 
    backgroundColor: '#fff',
    outline: 'none',
    boxSizing: 'border-box'
  }
};

