import { KeyRound, ShieldCheck, Ticket } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { AppRoute } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import type { AdminBootstrapStatus } from '../types';

type AuthMode = 'login' | 'register' | 'forgot' | 'admin';

interface AuthPageProps {
  initialMode?: AuthMode;
  redirectAfter?: AppRoute;
  navigate: (route: AppRoute) => void;
}

export function AuthPage({ initialMode = 'login', redirectAfter, navigate }: AuthPageProps) {
  const { login, register, adminSetup, adminPasscodeLogin } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Common fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Reset password state
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetCode, setResetCode] = useState('');
  const [previewResetCode, setPreviewResetCode] = useState<string | null>(null);

  // Admin bootstrap status
  const [adminStatus, setAdminStatus] = useState<AdminBootstrapStatus | null>(null);
  const [passcode, setPasscode] = useState('');

  useEffect(() => {
    setMode(initialMode);
    setError(null);
  }, [initialMode]);

  useEffect(() => {
    if (mode === 'admin') {
      api
        .getAdminBootstrapStatus()
        .then(setAdminStatus)
        .catch(() => setAdminStatus({ adminExists: true, envPasscodeConfigured: false }));
    }
  }, [mode]);

  const finishAuth = (fallback: AppRoute) => {
    navigate(redirectAfter || fallback);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      showToast(`Welcome back, ${user.name}!`, 'success');
      finishAuth(user.role === 'admin' ? { page: 'admin' } : { page: 'home' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const user = await register({ name: name.trim(), email: email.trim(), phone: phone.trim(), password });
      showToast(`Account created. Welcome to CineBook, ${user.name}!`, 'success');
      finishAuth({ page: 'home' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.forgotPassword(email.trim());
      setPreviewResetCode(res.previewResetCode);
      setResetStep('confirm');
      showToast('Reset code generated. Enter it below with your new password.', 'info');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start password reset.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.resetPassword({ email: email.trim(), code: resetCode.trim(), newPassword: password });
      showToast('Password reset successful. Please sign in.', 'success');
      setResetStep('request');
      setResetCode('');
      setPassword('');
      setPreviewResetCode(null);
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Admin passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const user = await adminSetup({ name: name.trim() || 'CineBook Admin', email: email.trim(), password });
      showToast(`Admin account configured for ${user.name}.`, 'success');
      navigate({ page: 'admin' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim admin account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await adminPasscodeLogin(passcode);
      showToast('Signed in as Administrator.', 'success');
      navigate({ page: 'admin' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid admin passcode.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12 bg-[#080B12]">
      <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#111622] p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#E11D48] to-[#9F1239] text-white">
            {mode === 'admin' ? <ShieldCheck className="h-5 w-5" /> : mode === 'forgot' ? <KeyRound className="h-5 w-5" /> : <Ticket className="h-5 w-5" />}
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            {mode === 'login' && 'Sign in to CineBook'}
            {mode === 'register' && 'Create your account'}
            {mode === 'forgot' && 'Reset your password'}
            {mode === 'admin' && 'Administrator Console'}
          </h1>
          <p className="text-sm text-slate-400">
            {mode === 'login' && 'Book tickets, manage reservations, and review films.'}
            {mode === 'register' && 'Register once for faster checkout and booking history.'}
            {mode === 'forgot' && 'Recover access using a single-use verification code.'}
            {mode === 'admin' &&
              (adminStatus && !adminStatus.adminExists && !adminStatus.envPasscodeConfigured
                ? 'First-run setup: claim your administrator credentials.'
                : 'Sign in with authorized administrator credentials.')}
          </p>
        </div>

        {/* Mode selector tabs */}
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0B0F19] p-1 border border-white/[0.06]">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-md py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'login' ? 'bg-[#E11D48] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`rounded-md py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'register' ? 'bg-[#E11D48] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Register
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('admin');
              setError(null);
            }}
            className={`rounded-md py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'admin' ? 'bg-[#E11D48] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Admin
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200">
            {error}
          </div>
        )}

        {/* Login Form */}
        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="block text-xs font-medium text-slate-300">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setResetStep('request');
                    setError(null);
                  }}
                  className="text-xs text-rose-400 hover:text-rose-300"
                >
                  Forgot password?
                </button>
              </div>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] py-2.5 text-sm font-semibold text-white hover:from-[#F43F5E] hover:to-[#E11D48] disabled:opacity-60 transition-all"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        {/* Register Form */}
        {mode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label htmlFor="reg-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-phone" className="block text-xs font-medium text-slate-300 mb-1.5">
                Phone Number (optional)
              </label>
              <input
                id="reg-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-pass" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Password
                </label>
                <input
                  id="reg-pass"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="6+ chars"
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="reg-confirm" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Confirm
                </label>
                <input
                  id="reg-confirm"
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat"
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] py-2.5 text-sm font-semibold text-white hover:from-[#F43F5E] hover:to-[#E11D48] disabled:opacity-60 transition-all"
            >
              {submitting ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>
        )}

        {/* Forgot Password Flow */}
        {mode === 'forgot' && (
          resetStep === 'request' ? (
            <form onSubmit={handleForgotRequest} className="space-y-4">
              <div>
                <label htmlFor="forgot-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Registered Email
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] py-2.5 text-sm font-semibold text-white hover:from-[#F43F5E] hover:to-[#E11D48] disabled:opacity-60"
              >
                {submitting ? 'Generating Code...' : 'Send Reset Code'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleForgotConfirm} className="space-y-4">
              {previewResetCode && (
                <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
                  Preview Reset Code (no SMTP configured):{' '}
                  <span className="font-mono font-bold text-amber-100">{previewResetCode}</span>
                </div>
              )}
              <div>
                <label htmlFor="reset-code" className="block text-xs font-medium text-slate-300 mb-1.5">
                  6-Digit Verification Code
                </label>
                <input
                  id="reset-code"
                  type="text"
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="reset-newpass" className="block text-xs font-medium text-slate-300 mb-1.5">
                  New Password
                </label>
                <input
                  id="reset-newpass"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] py-2.5 text-sm font-semibold text-white hover:from-[#F43F5E] hover:to-[#E11D48] disabled:opacity-60"
              >
                {submitting ? 'Updating Password...' : 'Update Password'}
              </button>
            </form>
          )
        )}

        {/* Admin Setup / Passcode / Login */}
        {mode === 'admin' && (
          adminStatus?.envPasscodeConfigured ? (
            <form onSubmit={handleAdminPasscode} className="space-y-4">
              <div>
                <label htmlFor="admin-passcode" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Administrator Passcode
                </label>
                <input
                  id="admin-passcode"
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter configured passcode"
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] py-2.5 text-sm font-semibold text-white hover:from-[#F43F5E] hover:to-[#E11D48] disabled:opacity-60"
              >
                {submitting ? 'Verifying...' : 'Enter Admin Dashboard'}
              </button>
            </form>
          ) : adminStatus && !adminStatus.adminExists ? (
            <form onSubmit={handleAdminSetup} className="space-y-4">
              <div className="rounded-lg border border-white/10 bg-[#0B0F19] p-3 text-xs text-slate-300 leading-relaxed">
                No administrator has been configured yet. Create the first admin account below to lock setup and manage CineBook.
              </div>
              <div>
                <label htmlFor="adm-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Admin Name
                </label>
                <input
                  id="adm-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="CineBook Manager"
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="adm-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Admin Email
                </label>
                <input
                  id="adm-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@cinebook.app"
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="adm-pass" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Password (8+ chars)
                  </label>
                  <input
                    id="adm-pass"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="8+ chars"
                    className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="adm-confirm" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Confirm
                  </label>
                  <input
                    id="adm-confirm"
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat"
                    className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] py-2.5 text-sm font-semibold text-white hover:from-[#F43F5E] hover:to-[#E11D48] disabled:opacity-60"
              >
                {submitting ? 'Setting Up...' : 'Claim Admin Account'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="admin-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Administrator Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@cinebook.app"
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="admin-pass" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Password
                </label>
                <input
                  id="admin-pass"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] py-2.5 text-sm font-semibold text-white hover:from-[#F43F5E] hover:to-[#E11D48] disabled:opacity-60"
              >
                {submitting ? 'Signing in...' : 'Sign In as Admin'}
              </button>
            </form>
          )
        )}
      </div>
    </div>
  );
}
