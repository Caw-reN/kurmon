import { useState } from 'react';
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
  const [successUser, setSuccessUser] = useState(null);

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
      const result = await loginViaServer({ username: username.trim(), password });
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
      setLoginError(error.status === 401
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
    />
  );
}
