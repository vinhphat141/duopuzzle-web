'use client';

import React from 'react';
import { User } from 'lucide-react';
import { getAvatarPreset } from '@/lib/utils/avatars';

interface AvatarBadgeProps {
  username?: string | null;
  avatarUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
}

export default function AvatarBadge({
  username,
  avatarUrl,
  size = 'md',
}: AvatarBadgeProps) {
  const sizeClasses = {
    sm: 'w-8 h-8 text-base',
    md: 'w-10 h-10 text-xl',
    lg: 'w-20 h-20 text-4xl',
  }[size];

  const preset = getAvatarPreset(avatarUrl);
  if (preset) {
    return (
      <div
        title={preset.label}
        className={`${sizeClasses} rounded-full border-2 flex items-center justify-center shrink-0 select-none ${preset.bgClass}`}
      >
        <span>{preset.emoji}</span>
      </div>
    );
  }

  if (avatarUrl && avatarUrl.startsWith('http')) {
    return (
      <img
        src={avatarUrl}
        alt={username || 'Avatar'}
        className={`${sizeClasses} rounded-full object-cover border-2 border-slate-200 shrink-0`}
      />
    );
  }

  const initial = username?.trim()?.charAt(0)?.toUpperCase();
  return (
    <div
      className={`${sizeClasses} rounded-full bg-sky-100 text-sky-700 border-2 border-sky-200 font-extrabold flex items-center justify-center shrink-0`}
    >
      {initial ? (
        <span className={size === 'lg' ? 'text-2xl' : 'text-sm'}>{initial}</span>
      ) : (
        <User className="w-5 h-5" />
      )}
    </div>
  );
}