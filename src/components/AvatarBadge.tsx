import { Users } from 'lucide-react';
import { getAvatarPreset } from '../types/chat';

interface AvatarBadgeProps {
  name: string;
  avatarKey?: string;
  isGroup?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function AvatarBadge({
  name,
  avatarKey,
  isGroup = false,
  size = 'md',
}: AvatarBadgeProps) {
  const preset = getAvatarPreset(avatarKey);
  const initials = (name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || '?';

  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 text-xs'
      : size === 'lg'
        ? 'w-12 h-12 text-base'
        : 'w-10 h-10 text-sm';

  if (isGroup) {
    return (
      <div
        className={`${sizeClass} rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0 font-semibold`}
        aria-hidden="true"
      >
        <Users className={size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'} />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} ${preset.bgClass} ${preset.textClass} rounded-full flex items-center justify-center shrink-0 font-semibold tracking-tight`}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}
