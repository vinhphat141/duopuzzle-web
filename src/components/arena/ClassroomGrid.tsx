'use client';

import React from 'react';
import { Crown, X, Plus } from 'lucide-react';
import AvatarBadge from '@/components/shared/AvatarBadge';
import {
  ArenaParticipant,
  DeskFeedbackEvent,
  FloatingEmojiEvent,
} from '@/types/arena';

interface ClassroomGridProps {
  variant: 'lobby' | 'playing';
  participants: ArenaParticipant[];
  myId: string;
  hostId: string;
  isHost: boolean;
  deskFeedbackMap: Record<string, DeskFeedbackEvent>;
  emojiMap: Record<string, FloatingEmojiEvent>;
  onSelectEmptySeat?: (seatIndex: number) => void;
  onRemoveBot?: (botId: string) => void;
}

export default function ClassroomGrid({
  variant,
  participants,
  myId,
  hostId,
  isHost,
  deskFeedbackMap,
  emojiMap,
  onSelectEmptySeat,
  onRemoveBot,
}: ClassroomGridProps) {
  // Ánh xạ theo số bàn 0..9 (không bao giờ ghi đè làm ẩn mất người chơi)
  const seatMap = new Map<number, ArenaParticipant>();
  const overflow: ArenaParticipant[] = [];

  const ordered = [...participants].sort((a, b) => Number(a.isBot) - Number(b.isBot));
  ordered.forEach((p) => {
    if (p.seat >= 0 && p.seat < 10 && !seatMap.has(p.seat)) {
      seatMap.set(p.seat, p);
    } else {
      overflow.push(p);
    }
  });

  // Dự phòng: nếu có xung đột trong vài mili-giây chờ mạng, đặt tạm sang bàn trống kế tiếp
  overflow.forEach((p) => {
    for (let s = 0; s < 10; s++) {
      if (!seatMap.has(s)) {
        seatMap.set(s, p);
        break;
      }
    }
  });

  // Xác định người đang dẫn đầu để đội vương miện khi đang đấu
  let leaderId: string | null = null;
  if (variant === 'playing') {
    const sorted = [...participants].sort(
      (a, b) => b.score - a.score || b.correctCount - a.correctCount
    );
    if (sorted[0] && sorted[0].score > 0) {
      leaderId = sorted[0].id;
    }
  }

  // CHẾ ĐỘ ĐANG THI ĐẤU: 5 cột x 2 hàng mini gắn gọn ở phần trên màn hình điện thoại
  if (variant === 'playing') {
    return (
      <div className="bg-emerald-950/90 rounded-2xl border-2 border-amber-700/70 p-2 shadow-inner">
        <div className="grid grid-cols-5 gap-1.5">
          {Array.from({ length: 10 }, (_, seatIdx) => {
            const p = seatMap.get(seatIdx);
            if (!p) {
              return (
                <div
                  key={seatIdx}
                  className="h-[60px] rounded-xl border border-dashed border-emerald-700/60 bg-emerald-900/30 flex items-center justify-center text-[10px] font-bold text-emerald-600/70"
                >
                  Bàn {seatIdx + 1}
                </div>
              );
            }

            const isMe = p.id === myId;
            const isLeader = p.id === leaderId;
            const feedback = deskFeedbackMap[p.id];
            const emojiEvt = emojiMap[p.id];

            return (
              <div
                key={seatIdx}
                className={`relative rounded-xl border-2 px-1 pt-1.5 pb-1 flex flex-col items-center justify-between transition-all ${
                  isMe
                    ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-300/60'
                    : 'bg-amber-50/95 border-amber-300/80'
                } ${
                  feedback?.kind === 'correct'
                    ? 'animate-desk-correct border-emerald-500 bg-emerald-100'
                    : feedback?.kind === 'wrong'
                    ? 'animate-desk-shake border-rose-500 bg-rose-100'
                    : ''
                }`}
              >
                {/* Vương miện Top 1 */}
                {isLeader && (
                  <Crown className="w-3.5 h-3.5 text-amber-500 fill-amber-400 absolute -top-2.5 left-1/2 -translate-x-1/2 drop-shadow" />
                )}

                {/* Hiệu ứng +điểm hoặc dấu X bay lên */}
                {feedback && (
                  <span
                    key={feedback.id}
                    className={`animate-float-bubble pointer-events-none absolute -top-2 left-1/2 z-20 px-1.5 py-0.5 rounded-full text-[10px] font-black shadow whitespace-nowrap ${
                      feedback.kind === 'correct'
                        ? 'bg-emerald-500 text-white'
                        : 'bg-rose-500 text-white'
                    }`}
                  >
                    {feedback.kind === 'correct' ? `+${feedback.points ?? 10}` : '✕'}
                  </span>
                )}

                {/* Bong bóng emoji */}
                {emojiEvt && (
                  <span
                    key={emojiEvt.id}
                    className="animate-float-bubble pointer-events-none absolute -top-3 left-1/2 z-20 text-base"
                  >
                    {emojiEvt.emoji}
                  </span>
                )}

                <div className="relative">
                  <AvatarBadge username={p.username} avatarUrl={p.avatar_url} size="xs" />
                  {p.isBot && (
                    <span className="absolute -bottom-1 -right-2 px-1 py-[1px] rounded bg-slate-700 text-white text-[7px] font-black leading-none tracking-tight">
                      BOT
                    </span>
                  )}
                </div>

                <p className="text-[9px] font-extrabold text-slate-700 truncate w-full text-center mt-0.5 leading-tight">
                  {p.username}
                </p>

                {/* Mặt bàn gỗ mini hiển thị điểm */}
                <div className="w-full mt-0.5 py-[1px] rounded bg-amber-800/90 text-amber-100 text-[9px] font-black text-center leading-tight">
                  {p.score}đ
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // CHẾ ĐỘ SẢNH CHỜ (LOBBY): Lớp học 2 cột x 5 hàng trực quan kiểu TikTok
  return (
    <div className="bg-gradient-to-b from-amber-50 via-orange-50/40 to-amber-50 rounded-3xl border-2 border-amber-200 p-3 sm:p-4 shadow-inner">
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
        {Array.from({ length: 10 }, (_, seatIdx) => {
          const p = seatMap.get(seatIdx);

          if (!p) {
            return (
              <button
                key={seatIdx}
                type="button"
                onClick={() => onSelectEmptySeat?.(seatIdx)}
                className="group relative h-[96px] rounded-2xl border-2 border-dashed border-amber-300/90 bg-white/60 hover:bg-emerald-50/80 hover:border-emerald-400 transition flex flex-col items-center justify-center gap-1 cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-amber-100/80 group-hover:bg-emerald-100 text-amber-500 group-hover:text-emerald-600 flex items-center justify-center transition">
                  <Plus className="w-4 h-4" />
                </div>
                <span className="text-[11px] font-extrabold text-amber-700/70 group-hover:text-emerald-700">
                  Bàn {seatIdx + 1} • Ngồi đây
                </span>
              </button>
            );
          }

          const isMe = p.id === myId;
          const isRoomHost = p.id === hostId && !p.isBot;
          const emojiEvt = emojiMap[p.id];

          return (
            <div
              key={`${seatIdx}-${p.id}`}
              className={`animate-desk-pop relative h-[96px] rounded-2xl border-2 flex flex-col justify-between p-2.5 shadow-sm transition ${
                isMe
                  ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-200'
                  : p.isBot
                  ? 'bg-slate-50 border-slate-300'
                  : 'bg-white border-amber-300'
              }`}
            >
              {/* Bong bóng biểu cảm bay lên trên bàn */}
              {emojiEvt && (
                <div
                  key={emojiEvt.id}
                  className="animate-float-bubble pointer-events-none absolute -top-2 left-1/2 z-20 px-2 py-0.5 rounded-full bg-white border border-slate-200 shadow-md text-xl"
                >
                  {emojiEvt.emoji}
                </div>
              )}

              {/* Nút xóa bot nhanh cho Host */}
              {isHost && p.isBot && onRemoveBot && (
                <button
                  type="button"
                  onClick={() => onRemoveBot(p.id)}
                  title="Cho Bot rời bàn"
                  className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-slate-200 hover:bg-rose-500 text-slate-500 hover:text-white flex items-center justify-center transition cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}

              {/* Phần ghế + Nhân vật */}
              <div className="flex items-center gap-2 min-w-0 pr-4">
                <div className="relative shrink-0">
                  <AvatarBadge username={p.username} avatarUrl={p.avatar_url} size="md" />
                  {isRoomHost && (
                    <span
                      title="Chủ phòng"
                      className="absolute -top-2 -left-1 w-5 h-5 rounded-full bg-amber-400 text-white flex items-center justify-center shadow"
                    >
                      <Crown className="w-3 h-3 fill-white" />
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="font-extrabold text-xs sm:text-sm text-slate-800 truncate">
                    {p.username}
                  </p>
                  <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                    {p.isBot && (
                      <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[9px] font-black tracking-wide leading-none">
                        BOT
                      </span>
                    )}
                    {isMe && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-white text-[9px] font-black leading-none">
                        BẠN
                      </span>
                    )}
                    {isRoomHost && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-extrabold leading-none">
                        Chủ lớp
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Mặt bàn gỗ phía dưới */}
              <div className="w-full h-5 rounded-lg bg-gradient-to-r from-amber-700 via-amber-600 to-amber-700 border-b-2 border-amber-900 flex items-center justify-between px-2 text-[10px] font-extrabold text-amber-100">
                <span>Bàn {seatIdx + 1}</span>
                <span className="text-emerald-200">● Sẵn sàng</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}