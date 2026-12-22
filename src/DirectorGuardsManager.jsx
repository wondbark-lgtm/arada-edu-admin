import React from 'react';

export default function DirectorGuardsManager({
  guards,
  handleAddUser,
  isSubmitting,
  styles
}) {
  return (
    <div style={styles.splitView}>
      <div style={styles.formCard}>
        <h3>Register Security Guard</h3>
        <form onSubmit={(e) => handleAddUser(e, 'guard')} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <input name="fullName" type="text" placeholder="Guard Name" required style={styles.input} />
          <input name="phone" type="text" placeholder="Phone (+251...)" required style={styles.input} />
          <select name="gate" style={styles.input}>
            <option value="Main Gate">ዋና በር (Main Gate)</option>
            <option value="Back Gate">የኋላ በር (Back Gate)</option>
            <option value="Cafeteria">ካፌ (Cafeteria)</option>
            <option value="Library">ቤተ መፃህፍት (Library)</option>
          </select>
          <button type="submit" disabled={isSubmitting} style={styles.btnSuccess}>
            {isSubmitting ? 'በመመዝገብ ላይ...' : 'Register Guard'}
          </button>
        </form>
      </div>
      
      <div style={styles.listCard}>
        <h3>Security Staff</h3>
        <ul style={styles.list}>
          {guards.map(g => (
            <li key={g.id} style={styles.listItem}>
              <strong>{g.name}</strong> <br/>
              <span style={styles.subText}>
                📱 {g.phone} | 🔑 PIN: <strong style={{color: '#d97706', backgroundColor: '#fef3c7', padding: '2px 6px', borderRadius: '4px'}}>{g.pin || '1234'}</strong> | ID: {g.id} <br/>
                🚪 Assigned to: {g.assignedGate || 'Main Gate'}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
