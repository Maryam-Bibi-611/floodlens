import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Cpu,
  Database,
  Droplets,
  KeyRound,
  Loader2,
  Lock,
  MapPinned,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { HERO_IMAGE_URL, PAKISTAN_CITIES } from '../../data/demoData';
import {
  sendPasswordResetEmail,
  signInWithEmail,
  signUpWithProfile,
  updateUserPassword,
} from '../../services/supabaseService';
import { CityId, UserProfile, UserRole } from '../../types/floodlens';
import { BrandMark, StormScene } from '../common/FloodArt';

interface WelcomeLoginPageProps {
  onLogin: (profile: UserProfile) => void;
  passwordRecoveryPending?: boolean;
  onPasswordRecoveryComplete?: () => void;
  supabaseConfigured?: boolean;
  supabaseError?: string | null;
  onRetrySupabase?: () => Promise<void> | void;
  retryingSupabase?: boolean;
}

export function WelcomeLoginPage({
  onLogin,
  passwordRecoveryPending = false,
  onPasswordRecoveryComplete,
  supabaseConfigured = false,
  supabaseError = null,
  onRetrySupabase,
  retryingSupabase = false,
}: WelcomeLoginPageProps) {
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [city, setCity] = useState<Exclude<CityId, 'all'>>('lahore');
  const [authLoading, setAuthLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  const handleSupabaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (passwordRecoveryPending) {
      if (password.length < 6) {
        setFormError('New password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setFormError('Passwords do not match.');
        return;
      }
      setAuthLoading(true);
      try {
        await updateUserPassword(password);
        setPassword('');
        setConfirmPassword('');
        setFormSuccess('Password updated successfully. Completing sign-in...');
        onPasswordRecoveryComplete?.();
      } catch (err: unknown) {
        setFormError(
          err instanceof Error ? err.message : 'Unable to update password.'
        );
      } finally {
        setAuthLoading(false);
      }
      return;
    }

    if (authMode === 'reset') {
      if (!email.trim()) {
        setFormError('Please enter your account email address.');
        return;
      }
      setAuthLoading(true);
      try {
        await sendPasswordResetEmail(email);
        setFormSuccess(
          'Password reset link sent. Check your inbox and open the link to choose a new password.'
        );
      } catch (err: unknown) {
        setFormError(
          err instanceof Error
            ? err.message
            : 'Unable to send password reset email.'
        );
      } finally {
        setAuthLoading(false);
      }
      return;
    }

    if (!email.trim() || !password.trim()) {
      setFormError('Please enter your email address and password.');
      return;
    }

    if (authMode === 'signup') {
      if (!name.trim() || name.trim().length < 2) {
        setFormError('Please enter your full name (at least 2 characters).');
        return;
      }
      if (password.length < 6) {
        setFormError('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setFormError('Passwords do not match.');
        return;
      }
    }

    setAuthLoading(true);
    try {
      if (authMode === 'signin') {
        const profile = await signInWithEmail(email, password);
        onLogin(profile);
      } else {
        const result = await signUpWithProfile({
          fullName: name,
          email,
          password,
          city,
        });
        if (result.needsEmailConfirmation) {
          setFormSuccess(
            'Account created. Check your email inbox to confirm your address before signing in.'
          );
          setAuthMode('signin');
          setPassword('');
          setConfirmPassword('');
        } else if (result.profile) {
          onLogin(result.profile);
        }
      }
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Authentication failed. Please try again.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDemoQuickRole = (role: UserRole) => {
    onLogin({
      name: role === 'Municipal Coordinator' ? 'Demo Coordinator' : 'Ayesha Khan (Demo)',
      email:
        role === 'Municipal Coordinator'
          ? 'coordinator.demo@floodlens.pk'
          : 'citizen.demo@floodlens.pk',
      city,
      role,
      isDemoSession: true,
    });
  };

  const handleInstantDemo = () => {
    handleDemoQuickRole('Municipal Coordinator');
  };

  return (
    <div className="min-h-screen text-slate-900">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-white/60 bg-white/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 font-display text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            <BrandMark />
            FloodLens
          </a>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#overview"
              className="hover:text-blue-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#capabilities"
              className="hover:text-blue-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#coverage"
              className="hover:text-blue-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Cities
            </a>
            <a
              href="#signin-panel"
              className="hover:text-blue-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleInstantDemo}
              className="min-h-[40px] rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
            >
              Open Demo
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split Section */}
        <section
          id="overview"
          className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14"
        >
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Left Column: Mission & Auth Panel */}
            <div className="flex flex-col justify-between lg:col-span-6">
              <div>
                <p className="text-xs font-semibold tracking-wide text-blue-700">
                  Pakistan Urban Hydrology &amp; Community Monitoring
                </p>
                <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl lg:leading-[1.1] [text-wrap:balance]">
                  Track urban waterlogging{' '}
                  <span className="bg-gradient-to-r from-blue-600 to-cyan-500 bg-clip-text text-transparent">
                    before streets become impassable.
                  </span>
                </h1>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
                  FloodLens connects citizen street reports, AI visual assessment, OpenStreetMap
                  geospatial tracking, and future ESP32 drainage sensors across Pakistani cities
                  into one shared operational workspace.
                </p>
              </div>

              {/* Login / Registration / Password Reset Card */}
              <div
                id="signin-panel"
                className="floodlens-card-enter mt-8 rounded-3xl border border-white bg-white/90 p-6 shadow-sm backdrop-blur sm:p-7"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-900">
                      {passwordRecoveryPending
                        ? 'Set a New Password'
                        : supabaseConfigured
                        ? 'FloodLens Account Access'
                        : 'Supabase Connection Unavailable'}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {passwordRecoveryPending
                        ? 'Complete password recovery for your Supabase account'
                        : supabaseConfigured
                        ? 'Supabase Auth · Account roles retrieved from protected profiles table'
                        : 'Live authentication and PostgreSQL access require Supabase public config'}
                    </p>
                  </div>
                  {passwordRecoveryPending ? (
                    <KeyRound className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  ) : supabaseConfigured ? (
                    <Database className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  ) : (
                    <Lock className="h-4 w-4 text-red-600" aria-hidden="true" />
                  )}
                </div>

                {passwordRecoveryPending ? (
                  <form onSubmit={handleSupabaseSubmit} className="mt-4 space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="recovery-password"
                          className="block text-xs font-medium text-slate-700"
                        >
                          New Password
                        </label>
                        <input
                          id="recovery-password"
                          type="password"
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="mt-1.5 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          placeholder="Minimum 6 characters"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="recovery-confirm"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Confirm New Password
                        </label>
                        <input
                          id="recovery-confirm"
                          type="password"
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="mt-1.5 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          placeholder="Re-enter password"
                        />
                      </div>
                    </div>

                    {formError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
                      >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{formError}</span>
                      </div>
                    )}

                    {formSuccess && (
                      <div
                        role="status"
                        className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
                      >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{formSuccess}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={authLoading}
                      className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
                    >
                      {authLoading && (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      )}
                      <span>{authLoading ? 'Updating Password...' : 'Save New Password'}</span>
                    </button>
                  </form>
                ) : supabaseConfigured ? (
                  <>
                    <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('signin');
                          setFormError(null);
                          setFormSuccess(null);
                        }}
                        className={`min-h-[38px] rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          authMode === 'signin'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Sign In
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('signup');
                          setFormError(null);
                          setFormSuccess(null);
                        }}
                        className={`min-h-[38px] rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          authMode === 'signup'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Register
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('reset');
                          setFormError(null);
                          setFormSuccess(null);
                        }}
                        className={`min-h-[38px] rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          authMode === 'reset'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Reset Password
                      </button>
                    </div>

                    <form onSubmit={handleSupabaseSubmit} className="mt-4 space-y-4">
                      {authMode === 'signup' && (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="auth-name"
                              className="block text-xs font-medium text-slate-700"
                            >
                              Full Name
                            </label>
                            <input
                              id="auth-name"
                              type="text"
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              className="mt-1.5 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                              placeholder="Ayesha Khan"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="auth-city"
                              className="block text-xs font-medium text-slate-700"
                            >
                              Primary City
                            </label>
                            <select
                              id="auth-city"
                              value={city}
                              onChange={(e) =>
                                setCity(e.target.value as Exclude<CityId, 'all'>)
                              }
                              className="mt-1.5 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                            >
                              {PAKISTAN_CITIES.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name} ({c.province})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="auth-email"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Email Address
                        </label>
                        <input
                          id="auth-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="mt-1.5 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          placeholder="you@example.pk"
                        />
                      </div>

                      {authMode !== 'reset' && (
                        <div
                          className={`grid grid-cols-1 gap-4 ${
                            authMode === 'signup' ? 'sm:grid-cols-2' : ''
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <label
                                htmlFor="auth-password"
                                className="block text-xs font-medium text-slate-700"
                              >
                                Password
                              </label>
                              {authMode === 'signin' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAuthMode('reset');
                                    setFormError(null);
                                    setFormSuccess(null);
                                  }}
                                  className="text-[11px] font-medium text-blue-700 hover:underline"
                                >
                                  Forgot password?
                                </button>
                              )}
                            </div>
                            <input
                              id="auth-password"
                              type="password"
                              autoComplete={
                                authMode === 'signin' ? 'current-password' : 'new-password'
                              }
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              className="mt-1.5 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                              placeholder="Minimum 6 characters"
                            />
                          </div>

                          {authMode === 'signup' && (
                            <div>
                              <label
                                htmlFor="auth-confirm-password"
                                className="block text-xs font-medium text-slate-700"
                              >
                                Confirm Password
                              </label>
                              <input
                                id="auth-confirm-password"
                                type="password"
                                autoComplete="new-password"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                className="mt-1.5 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                                placeholder="Re-enter password"
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {authMode === 'signup' && (
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
                          <p>
                            New registrations are automatically provisioned as{' '}
                            <strong className="text-slate-900">Citizen Reporter</strong> in{' '}
                            <code className="font-mono">public.profiles</code>.
                          </p>
                          <p className="mt-1">
                            <strong className="text-slate-900">Municipal Coordinator</strong> roles
                            are assigned exclusively by a database administrator in PostgreSQL.
                          </p>
                        </div>
                      )}

                      {authMode === 'reset' && (
                        <p className="text-[11px] leading-relaxed text-slate-500">
                          Enter your registered email address and Supabase Auth will email you a
                          secure password recovery link returning to this app.
                        </p>
                      )}

                      {formError && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
                        >
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{formError}</span>
                        </div>
                      )}

                      {formSuccess && (
                        <div
                          role="status"
                          className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
                        >
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{formSuccess}</span>
                        </div>
                      )}

                      <div className="pt-1">
                        <button
                          type="submit"
                          disabled={authLoading}
                          className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
                        >
                          {authLoading ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          )}
                          <span>
                            {authLoading
                              ? 'Processing...'
                              : authMode === 'signin'
                              ? 'Sign In'
                              : authMode === 'signup'
                              ? 'Create Citizen Account'
                              : 'Send Reset Email'}
                          </span>
                        </button>
                      </div>
                    </form>

                    <div className="mt-5 border-t border-slate-100 pt-4">
                      <p className="text-[11px] font-medium text-slate-600">
                        Offline Demo Mode (No Database Account · Clearly Labelled Sample Data)
                      </p>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => handleDemoQuickRole('Citizen Reporter')}
                          className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                        >
                          Demo: Citizen Reporter
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDemoQuickRole('Municipal Coordinator')}
                          className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                        >
                          Demo: Municipal Coordinator
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="mt-4 space-y-4">
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs leading-relaxed text-red-900"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                      <div>
                        <p className="font-semibold">
                          Supabase Authentication &amp; Database Connection Unavailable
                        </p>
                        <p className="mt-1 text-red-800">
                          {supabaseError ||
                            'Unable to initialize Supabase from Vite environment variables or /api/public-config. Live registration, login, and database access are paused.'}
                        </p>
                      </div>
                    </div>

                    {onRetrySupabase && (
                      <button
                        type="button"
                        disabled={retryingSupabase}
                        onClick={() => void onRetrySupabase()}
                        className="inline-flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${retryingSupabase ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>
                          {retryingSupabase
                            ? 'Checking Supabase Connection...'
                            : 'Retry Supabase Connection'}
                        </span>
                      </button>
                    )}

                    <div className="border-t border-slate-100 pt-4">
                      <p className="text-[11px] font-medium text-slate-600">
                        Separate Offline Demo Preview (Sample Data Only · Does Not Persist to Database)
                      </p>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => handleDemoQuickRole('Citizen Reporter')}
                          className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                        >
                          Demo: Citizen Reporter
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDemoQuickRole('Municipal Coordinator')}
                          className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                        >
                          Demo: Municipal Coordinator
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Documentary Visual Panel */}
            <div className="fl-spot relative flex min-h-[440px] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-slate-900 lg:col-span-6">
              {!imageFailed ? (
                <img
                  src={HERO_IMAGE_URL}
                  alt="Urban boulevard in Lahore after monsoon rainfall with surface drainage channels"
                  referrerPolicy="no-referrer"
                  onError={() => setImageFailed(true)}
                  className="h-full w-full object-cover lg:absolute lg:inset-0"
                />
              ) : (
                <div className="flex h-full min-h-[340px] w-full flex-col items-center justify-center bg-gradient-to-br from-slate-800 to-blue-950 p-8 text-center text-white">
                  <Droplets className="h-12 w-12 text-blue-300" aria-hidden="true" />
                  <p className="mt-3 font-display text-lg font-semibold">
                    Urban Waterlogging Intelligence
                  </p>
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent"
              />
              <div aria-hidden="true" className="fl-lens" />
              <div className="relative m-4 self-end rounded-3xl bg-gradient-to-br from-sky-400/90 to-blue-800/90 p-2 shadow-sm backdrop-blur">
                <StormScene level={3} className="w-36 sm:w-48" />
              </div>
              <div className="relative mt-auto p-6 text-white sm:p-8">
                <div className="flex flex-wrap items-center gap-2 text-xs text-blue-200">
                  <span>Six Priority Cities</span>
                  <span aria-hidden="true">·</span>
                  <span>OpenStreetMap + Leaflet</span>
                  <span aria-hidden="true">·</span>
                  <span>Supabase Auth &amp; RLS</span>
                </div>
                <p className="mt-2 font-display text-xl font-semibold leading-snug text-white">
                  Built for rapid monsoon triage across Lahore, Karachi, Rawalpindi, Islamabad,
                  Peshawar, and Multan.
                </p>
                <p className="mt-2 text-sm text-slate-200">
                  Submit geolocated street photos, run AI waterlogging screening, and monitor
                  neighborhood drainage thresholds in real time.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Strip */}
        <section
          id="capabilities"
          className="border-t border-slate-200 bg-white py-12"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                  Core Platform Modules
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Structured for citizens, municipal drainage teams, and IoT field deployments.
                </p>
              </div>
              <p className="text-xs text-slate-500">
                Sample records remain clearly labelled in Demonstration Mode.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="fl-spot rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <MapPinned className="h-11 w-11 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-700 p-2.5 text-white" aria-hidden="true" />
                <h3 className="mt-3 font-display text-base font-semibold text-slate-900">
                  Interactive Hazard Map
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  Inspect street-level waterlogging markers and drainage bottlenecks on
                  OpenStreetMap via Leaflet.
                </p>
              </div>

              <div className="fl-spot rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <Camera className="h-11 w-11 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-700 p-2.5 text-white" aria-hidden="true" />
                <h3 className="mt-3 font-display text-base font-semibold text-slate-900">
                  AI Visual Assessment
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  Upload street photos to assess standing water depth, curb blockage cues, and
                  suggested triage severity.
                </p>
              </div>

              <div className="fl-spot rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <ShieldCheck className="h-11 w-11 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-700 p-2.5 text-white" aria-hidden="true" />
                <h3 className="mt-3 font-display text-base font-semibold text-slate-900">
                  Community Alerts
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  Surface underpass submergence warnings and verified neighborhood advisories
                  with clear timestamps.
                </p>
              </div>

              <div className="fl-spot rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <Cpu className="h-11 w-11 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-700 p-2.5 text-white" aria-hidden="true" />
                <h3 className="mt-3 font-display text-base font-semibold text-slate-900">
                  ESP32 Sensor Telemetry
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  Monitor ultrasonic culvert depth, rain rates, and Supabase ingestion schema
                  for field hardware.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Cities Coverage Section */}
        <section id="coverage" className="border-t border-slate-200 bg-slate-50 py-12">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Initial Coverage Cities in Pakistan
            </h2>
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {PAKISTAN_CITIES.map((c) => (
                <div
                  key={c.id}
                  className="fl-spot rounded-2xl border border-slate-200 bg-white p-4"
                >
                  <p className="font-display text-sm font-semibold text-slate-900">{c.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{c.province}</p>
                  <p className="mt-2 font-mono text-[11px] text-slate-500 tabular-nums">
                    {c.lat.toFixed(2)}°N, {c.lng.toFixed(2)}°E
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p>FloodLens · Community Urban Waterlogging &amp; Flood Monitoring Platform</p>
          <p>
            {supabaseConfigured
              ? 'Supabase Auth & PostgreSQL RLS enabled · Demo mode kept separate'
              : 'Supabase connection required for live auth · Offline demo preview kept separate'}
          </p>
        </div>
      </footer>
    </div>
  );
}
