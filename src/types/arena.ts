export type ArenaRoomStatus = 'waiting' | 'playing' | 'finished';
export type BotSkillTier = 'fast' | 'medium' | 'slow';

export interface ArenaRoom {
  id: string;
  room_code: string;
  status: ArenaRoomStatus;
  host_id: string;
  is_public: boolean;
  question_ids: number[];
  duration_seconds: number;
  started_at: string | null;
  seats?: Record<string, string>;
  created_at: string;
}

export interface ArenaParticipant {
  id: string;
  username: string;
  avatar_url: string | null;
  seat: number; // 0..9
  isBot: boolean;
  botTier?: BotSkillTier;
  score: number;
  correctCount: number;
  streak: number;
  joinedAt: number;
  finishedAll?: boolean;
}

export interface DeskFeedbackEvent {
  id: string;
  participantId: string;
  kind: 'correct' | 'wrong';
  points?: number;
}

export interface FloatingEmojiEvent {
  id: string;
  participantId: string;
  emoji: string;
}