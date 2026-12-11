import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { PAKISTAN_CITIES, formatRelativeTimestamp } from '../../data/demoData';
import {
  getCurrentUserProfile,
  updateUserPassword,
  updateUserProfile,
} from '../../services/supabaseService';
import { CityId, UserProfile } from '../../types/floodlens';
import { DemoBanner } from '../common/DemoBanner';
import { PAKISTAN_CITIES as HERO_CITIES } from '../../data/demoData';
import { ScreenHero } from '../common/ScreenHero';

interface ProfileViewProps {
  user: UserProfile;
  isLiveDatabase: boolean;
  onProfileUpdated: (updated: UserProfile) => void;
}

export function ProfileView({
  user,
  isLiveDatabase,
  onProfileUpdated,
}: ProfileViewProps) {
  const [fullName, setFullName] = useState(user.name);
  const [city, setCity] = useState<Exclude<CityId, 'all'>>(user.city);
  const [savingProfile, setSavingProfile] = useState(false);
  const [syncingRole, setSyncingRole] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  useEffect(() => {
    setFullName(user.name);
    setCity(user.city);
  }, [user]);

  const handleSyncRoleFromDb = async () => {
    if (!isLiveDatabase) return;
    setProfileError(null);
    setProfileSuccess(null);
    setSyncingRole(true);
    try {
      const freshProfile = await getCurrentUserProfile();
      if (!freshProfile) {
        setProfileError('Unable to locate an active authenticated profile.');
        return;
      }
      onProfileUpdated(freshProfile);
      setProfileSuccess(
        `Verified account role synced from database: ${freshProfile.role}.`
      );
    } catch (err: unknown) {
      setProfileError(
        err instanceof Error ? err.message : 'Unable to refresh profile from database.'
      );
    } finally {
      setSyncingRole(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);

    const trimmed = fullName.trim();
    if (trimmed.length < 2) {
      setProfileError('Full name must be at least 2 characters.');
      return;
    }

    if (!isLiveDatabase) {
      onProfileUpdated({
        ...user,
        name: trimmed,
        city,
      });
      setProfileSuccess('Updated demonstration session profile locally.');
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await updateUserProfile({
        fullName: trimmed,
        city,
      });
      onProfileUpdated(updated);
      setProfileSuccess('Profile saved to PostgreSQL.');
    } catch (err: unknown) {
      setProfileError(
        err instanceof Error ? err.message : 'Unable to save profile changes.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      await updateUserPassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess('Your account password has been updated.');
    } catch (err: unknown) {
      setPasswordError(
        err instanceof Error ? err.message : 'Failed to update password.'
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const isCoordinator = user.role === 'Municipal Coordinator';

  return (
    <div className="space-y-6">
      <ScreenHero
        tone="azure"
        eyebrow="Your FloodLens"
        title={user.name}
        text={user.email}
        level={0}
        chips={[
          { label: 'Role', value: user.role },
          { label: 'Home city', value: HERO_CITIES.find((c) => c.id === user.city)?.name ?? user.city },
        ]}
      />
      <DemoBanner compact isLiveDatabase={isLiveDatabase} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Basic Profile Info Form */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Account Profile
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {isLiveDatabase
                  ? 'Synchronized with your protected row in public.profiles'
                  : 'Offline demonstration profile (changes apply to this demo session only)'}
              </p>
            </div>
            {isLiveDatabase ? (
              <Database className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            ) : (
              <UserCheck className="h-4 w-4 text-blue-700" aria-hidden="true" />
            )}
          </div>

          <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-name"
                  className="block text-xs font-medium text-slate-700"
                >
                  Full Name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-city"
                  className="block text-xs font-medium text-slate-700"
                >
                  Primary City
                </label>
                <select
                  id="profile-city"
                  value={city}
                  onChange={(e) =>
                    setCity(e.target.value as Exclude<CityId, 'all'>)
                  }
                  className="mt-1.5 w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  {PAKISTAN_CITIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.province})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-email"
                  className="block text-xs font-medium text-slate-700"
                >
                  Email Address
                </label>
                <input
                  id="profile-email"
                  type="email"
                  value={user.email}
                  disabled
                  className="mt-1.5 w-full min-h-[42px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="profile-role"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Verified Account Role
                  </label>
                  {isLiveDatabase && (
                    <button
                      type="button"
                      onClick={() => void handleSyncRoleFromDb()}
                      disabled={syncingRole}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${syncingRole ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{syncingRole ? 'Syncing...' : 'Sync Role'}</span>
                    </button>
                  )}
                </div>
                <div
                  id="profile-role"
                  className="mt-1.5 flex min-h-[42px] items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800"
                >
                  <span>{user.role}</span>
                  <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                </div>
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-slate-500">
              Account roles cannot be self-edited from the browser. In Supabase, PostgreSQL Row
              Level Security prevents users from modifying their own{' '}
              <code className="font-mono">profiles.role</code> column.
            </p>

            {user.createdAt && (
              <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                Account created: {formatRelativeTimestamp(user.createdAt)}
              </p>
            )}

            {profileError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{profileError}</span>
              </div>
            )}

            {profileSuccess && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{profileSuccess}</span>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {savingProfile && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Right: Role Permissions & Password Security */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Role Permissions ({user.role})
              </h2>
            </div>

            {isCoordinator ? (
              <ul className="mt-3 space-y-2 text-xs text-slate-700">
                <li>• View and triage all citizen flood reports across cities</li>
                <li>• Verify, reject with remarks, assign teams, dispatch, and resolve incidents</li>
                <li>• Publish, resolve, and delete municipal hazard alerts</li>
                <li>• Access ESP32 culvert sensor telemetry and analytics</li>
                <li>• Run Gemini AI street waterlogging assessments</li>
              </ul>
            ) : (
              <ul className="mt-3 space-y-2 text-xs text-slate-700">
                <li>• Submit geolocated waterlogging reports with photos</li>
                <li>• View and track progress timelines for your own reports</li>
                <li>• View community flood alerts and the interactive Leaflet map</li>
                <li>• Use the Gemini AI waterlogging image analyzer</li>
                <li className="text-slate-500">
                  • Administrative triage, alert publishing, and sensor analytics require Municipal
                  Coordinator authorization
                </li>
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Update Password
              </h2>
            </div>

            {!isLiveDatabase ? (
              <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                Password updates are available when signed in with a real Supabase Auth account.
                Sign out and log in via Supabase Auth to manage credentials.
              </p>
            ) : (
              <form onSubmit={handleChangePassword} className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="profile-new-password"
                    className="block text-xs font-medium text-slate-700"
                  >
                    New Password
                  </label>
                  <input
                    id="profile-new-password"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="profile-confirm-password"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Confirm New Password
                  </label>
                  <input
                    id="profile-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                {passwordError && (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {passwordError}
                  </p>
                )}

                {passwordSuccess && (
                  <p role="status" className="text-xs font-medium text-emerald-700">
                    {passwordSuccess}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingPassword}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                >
                  {savingPassword && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  )}
                  <span>{savingPassword ? 'Updating...' : 'Update Password'}</span>
                </button>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
