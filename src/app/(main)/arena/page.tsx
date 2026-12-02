'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Swords, Zap, Users, KeyRound, PlusCircle, Bot, Trophy } from 'lucide-react';
import Navbar from '@/components/shared/Navbar';
import { createClient } from '@/lib/supabase/client';
import { getOrCreateGuestIdentity } from '@/lib/utils/arenaBots';
import { ArenaRoom } from '@/types/arena';

export default function ArenaLobbyEntryPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const pathname = usePathname();

  const [roomCode, setRoomCode] = useState('');
  const [busyAction, setBusyAction] = useState<'quick' | 'create' | 'join' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Luôn nhả khóa nút khi quay lại trang /arena (xử lý Next.js Router Cache & bfcache)
  useEffect(() => {
    if (pathname === '/arena') {
      setBusyAction(null);
      setErrorMsg(null);
    }
  }, [pathname]);

  useEffect(() => {
    const resetBusy = () => setBusyAction(null);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setBusyAction(null);
      }
    };

    window.addEventListener('pageshow', resetBusy);
    window.addEventListener('focus', resetBusy);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      setBusyAction(null);
      window.removeEventListener('pageshow', resetBusy);
      window.removeEventListener('focus', resetBusy);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const resolveActorId = async (): Promise<string> => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) return user.id;
    return getOrCreateGuestIdentity().id;
  };

  const handleQuickMatch = async () => {
    setBusyAction('quick');
    setErrorMsg(null);
    try {
      const actorId = await resolveActorId();
      const { data, error } = await supabase.rpc('quick_match_arena', {
        p_player_id: actorId,
      });

      if (error || !data) {
        setErrorMsg(error?.message || 'Không thể ghép phòng lúc này. Hãy thử lại.');
        setBusyAction(null);
        return;
      }

      const room = data as ArenaRoom;
      router.push(`/arena/${room.id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi kết nối khi tìm phòng.');
      setBusyAction(null);
    }
  };

  const handleCreatePrivateRoom = async () => {
    setBusyAction('create');
    setErrorMsg(null);
    try {
      const actorId = await resolveActorId();
      const { data, error } = await supabase.rpc('create_arena_room', {
        p_host_id: actorId,
        p_is_public: false,
        p_question_count: 12,
      });

      if (error || !data) {
        setErrorMsg(error?.message || 'Không thể tạo phòng mới.');
        setBusyAction(null);
        return;
      }

      const room = data as ArenaRoom;
      router.push(`/arena/${room.id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi kết nối khi tạo phòng.');
      setBusyAction(null);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomCode.trim().toUpperCase();
    if (cleaned.length < 4) {
      setErrorMsg('Vui lòng nhập mã phòng 6 ký tự hợp lệ.');
      return;
    }

    setBusyAction('join');
    setErrorMsg(null);
    try {
      const { data, error } = await supabase.rpc('join_arena_by_code', {
        p_room_code: cleaned,
      });

      if (error) {
        setErrorMsg(error.message);
        setBusyAction(null);
        return;
      }

      const room = data as ArenaRoom | null;
      if (!room || !room.id) {
        setErrorMsg(`Không tìm thấy phòng với mã "${cleaned}".`);
        setBusyAction(null);
        return;
      }

      router.push(`/arena/${room.id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi kết nối khi vào phòng.');
      setBusyAction(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-24 md:pb-16">
      <Navbar />

      <main className="max-w-xl mx-auto px-3 sm:px-4 pt-5 sm:pt-8 flex flex-col gap-5">
        {/* Banner Lớp Học Đấu Trường */}
        <div className="bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-600 rounded-3xl p-5 sm:p-6 text-white border-b-4 border-indigo-800 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Swords className="w-8 h-8 text-white" />
            </div>
            <div>
              <span className="inline-block px-2 py-0.5 rounded-lg bg-white/20 text-[11px] font-extrabold uppercase tracking-wide mb-1">
                Lớp học 10 bàn • 90 giây
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold leading-tight">
                Đấu Trường Online 10 Người
              </h1>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-white/90 font-medium mt-3 leading-relaxed">
            Vào lớp chọn chỗ ngồi, thi giải ô chữ tốc độ trực tiếp cùng bạn bè hoặc gọi thêm Bot lấp đầy 10 bàn để luyện tập ngay lập tức.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border-2 border-rose-200 text-rose-700 text-sm font-bold text-center">
            {errorMsg}
          </div>
        )}

        {/* Hai nút chính */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleQuickMatch}
            className="p-5 rounded-3xl bg-emerald-500 hover:bg-emerald-600 disabled:bg-slate-300 text-white border-b-4 border-emerald-700 shadow-sm flex flex-col items-start gap-2 text-left transition active:translate-y-0.5 cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
              <Zap className="w-6 h-6 fill-white" />
            </div>
            <div>
              <p className="text-lg font-extrabold">
                {busyAction === 'quick' ? 'Đang tìm lớp...' : 'Tìm trận nhanh'}
              </p>
              <p className="text-xs text-white/90 font-medium mt-0.5">
                Tự ghép vào phòng công khai đang chờ
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleCreatePrivateRoom}
            className="p-5 rounded-3xl bg-white hover:bg-sky-50 disabled:opacity-50 text-slate-800 border-2 border-b-4 border-sky-300 shadow-sm flex flex-col items-start gap-2 text-left transition active:translate-y-0.5 cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center">
              <PlusCircle className="w-6 h-6" />
            </div>
            <div>
              <p className="text-lg font-extrabold text-sky-900">
                {busyAction === 'create' ? 'Đang mở lớp...' : 'Tạo phòng riêng'}
              </p>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Lấy mã 6 ký tự mời bạn bè &amp; gọi Bot
              </p>
            </div>
          </button>
        </div>

        {/* Nhập mã phòng 6 ký tự */}
        <form
          onSubmit={handleJoinByCode}
          className="bg-white rounded-3xl border-2 border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col gap-3"
        >
          <div className="flex items-center gap-2 text-slate-700 font-extrabold text-sm">
            <KeyRound className="w-4 h-4 text-amber-500" />
            <span>Vào lớp bằng mã phòng</span>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              maxLength={6}
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              placeholder="VD: A7K9P2"
              className="flex-1 px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-sky-500 outline-none font-mono font-extrabold text-base tracking-widest uppercase text-slate-800"
            />
            <button
              type="submit"
              disabled={busyAction !== null || roomCode.trim().length < 4}
              className="px-5 py-3 rounded-2xl bg-sky-500 hover:bg-sky-600 disabled:bg-slate-300 text-white font-extrabold text-sm border-b-4 border-sky-700 transition cursor-pointer shrink-0"
            >
              {busyAction === 'join' ? 'Đang vào...' : 'VÀO LỚP'}
            </button>
          </div>
        </form>

        {/* Thẻ Luật chơi & Thưởng XP */}
        <div className="bg-white rounded-3xl border-2 border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col gap-3 text-xs sm:text-sm text-slate-600">
          <p className="font-extrabold text-slate-800 text-sm">Thể lệ lớp học:</p>
          <div className="flex items-start gap-2.5">
            <Users className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
            <span>Tối đa 10 bàn học. Bạn có thể chạm vào bất kỳ bàn trống nào để đổi chỗ ngồi trước giờ đấu.</span>
          </div>
          <div className="flex items-start gap-2.5">
            <Bot className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
            <span>Chủ phòng có thể thêm Bot (gắn nhãn <strong>BOT</strong>) lấp đầy lớp. Bot tự động nhường bàn khi có người thật vào.</span>
          </div>
          <div className="flex items-start gap-2.5">
            <Trophy className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <span>
              Thưởng XP sau 90 giây: <strong>Top 1 (+50 XP)</strong>, <strong>Top 2 (+35 XP)</strong>, <strong>Top 3 (+25 XP)</strong>, hoàn thành (+15 XP).
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}