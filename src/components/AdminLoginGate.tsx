'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useTheme } from '@/i18n/ThemeContext';
import { UrbanixLogo } from './UrbanixLogo';

/**
 * Isolated Server-Gated Admin Login Console.
 *
 * Security guarantee:
 * - Rendered ONLY when the server verifies NO valid HMAC-SHA256 HttpOnly cookie exists.
 * - Zero admin dashboard HTML, zero citizen report queues, zero API keys, and zero
 *   credentials exist in this bundle or DOM. Inspect Element / React DevTools cannot
 *   unlock the dashboard — only a server-signed HttpOnly cookie verified on refresh can.
 */
export function AdminLoginGate() {
  const router = useRouter();
  const { isDark, toggleTheme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const pageBg = isDark ? 'bg-[#0b1116] text-[#eef3f5]' : 'bg-[#f4f7f8] text-[#1f3038]';
  const cardCls = isDark
    ? 'border-white/10 bg-[#121c24] text-[#eef3f5]'
    : 'border-[#1f3038]/12 bg-white text-[#1f3038] shadow-xs';
  const inputCls = isDark
    ? 'border-white/12 bg-[#0a1016] text-white placeholder:text-slate-500'
    : 'border-[#cbd5dc] bg-white text-[#1f3038] placeholder:text-slate-400';
  const mutedCls = isDark ? 'text-slate-400' : 'text-[#54656e]';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await res.json()) as { error?: string; authenticated?: boolean };
      if (!res.ok || !data.authenticated) {
        setAuthError(data.error || 'Invalid credentials. Access denied.');
        setBusy(false);
        return;
      }
      setPassword('');
      // Trigger Server Component re-validation against the newly issued HttpOnly cookie
      router.refresh();
    } catch {
      setAuthError('Unable to reach authentication service.');
      setBusy(false);
    }
  };

  return (
    <div
      className={`urbanix-app flex min-h-screen flex-col items-center justify-center px-4 py-10 ${pageBg}`}
    >
      <div className="mb-4 flex w-full max-w-[380px] justify-end">
        <button
          type="button"
          onClick={toggleTheme}
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold ${cardCls}`}
        >
          {isDark ? (
            <Sun className="h-3.5 w-3.5 text-amber-300" />
          ) : (
            <Moon className="h-3.5 w-3.5 text-[#0d7480]" />
          )}
          <span>{isDark ? 'Light' : 'Dark'}</span>
        </button>
      </div>

      <div className="w-full max-w-[380px] space-y-3">
        <div className={`rounded-2xl border px-8 py-9 shadow-xl ${cardCls}`}>
          <div className="text-center">
            <UrbanixLogo size={56} className="mx-auto" />
            <h1 className="mt-4 text-2xl font-extrabold tracking-tight">URBANIX</h1>
            <p className={`mt-1 text-xs ${mutedCls}`}>
              Davangere Municipal Command · Web Only
            </p>
            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-1 text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400">
              <Lock className="h-3 w-3" />
              <span>Super Admin · DCC Officer · Transit Admin</span>
            </div>
          </div>

          <form onSubmit={handleLogin} className="mt-6 space-y-2.5">
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Officer email"
              className={`h-11 w-full rounded-lg border px-3.5 text-sm focus:border-[#0095F6] focus:outline-none ${inputCls}`}
            />

            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className={`h-11 w-full rounded-lg border pl-3.5 pr-10 text-sm focus:border-[#0095F6] focus:outline-none ${inputCls}`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0095F6]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {authError && (
              <p
                role="alert"
                className="rounded-lg bg-rose-500/10 px-3 py-2 text-center text-xs font-semibold text-rose-500"
              >
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || !email || !password}
              className="mt-2 h-10 w-full rounded-lg bg-[#0095F6] text-sm font-bold text-white transition hover:bg-[#1877F2] disabled:opacity-45"
            >
              {busy ? 'Verifying session...' : 'Log in'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className={`h-px flex-1 ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />
            <span className="text-[10px] font-semibold uppercase tracking-wider opacity-60">
              Server-Enforced
            </span>
            <div className={`h-px flex-1 ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />
          </div>

          <div className={`flex items-center justify-center gap-1.5 text-[11px] ${mutedCls}`}>
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            <span>HMAC-SHA256 HttpOnly Cookie · Anti-Tamper RBAC</span>
          </div>
        </div>

        <div className={`rounded-2xl border px-6 py-4 text-center text-xs ${cardCls}`}>
          Looking for public civic services?{' '}
          <Link href="/" className="font-bold text-[#0095F6] hover:underline">
            Return to URBANIX
          </Link>
        </div>
      </div>
    </div>
  );
}
