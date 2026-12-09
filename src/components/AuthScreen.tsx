import React, { useState } from 'react';
import { ShieldCheck, Lock, Mail, User, ArrowRight, KeyRound } from 'lucide-react';
import { api, setSessionToken } from '../lib/api.ts';
import type { AuthUser, UserRole } from '../types.ts';

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser) => void;
}

const DEMO_ACCOUNTS: Array<{
  role: UserRole;
  name: string;
  email: string;
  scope: string;
  accent: string;
}> = [
  {
    role: 'Administrator',
    name: 'Dr. Elena Vance',
    email: 'admin@medistock.ai',
    scope: 'Full network governance, approvals, user roles & facilities',
    accent: 'border-[#00FF9C]/40 hover:border-[#00FF9C] text-[#00FF9C]',
  },
  {
    role: 'Hospital Manager',
    name: 'Marcus Thorne',
    email: 'manager@medistock.ai',
    scope: 'Approve transfers, issue purchase orders & manage batches',
    accent: 'border-[#FFD700]/40 hover:border-[#FFD700] text-[#FFD700]',
  },
  {
    role: 'Inventory Officer',
    name: 'Priya Nair',
    email: 'officer@medistock.ai',
    scope: 'Stock intake, expiry checks, forecasting & transfer requests',
    accent: 'border-[#00D9A6]/40 hover:border-[#00D9A6] text-[#00D9A6]',
  },
];

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('admin@medistock.ai');
  const [password, setPassword] = useState('MediStock@2026');
  const [role, setRole] = useState<'Hospital Manager' | 'Inventory Officer'>('Inventory Officer');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await api.post<{ token: string; user: AuthUser }>('/api/auth/login', {
          email,
          password,
        });
        setSessionToken(res.token);
        onAuthenticated(res.user);
      } else {
        const res = await api.post<{ token: string; user: AuthUser }>('/api/auth/register', {
          fullName,
          email,
          password,
          role,
        });
        setSessionToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const quickDemoLogin = async (demoEmail: string) => {
    setError(null);
    setEmail(demoEmail);
    setPassword('MediStock@2026');
    setLoading(true);
    try {
      const res = await api.post<{ token: string; user: AuthUser }>('/api/auth/login', {
        email: demoEmail,
        password: 'MediStock@2026',
      });
      setSessionToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative z-10 min-h-screen flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Cyber-Healthcare Visual Hero */}
        <div className="lg:col-span-7 neon-panel-static rounded-2xl overflow-hidden flex flex-col justify-between relative min-h-[420px]">
          <img
            src="/src/assets/images/medistock_neon_backdrop_1796837884634.jpg"
            alt="MediStock AI cyber-healthcare supply network visualization"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050D0B] via-[#050D0B]/70 to-[#050D0B]/30" />

          <div className="relative z-10 p-8 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#00FF9C]/15 border border-[#00FF9C]/50 flex items-center justify-center shadow-[0_0_20px_rgba(0,255,156,0.3)]">
                <ShieldCheck className="w-5 h-5 text-[#00FF9C]" />
              </div>
              <span className="font-display text-xl font-bold tracking-tight text-[#F2FFF8]">
                MediStock AI
              </span>
            </div>
            <span className="text-xs font-mono text-[#00D9A6]">
              5 Facilities · 32 Medicines · 270d ML Series
            </span>
          </div>

          <div className="relative z-10 p-8 space-y-6">
            <div className="space-y-3 max-w-xl">
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F2FFF8] leading-tight">
                Predictive Healthcare Medicine Supply Intelligence
              </h1>
              <p className="text-sm sm:text-base text-[#91ADA0] leading-relaxed">
                Detect stockout risk ahead of supplier lead times, quarantine near-expiry batches,
                and coordinate cold-chain inter-hospital redistribution with full audit governance.
              </p>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-medium text-[#FFD700]">
                One-Click Demo Credentials (Password: <span className="font-mono">MediStock@2026</span>)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => quickDemoLogin(acc.email)}
                    className={`text-left p-3.5 rounded-xl bg-[#050D0B]/80 border transition-all cursor-pointer ${acc.accent}`}
                  >
                    <div className="text-xs font-semibold text-[#F2FFF8]">{acc.role}</div>
                    <div className="text-[11px] font-mono text-[#91ADA0] truncate mt-0.5">
                      {acc.email}
                    </div>
                    <div className="text-[11px] text-[#91ADA0] mt-2 line-clamp-2 leading-snug">
                      {acc.scope}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right Sign-In / Registration Panel */}
        <div className="lg:col-span-5 neon-panel-static rounded-2xl p-8 flex flex-col justify-center">
          <div className="flex items-center gap-2 p-1 rounded-xl bg-[#050D0B] border border-[#00FF9C]/20 mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'login'
                  ? 'bg-[#00FF9C] text-[#050D0B] shadow-[0_0_16px_rgba(0,255,156,0.35)]'
                  : 'text-[#91ADA0] hover:text-[#F2FFF8]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setEmail('');
                setPassword('');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'register'
                  ? 'bg-[#00FF9C] text-[#050D0B] shadow-[0_0_16px_rgba(0,255,156,0.35)]'
                  : 'text-[#91ADA0] hover:text-[#F2FFF8]'
              }`}
            >
              Register Account
            </button>
          </div>

          <h2 className="font-display text-2xl font-bold text-[#F2FFF8] mb-1">
            {mode === 'login' ? 'Access Command Center' : 'Create Supply Account'}
          </h2>
          <p className="text-xs text-[#91ADA0] mb-6">
            {mode === 'login'
              ? 'Authenticate with your institutional credentials or choose a demo role.'
              : 'Register a Hospital Manager or Inventory Officer profile.'}
          </p>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-[#FF4D6D]/12 border border-[#FF4D6D]/45 text-xs text-[#FF4D6D]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#91ADA0] mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#91ADA0] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Dr. Samuel Chen"
                    className="w-full neon-input rounded-xl pl-10 pr-4 py-2.5 text-sm"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#91ADA0] mb-1.5">
                Work Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#91ADA0] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@hospital.med"
                  className="w-full neon-input rounded-xl pl-10 pr-4 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#91ADA0] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#91ADA0] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full neon-input rounded-xl pl-10 pr-4 py-2.5 text-sm"
                />
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#91ADA0] mb-1.5">
                  Assigned Role
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#91ADA0] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <select
                    value={role}
                    onChange={(e) =>
                      setRole(e.target.value as 'Hospital Manager' | 'Inventory Officer')
                    }
                    className="w-full neon-input rounded-xl pl-10 pr-4 py-2.5 text-sm"
                  >
                    <option value="Inventory Officer">Inventory Officer</option>
                    <option value="Hospital Manager">Hospital Manager</option>
                  </select>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full neon-btn-primary py-3 px-4 rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <span>{loading ? 'Verifying Credentials...' : mode === 'login' ? 'Sign In' : 'Create Account'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
