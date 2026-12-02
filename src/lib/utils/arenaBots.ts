import { AVATAR_PRESETS } from '@/lib/utils/avatars';
import { ArenaParticipant, BotSkillTier } from '@/types/arena';

const BOT_NAMES = [
  'Mèo Béo',
  'Cú Đêm',
  'Trà Sữa',
  'Sóc Nâu',
  'Gấu Trúc',
  'Cáo Nhỏ',
  'Bánh Mì',
  'Cà Phê Đá',
  'Kỳ Lân',
  'Sư Tử Con',
  'Robot Tí Hon',
  'Bún Bò',
  'Táo Xanh',
  'Phi Hành Gia',
  'Hổ Vằn',
];

export const ARENA_EMOJIS = ['👋', '🔥', '😂', '👏', '🤯', '💪'];

export const BOT_TIER_CONFIG: Record<
  BotSkillTier,
  { minDelayMs: number; maxDelayMs: number; accuracy: number }
> = {
  fast: { minDelayMs: 4800, maxDelayMs: 7800, accuracy: 0.8 },
  medium: { minDelayMs: 6800, maxDelayMs: 10200, accuracy: 0.68 },
  slow: { minDelayMs: 9200, maxDelayMs: 13200, accuracy: 0.56 },
};

export function createArenaBot(
  seat: number,
  usedNames: Set<string>
): ArenaParticipant {
  const availableNames = BOT_NAMES.filter((n) => !usedNames.has(n));
  const pool = availableNames.length > 0 ? availableNames : BOT_NAMES;
  const username = pool[Math.floor(Math.random() * pool.length)];
  const avatar = AVATAR_PRESETS[Math.floor(Math.random() * AVATAR_PRESETS.length)].id;

  const tiers: BotSkillTier[] = ['fast', 'medium', 'medium', 'slow'];
  const botTier = tiers[Math.floor(Math.random() * tiers.length)];

  return {
    id: `bot_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    username,
    avatar_url: avatar,
    seat,
    isBot: true,
    botTier,
    score: 0,
    correctCount: 0,
    streak: 0,
    joinedAt: Date.now() + seat,
    finishedAll: false,
  };
}

export function getNextBotDelayMs(tier: BotSkillTier = 'medium'): number {
  const cfg = BOT_TIER_CONFIG[tier];
  return Math.floor(
    cfg.minDelayMs + Math.random() * (cfg.maxDelayMs - cfg.minDelayMs)
  );
}

export interface LocalPlayerIdentity {
  id: string;
  username: string;
  avatar_url: string | null;
  isGuest: boolean;
}

const GUEST_IDENTITY_KEY = 'duopuzzle_arena_guest_v1';

export function getOrCreateGuestIdentity(): LocalPlayerIdentity {
  if (typeof window === 'undefined') {
    return {
      id: 'guest_ssr',
      username: 'Khách',
      avatar_url: 'preset:owl',
      isGuest: true,
    };
  }

  try {
    const raw = sessionStorage.getItem(GUEST_IDENTITY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalPlayerIdentity;
      if (parsed.id && parsed.username) return parsed;
    }
  } catch {
    // Bỏ qua lỗi đọc sessionStorage
  }

  const randNum = Math.floor(100 + Math.random() * 900);
  const avatar = AVATAR_PRESETS[Math.floor(Math.random() * AVATAR_PRESETS.length)].id;
  const created: LocalPlayerIdentity = {
    id: `guest_${Date.now().toString(36)}_${randNum}`,
    username: `Khách_${randNum}`,
    avatar_url: avatar,
    isGuest: true,
  };

  try {
    sessionStorage.setItem(GUEST_IDENTITY_KEY, JSON.stringify(created));
  } catch {
    // Bỏ qua lỗi ghi sessionStorage
  }
  return created;
}