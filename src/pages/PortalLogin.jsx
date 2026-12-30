import { useState } from 'react';
import { DEFAULT_PASSWORD_TICKET_KEY } from '../utils/authApi.js';
import Login from './Login.jsx';
import { loginViaServer } from '../utils/authApi.js';
import { writeSessionUser } from '../utils/browserSession.js';
import { getSchoolName } from '../utils/schoolIdentity.js';

export default function PortalLogin({ appSettings }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [otp, setOtp] = useState('');
  const [otpRequired, setOtpRequired] = useState(false);
  const [trustAvailable, setTrustAvailable] = useState(false);
  const [trustDevice, setTrustDevice] = useState(false);
  const [successUser, setSuccessUser] = useState(null);
  // Terisi bila login ditahan karena sandi bawaan (dari halaman ini atau kartu login beranda).
  const [defaultPassword, setDefaultPassword] = useState(() => {
    try {
      const ticket = sessionStorage.getItem(DEFAULT_PASSWORD_TICKET_KEY);
      return ticket === null ? null : { ticket };
    } catch { return null; }
  });
  const closeDefaultPassword = () => {
    try { sessionStorage.removeItem(DEFAULT_PASSWORD_TICKET_KEY); } catch { /* Storage may be unavailable. */ }
    setDefaultPassword(null);
    setPassword('');
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    if (isLoggingIn || successUser) return;
    if (!username.trim() || !password) {
      setLoginError('Username dan kata sandi wajib diisi.');
      return;
    }
    setLoginError('');
    setIsLoggingIn(true);
    try {
      const result = await loginViaServer({ username: username.trim(), password, otp: otpRequired ? otp.trim() : '', trustDevice: trustAvailable && trustDevice });
      if (result?.code === 'OTP_REQUIRED') {
        setOtp('');
        setOtpRequired(true);
        setTrustAvailable(result.trustAvailable === true);
        return;
      }
      if (result?.code === 'DEFAULT_PASSWORD') {
        setDefaultPassword({ ticket: result.ticket || '' });
        return;
      }
      if (!result?.ok || !result.user?.sessionId) {
        setLoginError('Username atau kata sandi salah.');
        return;
      }
      writeSessionUser(result.user);
      setSuccessUser(result.user);
      // Tampilkan animasi sukses sebentar sebelum pindah ke dashboard.
      window.setTimeout(() => {
        window.location.replace(result.user.role === 'siswa' ? '/student' : '/dashboard');
      }, 1500);
    } catch (error) {
      setOtp('');
      setLoginError(error.status === 401 && !otpRequired
        ? 'Username atau kata sandi salah. Silakan periksa kembali.'
        : error.message || 'Tidak bisa terhubung ke server. Silakan coba lagi.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  return (
    <Login
      appSettings={appSettings}
      username={username} setUsername={setUsername}
      password={password} setPassword={setPassword}
      showPassword={showPassword} setShowPassword={setShowPassword}
      rememberMe={rememberMe} setRememberMe={setRememberMe}
      handleLogin={handleLogin} isLoggingIn={isLoggingIn} loginError={loginError}
      loginBrandTitle={getSchoolName(appSettings)}
      loginSuccessUser={successUser}
      otpRequired={otpRequired} otp={otp} setOtp={setOtp}
      trustDevice={trustDevice} setTrustDevice={trustAvailable ? setTrustDevice : undefined}
      onCancelOtp={() => { setOtpRequired(false); setOtp(''); setTrustDevice(false); setPassword(''); setLoginError(''); }}
      defaultPassword={defaultPassword} onCloseDefaultPassword={closeDefaultPassword}
    />
  );
}
