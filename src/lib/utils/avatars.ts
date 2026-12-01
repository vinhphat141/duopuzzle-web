export interface AvatarPreset {
  id: string;
  label: string;
  emoji: string;
  bgClass: string;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'preset:owl', label: 'Cú thông thái', emoji: '🦉', bgClass: 'bg-emerald-100 border-emerald-300' },
  { id: 'preset:fox', label: 'Cáo tinh nhanh', emoji: '🦊', bgClass: 'bg-orange-100 border-orange-300' },
  { id: 'preset:cat', label: 'Mèo tò mò', emoji: '🐱', bgClass: 'bg-amber-100 border-amber-300' },
  { id: 'preset:panda', label: 'Gấu trúc', emoji: '🐼', bgClass: 'bg-slate-200 border-slate-400' },
  { id: 'preset:lion', label: 'Sư tử dũng mãnh', emoji: '🦁', bgClass: 'bg-yellow-100 border-yellow-400' },
  { id: 'preset:unicorn', label: 'Kỳ lân', emoji: '🦄', bgClass: 'bg-purple-100 border-purple-300' },
  { id: 'preset:robot', label: 'Robot AI', emoji: '🤖', bgClass: 'bg-sky-100 border-sky-300' },
  { id: 'preset:astronaut', label: 'Phi hành gia', emoji: '🧑‍🚀', bgClass: 'bg-indigo-100 border-indigo-300' },
];

export function getAvatarPreset(avatarUrl: string | null | undefined): AvatarPreset | null {
  if (!avatarUrl || !avatarUrl.startsWith('preset:')) return null;
  return AVATAR_PRESETS.find((item) => item.id === avatarUrl) ?? null;
}