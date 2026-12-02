'use client';

import React, { useState } from 'react';
import { User } from 'lucide-react';
import { getAvatarPreset } from '@/lib/utils/avatars';

interface AvatarBadgeProps {
  username?: string | null;
  avatarUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export default function AvatarBadge({
  username,
  avatarUrl,
  size = 'md',
}: AvatarBadgeProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const sizeClasses = {
    xs: 'w-7 h-7 text-sm',
    sm: 'w-8 h-8 text-base',
    md: 'w-10 h-10 text-xl',
    lg: 'w-20 h-20 text-4xl',
  }[size];

  const textClasses = {
    xs: 'text-[11px]',
    sm: 'text-xs',
    md: 'text-sm',
    lg: 'text-2xl',
  }[size];

  const preset = getAvatarPreset(avatarUrl);
  if (preset) {
    return (
      <div
        title={preset.label}
        className={`${sizeClasses} rounded-full border-2 flex items-center justify-center shrink-0 select-none ${preset.bgClass}`}
      >
        <span className="leading-none">{preset.emoji}</span>
      </div>
    );
  }

  const canRenderImage = Boolean(
    avatarUrl && avatarUrl.startsWith('http') && failedUrl !== avatarUrl
  );

  if (canRenderImage && avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={username || 'Avatar'}
        onError={() => setFailedUrl(avatarUrl)}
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
        <span className={textClasses}>{initial}</span>
      ) : (
        <User className={size === 'xs' ? 'w-3.5 h-3.5' : 'w-5 h-5'} />
      )}
    </div>
  );
}