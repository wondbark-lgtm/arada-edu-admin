import React from 'react';

// 1. የስታቲስቲክስ ማሳያ ካርድ (Stat Card)
export const StatCard = ({ title, count, color = '#1e293b' }) => (
  <div style={{ flex: 1, background: 'white', padding: '25px', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
    <h3 style={{ margin: '0 0 10px', color: '#64748b', fontSize: '14px' }}>{title}</h3>
    <p style={{ fontSize: '32px', margin: 0, fontWeight: 'bold', color: color }}>{count}</p>
  </div>
);

// 2. የጋራ ፎርም ማስገቢያ (Form Input)
export const FormInput = ({ label, type = 'text', value, onChange, placeholder, required = true }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '15px' }}>
    {label && <label style={{ fontSize: '14px', color: '#475569', fontWeight: 'bold' }}>{label}</label>}
    <input 
      type={type} 
      value={value} 
      onChange={onChange} 
      placeholder={placeholder} 
      required={required} 
      style={{ padding: '12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '15px' }} 
    />
  </div>
);

// 3. የጋራ ቁልፍ (Button)
export const Button = ({ children, onClick, type = 'button', variant = 'primary', disabled = false }) => {
  const getBgColor = () => {
    switch(variant) {
      case 'success': return '#10b981';
      case 'danger': return '#ef4444';
      case 'warning': return '#f59e0b';
      default: return '#3b82f6';
    }
  };

  return (
    <button 
      type={type} 
      onClick={onClick} 
      disabled={disabled}
      style={{ 
        padding: '12px 20px', 
        background: disabled ? '#94a3b8' : getBgColor(), 
        color: 'white', 
        border: 'none', 
        borderRadius: '6px', 
        cursor: disabled ? 'not-allowed' : 'pointer', 
        fontWeight: 'bold', 
        fontSize: '15px' 
      }}
    >
      {children}
    </button>
  );
};

// 4. የጋራ ዳታ ቴብል (Data Table)
export const DataTable = ({ columns, data, emptyMessage = "ምንም መረጃ አልተገኘም" }) => (
  <div style={{ backgroundColor: 'white', borderRadius: '10px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', overflow: 'hidden' }}>
    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
      <thead>
        <tr>
          {columns.map((col, index) => (
            <th key={index} style={{ padding: '15px 20px', backgroundColor: '#f1f5f9', color: '#475569', fontWeight: '600', borderBottom: '1px solid #e2e8f0' }}>
              {col}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {data.length === 0 ? (
          <tr>
            <td colSpan={columns.length} style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>{emptyMessage}</td>
          </tr>
        ) : (
          data.map((row, rowIndex) => (
            <tr key={rowIndex} style={{ borderBottom: '1px solid #e2e8f0' }}>
              {Object.values(row).map((cell, cellIndex) => (
                <td key={cellIndex} style={{ padding: '15px 20px', color: '#1e293b' }}>{cell}</td>
              ))}
            </tr>
          ))
        )}
      </tbody>
    </table>
  </div>
);