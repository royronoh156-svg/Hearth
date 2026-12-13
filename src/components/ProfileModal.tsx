import React, { useEffect, useState } from 'react';
import { Check, Copy, LogOut, X } from 'lucide-react';
import { updateMyProfile } from '../services/messagingService';
import { AVATAR_PRESETS, type UserProfile, VALIDATION } from '../types/chat';
import { AvatarBadge } from './AvatarBadge';

interface ProfileModalProps {
  isOpen: boolean;
  profile: UserProfile;
  onClose: () => void;
  onUpdated: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function ProfileModal({
  isOpen,
  profile,
  onClose,
  onUpdated,
  onSignOut,
}: ProfileModalProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [avatarKey, setAvatarKey] = useState(profile.avatarKey);
  const [saving, setSaving] = useState(false);
  const [copiedField, setCopiedField] = useState<'handle' | 'link' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDisplayName(profile.displayName);
      setBio(profile.bio);
      setAvatarKey(profile.avatarKey);
      setError(null);
      setCopiedField(null);
    }
  }, [isOpen, profile]);

  if (!isOpen) return null;

  const inviteUrl = `${window.location.origin}/?to=${profile.username}`;

  async function copyText(value: string, field: 'handle' | 'link') {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Clipboard blocked
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!displayName.trim()) {
      setError('Display name is required.');
      return;
    }

    setSaving(true);
    try {
      await updateMyProfile(profile.uid, profile.username, {
        displayName,
        avatarKey,
        bio,
      });
      await onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 id="profile-modal-title" className="font-display text-lg font-bold text-slate-900">
            Your family profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile settings"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500">Your @username</p>
                <p className="text-base font-semibold text-slate-900 font-mono-handle">
                  @{profile.username}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void copyText(`@${profile.username}`, 'handle')}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {copiedField === 'handle' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy handle</span>
                  </>
                )}
              </button>
            </div>
            <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between gap-3">
              <p className="text-xs text-slate-600 truncate">
                Share link so family can text you directly
              </p>
              <button
                type="button"
                onClick={() => void copyText(inviteUrl, 'link')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-200 bg-white text-xs font-medium text-teal-700 hover:bg-teal-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedField === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Link copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy invite link</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <div>
              <label
                htmlFor="profile-display-name"
                className="block text-sm font-medium text-slate-900 mb-1.5"
              >
                Display name
              </label>
              <input
                id="profile-display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={VALIDATION.DISPLAY_NAME_MAX}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <div>
              <label
                htmlFor="profile-bio"
                className="block text-sm font-medium text-slate-900 mb-1.5"
              >
                Status note
              </label>
              <input
                id="profile-bio"
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="e.g. Driving until 5pm"
                maxLength={VALIDATION.BIO_MAX}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <div>
              <span className="block text-sm font-medium text-slate-900 mb-2">
                Avatar color
              </span>
              <div className="flex items-center gap-3 flex-wrap">
                <AvatarBadge
                  name={displayName || profile.username}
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

            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign out</span>
              </button>

              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
