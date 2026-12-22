import React from 'react';

export default function DirectorAuthFlow({
  sessionError,
  setSessionError,
  setIsCheckingAuth,
  isCheckingAuth,
  isLoggedIn,
  loginStep,
  setLoginStep,
  directorPhoneInput,
  setDirectorPhoneInput,
  directorOtpInput,
  setDirectorOtpInput,
  handleSendDirectorOtp,
  handleVerifyDirectorOtp,
  isSendingOtp,
  isVerifyingOtp,
  otpCountdown,
  pendingDirectorData,
  maskPhoneNumber,
  isSubscriptionActive,
  paymentPending,
  handleSubscriptionPayment,
  handleLogout,
  styles
}) {
  // 1. ኔትወርክ ከሌለ ወይም የዳታቤዝ ግንኙነት ከተቋረጠ
  if (sessionError) {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc', padding: '20px', textAlign: 'center' }}>
        <h1 style={{ fontSize: '60px', margin: '0 0 15px 0' }}>🌐❌</h1>
        <h2 style={{ color: '#ef4444', fontFamily: 'sans-serif', margin: '0 0 10px 0' }}>የኔትወርክ ችግር አጋጥሟል!</h2>
        <p style={{ color: '#64748b', fontSize: '15px', maxWidth: '400px', lineHeight: '1.6', marginBottom: '25px' }}>
          {sessionError} <br/> 
          ወደ ዳይሬክተር ፖርታል ለመግባት ሲስተሙ ኢንተርኔት ይፈልጋል።
        </p>
        <button 
          onClick={() => {
            setSessionError('');
            setIsCheckingAuth(true);
            window.location.reload();
          }} 
          style={{ padding: '12px 25px', backgroundColor: '#3b82f6', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '16px', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}
        >
          🔄 እንደገና ሞክር (Retry)
        </button>
      </div>
    );
  }

  // 2. ሪፍሬሽ ሲደረግ የሚታይ (Loading UI)
  if (isCheckingAuth) {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' }}>
        <h1 style={{ fontSize: '40px', marginBottom: '10px' }}>⏳</h1>
        <h3 style={{ color: '#3b82f6', fontFamily: 'sans-serif' }}>ሲስተሙን በማዘጋጀት ላይ...</h3>
      </div>
    );
  }

  // 3. ያልገባ ከሆነ የ SMS OTP የመግቢያ ፎርም (Passwordless SMS OTP Login UI)
  if (!isLoggedIn) {
    return (
      <div style={styles.loginContainer}>
        <div style={styles.loginBox}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '16px' }}>
            <img src="/arada_logo_transparent.svg" alt="Arada Edu" style={{ width: '68px', height: '68px', objectFit: 'contain' }} />
          </div>
          <h2 style={{ textAlign: 'center', marginBottom: '6px', color: '#1e293b', fontWeight: '900' }}>Arada Edu Director Portal 🏫</h2>
          <p style={{ textAlign: 'center', color: '#64748b', fontSize: '13.5px', marginBottom: '25px', lineHeight: '1.5' }}>
            {loginStep === 'phone' 
              ? 'የትምህርት ቤትዎን ዋና ዳሽቦርድ ለመክፈት የተመዘገበውን ስልክ ቁጥር ያስገቡ።' 
              : `ባለ 6-አሃዝ የማረጋገጫ ኮድ ወደ ${maskPhoneNumber ? maskPhoneNumber(directorPhoneInput) : directorPhoneInput} ተልኳል።`}
          </p>

          {loginStep === 'phone' ? (
            <form onSubmit={handleSendDirectorOtp} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  📱 የዳይሬክተር ስልክ ቁጥር
                </label>
                <input 
                  type="tel" 
                  placeholder="09... ወይም 07..." 
                  value={directorPhoneInput}
                  onChange={(e) => setDirectorPhoneInput(e.target.value)}
                  required 
                  autoFocus
                  style={styles.input} 
                />
              </div>
              <button 
                type="submit" 
                disabled={isSendingOtp} 
                style={{ ...styles.btnPrimary, backgroundColor: '#0284c7', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', padding: '12px' }}
              >
                {isSendingOtp ? 'ኮድ በመላክ ላይ... ⏳' : '📲 የማረጋገጫ ኮድ በ SMS ላክ'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyDirectorOtp} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  🔑 ባለ 6-አሃዝ የማረጋገጫ ኮድ (OTP)
                </label>
                <input 
                  type="text" 
                  maxLength={6}
                  placeholder="123456" 
                  value={directorOtpInput}
                  onChange={(e) => setDirectorOtpInput(e.target.value.replace(/\D/g, ''))}
                  required 
                  autoFocus
                  style={{ 
                    ...styles.input, 
                    textAlign: 'center', 
                    fontSize: '22px', 
                    fontWeight: '900', 
                    letterSpacing: '8px', 
                    color: '#0284c7', 
                    backgroundColor: '#f0f9ff',
                    borderColor: '#0284c7' 
                  }} 
                />
              </div>

              <button 
                type="submit" 
                disabled={isVerifyingOtp || directorOtpInput.length !== 6} 
                style={{ ...styles.btnPrimary, backgroundColor: '#10b981', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', padding: '12px' }}
              >
                {isVerifyingOtp ? 'በማረጋገጥ ላይ... ⏳' : '✅ አረጋግጥና ግባ (Verify & Enter)'}
              </button>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                {otpCountdown > 0 ? (
                  <span style={{ fontSize: '12px', color: '#64748b' }}>
                    ⏳ በ {otpCountdown} ሰከንድ ውስጥ እንደገና መላክ ይችላሉ
                  </span>
                ) : (
                  <button 
                    type="button" 
                    onClick={handleSendDirectorOtp}
                    disabled={isSendingOtp}
                    style={{ background: 'none', border: 'none', color: '#0284c7', fontSize: '12px', fontWeight: '700', cursor: 'pointer', padding: 0 }}
                  >
                    🔄 እንደገና ኮድ ላክ
                  </button>
                )}

                <button 
                  type="button" 
                  onClick={() => {
                    setLoginStep('phone');
                    setDirectorOtpInput('');
                  }}
                  style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '12px', cursor: 'pointer', padding: 0, textDecoration: 'underline' }}
                >
                  ✏️ ስልክ ቁጥር ቀይር
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  // 4. ፖርታሉ ከተቆለፈ የሚታየው የክፍያ ገፅ (Subscription Lock Screen)
  if (isLoggedIn && !isSubscriptionActive) {
    return (
      <div style={{...styles.loginContainer, flexDirection: 'column'}}>
        <div style={{...styles.loginBox, maxWidth: '500px', textAlign: 'center'}}>
          <h1 style={{ fontSize: '50px', margin: '0 0 10px 0' }}>🔒</h1>
          <h2 style={{ color: '#ef4444', marginBottom: '10px' }}>ፖርታሉ ተቆልፏል!</h2>
          <p style={{ color: '#64748b', marginBottom: '20px', lineHeight: '1.6' }}>
            የትምህርት ቤታችሁ የአገልግሎት ጊዜ አልቋል (ወይም ገና አልተከፈለም)። እባክዎ ክፍያ ፈፅመው ደረሰኙን በማስገባት ፖርታሉን ያስከፍቱ።
          </p>

          {paymentPending ? (
            <div style={{ backgroundColor: '#fef3c7', padding: '15px', borderRadius: '8px', border: '1px solid #f59e0b' }}>
              <h3 style={{ color: '#d97706', margin: '0 0 10px 0' }}>⏳ በመረጋገጥ ላይ ነው...</h3>
              <p style={{ margin: 0, fontSize: '13px', color: '#92400e', marginBottom: '15px' }}>
                የላኩት የክፍያ ማረጋገጫ (ደረሰኝ) ደርሶናል። ፋይናንስ ክፍላችን አይቶ ሲያረጋግጥ ፖርታሉ በደቂቃዎች ውስጥ ይከፈታል።
              </p>
              <button onClick={handleLogout} style={{...styles.btnPrimary, width: '100%', backgroundColor: '#d97706'}}>Logout</button>
            </div>
          ) : (
            <form onSubmit={handleSubscriptionPayment} style={{ display: 'flex', flexDirection: 'column', gap: '15px', textAlign: 'left' }}>
              <div style={{ backgroundColor: '#f8fafc', padding: '15px', borderRadius: '8px', fontSize: '13px', color: '#475569', borderLeft: '4px solid #3b82f6' }}>
                <strong>የባንክ አካውንቶች (Arada Edu-Tech)፡</strong><br/>
                🏦 CBE: 1000123456789<br/>
                📱 Telebirr: 0911234567
              </div>
              
              <input type="number" name="amount" placeholder="የከፈሉት መጠን (Amount in Birr)" required style={styles.input} />
              <input type="text" name="bank" placeholder="የተከፈለበት ባንክ (ምሳሌ፡ CBE, Telebirr)" required style={styles.input} />
              <input type="text" name="receipt" placeholder="የደረሰኝ ቁጥር (Transaction Ref/Receipt #)" required style={styles.input} />
              
              <button type="submit" disabled={isSubmitting} style={{...styles.btnSuccess, padding: '15px'}}>
                {isSubmitting ? 'በመላክ ላይ...' : 'የክፍያ ማረጋገጫ ላክ (Submit Receipt)'}
              </button>
              <button type="button" onClick={handleLogout} style={{...styles.btnPrimary, backgroundColor: '#64748b'}}>Logout</button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return null;
}
