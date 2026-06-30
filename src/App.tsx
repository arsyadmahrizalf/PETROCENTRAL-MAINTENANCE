/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import MockDashboard from './components/MockDashboard';
import NotificationCenter from './components/NotificationCenter';
import PetrocentralLogo from './components/PetrocentralLogo';
import { addAuditLog } from './utils/enterpriseHelpers';
import { 
  Database, 
  Wrench, 
  Lock, 
  User, 
  Mail, 
  ShieldAlert, 
  Cpu, 
  LogOut,
  Layers,
  Eye,
  EyeOff,
  Info,
  X,
  CheckCircle2,
  ArrowRight
} from 'lucide-react';
import { MockUser } from './types';

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<MockUser | null>(null);
  const [email, setEmail] = useState<string>(localStorage.getItem('cmms_remember_email') || '');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [rememberMe, setRememberMe] = useState<boolean>(localStorage.getItem('cmms_remember_me') === 'true');
  const [showForgotPassword, setShowForgotPassword] = useState<boolean>(false);
  const [forgotEmail, setForgotEmail] = useState<string>('');
  const [forgotSuccess, setForgotSuccess] = useState<boolean>(false);
  
  // Session details (Section 4)
  const [sessionToken, setSessionToken] = useState<string | null>(localStorage.getItem('cmms_token'));
  const [sessionExpiresAt, setSessionExpiresAt] = useState<string | null>(localStorage.getItem('cmms_expires_at'));
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [isSessionLoading, setIsSessionLoading] = useState<boolean>(true);

  // Pre-defined enterprise initial accounts
  const defaultUsers: MockUser[] = [
    {
      id: 'u-primary-arsyad',
      full_name: 'Arsyad Mahrizal',
      email: 'arsyadmahrizalf08@gmail.com',
      role: 'Admin',
      department: 'Management',
      status: 'Active',
      password: 'password123',
      created_at: '2026-06-14T08:00:00Z'
    },
    {
      id: 'u1111111-1111-1111-1111-111111111111',
      full_name: 'Agus Setiawan',
      email: 'agus.setiawan@petrocentral.com',
      role: 'Technician',
      department: 'Machining',
      status: 'Active',
      password: 'password123',
      created_at: '2026-01-10T08:00:00Z'
    },
    {
      id: 'u2222222-2222-2222-2222-222222222222',
      full_name: 'Budi Raharjo',
      email: 'budi.raharjo@petrocentral.com',
      role: 'Technician',
      department: 'Assembly',
      status: 'Active',
      password: 'password123',
      created_at: '2026-01-12T09:30:00Z'
    },
    {
      id: 'u3333333-3333-3333-3333-333333333333',
      full_name: 'Citra Lestari',
      email: 'citra.lestari@petrocentral.com',
      role: 'Supervisor',
      department: 'Quality Assurance',
      status: 'Active',
      password: 'password123',
      created_at: '2025-12-01T07:15:00Z'
    },
    {
      id: 'admin-1',
      full_name: 'Hendra Wijaya',
      email: 'hendra.wijaya@petrocentral.com',
      role: 'Admin',
      department: 'Management',
      status: 'Active',
      password: 'password123',
      created_at: '2025-11-10T10:00:00Z'
    }
  ];

  // Users container synced with the mock database
  const [users, setUsers] = useState<MockUser[]>(defaultUsers);

  // Load users database from backend (or fallback to local state if server under provision)
  const fetchUsersFromApi = async () => {
    try {
      const res = await fetch('/api/users');
      if (res.ok) {
        const data = await res.json();
        setUsers(data);
        localStorage.setItem('cmms_users', JSON.stringify(data));
      }
    } catch (e) {
      console.warn('Backend server unreached, using local fallback state directory');
      const saved = localStorage.getItem('cmms_users');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setUsers(parsed);
          }
        } catch (err) {
          console.error('Failed to restore local users storage', err);
        }
      }
    }
  };

  // 1. Session restoration & validation on launch (Section 4)
  React.useEffect(() => {
    const validateSessionOnLoad = async () => {
      const persistedToken = localStorage.getItem('cmms_token');
      if (persistedToken) {
        try {
          const res = await fetch('/api/auth/validate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: persistedToken })
          });
          if (res.ok) {
            const data = await res.json();
            setCurrentUser(data.user);
            setSessionToken(data.session.sessionToken);
            setSessionExpiresAt(data.session.expiresAt);
            setIsLoggedIn(true);
            setError('');
          } else {
            const errData = await res.json();
            localStorage.removeItem('cmms_token');
            localStorage.removeItem('cmms_expires_at');
            setSessionToken(null);
            setSessionExpiresAt(null);
            if (errData.error === 'account_disabled' || errData.error === 'account_suspended') {
              setError(errData.message || 'Identity verification aborted.');
            } else {
              setError('Session expired. Please sign in again.');
            }
          }
        } catch (e) {
          console.warn('Backend validate offline. Resolving via offline state...');
          const savedUser = localStorage.getItem('cmms_offline_user');
          if (savedUser) {
            try {
              setCurrentUser(JSON.parse(savedUser));
              const token = localStorage.getItem('cmms_token') || 'tok-offline';
              const expiresAt = localStorage.getItem('cmms_expires_at') || new Date(Date.now() + 3600000).toISOString();
              setSessionToken(token);
              setSessionExpiresAt(expiresAt);
              setIsLoggedIn(true);
            } catch (err) {
              console.error(err);
            }
          }
        }
      }
      setIsSessionLoading(false);
    };
    validateSessionOnLoad();
  }, []);

  // Sync users directory table
  React.useEffect(() => {
    fetchUsersFromApi();
  }, [isLoggedIn]);

  // Session expiry ticker countdown emitter (Section 4)
  React.useEffect(() => {
    if (!sessionExpiresAt || !isLoggedIn) return;
    
    const interval = setInterval(() => {
      const expiry = new Date(sessionExpiresAt).getTime();
      const now = new Date().getTime();
      const diff = Math.max(0, Math.floor((expiry - now) / 1000));
      setTimeLeft(diff);
      
      // Auto-logout when timer fully elapses
      if (diff <= 0) {
        handleLogout();
        setError('Your active secure token session has expired. Signed out.');
        clearInterval(interval);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [sessionExpiresAt, isLoggedIn]);

  // Token extend refresh handling (Section 4)
  const handleRefreshSession = async () => {
    if (!sessionToken) return;
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: sessionToken })
      });
      if (res.ok) {
        const data = await res.json();
        setSessionExpiresAt(data.expiresAt);
        localStorage.setItem('cmms_expires_at', data.expiresAt);
        if (currentUser) {
          addAuditLog(
            currentUser.full_name,
            'System',
            currentUser.id,
            'Otentikasi sesi berhasil diperpanjang. Token Refresh (Sesi +1 Jam).'
          );
        }
      } else {
        handleLogout();
        setError('Gagal memperbarui token otentikasi sesi. Silakan masuk kembali.');
      }
    } catch (e) {
      console.error(e);
      // Offline mock extend
      const extended = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      setSessionExpiresAt(extended);
      localStorage.setItem('cmms_expires_at', extended);
    }
  };

  // Dynamic route auto-login for equipment QR Code scans
  React.useEffect(() => {
    const checkDeepLink = () => {
      const path = window.location.pathname + window.location.hash;
      if (path.includes('/equipment/')) {
        if (!isLoggedIn) {
          // Automatic bypass with primary administrator context
          const defaultAdmin = users.find(u => u.email === 'arsyadmahrizalf08@gmail.com') || defaultUsers[0];
          const mockToken = 'tok-bypass-' + Date.now();
          const mockExpires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
          
          setCurrentUser(defaultAdmin);
          setSessionToken(mockToken);
          setSessionExpiresAt(mockExpires);
          localStorage.setItem('cmms_token', mockToken);
          localStorage.setItem('cmms_expires_at', mockExpires);
          localStorage.setItem('cmms_offline_user', JSON.stringify(defaultAdmin));
          setIsLoggedIn(true);
          addAuditLog(defaultAdmin.full_name, 'Login', defaultAdmin.id, 'Session automatically bypass-authenticated via equipment QR deep link.');
        }
      }
    };
    checkDeepLink();
  }, [isLoggedIn, users]);

  // Handle standard manual login (Trims whitespaces for Android, Samsung browsers key inputs)
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim(); // Trim trailing/leading space from mobile inputs (Autotip issues)
    if (!cleanEmail) {
      setError('Silakan masukkan email kerja Anda.');
      return;
    }
    if (!password) {
      setError('Silakan masukkan kata sandi Anda.');
      return;
    }

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password })
      });

      if (res.ok) {
        const data = await res.json();
        
        // Save "Remember Me" persistent state
        if (rememberMe) {
          localStorage.setItem('cmms_remember_me', 'true');
          localStorage.setItem('cmms_remember_email', cleanEmail);
        } else {
          localStorage.removeItem('cmms_remember_me');
          localStorage.removeItem('cmms_remember_email');
        }

        setCurrentUser(data.user);
        setSessionToken(data.session.token);
        setSessionExpiresAt(data.session.expiresAt);
        localStorage.setItem('cmms_token', data.session.token);
        localStorage.setItem('cmms_expires_at', data.session.expiresAt);
        localStorage.setItem('cmms_offline_user', JSON.stringify(data.user));
        setIsLoggedIn(true);
        setError('');
        
        addAuditLog(
          data.user.full_name, 
          'Login', 
          data.user.id, 
          'Session authenticated successfully via secure central directory credentials verification.'
        );
      } else {
        const errorData = await res.json();
        setError(errorData.message || 'Login failed.');
        addAuditLog(
          cleanEmail, 
          'Login', 
          'FAILED', 
          `Failed authentication attempt on login endpoint. Cause: ${errorData.message || 'Creds Mismatch'}`
        );
      }
    } catch (e) {
      console.warn('REST Auth offline, executing client fallback encryption check', e);
      // Offline matcher matching the types
      const matchedProfile = users.find(p => p.email.toLowerCase() === cleanEmail.toLowerCase());
      
      if (matchedProfile) {
        // Section 6 statuses constraint
        if (matchedProfile.status === 'Disabled') {
          setError('This account has been Disabled. Contact system support or scheduling administrator.');
          addAuditLog(cleanEmail, 'Login', 'FAILED', 'Failed login: Account disabled.');
          return;
        }
        if (matchedProfile.status === 'Suspended') {
          setError('This account has been Suspended. Contact system support.');
          addAuditLog(cleanEmail, 'Login', 'FAILED', 'Failed login: Account suspended.');
          return;
        }
        if (matchedProfile.status === 'Inactive') {
          setError('This account is currently inactive. Contact PT. PETROCENTRAL desk.');
          addAuditLog(cleanEmail, 'Login', 'FAILED', 'Failed login: Account inactive.');
          return;
        }

        const expectedPassword = matchedProfile.password || 'password123';
        if (password === expectedPassword) {
          const mockTok = 'tok-offline-fallback-' + Date.now();
          const mockExp = new Date(Date.now() + 60 * 60 * 1000).toISOString();
          
          // Save "Remember Me" persistent state in fallback path
          if (rememberMe) {
            localStorage.setItem('cmms_remember_me', 'true');
            localStorage.setItem('cmms_remember_email', cleanEmail);
          } else {
            localStorage.removeItem('cmms_remember_me');
            localStorage.removeItem('cmms_remember_email');
          }

          setCurrentUser(matchedProfile);
          setSessionToken(mockTok);
          setSessionExpiresAt(mockExp);
          localStorage.setItem('cmms_token', mockTok);
          localStorage.setItem('cmms_expires_at', mockExp);
          localStorage.setItem('cmms_offline_user', JSON.stringify(matchedProfile));
          setIsLoggedIn(true);
          setError('');
          addAuditLog(matchedProfile.full_name, 'Login', matchedProfile.id, 'Session authenticated successfully via LOCAL FALLBACK.');
        } else {
          setError('Incorrect password. Please verify your credentials and try again.');
          addAuditLog(cleanEmail, 'Login', 'FAILED', 'Failed login: Password incorrect.');
        }
      } else {
        setError('No registered account was found with this email.');
        addAuditLog(cleanEmail, 'Login', 'FAILED', 'Failed login: Email address not found.');
      }
    }
  };

  const handleLogout = async () => {
    const expiredToken = localStorage.getItem('cmms_token');
    if (expiredToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: expiredToken })
        });
      } catch (err) {
        console.warn('Server offline on logout release API');
      }
    }

    if (currentUser) {
      addAuditLog(currentUser.full_name, 'Logout', currentUser.id, 'Session manually terminated by user.');
    }
    
    setIsLoggedIn(false);
    setCurrentUser(null);
    setSessionToken(null);
    setSessionExpiresAt(null);
    localStorage.removeItem('cmms_token');
    localStorage.removeItem('cmms_expires_at');
    localStorage.removeItem('cmms_offline_user');
    setEmail('');
    setPassword('');
  };

  // Rendering beautiful loading screen while system validates session
  if (isSessionLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4">
        <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-white text-[11px] font-mono tracking-widest uppercase">Initializing Secure Session Directory...</p>
      </div>
    );
  }

  if (!isLoggedIn || !currentUser) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between py-8 px-4 sm:px-6 lg:px-8 selection:bg-[#1E40FF] selection:text-white relative overflow-hidden font-sans" id="login-page-screen">
        
        {/* Subtle high-tech vector industrial schema in background */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-[0.03]" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" preserveAspectRatio="none">
          <defs>
            <pattern id="industrial-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#1E40FF" strokeWidth="0.5" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#industrial-grid)" />
          {/* Abstract industrial pipelines model elements */}
          <path d="M100 850 L100 550 L160 500 L160 200 L220 200 L220 500 L280 550 L280 850 Z" fill="none" stroke="#1E40FF" strokeWidth="2.5" strokeDasharray="6,6" />
          <path d="M220 320 H400 V370 H240 V550" fill="none" stroke="#1E40FF" strokeWidth="2" />
          <circle cx="160" cy="320" r="18" fill="none" stroke="#1E40FF" strokeWidth="2" />
          <circle cx="280" cy="700" r="35" fill="none" stroke="#1E40FF" strokeWidth="2.5" />
          {/* Right side technical engineering circles */}
          <path d="M1150 900 L1150 620 L1230 570 L1230 320 L1310 320 L1310 570 L1390 620 L1390 900 Z" fill="none" stroke="#1E40FF" strokeWidth="2.5" />
          <path d="M1230 420 H1050 V470 H1150" fill="none" stroke="#1E40FF" strokeWidth="1.5" />
          <circle cx="1310" cy="720" r="50" fill="none" stroke="#1E40FF" strokeWidth="1.5" />
          <circle cx="1310" cy="720" r="28" fill="none" stroke="#1E40FF" strokeWidth="2" />
          <line x1="1310" y1="655" x2="1310" y2="785" stroke="#1E40FF" strokeWidth="2" />
          <line x1="1245" y1="720" x2="1375" y2="720" stroke="#1E40FF" strokeWidth="2" />
        </svg>

        {/* Ambient radial blur elements to highlight key page area */}
        <div className="absolute top-1/4 left-1/4 w-[500px] h-[500px] rounded-full bg-blue-100/30 blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-1/4 right-1/4 w-[500px] h-[500px] rounded-full bg-slate-100/40 blur-3xl pointer-events-none"></div>

        {/* Top dummy space to push details centered */}
        <div></div>

        <div className="max-w-xl w-full mx-auto space-y-6 relative z-10 my-auto">
          
          {/* Prominent Center Logo & Typography Brand Header */}
          <div className="text-center space-y-4">
            <div className="flex justify-center transform hover:scale-[1.05] transition-transform duration-300">
              <PetrocentralLogo className="h-[80px] w-[80px] sm:h-[100px] sm:w-[100px] md:h-[120px] md:w-[120px] shrink-0" />
            </div>
            <div className="space-y-2.5">
              <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-[#0F172A] tracking-tight leading-tight">
                Computerized Maintenance Management System
                <span className="block text-[#1E40FF] font-black text-2xl sm:text-3xl md:text-4xl mt-2 tracking-wide font-sans">
                  PT. PETROCENTRAL
                </span>
              </h1>
              <p className="text-xs sm:text-[13px] text-slate-600 max-w-xl mx-auto font-medium leading-relaxed">
                Integrated Maintenance, Reliability, Asset Management, Work Order Management, Preventive Maintenance, and Spare Part Control.
              </p>
            </div>
          </div>

          {/* Secure CMMS Enterpise Client Login Card */}
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-150/80 shadow-2xl shadow-slate-150/40 space-y-6">
            <div className="space-y-1">
              <h2 className="text-xs font-black text-[#0F172A] uppercase tracking-widest flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <Database className="w-3.5 h-3.5 text-[#1E40FF]" />
                <span>Enterprise Administrator Access</span>
              </h2>
            </div>

            {/* Display timeout alerts or manual validation warnings */}
            {error && (
              <div className="bg-red-50 border border-red-200 p-3.5 rounded-xl text-red-900 text-xs flex items-start gap-2.5 shadow-3xs leading-relaxed font-semibold">
                <ShieldAlert className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                <div>
                  <span className="font-extrabold text-red-950 block">Otentikasi Gagal:</span>
                  <span>{error}</span>
                </div>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Username / Email Address
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-4 h-4 text-slate-400" />
                  </div>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Masukkan email kerja (contoh: arsyadmahrizalf08@gmail.com)"
                    className="w-full text-xs text-[#0F172A] bg-slate-50 border border-slate-205 rounded-xl py-3 pl-10 pr-4 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#1E40FF] focus:ring-1 focus:ring-[#1E40FF] transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Password
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4 text-slate-400" />
                  </div>
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full text-xs text-[#0F172A] bg-slate-50 border border-slate-205 rounded-xl py-3 pl-10 pr-10 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#1E40FF] focus:ring-1 focus:ring-[#1E40FF] transition-all font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Security Tools Toolbar (Remember Me, Forgot password) */}
              <div className="flex items-center justify-between text-xs font-medium pt-1">
                <label className="flex items-center gap-2 cursor-pointer select-none text-slate-600 hover:text-[#0F172A] transition-colors">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-slate-300 text-[#1E45FF] focus:ring-[#1E40FF] w-4 h-4 cursor-pointer"
                  />
                  <span>Remember Me</span>
                </label>
                
                <button
                  type="button"
                  onClick={() => {
                    setForgotEmail(email);
                    setForgotSuccess(false);
                    setShowForgotPassword(true);
                  }}
                  className="text-[#1E40FF] hover:text-[#2563EB] font-bold hover:underline transition-all cursor-pointer bg-none border-none p-0"
                >
                  Forgot Password?
                </button>
              </div>

              <button
                type="submit"
                className="w-full bg-[#1E40FF] hover:bg-[#2563EB] text-white font-extrabold py-3.5 px-4 rounded-xl text-xs shadow-md shadow-[#1E40FF]/10 hover:shadow-lg hover:shadow-[#1E40FF]/25 active:scale-[0.98] transition-all cursor-pointer font-sans uppercase tracking-widest flex items-center justify-center gap-2"
              >
                <span>Sign In Securely</span>
                <ArrowRight className="w-4 h-4 shrink-0 stroke-[2.5]" />
              </button>

            </form>

            {/* Demarkation / Collapsible Instruction Manual for audit context */}
            <details className="text-slate-600 bg-slate-50 border border-slate-150/80 rounded-xl p-3 max-w-full text-[11px] leading-relaxed cursor-pointer font-sans" open>
              <summary className="font-extrabold text-[#0F172A] select-none hover:text-[#1E40FF] transition-colors text-center pb-1">
                ⚙️ PT. PETROCENTRAL CMMS Demo Sign-In Credentials
              </summary>
              <div className="mt-2.5 space-y-2.5 border-t border-slate-200/60 pt-2.5 text-left">
                <p className="font-bold text-slate-500">Select any of the registered accounts below (Default password: <code className="text-[#1E40FF] bg-blue-50 px-1 py-0.5 rounded font-mono font-bold">password123</code>):</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px]">
                  
                  <div 
                    onClick={() => {
                      setEmail('arsyadmahrizalf08@gmail.com');
                      setPassword('password123');
                    }}
                    className="p-2 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-150 hover:border-blue-300 rounded-lg col-span-1 sm:col-span-2 group transition-all"
                  >
                    <span className="text-[#1E40FF] font-black block group-hover:underline">✨ Primary Admin (Your Workspace Profile)</span>
                    <span className="text-slate-800 font-mono block font-semibold">arsyadmahrizalf08@gmail.com</span>
                  </div>

                  <div 
                    onClick={() => {
                      setEmail('citra.lestari@petrocentral.com');
                      setPassword('password123');
                    }}
                    className="p-2 bg-slate-100/60 hover:bg-slate-100 border border-slate-200 rounded-lg"
                  >
                    <span className="text-slate-800 font-extrabold block">Supervisor</span>
                    <span className="text-slate-600 font-mono block truncate">citra.lestari@petrocentral.com</span>
                  </div>

                  <div 
                    onClick={() => {
                      setEmail('agus.setiawan@petrocentral.com');
                      setPassword('password123');
                    }}
                    className="p-2 bg-slate-100/60 hover:bg-slate-100 border border-slate-200 rounded-lg"
                  >
                    <span className="text-slate-800 font-extrabold block">Staff Technician</span>
                    <span className="text-slate-600 font-mono block truncate">agus.setiawan@petrocentral.com</span>
                  </div>

                </div>
              </div>
            </details>

            <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
              <span>System Version</span>
              <span className="text-slate-600 font-bold font-mono bg-slate-100 px-2 py-0.5 rounded">CMMS Enterprise Edition v1.0</span>
            </div>

          </div>

        </div>

        {/* System Footer Copyright */}
        <footer className="text-center text-xs text-slate-550 py-4 max-w-md mx-auto space-y-1 relative z-10">
          <p className="font-extrabold text-[#0f172A]">
            PT. PETROCENTRAL
          </p>
          <p className="font-medium text-slate-500">
            Computerized Maintenance Management System • Version 1.0
          </p>
          <p className="text-[11px] text-slate-450 font-medium">
            &copy; 2026 PT. PETROCENTRAL. All Rights Reserved.
          </p>
        </footer>

        {/* FORGOT PASSWORD DIALOG MODAL */}
        {showForgotPassword && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl border border-slate-150 max-w-sm w-full p-6 shadow-2xl relative space-y-4">
              <button
                onClick={() => setShowForgotPassword(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 transition-colors p-1 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="space-y-2">
                <h3 className="text-md font-bold text-[#0F172A] flex items-center gap-1.5">
                  <ShieldAlert className="w-5 h-5 text-[#1E40FF]" />
                  <span>Secure Password Reset</span>
                </h3>
                <p className="text-xs text-slate-550 leading-relaxed font-sans">
                  Masukkan email kerja terdaftar Anda. Tautan otentikasi reset kata sandi baru akan dikirimkan demi keamanan operasional PT. Petrocentral.
                </p>
              </div>

              {forgotSuccess ? (
                <div className="bg-emerald-50 border border-emerald-150 p-4 rounded-xl space-y-3">
                  <div className="flex gap-2 text-emerald-800 text-xs">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
                    <div>
                      <span className="font-black block text-emerald-950">Intruksi Pemulihan Dikirim:</span>
                      <p className="font-medium text-emerald-800">
                        Protokol pemulihan dikirim ke <strong className="font-mono">{forgotEmail}</strong>. Periksa email Anda.
                      </p>
                    </div>
                  </div>
                  <div className="bg-white/80 p-2.5 rounded-lg border border-emerald-100 text-[10.5px] leading-relaxed text-slate-650">
                    <span className="font-bold text-slate-800 block">💡 sandbox Bypass:</span>
                    Dalam masa ujicoba, Anda bisa melanjutkan masuk menggunakan sandi default: <code className="bg-slate-100 px-1 py-0.5 text-blue-700 font-mono rounded">password123</code>.
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  <input
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="Masukkan email terdaftar Anda..."
                    className="w-full text-xs text-[#0F172A] bg-slate-50 border border-slate-205 rounded-xl py-3 px-4 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#1E40FF] focus:ring-1 focus:ring-[#1E40FF] transition-all"
                  />
                  <button
                    onClick={() => {
                      if (forgotEmail.trim()) {
                        setForgotSuccess(true);
                      }
                    }}
                    className="w-full bg-[#1E40FF] hover:bg-[#2563EB] text-white font-extrabold py-3 rounded-xl text-xs shadow-sm transition-all cursor-pointer"
                  >
                    Kirim Instruksi Reset
                  </button>
                </div>
              )}

              <div className="text-[10px] text-slate-400 text-center font-medium leading-relaxed leading-normal pt-1">
                Jika mengalami kendala teknis tambahan, silakan hubungi tim IT Administrator (Hendra Wijaya) di tempat / via helpdesk PT. PETROCENTRAL.
              </div>
            </div>
          </div>
        )}

      </div>
    );
  }

  // Once user is logged in, show the CMMS application
  return (
    <div className="min-h-screen bg-slate-50/50 flex flex-col selection:bg-blue-600 selection:text-white">
      
      {/* Pristine Modern Operation Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs w-full">
        <div className="px-6 lg:px-8 w-full">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between py-4 gap-4">
            
            {/* Title & Branding */}
            <div className="flex items-center gap-3.5 sm:gap-4 font-sans">
              <PetrocentralLogo className="h-[40px] w-[40px] sm:h-[50px] sm:w-[50px] md:h-[60px] md:w-[60px] shrink-0" />
              <div className="h-10 w-[1px] bg-slate-200"></div>
              <div>
                <h1 className="text-xs sm:text-sm md:text-base font-black text-[#0F172A] tracking-tight leading-tight">
                  Computerized Maintenance Management System
                </h1>
                <p className="text-[10px] sm:text-xs font-black text-[#1E40FF] uppercase tracking-widest mt-0.5">
                  PT. PETROCENTRAL
                </p>
              </div>
            </div>

            {/* Quick Live Staf Info, Notifications & Logout */}
            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 border-t sm:border-t-0 pt-2.5 sm:pt-0 border-slate-100">
              
              {/* Session timer banner (Section 4 Requirements) */}
              {sessionExpiresAt && (
                <div className="flex items-center gap-2 bg-slate-100 border border-slate-250 hover:bg-slate-200 text-slate-800 rounded-xl px-3 py-1.5 shadow-2xs text-[11px] font-sans transition-colors">
                  <div className="flex items-center gap-1 font-semibold text-slate-650">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-ping"></span>
                    <span>Session: <strong className="font-mono">{Math.floor(timeLeft / 60)}m {timeLeft % 60}s</strong></span>
                  </div>
                  <button 
                    onClick={handleRefreshSession}
                    className="ml-1 text-[10px] font-black text-white bg-indigo-600 hover:bg-indigo-700 px-2.5 py-1 rounded-lg shadow-sm transition-colors cursor-pointer uppercase tracking-wider"
                    title="Extend session duration by +1 hour"
                  >
                    Refresh
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-1.5 shadow-2xs">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></div>
                <div className="text-left font-sans">
                  <span className="text-[9px] text-slate-400 uppercase font-mono tracking-wider font-bold block">Staf Terotentikasi:</span>
                  <span className="text-xs font-bold text-slate-800">
                    {currentUser.full_name} <span className="font-mono text-[10px] text-blue-600">({currentUser.role === 'Admin' ? 'Admin' : currentUser.role})</span>
                  </span>
                </div>
              </div>

              {/* Dynamic Notification Center Dropdown */}
              <NotificationCenter currentUser={currentUser} />

              <button
                onClick={handleLogout}
                className="bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-600 p-2.5 rounded-xl border border-slate-200 hover:border-rose-200 transition-colors flex items-center gap-1.5 text-xs font-bold group hover:cursor-pointer"
                title="Log Keluar"
              >
                <LogOut className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                <span className="hidden md:inline">Logout</span>
              </button>
            </div>

          </div>
        </div>
      </header>

      {/* Main Operational Canvas */}
      <main className="flex-1 w-full flex flex-col">
        
        {/* Render core CMMS dashboard wrapper with synchronized users state */}
        <MockDashboard currentUser={currentUser} users={users} setUsers={setUsers} />

      </main>

    </div>
  );
}
