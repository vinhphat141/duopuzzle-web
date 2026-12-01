export type QuestionType = 'letter_boxes' | 'fill_blank';
export type UserRole = 'player' | 'teacher' | 'admin';

export interface Profile {
  id: string;
  username: string;
  avatar_url: string | null;
  total_xp: number;
  current_streak: number;
  role: UserRole;
  is_active: boolean;
  is_onboarded?: boolean;
  updated_at: string;
}

export interface Chapter {
  id: number;
  title: string;
  description: string | null;
  order_index: number;
  is_active: boolean;
}

export interface Level {
  id: number;
  chapter_id: number;
  title: string;
  order_index: number;
  xp_reward: number;
  is_active: boolean;
}

export interface Question {
  id: number;
  level_id: number;
  type: QuestionType;
  prompt: string;
  answer: string;
  hint_indices: number[];
  order_index: number;
}

export interface AuditLog {
  id: number;
  actor_id: string | null;
  actor_name: string;
  table_name: string;
  record_id: string;
  action: 'INSERT' | 'UPDATE' | 'DELETE';
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
}

export interface LetterSlot {
  is_separator: boolean;
  hint: string | null;
}

export interface SafeQuestion {
  id: number;
  type: QuestionType;
  prompt: string;
  order_index: number;
  slots: LetterSlot[] | null;
}

export interface VerifyAnswerResponse {
  is_correct: boolean;
  full_answer: string | null;
  error?: string;
}