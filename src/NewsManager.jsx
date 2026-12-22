import React, { useState, useEffect } from 'react';
import { db } from './firebase';
import { collection, addDoc, serverTimestamp, getDocs, query,getDoc, where, orderBy, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { CloudinaryService } from './CloudinaryService';
import imageCompression from 'browser-image-compression'; // 👈 የፎቶ ማቅለያው
import { PUSH_GATEWAY_URL } from './config';

export default function NewsManager({ schoolId, authorId, authorName }) {
  // የፎርም ስቴቶች
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('አካዳሚክ');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isUploading, setIsUploading] = useState(false);

  // የ Edit እና ዝርዝር ማሳያ ስቴቶች
  const [newsList, setNewsList] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [oldMediaUrl, setOldMediaUrl] = useState(null); // Edit ስናደርግ የድሮውን ሚዲያ ለመያዝ
  const [oldMediaType, setOldMediaType] = useState(null);

  // 1. የተለጠፉ ዜናዎችን ከዳታቤዝ ማምጣት
  const fetchNews = async () => {
    try {
      const q = query(
        collection(db, 'news'),
        where('schoolId', '==', schoolId)
      );
      const snap = await getDocs(q);
      const fetchedNews = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      fetchedNews.sort((a, b) => {
        const timeA = new Date(b.createdAt?.toDate ? b.createdAt.toDate() : (b.createdAt || 0)).getTime();
        const timeB = new Date(a.createdAt?.toDate ? a.createdAt.toDate() : (a.createdAt || 0)).getTime();
        return timeA - timeB;
      });
      setNewsList(fetchedNews);
    } catch (error) {
      console.error("Error fetching news:", error);
    }
  };

  useEffect(() => {
    fetchNews();
  }, [schoolId]);

  // 2. ፋይል ሲመረጥ (Preview)
  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setSelectedFile(file);
      if (file.type.startsWith('image/')) {
        setPreviewUrl(URL.createObjectURL(file));
      } else {
        setPreviewUrl(null); 
      }
    }
  };

  // 3. ዜና መለጠፊያ እና ማስተካከያ (Submit & Update)
  const handlePostNews = async (e) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      alert("እባክዎ ርዕስ እና ዜናውን ያስገቡ!");
      return;
    }

    setIsUploading(true);
    let finalMediaUrl = oldMediaUrl;
    let finalMediaType = oldMediaType;

    try {
      // አዲስ ፋይል ከተመረጠ ኮምፕረስ አድርጎ ወደ Cloudinary መጫን
      if (selectedFile) {
        let fileToUpload = selectedFile;

        // 🚨 የፎቶ Compression ሎጂክ 🚨
        if (selectedFile.type.startsWith('image/')) {
          const options = {
            maxSizeMB: 0.2, // ፎቶውን እስከ 200KB ያወርደዋል
            maxWidthOrHeight: 1024,
            useWebWorker: true
          };
          fileToUpload = await imageCompression(selectedFile, options);
        }

        const uploadResult = await CloudinaryService.uploadMedia(fileToUpload);
        if (uploadResult.success) {
          finalMediaUrl = uploadResult.url;
          finalMediaType = selectedFile.type.startsWith('image/') ? 'image' : 
                           selectedFile.type.startsWith('video/') ? 'video' : 'pdf';
        } else {
          alert("ፋይሉን መጫን አልተቻለም!");
          setIsUploading(false);
          return;
        }
      }

      // Edit እያደረግን ከሆነ Update ማድረግ
      if (editingId) {
        const newsRef = doc(db, 'news', editingId);
        await updateDoc(newsRef, {
          title: title.trim(),
          content: content.trim(),
          category: category,
          mediaUrl: finalMediaUrl,
          mediaType: finalMediaType,
        });
        alert("ዜናው ተስተካክሏል (Updated)!");
     // ... (ከላይ ያለው ኮድ እንዳለ ሆኖ) ...
      } else {
        // አዲስ ዜና ከሆነ Add ማድረግ
        await addDoc(collection(db, 'news'), {
          schoolId: schoolId,
          title: title.trim(),
          content: content.trim(),
          category: category,
          mediaUrl: finalMediaUrl,
          mediaType: finalMediaType,
          authorId: authorId,
          authorName: authorName || 'ዳይሬክተር',
          createdAt: serverTimestamp()
        });
        alert("ዜናው በተሳካ ሁኔታ ተለጥፏል!");

        // 🚨 አዲሱ የዜና ኖቲፊኬሽን መላኪያ ኮድ 🚨
        try {
          // 1. የትምህርት ቤቱን ትክክለኛ ስም ማምጣት
    
          let exactSchoolName = "ትምህርት ቤቱ";
          const schoolSnap = await getDoc(doc(db, 'schools', schoolId));
          if (schoolSnap.exists()) {
             // 👇 እዚህም ጋር 'schoolName' ቅድሚያ እንዲያገኝ አድርገናል
             exactSchoolName = schoolSnap.data().schoolName || schoolSnap.data().name || "ትምህርት ቤቱ";
          }

          // 2. የትምህርት ቤቱን ተማሪዎች እና ወላጆች በሙሉ ፈልጎ ማምጣት
          const qStudents = query(collection(db, 'students'), where('schoolId', '==', schoolId));
          const studentsSnap = await getDocs(qStudents);
          
          const tokensToSend = new Set();
          const webSubscriptionsToSend = [];

          studentsSnap.forEach(document => {
            const student = document.data();
            if (student.expoPushToken) tokensToSend.add(student.expoPushToken);
            if (student.webPushSubscription) webSubscriptionsToSend.push(student.webPushSubscription);
          });

          // እንዲሁም የወላጆች ቶከን ማምጣት
          try {
            const qParents = query(collection(db, 'users'), where('schoolId', '==', schoolId), where('role', '==', 'parent'));
            const parentsSnap = await getDocs(qParents);
            parentsSnap.forEach(pDoc => {
              const pData = pDoc.data();
              if (pData.expoPushToken) tokensToSend.add(pData.expoPushToken);
              if (pData.webPushSubscription) webSubscriptionsToSend.push(pData.webPushSubscription);
            });
          } catch (pErr) {
            console.log("Parents fetch for news notice:", pErr.message);
          }

          const notifTitle = `${exactSchoolName} • 📢 አዲስ የ${category} ዜና`;
          const snippet = content.trim() ? `\n${content.trim().slice(0, 90)}${content.trim().length > 90 ? '...' : ''}` : '';
          const notifBody = `${title.trim()}${snippet}\n\n👉 ሙሉውን ዜና እና መረጃ ለማንበብ እዚህ ይጫኑ! 👆`;
          const notifData = { route: 'News' };

          // 1. Arada Push Gateway (PWA Web Push + Expo)
          if (webSubscriptionsToSend.length > 0 || tokensToSend.size > 0) {
            try {
              await fetch(PUSH_GATEWAY_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  subscriptions: webSubscriptionsToSend,
                  tokens: Array.from(tokensToSend),
                  title: notifTitle,
                  body: notifBody,
                  data: notifData,
                }),
              });
              console.log("News push sent via Arada Push Gateway!");
            } catch (gwErr) {
              console.log("Gateway news push notice:", gwErr.message);
            }
          }

          // 2. Vite Proxy fallback (ለሞባይል)
          if (tokensToSend.size > 0) {
            const pushTickets = Array.from(tokensToSend).map(token => ({
              to: token,
              sound: 'default',
              title: notifTitle,
              body: notifBody,
              data: notifData,
            }));

            try {
              await fetch('/api/expo-push', {
                method: 'POST',
                headers: {
                  'Accept': 'application/json',
                  'Content-Type': 'application/json'
                },
                body: JSON.stringify(pushTickets),
              });
            } catch (proxyErr) {
              console.log("Proxy news push notice:", proxyErr.message);
            }
          }
        } catch (pushError) {
          console.error("News Push Error:", pushError);
        }
        // 🚨 (እስከዚህ ድረስ) 🚨

      }
      
      resetForm();
      fetchNews(); // ዝርዝሩን ሪፍሬሽ ማድረግ
      
    } catch (error) {
      console.error("Post Error:", error);
      alert("ሲስተሙ ላይ ችግር ተፈጥሯል፣ እንደገና ይሞክሩ።");
    }
    setIsUploading(false);
  };
  

  // 4. ዜና ለማጥፋት (Delete)
  const handleDelete = async (id) => {
    if (window.confirm("ይህንን ዜና ማጥፋት እንደሚፈልጉ እርግጠኛ ነዎት?")) {
      try {
        await deleteDoc(doc(db, 'news', id));
        fetchNews();
      } catch (error) {
        alert("ማጥፋት አልተቻለም!");
      }
    }
  };

  // 5. ዜና ለማስተካከል ፎርሙ ላይ ማምጣት (Edit)
  const handleEdit = (newsItem) => {
    setEditingId(newsItem.id);
    setTitle(newsItem.title);
    setContent(newsItem.content);
    setCategory(newsItem.category);
    setOldMediaUrl(newsItem.mediaUrl);
    setOldMediaType(newsItem.mediaType);
    setPreviewUrl(newsItem.mediaType === 'image' ? newsItem.mediaUrl : null);
    setSelectedFile(null);
    window.scrollTo({ top: 0, behavior: 'smooth' }); // ወደ ላይ እንዲመልሰው
  };

  const resetForm = () => {
    setTitle('');
    setContent('');
    setCategory('አካዳሚክ');
    setSelectedFile(null);
    setPreviewUrl(null);
    setEditingId(null);
    setOldMediaUrl(null);
    setOldMediaType(null);
  };

  return (
    <div style={{ display: 'flex', gap: '20px', padding: '20px', maxWidth: '1200px', margin: '0 auto' }}>
      
      {/* 🚨 የግራ በኩል: ፎርም 🚨 */}
      <div style={{ flex: '1', backgroundColor: '#fff', padding: '20px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)', height: 'fit-content' }}>
        <h2 style={{ color: '#1e293b', marginBottom: '20px' }}>
          {editingId ? 'ዜና ማስተካከያ (Edit)' : 'አዲስ ዜና / ማስታወቂያ ለጥፍ'}
        </h2>
        
        <form onSubmit={handlePostNews}>
          <div style={{ marginBottom: '15px' }}>
            <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>ርዕስ</label>
            <input 
              type="text" 
              value={title} 
              onChange={(e) => setTitle(e.target.value)} 
              placeholder="የዜናው ርዕስ..."
              style={{ width: '100%', padding: '10px', borderRadius: '5px', border: '1px solid #cbd5e1' }}
              required
            />
          </div>

          <div style={{ marginBottom: '15px' }}>
            <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>ምድብ (Category)</label>
            <select 
              value={category} 
              onChange={(e) => setCategory(e.target.value)}
              style={{ width: '100%', padding: '10px', borderRadius: '5px', border: '1px solid #cbd5e1' }}
            >
              <option value="አካዳሚክ">አካዳሚክ</option>
              <option value="ክለብ">ክለብ</option>
              <option value="ስፖርት">ስፖርት</option>
              <option value="አጠቃላይ">አጠቃላይ</option>
            </select>
          </div>

          <div style={{ marginBottom: '15px' }}>
            <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>ዝርዝር መረጃ</label>
            <textarea 
              value={content} 
              onChange={(e) => setContent(e.target.value)} 
              placeholder="ዜናውን እዚህ ይፃፉ..."
              rows="5"
              style={{ width: '100%', padding: '10px', borderRadius: '5px', border: '1px solid #cbd5e1', resize: 'vertical' }}
              required
            />
          </div>

          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>ፎቶ፣ ቪዲዮ ወይም PDF አያይዝ</label>
            <input 
              type="file" 
              accept="image/*,video/*,application/pdf" 
              onChange={handleFileChange} 
              style={{ marginBottom: '10px' }}
            />
            
            {previewUrl && (
              <div style={{ marginTop: '10px', position: 'relative', display: 'inline-block' }}>
                <img src={previewUrl} alt="Preview" style={{ maxWidth: '200px', borderRadius: '8px', border: '1px solid #e2e8f0' }} />
                <button 
                  type="button"
                  onClick={() => { setSelectedFile(null); setPreviewUrl(null); setOldMediaUrl(null); }}
                  style={{ position: 'absolute', top: '-10px', right: '-10px', background: 'red', color: 'white', border: 'none', borderRadius: '50%', width: '25px', height: '25px', cursor: 'pointer' }}
                >
                  X
                </button>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button 
              type="submit" 
              disabled={isUploading}
              style={{ flex: 1, padding: '12px', backgroundColor: '#272B6E', color: '#fff', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: isUploading ? 'not-allowed' : 'pointer' }}
            >
              {isUploading ? 'በመጫን ላይ...' : editingId ? 'አስተካክል (Update)' : 'ለጥፍ (Post)'}
            </button>
            
            {editingId && (
              <button 
                type="button" 
                onClick={resetForm}
                style={{ padding: '12px', backgroundColor: '#94a3b8', color: '#fff', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer' }}
              >
                ተወው (Cancel)
              </button>
            )}
          </div>
        </form>
      </div>

      {/* 🚨 የቀኝ በኩል: የተለጠፉ ዜናዎች ዝርዝር 🚨 */}
      <div style={{ flex: '1', backgroundColor: '#f8fafc', padding: '20px', borderRadius: '8px', overflowY: 'auto', maxHeight: '80vh' }}>
        <h3 style={{ borderBottom: '2px solid #e2e8f0', paddingBottom: '10px', marginBottom: '15px' }}>የተለጠፉ ዜናዎች</h3>
        
        {newsList.length === 0 ? (
          <p style={{ color: '#64748b' }}>ምንም የተለጠፈ ዜና የለም።</p>
        ) : (
          newsList.map(news => (
            <div key={news.id} style={{ backgroundColor: '#fff', padding: '15px', borderRadius: '8px', marginBottom: '15px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <span style={{ backgroundColor: '#e0f2fe', color: '#0284c7', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: 'bold' }}>
                  {news.category}
                </span>
                <div>
                  <button onClick={() => handleEdit(news)} style={{ marginRight: '10px', background: 'none', border: 'none', color: '#f59e0b', cursor: 'pointer', fontWeight: 'bold' }}>Edit</button>
                  <button onClick={() => handleDelete(news.id)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontWeight: 'bold' }}>Delete</button>
                </div>
              </div>
              <h4 style={{ margin: '0 0 10px 0', color: '#1e293b' }}>{news.title}</h4>
              <p style={{ color: '#475569', fontSize: '14px', margin: '0' }}>{news.content.substring(0, 80)}...</p>
            </div>
          ))
        )}
      </div>

    </div>
  );
}