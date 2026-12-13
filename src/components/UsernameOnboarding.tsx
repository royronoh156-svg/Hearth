import React, { useEffect, useState } from 'react';
import { Check, Loader2, LogOut, X } from 'lucide-react';
import {
  claimUserProfile,
  lookupUsername,
  normalizeUsername,
  validateUsernameFormat,
} from '../services/messagingService';
import { AVATAR_PRESETS, VALIDATION } from '../types/chat';
import { AvatarBadge } from './AvatarBadge';

interface UsernameOnboardingProps {
  uid: string;
  email: string;
  defaultDisplayName: string;
  onComplete: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function UsernameOnboarding({
  uid,
  email,
  defaultDisplayName,
  onComplete,
  onSignOut,
}: UsernameOnboardingProps) {
  const suggestedBase = normalizeUsername(
    (defaultDisplayName || email.split('@')[0] || 'family')
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .replace(/_+/g, '_')
  ).slice(0, VALIDATION.USERNAME_MAX);

  const [username, setUsername] = useState(
    suggestedBase.length >= 3 ? suggestedBase : ''
  );
  const [displayName, setDisplayName] = useState(
    defaultDisplayName.slice(0, VALIDATION.DISPLAY_NAME_MAX) || ''
  );
  const [bio, setBio] = useState('');
  const [avatarKey, setAvatarKey] = useState(AVATAR_PRESETS[0].key);

  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState<'idle' | 'available' | 'taken'>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanUsername = normalizeUsername(username);
  const formatError = cleanUsername ? validateUsernameFormat(cleanUsername) : null;

  useEffect(() => {
    let cancelled = false;
    if (!cleanUsername || formatError) {
      setAvailability('idle');
      setChecking(false);
      return;
    }

    setChecking(true);
    const timer = setTimeout(async () => {
      try {
        const record = await lookupUsername(cleanUsername);
        if (!cancelled) {
          setAvailability(record && record.uid !== uid ? 'taken' : 'available');
        }
      } catch {
        if (!cancelled) setAvailability('idle');
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cleanUsername, formatError, uid]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (formatError || !cleanUsername) {
      setError(formatError || 'Please choose a username.');
      return;
    }
    if (!displayName.trim()) {
      setError('Please enter the name your family calls you.');
      return;
    }
    if (availability === 'taken') {
      setError(`@${cleanUsername} is already taken. Try another handle.`);
      return;
    }

    setSubmitting(true);
    try {
      await claimUserProfile(uid, email, {
        username: cleanUsername,
        displayName,
        avatarKey,
        bio,
      });
      await onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your profile.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <span className="font-display text-xl font-bold tracking-tight text-slate-900">
            Hearth
          </span>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 min-h-[40px] px-3 rounded-lg cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          <h1 className="font-display text-2xl font-bold text-slate-900 mb-2">
            Claim your family username
          </h1>
          <p className="text-sm text-slate-600 mb-6">
            Your family will text you using this <span className="font-mono-handle text-slate-900">@username</span>. No phone number is ever collected or shared.
          </p>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
            <div>
              <label
                htmlFor="username-input"
                className="block text-sm font-medium text-slate-900 mb-1.5"
              >
                Username
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono-handle text-sm select-none">
                  @
                </span>
                <input
                  id="username-input"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                  placeholder="sarah_k"
                  maxLength={VALIDATION.USERNAME_MAX}
                  autoComplete="off"
                  className="w-full pl-8 pr-10 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white text-slate-900 font-mono-handle text-sm focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  {checking && <Loader2 className="w-4 h-4 text-slate-400 animate-spin" />}
                  {!checking && availability === 'available' && !formatError && (
                    <Check className="w-4 h-4 text-emerald-600" />
                  )}
                  {!checking && availability === 'taken' && (
                    <X className="w-4 h-4 text-rose-600" />
                  )}
                </div>
              </div>
              <div className="mt-1.5 text-xs">
                {formatError ? (
                  <span className="text-rose-700">{formatError}</span>
                ) : availability === 'taken' ? (
                  <span className="text-rose-700">@{cleanUsername} is already claimed.</span>
                ) : availability === 'available' ? (
                  <span className="text-emerald-700">@{cleanUsername} is available.</span>
                ) : (
                  <span className="text-slate-500">
                    3–24 characters using lowercase letters, numbers, and underscores.
                  </span>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="display-name-input"
                className="block text-sm font-medium text-slate-900 mb-1.5"
              >
                Name shown to family
              </label>
              <input
                id="display-name-input"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Mom, Uncle Dan, Maya..."
                maxLength={VALIDATION.DISPLAY_NAME_MAX}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
              />
            </div>

            <div>
              <label
                htmlFor="bio-input"
                className="block text-sm font-medium text-slate-900 mb-1.5"
              >
                Short family note (optional)
              </label>
              <input
                id="bio-input"
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="e.g. Text me anytime before 9pm"
                maxLength={VALIDATION.BIO_MAX}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
              />
            </div>

            <div>
              <span className="block text-sm font-medium text-slate-900 mb-2">
                Avatar color
              </span>
              <div className="flex items-center gap-3 flex-wrap">
                <AvatarBadge
                  name={displayName || cleanUsername || 'F'}
                  avatarKey={avatarKey}
                  size="lg"
                />
                <div className="flex items-center gap-2 flex-wrap">
                  {AVATAR_PRESETS.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => setAvatarKey(preset.key)}
                      aria-label={`Select ${preset.label} avatar color`}
                      className={`w-9 h-9 rounded-full ${preset.bgClass} transition-transform cursor-pointer ${
                        avatarKey === preset.key
                          ? 'ring-2 ring-offset-2 ring-slate-900 scale-105'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="px-4 py-3 rounded-xl border border-rose-200 bg-rose-50 text-sm text-rose-800"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || Boolean(formatError) || !cleanUsername || availability === 'taken'}
              className="w-full py-3 min-h-[48px] rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting ? 'Creating account...' : 'Start texting family'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
