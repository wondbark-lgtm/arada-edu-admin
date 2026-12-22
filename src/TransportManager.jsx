import React, { useState, useEffect, useRef } from 'react';
import { db, realtimeDb } from './firebase';
import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  serverTimestamp,
  doc,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import { onValue, ref } from 'firebase/database';

export default function TransportManager({ schoolId }) {
  const [buses, setBuses] = useState([]);
  const [students, setStudents] = useState([]);
  const [liveBuses, setLiveBuses] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form states
  const [busName, setBusName] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [routeDescription, setRouteDescription] = useState('');
  const [capacity, setCapacity] = useState('25');

  // Modals
  const [activeModal, setActiveModal] = useState(null); // 'roster' | 'edit' | null
  const [selectedBus, setSelectedBus] = useState(null);
  const [editFormData, setEditFormData] = useState({});

  const iframeRef = useRef(null);

  useEffect(() => {
    if (!schoolId) return;
    fetchBusesAndStudents();
    listenToLiveBuses();
  }, [schoolId]);

  const fetchBusesAndStudents = async () => {
    setIsLoading(true);
    try {
      // Fetch Buses
      const busQ = query(collection(db, 'buses'), where('schoolId', '==', schoolId));
      const busSnap = await getDocs(busQ);
      const busesData = busSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      setBuses(busesData);

      // Fetch Students assigned to transport
      const studQ = query(collection(db, 'students'), where('schoolId', '==', schoolId));
      const studSnap = await getDocs(studQ);
      const studs = studSnap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .filter(s => s.busId && s.busId !== 'none');
      setStudents(studs);
    } catch (error) {
      console.error('Error fetching transport data:', error);
    }
    setIsLoading(false);
  };

  const listenToLiveBuses = () => {
    if (!realtimeDb) return;
    const liveRef = ref(realtimeDb, 'live_buses');
    const unsub = onValue(liveRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        setLiveBuses(data);
        updateLiveMap(data);
      } else {
        setLiveBuses({});
      }
    });
    return () => unsub();
  };

  const updateLiveMap = (liveData) => {
    if (iframeRef.current && iframeRef.current.contentWindow) {
      const activeList = Object.entries(liveData)
        .filter(([, v]) => v && !v.isOffline && v.latitude && v.longitude)
        .map(([id, v]) => ({ id, ...v }));

      iframeRef.current.contentWindow.postMessage(
        {
          type: 'UPDATE_FLEET',
          buses: activeList,
        },
        '*'
      );
    }
  };

  const handleRegisterBus = async (e) => {
    e.preventDefault();
    if (!busName || !driverName) {
      alert('እባክዎትን የአውቶቡስ ስምና የሹፌሩን ስም ያስገቡ!');
      return;
    }

    setIsSubmitting(true);
    try {
      await addDoc(collection(db, 'buses'), {
        schoolId,
        busName: busName.trim(),
        driverName: driverName.trim(),
        driverPhone: driverPhone.trim(),
        plateNumber: plateNumber.trim(),
        routeDescription: routeDescription.trim(),
        capacity: Number(capacity) || 25,
        status: 'Offline',
        createdAt: serverTimestamp(),
      });

      alert('አውቶቡሱ በተሳካ ሁኔታ ተመዝግቧል!');

      setBusName('');
      setDriverName('');
      setDriverPhone('');
      setPlateNumber('');
      setRouteDescription('');
      setCapacity('25');

      fetchBusesAndStudents();
    } catch (error) {
      console.error('Error registering bus:', error);
      alert('ስህተት ተፈጥሯል፣ እንደገና ይሞክሩ።');
    }
    setIsSubmitting(false);
  };



  const handleDeleteBus = async (bus) => {
    const assignedCount = students.filter(s => s.busId === bus.id).length;
    if (assignedCount > 0) {
      if (!window.confirm(`ማስጠንቀቂያ! በዚህ አውቶቡስ ላይ ${assignedCount} ተማሪዎች ተመዝግበዋል። ቢሰረዝ ተማሪዎቹ ያለ ሰርቪስ ይቀራሉ። እርግጠኛ ነዎት?`)) {
        return;
      }
    } else {
      if (!window.confirm(`የ ${bus.busName} መረጃን መሰረዝ ይፈልጋሉ?`)) return;
    }

    try {
      await deleteDoc(doc(db, 'buses', bus.id));
      alert('አውቶቡሱ ተሰርዟል');
      fetchBusesAndStudents();
    } catch (e) {
      alert('መሰረዝ አልተቻለም');
    }
  };

  const handleOpenEdit = (bus) => {
    setSelectedBus(bus);
    setEditFormData({
      busName: bus.busName || '',
      driverName: bus.driverName || '',
      driverPhone: bus.driverPhone || '',
      plateNumber: bus.plateNumber || '',
      routeDescription: bus.routeDescription || '',
      capacity: bus.capacity || 25,
    });
    setActiveModal('edit');
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    try {
      await updateDoc(doc(db, 'buses', selectedBus.id), {
        ...editFormData,
        capacity: Number(editFormData.capacity) || 25,
      });
      alert('መረጃው ተዘምኗል ✅');
      setActiveModal(null);
      fetchBusesAndStudents();
    } catch (err) {
      alert('ማዘመን አልተቻለም');
    }
  };

  const handleOpenRoster = (bus) => {
    setSelectedBus(bus);
    setActiveModal('roster');
  };

  // KPIs
  const totalBusesCount = buses.length;
  const activeBusesCount = buses.filter(b => {
    const live = liveBuses[b.id];
    return (live && !live.isOffline) || (b.status && b.status !== 'Offline');
  }).length;
  const offlineBusesCount = totalBusesCount - activeBusesCount;
  const totalRidersCount = students.length;

  const fleetMapHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
      <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
      <style>
        body, html, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #F8FAFC; }
        .fleet-marker {
          background: #0284C7;
          color: white;
          border-radius: 50%;
          width: 38px;
          height: 38px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 20px;
          box-shadow: 0 4px 10px rgba(2,132,199,0.5);
          border: 2px solid white;
          animation: pulse 2s infinite;
        }
        @keyframes pulse {
          0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(2,132,199,0.7); }
          70% { transform: scale(1.05); box-shadow: 0 0 0 8px rgba(2,132,199,0); }
          100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(2,132,199,0); }
        }
      </style>
    </head>
    <body>
      <div id="map"></div>
      <script>
        var map = L.map('map', { zoomControl: true }).setView([9.0300, 38.7400], 12);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '© OpenStreetMap'
        }).addTo(map);

        var markers = {};

        window.addEventListener('message', function(event) {
          try {
            var data = event.data;
            if (typeof data === 'string') data = JSON.parse(data);
            if (!data || data.type !== 'UPDATE_FLEET') return;

            var buses = data.buses || [];
            var group = [];

            buses.forEach(function(b) {
              var lat = b.latitude;
              var lng = b.longitude;
              var id = b.id;
              var speed = b.speed || 0;
              var tripType = b.tripType || 'በጉዞ ላይ';

              var icon = L.divIcon({
                className: 'custom-fleet-icon',
                html: '<div class="fleet-marker">🚌</div>',
                iconSize: [38, 38],
                iconAnchor: [19, 19]
              });

              if (!markers[id]) {
                markers[id] = L.marker([lat, lng], { icon: icon }).addTo(map);
              } else {
                markers[id].setLatLng([lat, lng]);
              }

              markers[id].bindPopup(
                '<b>🚌 ' + (b.busName || id) + '</b><br>' +
                'ፍጥነት: ' + speed + ' km/h<br>' +
                'ሁኔታ: ' + tripType
              );

              group.push([lat, lng]);
            });

            if (group.length > 0) {
              map.fitBounds(group, { padding: [40, 40], maxZoom: 15 });
            }
          } catch(e) {}
        });
      </script>
    </body>
    </html>
  `;

  return (
    <div style={styles.container}>
      {/* ── KPI Summary Cards ── */}
      <div style={styles.kpiGrid}>
        <div style={styles.kpiCard}>
          <span style={styles.kpiIcon}>🚌</span>
          <div>
            <div style={styles.kpiValue}>{totalBusesCount}</div>
            <div style={styles.kpiLabel}>ጠቅላላ አውቶቡሶች</div>
          </div>
        </div>

        <div style={{ ...styles.kpiCard, borderLeft: '4px solid #10b981' }}>
          <span style={styles.kpiIcon}>🟢</span>
          <div>
            <div style={{ ...styles.kpiValue, color: '#10b981' }}>{activeBusesCount}</div>
            <div style={styles.kpiLabel}>አሁን ጉዞ ላይ ያሉ</div>
          </div>
        </div>

        <div style={{ ...styles.kpiCard, borderLeft: '4px solid #94a3b8' }}>
          <span style={styles.kpiIcon}>⚪</span>
          <div>
            <div style={styles.kpiValue}>{offlineBusesCount}</div>
            <div style={styles.kpiLabel}>የቆሙ / ከመስመር ውጭ</div>
          </div>
        </div>

        <div style={{ ...styles.kpiCard, borderLeft: '4px solid #0284c7' }}>
          <span style={styles.kpiIcon}>👥</span>
          <div>
            <div style={{ ...styles.kpiValue, color: '#0284c7' }}>{totalRidersCount}</div>
            <div style={styles.kpiLabel}>የሰርቪስ ተጠቃሚ ተማሪዎች</div>
          </div>
        </div>
      </div>

      {/* ── Live Fleet Map ── */}
      <div style={styles.mapCard}>
        <div style={styles.mapHeader}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '20px' }}>🗺️</span>
            <h3 style={{ margin: 0, color: '#0f172a', fontSize: '16px' }}>የአውቶቡሶች የቀጥታ መከታተያ ካርታ (Live Fleet Map)</h3>
          </div>
          <span style={{ fontSize: '13px', color: '#64748b' }}>
            {activeBusesCount > 0 ? `🟢 ${activeBusesCount} አውቶቡስ በእንቅስቃሴ ላይ ነው` : '⚪ በአሁኑ ሰዓት ጉዞ ላይ ያለ አውቶቡስ የለም'}
          </span>
        </div>
        <div style={styles.mapFrameWrapper}>
          <iframe
            ref={iframeRef}
            srcDoc={fleetMapHtml}
            style={styles.mapIframe}
            title="Fleet Live Map"
            onLoad={() => updateLiveMap(liveBuses)}
          />
        </div>
      </div>

      {/* ── Split View: Add Form & Bus List ── */}
      <div style={styles.splitView}>
        {/* Registration Form */}
        <div style={styles.formCard}>
          <h3 style={styles.cardHeading}>➕ አዲስ አውቶቡስ እና ሹፌር መመዝገቢያ</h3>
          <form onSubmit={handleRegisterBus} style={styles.form}>
            <div>
              <label style={styles.label}>የአውቶቡስ ስም/ቁጥር (Bus Name/No) *</label>
              <input
                type="text"
                value={busName}
                onChange={e => setBusName(e.target.value)}
                placeholder="ምሳሌ: Bus #4 (አራዳ ኤክስፕረስ)"
                style={styles.input}
                required
              />
            </div>

            <div>
              <label style={styles.label}>የሹፌሩ ሙሉ ስም (Driver Name) *</label>
              <input
                type="text"
                value={driverName}
                onChange={e => setDriverName(e.target.value)}
                placeholder="ምሳሌ: አበበ ከበደ"
                style={styles.input}
                required
              />
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <div style={{ flex: 1 }}>
                <label style={styles.label}>የሹፌሩ ስልክ (Phone)</label>
                <input
                  type="text"
                  value={driverPhone}
                  onChange={e => setDriverPhone(e.target.value)}
                  placeholder="0911..."
                  style={styles.input}
                />
              </div>
              <div style={{ flex: 1 }}>
                <label style={styles.label}>የሰሌዳ ቁጥር (Plate No)</label>
                <input
                  type="text"
                  value={plateNumber}
                  onChange={e => setPlateNumber(e.target.value)}
                  placeholder="ኮድ 3 - 12345"
                  style={styles.input}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <div style={{ flex: 2 }}>
                <label style={styles.label}>የጉዞ መስመር (Route / Area)</label>
                <input
                  type="text"
                  value={routeDescription}
                  onChange={e => setRouteDescription(e.target.value)}
                  placeholder="ቦሌ - መገናኛ - ሲኤምሲ"
                  style={styles.input}
                />
              </div>
              <div style={{ flex: 1 }}>
                <label style={styles.label}>መቀመጫ (Capacity)</label>
                <input
                  type="number"
                  value={capacity}
                  onChange={e => setCapacity(e.target.value)}
                  style={styles.input}
                />
              </div>
            </div>

            <button type="submit" disabled={isSubmitting} style={styles.btnPrimary}>
              {isSubmitting ? 'በመመዝገብ ላይ...' : '✓ አውቶቡሱን መዝግብ (Register)'}
            </button>
          </form>
        </div>

        {/* Bus List */}
        <div style={styles.listCard}>
          <div style={styles.listHeader}>
            <h3 style={{ margin: 0, color: '#0f172a', fontSize: '16px' }}>📍 የተመዘገቡ አውቶቡሶች ዝርዝር</h3>
            <span style={styles.countBadge}>ጠቅላላ፡ {buses.length}</span>
          </div>

          {isLoading ? (
            <p style={styles.loadingText}>መረጃ በማምጣት ላይ...</p>
          ) : buses.length === 0 ? (
            <p style={styles.emptyText}>ምንም የተመዘገበ አውቶቡስ የለም።</p>
          ) : (
            <div style={styles.busList}>
              {buses.map(bus => {
                const live = liveBuses[bus.id];
                const isActive = (live && !live.isOffline) || (bus.status && bus.status !== 'Offline');
                const assignedRiders = students.filter(s => s.busId === bus.id);
                const cap = bus.capacity || 25;
                const fillPercent = Math.min(100, Math.round((assignedRiders.length / cap) * 100));

                return (
                  <div key={bus.id} style={styles.busItem}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                      <div style={styles.busIconBadge}>🚌</div>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <h4 style={styles.busItemTitle}>{bus.busName}</h4>
                          <span style={isActive ? styles.statusActiveBadge : styles.statusOfflineBadge}>
                            {isActive ? '🟢 በጉዞ ላይ' : '⚪ የቆመ'}
                          </span>
                        </div>
                        <p style={styles.busItemMeta}>
                          ሹፌር፦ <strong>{bus.driverName}</strong> {bus.driverPhone && `(${bus.driverPhone})`}
                        </p>
                        {bus.routeDescription && (
                          <p style={styles.busRouteText}>🛣️ {bus.routeDescription}</p>
                        )}
                        {/* Capacity Bar */}
                        <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <div style={styles.capacityBar}>
                            <div style={{ ...styles.capacityFill, width: `${fillPercent}%`, backgroundColor: fillPercent >= 100 ? '#ef4444' : '#0284c7' }} />
                          </div>
                          <span style={{ fontSize: '12px', color: '#64748b', fontWeight: '600' }}>
                            {assignedRiders.length} / {cap} ተማሪዎች ({fillPercent}%)
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-end' }}>

                      <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                        <button
                          onClick={() => handleOpenRoster(bus)}
                          style={styles.btnSecondarySmall}
                          title="የተሳፋሪዎችን ዝርዝር ተመልከት"
                        >
                          👥 ተሳፋሪዎች ({assignedRiders.length})
                        </button>
                        <button
                          onClick={() => handleOpenEdit(bus)}
                          style={styles.btnEditSmall}
                          title="መረጃውን አስተካክል"
                        >
                          ✏️
                        </button>
                        <button
                          onClick={() => handleDeleteBus(bus)}
                          style={styles.btnDeleteSmall}
                          title="አውቶቡሱን ሰርዝ"
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Modal: Passenger Roster ── */}
      {activeModal === 'roster' && selectedBus && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalContent}>
            <div style={styles.modalHeader}>
              <h3 style={{ margin: 0, color: '#0f172a' }}>
                👥 የ {selectedBus.busName} የተሳፋሪዎች ዝርዝር
              </h3>
              <button onClick={() => setActiveModal(null)} style={styles.modalCloseBtn}>✕</button>
            </div>

            <div style={{ padding: '20px' }}>
              <div style={{ marginBottom: '14px', color: '#64748b', fontSize: '13px' }}>
                ሹፌር፦ <strong>{selectedBus.driverName}</strong> | መስመር፦ {selectedBus.routeDescription || 'አልተገለጸም'}
              </div>

              {students.filter(s => s.busId === selectedBus.id).length === 0 ? (
                <p style={{ textAlign: 'center', color: '#94a3b8', padding: '30px 0' }}>
                  በዚህ አውቶቡስ ላይ የተመደበ ተማሪ የለም። የተማሪዎች ማኔጀር ላይ በመሄድ ማሳፈር ይችላሉ።
                </p>
              ) : (
                <div style={{ maxHeight: '350px', overflowY: 'auto' }}>
                  <table style={styles.table}>
                    <thead>
                      <tr style={styles.tableHeaderRow}>
                        <th style={styles.th}>ተማሪ ስም</th>
                        <th style={styles.th}>ክፍል</th>
                        <th style={styles.th}>የማቆሚያ ቦታ</th>
                        <th style={styles.th}>የወላጅ ስልክ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {students
                        .filter(s => s.busId === selectedBus.id)
                        .map(s => (
                          <tr key={s.id} style={styles.tableRow}>
                            <td style={styles.td}><strong>{s.fullName}</strong></td>
                            <td style={styles.td}>Grade {s.currentGrade || 'N/A'}</td>
                            <td style={styles.td}>{s.pickupStop || s.address || 'መደበኛ'}</td>
                            <td style={styles.td}>
                              {s.parentPhone || s.phone ? (
                                <a href={`tel:${s.parentPhone || s.phone}`} style={{ color: '#0284c7', textDecoration: 'none', fontWeight: 'bold' }}>
                                  📞 {s.parentPhone || s.phone}
                                </a>
                              ) : (
                                <span style={{ color: '#94a3b8' }}>የለም</span>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Edit Bus ── */}
      {activeModal === 'edit' && selectedBus && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalContent}>
            <div style={styles.modalHeader}>
              <h3 style={{ margin: 0, color: '#0f172a' }}>✏️ የአውቶቡስ መረጃ ማስተካከያ</h3>
              <button onClick={() => setActiveModal(null)} style={styles.modalCloseBtn}>✕</button>
            </div>
            <form onSubmit={handleSaveEdit} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={styles.label}>የአውቶቡስ ስም</label>
                <input
                  type="text"
                  value={editFormData.busName}
                  onChange={e => setEditFormData({ ...editFormData, busName: e.target.value })}
                  style={styles.input}
                  required
                />
              </div>
              <div>
                <label style={styles.label}>የሹፌሩ ስም</label>
                <input
                  type="text"
                  value={editFormData.driverName}
                  onChange={e => setEditFormData({ ...editFormData, driverName: e.target.value })}
                  style={styles.input}
                  required
                />
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <div style={{ flex: 1 }}>
                  <label style={styles.label}>ስልክ</label>
                  <input
                    type="text"
                    value={editFormData.driverPhone}
                    onChange={e => setEditFormData({ ...editFormData, driverPhone: e.target.value })}
                    style={styles.input}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={styles.label}>ሰሌዳ ቁጥር</label>
                  <input
                    type="text"
                    value={editFormData.plateNumber}
                    onChange={e => setEditFormData({ ...editFormData, plateNumber: e.target.value })}
                    style={styles.input}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <div style={{ flex: 2 }}>
                  <label style={styles.label}>የጉዞ መስመር</label>
                  <input
                    type="text"
                    value={editFormData.routeDescription}
                    onChange={e => setEditFormData({ ...editFormData, routeDescription: e.target.value })}
                    style={styles.input}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={styles.label}>መቀመጫ</label>
                  <input
                    type="number"
                    value={editFormData.capacity}
                    onChange={e => setEditFormData({ ...editFormData, capacity: e.target.value })}
                    style={styles.input}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button type="button" onClick={() => setActiveModal(null)} style={styles.btnCancel}>ይቅር</button>
                <button type="submit" style={styles.btnPrimary}>አዘምን (Save)</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const styles = {
  container: { display: 'flex', flexDirection: 'column', gap: '20px' },

  kpiGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '15px' },
  kpiCard: {
    backgroundColor: 'white',
    padding: '18px',
    borderRadius: '12px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
    display: 'flex',
    alignItems: 'center',
    gap: '15px',
    border: '1px solid #e2e8f0',
  },
  kpiIcon: { fontSize: '28px' },
  kpiValue: { fontSize: '24px', fontWeight: '900', color: '#0f172a' },
  kpiLabel: { fontSize: '12px', color: '#64748b', fontWeight: '600', marginTop: '2px' },

  mapCard: {
    backgroundColor: 'white',
    borderRadius: '12px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
    border: '1px solid #e2e8f0',
    overflow: 'hidden',
  },
  mapHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '14px 20px',
    borderBottom: '1px solid #f1f5f9',
  },
  mapFrameWrapper: { height: '320px', width: '100%' },
  mapIframe: { width: '100%', height: '100%', border: 'none' },

  splitView: { display: 'flex', gap: '20px', flexWrap: 'wrap' },
  formCard: {
    flex: 1,
    backgroundColor: 'white',
    padding: '20px',
    borderRadius: '12px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
    minWidth: '320px',
    border: '1px solid #e2e8f0',
  },
  listCard: {
    flex: 2,
    backgroundColor: 'white',
    padding: '20px',
    borderRadius: '12px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
    minWidth: '400px',
    border: '1px solid #e2e8f0',
  },

  cardHeading: { margin: '0 0 16px 0', color: '#0f172a', fontSize: '16px', borderBottom: '2px solid #f1f5f9', paddingBottom: '10px' },
  form: { display: 'flex', flexDirection: 'column', gap: '14px' },
  label: { display: 'block', fontSize: '12px', color: '#475569', marginBottom: '6px', fontWeight: '700' },
  input: { width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box' },

  btnPrimary: {
    padding: '12px',
    backgroundColor: '#0284c7',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    fontWeight: 'bold',
    fontSize: '14px',
  },
  btnCancel: {
    padding: '10px 16px',
    backgroundColor: '#f1f5f9',
    color: '#475569',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    fontWeight: 'bold',
    fontSize: '13px',
  },

  listHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #f1f5f9', paddingBottom: '10px' },
  countBadge: { backgroundColor: '#e0f2fe', color: '#0284c7', padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 'bold' },

  busList: { marginTop: '15px', display: 'flex', flexDirection: 'column', gap: '12px' },
  busItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    padding: '14px',
    borderRadius: '10px',
    border: '1px solid #e2e8f0',
  },
  busIconBadge: { backgroundColor: '#e0f2fe', padding: '10px', borderRadius: '10px', fontSize: '22px' },
  busItemTitle: { margin: 0, color: '#0f172a', fontSize: '15px' },
  statusActiveBadge: { backgroundColor: '#dcfce7', color: '#15803d', padding: '2px 8px', borderRadius: '10px', fontSize: '11px', fontWeight: '800' },
  statusOfflineBadge: { backgroundColor: '#f1f5f9', color: '#94a3b8', padding: '2px 8px', borderRadius: '10px', fontSize: '11px', fontWeight: '800', border: '1px solid #cbd5e1' },
  busItemMeta: { margin: '4px 0 0 0', color: '#64748b', fontSize: '13px' },
  busRouteText: { margin: '3px 0 0 0', color: '#0284c7', fontSize: '12px', fontWeight: '600' },

  capacityBar: { width: '120px', height: '6px', backgroundColor: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' },
  capacityFill: { height: '100%', borderRadius: '3px' },

  pinBadge: { backgroundColor: '#f1f5f9', color: '#334155', padding: '4px 8px', borderRadius: '6px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' },
  pinResetBtn: { background: 'none', border: 'none', cursor: 'pointer', fontSize: '12px', padding: '2px' },

  btnSecondarySmall: { padding: '6px 10px', backgroundColor: '#e0f2fe', color: '#0284c7', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '12px' },
  btnEditSmall: { padding: '6px 10px', backgroundColor: '#fef3c7', color: '#b45309', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' },
  btnDeleteSmall: { padding: '6px 10px', backgroundColor: '#fee2e2', color: '#b91c1c', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' },

  loadingText: { textAlign: 'center', color: '#94a3b8', margin: '30px 0' },
  emptyText: { textAlign: 'center', color: '#94a3b8', margin: '30px 0', fontStyle: 'italic' },

  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  modalContent: {
    backgroundColor: 'white',
    borderRadius: '14px',
    width: '90%',
    maxWidth: '550px',
    overflow: 'hidden',
    boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)',
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 20px',
    borderBottom: '1px solid #f1f5f9',
    backgroundColor: '#f8fafc',
  },
  modalCloseBtn: { background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: '#64748b' },

  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'left' },
  tableHeaderRow: { backgroundColor: '#f1f5f9' },
  th: { padding: '10px 12px', fontSize: '12px', color: '#475569', fontWeight: '700' },
  tableRow: { borderBottom: '1px solid #f1f5f9' },
  td: { padding: '10px 12px', fontSize: '13px', color: '#1e293b' },
};