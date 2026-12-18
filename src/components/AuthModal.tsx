import React, { useState } from 'react';
import {
  User,
  Phone,
  Lock,
  ShieldCheck,
  LogIn,
  UserPlus,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  ShieldAlert,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { authService } from '../utils/authService';
import { UserSession } from '../types/auth';

interface AuthModalProps {
  isOpen: boolean;
  onSuccess: (user: UserSession) => void;
  initialMode?: 'login' | 'register' | 'admin';
  canClose?: boolean;
  onClose?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onSuccess,
  initialMode = 'login',
  canClose = false,
  onClose,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'admin'>(initialMode);

  // Form states
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const cleanName = name.trim();
    const cleanMobile = mobile.replace(/\D/g, '').trim();

    if (!cleanName || cleanName.length < 2) {
      setError('कृपया अपना पूरा नाम या दुकान का नाम दर्ज करें (कम से कम 2 अक्षर)');
      return;
    }
    if (!cleanMobile || cleanMobile.length < 10) {
      setError('कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें');
      return;
    }
    if (!password || password.length < 4) {
      setError('पासवर्ड कम से कम 4 अक्षरों या अंकों का बनाएं');
      return;
    }
    if (password !== confirmPassword) {
      setError('पासवर्ड और कन्फर्म पासवर्ड मेल नहीं खा रहे हैं!');
      return;
    }

    setLoading(true);
    const result = await authService.register(cleanName, cleanMobile, password);
    setLoading(false);

    if (result.success && result.user) {
      setSuccessMsg('अकाउंट सफलतापूर्वक बन गया! आपका डेटा अब क्लाउड पर सुरक्षित है।');
      setTimeout(() => {
        onSuccess(result.user!);
      }, 700);
    } else {
      setError(result.error || 'रजिस्ट्रेशन विफल रहा');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const cleanMobile = mobile.replace(/\D/g, '').trim();
    if (!cleanMobile || cleanMobile.length < 10) {
      setError('कृपया अपना 10 अंकों का रजिस्टर्ड मोबाइल नंबर दर्ज करें');
      return;
    }
    if (!password) {
      setError('कृपया अपना पासवर्ड दर्ज करें');
      return;
    }

    setLoading(true);
    const result = await authService.login(cleanMobile, password);
    setLoading(false);

    if (result.success && result.user) {
      setSuccessMsg('लॉगिन सफल! आपका डेटा लोड किया जा रहा है...');
      setTimeout(() => {
        onSuccess(result.user!);
      }, 600);
    } else {
      setError(result.error || 'लॉगिन विफल रहा');
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!adminPassword) {
      setError('कृपया एडमिन पासवर्ड दर्ज करें');
      return;
    }

    setLoading(true);
    const result = await authService.adminLogin(adminPassword);
    setLoading(false);

    if (result.success && result.user) {
      setSuccessMsg('Master Admin Login Successful! एडमिन पैनल खुल रहा है...');
      setTimeout(() => {
        onSuccess(result.user!);
      }, 600);
    } else {
      setError(result.error || 'गलत एडमिन पासवर्ड!');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/85 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 flex flex-col">
        {/* Header with Balaji Logo & Badge */}
        <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-slate-900 text-white p-6 text-center relative">
          {canClose && onClose && (
            <button
              onClick={onClose}
              className="absolute top-4 right-4 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full w-8 h-8 flex items-center justify-center transition-colors"
            >
              ✕
            </button>
          )}

          <div className="inline-flex items-center justify-center w-12 h-12 bg-white/15 rounded-xl mb-2 backdrop-blur-xs shadow-inner">
            <Sparkles className="w-6 h-6 text-amber-300" />
          </div>
          <h2 className="text-xl font-bold tracking-tight">SHRI BALAJI TRADERS</h2>
          <p className="text-blue-100 text-xs mt-0.5 font-medium tracking-wide">
            uPVC & Aluminium CAD System • Cloud Synchronized
          </p>
          <div className="mt-3 inline-block bg-white/15 px-3 py-1 rounded-full text-[11px] text-blue-50 font-medium">
            {mode === 'register' && '📝 नया खाता बनाएं (New Registration)'}
            {mode === 'login' && '🔐 खाता लॉगिन करें (User Login)'}
            {mode === 'admin' && '🛡️ मास्टर एडमिन कंट्रोल (Admin Access)'}
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="grid grid-cols-3 bg-slate-100 p-1 border-b border-slate-200 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
              mode === 'login'
                ? 'bg-white text-blue-700 shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            लॉगिन
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
              mode === 'register'
                ? 'bg-white text-blue-700 shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            रजिस्ट्रेशन
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('admin');
              setError(null);
            }}
            className={`py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
              mode === 'admin'
                ? 'bg-amber-600 text-white shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            एडमिन (Admin)
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6">
          {error && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-start gap-2.5 animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <div className="leading-relaxed font-medium">{error}</div>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs flex items-start gap-2.5 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <div className="leading-relaxed font-semibold">{successMsg}</div>
            </div>
          )}

          {/* 1. LOGIN FORM */}
          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  मोबाइल नंबर (Mobile Number)
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="tel"
                    maxLength={10}
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                    placeholder="10 अंकों का मोबाइल नंबर डालें"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-600 font-medium"
                    required
                    autoFocus
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  पासवर्ड (Password)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="अपना पासवर्ड डालें"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                    required
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold rounded-xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 text-sm disabled:opacity-50"
                >
                  {loading ? (
                    'सत्यापित किया जा रहा है...'
                  ) : (
                    <>
                      <LogIn className="w-4 h-4" />
                      लॉगिन करें और काम शुरू करें
                    </>
                  )}
                </button>
              </div>

              <div className="text-center pt-2">
                <p className="text-xs text-slate-500">
                  पहला बार उपयोग कर रहे हैं?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError(null);
                    }}
                    className="text-blue-600 hover:underline font-bold"
                  >
                    नया अकाउंट रजिस्टर करें
                  </button>
                </p>
              </div>
            </form>
          )}

          {/* 2. REGISTRATION FORM */}
          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  आपका नाम / फर्म का नाम (Name / Shop Name)
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="उदा. राजमल यादव / बालाजी ट्रेडर्स"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-600 font-medium"
                    required
                    autoFocus
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  मोबाइल नंबर (Mobile Number)
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="tel"
                    maxLength={10}
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                    placeholder="10 अंकों का मोबाइल नंबर"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-600 font-medium"
                    required
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  दूसरे मोबाइल/कंप्यूटर पर भी इसी नंबर से आपका सारा डेटा खुलेगा।
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    पासवर्ड बनाएं
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="नया पासवर्ड"
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    कन्फर्म पासवर्ड
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="दोबारा डालें"
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-bold rounded-xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 text-sm disabled:opacity-50"
                >
                  {loading ? (
                    'रजिस्टर किया जा रहा है...'
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      रजिस्टर करें और अकाउंट शुरू करें
                    </>
                  )}
                </button>
              </div>

              <div className="text-center pt-1">
                <p className="text-xs text-slate-500">
                  पहले से रजिस्टर्ड हैं?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                    }}
                    className="text-indigo-600 hover:underline font-bold"
                  >
                    यहाँ लॉगिन करें
                  </button>
                </p>
              </div>
            </form>
          )}

          {/* 3. ADMIN LOGIN */}
          {mode === 'admin' && (
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">मास्टर एडमिन कंट्रोल:</span> यह केवल ऐप के मुख्य
                  मालिक/एडमिन के लिए है। यहाँ से आप किसी भी यूजर का एक्सेस चालू या बंद (Block) कर
                  सकते हैं।
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  गोपनीय एडमिन पासवर्ड दर्ज करें (Secret Admin Password)
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-amber-600 absolute left-3 top-3" />
                  <input
                    type="password"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="गोपनीय एडमिन पासवर्ड दर्ज करें..."
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-amber-300 rounded-xl text-sm focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 font-bold tracking-widest"
                    required
                    autoFocus
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white font-bold rounded-xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 text-sm disabled:opacity-50"
                >
                  {loading ? (
                    'चेक किया जा रहा है...'
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      एडमिन पैनल में प्रवेश करें
                    </>
                  )}
                </button>
              </div>

              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800 underline"
                >
                  ← सामान्य यूजर लॉगिन पर वापस जाएं
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Footer info */}
        <div className="bg-slate-50 px-6 py-3 border-t border-slate-200 text-center text-[11px] text-slate-500">
          Shri Balaji Traders • Helpline: 9212244464
        </div>
      </div>
    </div>
  );
};
