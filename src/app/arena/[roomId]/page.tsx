'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Copy,
  Check,
  Play,
  Bot,
  Trash2,
  Clock,
  SkipForward,
  Trophy,
  RotateCcw,
  Sparkles,
  Zap,
  Crown,
} from 'lucide-react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { SafeQuestion, VerifyAnswerResponse } from '@/types/database';
import {
  ArenaParticipant,
  ArenaRoom,
  DeskFeedbackEvent,
  FloatingEmojiEvent,
} from '@/types/arena';
import {
  ARENA_EMOJIS,
  BOT_TIER_CONFIG,
  createArenaBot,
  getNextBotDelayMs,
  getOrCreateGuestIdentity,
  LocalPlayerIdentity,
} from '@/lib/utils/arenaBots';
import ClassroomGrid from '@/components/arena/ClassroomGrid';
import AvatarBadge from '@/components/shared/AvatarBadge';
import LetterBoxPuzzle from '@/components/game/LetterBoxPuzzle';
import FillBlankPuzzle from '@/components/game/FillBlankPuzzle';

interface PresencePayload {
  id: string;
  username: string;
  avatar_url: string | null;
  seat: number;
  score: number;
  correctCount: number;
  streak: number;
  joinedAt: number;
  finishedAll: boolean;
}

interface ClaimSeatResponse {
  seat: number;
  seats: Record<string, string>;
}

function findSeatForPlayer(seatsObj: Record<string, string>, playerId: string): number | null {
  for (const [seatKey, pid] of Object.entries(seatsObj)) {
    if (pid === playerId) return Number(seatKey);
  }
  return null;
}

function ArenaRoomContent() {
  const params = useParams();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const roomId = String(params.roomId || '');

  const [identity, setIdentity] = useState<LocalPlayerIdentity | null>(null);
  const [room, setRoom] = useState<ArenaRoom | null>(null);
  const [phase, setPhase] = useState<'waiting' | 'playing' | 'finished'>('waiting');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sơ đồ ghế tập trung từ PostgreSQL (Single Source of Truth)
  const [seats, setSeats] = useState<Record<string, string>>({});

  // Người chơi thật (Presence) & Bot (Host quản lý + Broadcast)
  const [humans, setHumans] = useState<ArenaParticipant[]>([]);
  const [bots, setBots] = useState<ArenaParticipant[]>([]);
  const [mySeat, setMySeat] = useState<number>(0);
  const [myScore, setMyScore] = useState<number>(0);
  const [myCorrect, setMyCorrect] = useState<number>(0);
  const [myStreak, setMyStreak] = useState<number>(0);
  const [myFinishedAll, setMyFinishedAll] = useState<boolean>(false);

  // Trạng thái ván đấu
  const [questions, setQuestions] = useState<SafeQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [puzzleStatus, setPuzzleStatus] = useState<'idle' | 'checking' | 'correct' | 'wrong'>('idle');
  const [revealedAnswer, setRevealedAnswer] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState<number>(90);

  // Hiệu ứng & UI
  const [copiedCode, setCopiedCode] = useState(false);
  const [fillingBots, setFillingBots] = useState(false);
  const [startingMatch, setStartingMatch] = useState(false);
  const [leavingRoom, setLeavingRoom] = useState(false);
  const [claimedXp, setClaimedXp] = useState<number | null>(null);
  const [deskFeedbackMap, setDeskFeedbackMap] = useState<Record<string, DeskFeedbackEvent>>({});
  const [emojiMap, setEmojiMap] = useState<Record<string, FloatingEmojiEvent>>({});

  // Refs tránh stale closure trong Realtime & Timer
  const channelRef = useRef<RealtimeChannel | null>(null);
  const joinedAtRef = useRef<number>(Date.now());
  const seatsRef = useRef<Record<string, string>>({});
  const botsRef = useRef<ArenaParticipant[]>([]);
  const humansRef = useRef<ArenaParticipant[]>([]);
  const phaseRef = useRef<'waiting' | 'playing' | 'finished'>('waiting');
  const isHostRef = useRef<boolean>(false);
  const releasedExplicitlyRef = useRef<boolean>(false);
  const botNextActionRef = useRef<Record<string, number>>({});
  const myStateRef = useRef({
    seat: 0,
    score: 0,
    correctCount: 0,
    streak: 0,
    finishedAll: false,
  });

  useEffect(() => {
    seatsRef.current = seats;
  }, [seats]);
  useEffect(() => {
    botsRef.current = bots;
  }, [bots]);
  useEffect(() => {
    humansRef.current = humans;
  }, [humans]);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // Xác định Chủ phòng hiện tại (tự chuyển nếu Host cũ thoát)
  const effectiveHostId = useMemo(() => {
    if (humans.length === 0) return room?.host_id || '';
    if (room?.host_id && humans.some((h) => h.id === room.host_id)) {
      return room.host_id;
    }
    const sorted = [...humans].sort(
      (a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id)
    );
    return sorted[0]?.id || '';
  }, [humans, room?.host_id]);

  const isHost = Boolean(identity && effectiveHostId === identity.id);

  useEffect(() => {
    isHostRef.current = isHost;
  }, [isHost]);

  // Đồng bộ chuyển host về DB nếu Host cũ đã rời đi
  useEffect(() => {
    if (isHost && room && identity && room.host_id !== identity.id) {
      supabase.rpc('transfer_arena_host', {
        p_room_id: room.id,
        p_new_host_id: identity.id,
      });
      setRoom((prev) => (prev ? { ...prev, host_id: identity.id } : prev));
    }
  }, [isHost, room, identity, supabase]);

  // Gộp danh sách người thật (lấy đúng vị trí bàn từ `seats` DB) + Bot
  const allParticipants = useMemo(() => {
    const resolvedHumans = humans.map((h) => {
      const dbSeat = findSeatForPlayer(seats, h.id);
      return dbSeat !== null ? { ...h, seat: dbSeat } : h;
    });

    const occupiedByHumans = new Set<number>([
      ...resolvedHumans.map((h) => h.seat),
      ...Object.keys(seats).map(Number),
    ]);

    const safeBots = bots.filter((b) => !occupiedByHumans.has(b.seat));
    return [...resolvedHumans, ...safeBots];
  }, [humans, bots, seats]);

  const triggerDeskFeedback = useCallback(
    (participantId: string, kind: 'correct' | 'wrong', points?: number) => {
      const evtId = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setDeskFeedbackMap((prev) => ({
        ...prev,
        [participantId]: { id: evtId, participantId, kind, points },
      }));
      setTimeout(() => {
        setDeskFeedbackMap((prev) => {
          if (prev[participantId]?.id !== evtId) return prev;
          const next = { ...prev };
          delete next[participantId];
          return next;
        });
      }, 1500);
    },
    []
  );

  const triggerFloatingEmoji = useCallback((participantId: string, emoji: string) => {
    const evtId = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setEmojiMap((prev) => ({
      ...prev,
      [participantId]: { id: evtId, participantId, emoji },
    }));
    setTimeout(() => {
      setEmojiMap((prev) => {
        if (prev[participantId]?.id !== evtId) return prev;
        const next = { ...prev };
        delete next[participantId];
        return next;
      });
    }, 1950);
  }, []);

  const broadcastBots = useCallback((nextBots: ArenaParticipant[]) => {
    botsRef.current = nextBots;
    setBots(nextBots);
    channelRef.current?.send({
      type: 'broadcast',
      event: 'bots_sync',
      payload: { bots: nextBots },
    });
  }, []);

  const applySyncedSeats = useCallback(
    (latestSeats: Record<string, string>, currentUserId?: string) => {
      seatsRef.current = latestSeats;
      setSeats(latestSeats);

      if (currentUserId) {
        const assigned = findSeatForPlayer(latestSeats, currentUserId);
        if (assigned !== null) {
          myStateRef.current.seat = assigned;
          setMySeat(assigned);
        }
      }

      // Nếu là Host: cho Bot rời bàn ngay nếu ghế đó vừa được người thật nhận trong DB
      if (isHostRef.current && botsRef.current.length > 0) {
        const dbSeatNums = new Set(Object.keys(latestSeats).map(Number));
        const humanCount = Math.max(humansRef.current.length, dbSeatNums.size);
        let cleaned = botsRef.current.filter((b) => !dbSeatNums.has(b.seat));
        const maxBotsAllowed = Math.max(0, 10 - humanCount);
        if (cleaned.length > maxBotsAllowed) {
          cleaned = cleaned.slice(0, maxBotsAllowed);
        }
        if (cleaned.length !== botsRef.current.length) {
          broadcastBots(cleaned);
        }
      }
    },
    [broadcastBots]
  );

  const broadcastSeats = useCallback(
    (latestSeats: Record<string, string>, currentUserId?: string) => {
      applySyncedSeats(latestSeats, currentUserId);
      channelRef.current?.send({
        type: 'broadcast',
        event: 'seats_sync',
        payload: { seats: latestSeats },
      });
    },
    [applySyncedSeats]
  );

  const trackPresence = useCallback(
    async (
      idObj: LocalPlayerIdentity,
      overrides?: Partial<typeof myStateRef.current>
    ) => {
      const merged = { ...myStateRef.current, ...overrides };
      myStateRef.current = merged;

      const payload: PresencePayload = {
        id: idObj.id,
        username: idObj.username,
        avatar_url: idObj.avatar_url,
        seat: merged.seat,
        score: merged.score,
        correctCount: merged.correctCount,
        streak: merged.streak,
        joinedAt: joinedAtRef.current,
        finishedAll: merged.finishedAll,
      };

      await channelRef.current?.track(payload);
    },
    []
  );

  // 1. Tải thông tin người chơi + phòng đấu + CHỐT GHẾ NGUYÊN TỬ TRÊN DATABASE
  useEffect(() => {
    let active = true;
    const init = async () => {
      const [
        {
          data: { user },
        },
        { data: roomData, error: roomErr },
      ] = await Promise.all([
        supabase.auth.getUser(),
        supabase.from('rooms').select('*').eq('id', roomId).maybeSingle(),
      ]);

      if (!active) return;

      if (roomErr || !roomData) {
        setErrorMsg('Phòng đấu không tồn tại hoặc đã bị đóng.');
        setLoading(false);
        return;
      }

      let idObj: LocalPlayerIdentity;
      if (user) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('username, avatar_url')
          .eq('id', user.id)
          .maybeSingle();

        idObj = {
          id: user.id,
          username: prof?.username || user.email?.split('@')[0] || 'Người chơi',
          avatar_url: prof?.avatar_url || 'preset:owl',
          isGuest: false,
        };
      } else {
        idObj = getOrCreateGuestIdentity();
      }

      const loadedRoom = roomData as ArenaRoom;

      // Gọi RPC khóa hàng trên PostgreSQL để nhận đúng 1 bàn duy nhất (không bao giờ trùng)
      const { data: seatRes, error: seatErr } = await supabase.rpc('claim_arena_seat', {
        p_room_id: loadedRoom.id,
        p_player_id: idObj.id,
        p_preferred_seat: null,
      });

      if (!active) return;

      if (seatErr || !seatRes) {
        setErrorMsg(seatErr?.message || 'Không thể xếp chỗ ngồi trong phòng.');
        setLoading(false);
        return;
      }

      const claimed = seatRes as ClaimSeatResponse;
      if (claimed.seat < 0) {
        setErrorMsg('Phòng học này đã đủ 10 người chơi thật. Hãy tìm phòng khác nhé!');
        setLoading(false);
        return;
      }

      myStateRef.current.seat = claimed.seat;
      seatsRef.current = claimed.seats || {};
      setMySeat(claimed.seat);
      setSeats(claimed.seats || {});
      setIdentity(idObj);
      setRoom(loadedRoom);

      if (loadedRoom.status === 'playing' && loadedRoom.started_at) {
        const elapsed = Math.floor(
          (Date.now() - new Date(loadedRoom.started_at).getTime()) / 1000
        );
        const remain = Math.max(0, loadedRoom.duration_seconds - elapsed);
        setTimeLeft(remain);
        setPhase(remain > 0 ? 'playing' : 'finished');

        const { data: qs } = await supabase.rpc('get_arena_questions', {
          p_room_id: loadedRoom.id,
        });
        if (active && qs) setQuestions(qs as SafeQuestion[]);
      } else {
        setPhase(loadedRoom.status);
        setTimeLeft(loadedRoom.duration_seconds);
      }

      setLoading(false);
    };

    if (roomId) init();
    return () => {
      active = false;
    };
  }, [roomId, supabase]);

  const loadedRoomId = room?.id ?? null;

  // 2. Kết nối Supabase Realtime (Presence báo online/điểm số + Broadcast đồng bộ sơ đồ ghế)
  useEffect(() => {
    if (!identity || !loadedRoomId) return;

    releasedExplicitlyRef.current = false;

    const channel = supabase.channel(`arena_classroom_${loadedRoomId}`, {
      config: {
        presence: { key: identity.id },
        broadcast: { self: false },
      },
    });

    channelRef.current = channel;

    const syncPresenceList = () => {
      const state = channel.presenceState<PresencePayload>();
      const list: ArenaParticipant[] = [];
      Object.values(state).forEach((entries) => {
        const latest = entries[entries.length - 1];
        if (latest) {
          const dbSeat = findSeatForPlayer(seatsRef.current, latest.id);
          list.push({
            id: latest.id,
            username: latest.username,
            avatar_url: latest.avatar_url,
            seat: dbSeat !== null ? dbSeat : latest.seat,
            isBot: false,
            score: latest.score ?? 0,
            correctCount: latest.correctCount ?? 0,
            streak: latest.streak ?? 0,
            joinedAt: latest.joinedAt ?? Date.now(),
            finishedAll: latest.finishedAll ?? false,
          });
        }
      });

      list.sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));
      humansRef.current = list;
      setHumans(list);

      // Nếu đang là Host: Bot tự động đứng dậy nhường chỗ khi có người thật chiếm ghế
      if (isHostRef.current && botsRef.current.length > 0) {
        const occupied = new Set<number>([
          ...list.map((h) => h.seat),
          ...Object.keys(seatsRef.current).map(Number),
        ]);
        let cleaned = botsRef.current.filter((b) => !occupied.has(b.seat));
        const maxBotsAllowed = Math.max(0, 10 - list.length);
        if (cleaned.length > maxBotsAllowed) {
          cleaned = cleaned.slice(0, maxBotsAllowed);
        }
        if (cleaned.length !== botsRef.current.length) {
          broadcastBots(cleaned);
        }
      }
    };

    channel
      .on('presence', { event: 'sync' }, syncPresenceList)
      .on('presence', { event: 'join' }, async () => {
        // Đọc lại sơ đồ seats mới nhất từ DB để đồng bộ chắc chắn cho mọi máy
        const { data: latestRoom } = await supabase
          .from('rooms')
          .select('seats')
          .eq('id', loadedRoomId)
          .maybeSingle();

        if (latestRoom?.seats) {
          applySyncedSeats(latestRoom.seats as Record<string, string>, identity.id);
        }

        // Host gửi lại đội hình Bot cho người mới vào thấy ngay
        if (isHostRef.current && botsRef.current.length > 0) {
          setTimeout(() => {
            channel.send({
              type: 'broadcast',
              event: 'bots_sync',
              payload: { bots: botsRef.current },
            });
          }, 300);
        }
      })
      .on('presence', { event: 'leave' }, async ({ key, leftPresences }) => {
        // Khi có người tắt tab hoặc rớt mạng: Host tự giải phóng ghế của người đó trong DB
        const firstLeftId = leftPresences?.[0]?.id;
        const departedId =
          key || (typeof firstLeftId === 'string' ? firstLeftId : undefined);
        if (!departedId || !isHostRef.current) return;

        // Đợi ngắn 350ms kiểm tra chắc chắn họ không phải đang reconnect lại ngay
        setTimeout(async () => {
          const currentPresence = channel.presenceState<PresencePayload>();
          if (currentPresence[departedId]?.length) return;

          const { data: updatedSeats } = await supabase.rpc('release_arena_seat', {
            p_room_id: loadedRoomId,
            p_player_id: departedId,
          });
          if (updatedSeats) {
            broadcastSeats(updatedSeats as Record<string, string>, identity.id);
          }
        }, 350);
      })
      .on('broadcast', { event: 'seats_sync' }, ({ payload }) => {
        if (payload?.seats && typeof payload.seats === 'object') {
          applySyncedSeats(payload.seats as Record<string, string>, identity.id);
        }
      })
      .on('broadcast', { event: 'bots_sync' }, ({ payload }) => {
        if (Array.isArray(payload?.bots)) {
          setBots(payload.bots as ArenaParticipant[]);
        }
      })
      .on('broadcast', { event: 'emoji' }, ({ payload }) => {
        if (payload?.participantId && payload?.emoji) {
          triggerFloatingEmoji(payload.participantId, payload.emoji);
        }
      })
      .on('broadcast', { event: 'desk_event' }, ({ payload }) => {
        if (payload?.participantId && payload?.kind) {
          triggerDeskFeedback(payload.participantId, payload.kind, payload.points);
        }
      })
      .on('broadcast', { event: 'match_start' }, async ({ payload }) => {
        const startedAt = payload?.startedAt as string | undefined;
        const duration = Number(payload?.duration ?? 90);
        setRoom((prev) =>
          prev
            ? {
                ...prev,
                status: 'playing',
                started_at: startedAt ?? new Date().toISOString(),
              }
            : prev
        );
        setQuestions([]);
        setCurrentIndex(0);
        setPuzzleStatus('idle');
        setRevealedAnswer(null);
        setMyScore(0);
        setMyCorrect(0);
        setMyStreak(0);
        setMyFinishedAll(false);
        setClaimedXp(null);
        setTimeLeft(duration);
        setPhase('playing');

        await trackPresence(identity, {
          score: 0,
          correctCount: 0,
          streak: 0,
          finishedAll: false,
        });

        const { data: qs } = await supabase.rpc('get_arena_questions', {
          p_room_id: loadedRoomId,
        });
        if (qs) setQuestions(qs as SafeQuestion[]);
      })
      .on('broadcast', { event: 'match_reset' }, async ({ payload }) => {
        const updatedRoom = payload?.room as ArenaRoom | undefined;
        if (updatedRoom) setRoom(updatedRoom);
        setPhase('waiting');
        setQuestions([]);
        setCurrentIndex(0);
        setPuzzleStatus('idle');
        setRevealedAnswer(null);
        setMyScore(0);
        setMyCorrect(0);
        setMyStreak(0);
        setMyFinishedAll(false);
        setClaimedXp(null);
        setTimeLeft(updatedRoom?.duration_seconds ?? 90);

        await trackPresence(identity, {
          score: 0,
          correctCount: 0,
          streak: 0,
          finishedAll: false,
        });
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          // Đã có sẵn ghế chuẩn từ DB -> track Presence ngay và phát sơ đồ ghế cho cả lớp
          await trackPresence(identity, { seat: myStateRef.current.seat });
          channel.send({
            type: 'broadcast',
            event: 'seats_sync',
            payload: { seats: seatsRef.current },
          });
        }
      });

    return () => {
      // Nếu người chơi rời trang bằng nút Back trình duyệt -> nhả ghế trong DB
      if (!releasedExplicitlyRef.current) {
        supabase.rpc('release_arena_seat', {
          p_room_id: loadedRoomId,
          p_player_id: identity.id,
        });
      }
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [
    identity,
    loadedRoomId,
    supabase,
    applySyncedSeats,
    broadcastBots,
    broadcastSeats,
    trackPresence,
    triggerDeskFeedback,
    triggerFloatingEmoji,
  ]);

  // 3. Đồng hồ đếm ngược 90 giây khi đang thi đấu
  useEffect(() => {
    if (phase !== 'playing') return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setPhase('finished');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [phase]);

  // 4. Bot thả biểu cảm ngẫu nhiên trong sảnh chờ (chỉ chạy trên máy Host)
  useEffect(() => {
    if (phase !== 'waiting' || !isHost) return;

    const timer = setInterval(() => {
      const currentBots = botsRef.current;
      if (currentBots.length === 0) return;
      if (Math.random() > 0.65) return;

      const randomBot = currentBots[Math.floor(Math.random() * currentBots.length)];
      const emoji = ARENA_EMOJIS[Math.floor(Math.random() * ARENA_EMOJIS.length)];
      triggerFloatingEmoji(randomBot.id, emoji);
      channelRef.current?.send({
        type: 'broadcast',
        event: 'emoji',
        payload: { participantId: randomBot.id, emoji },
      });
    }, 3200);

    return () => clearInterval(timer);
  }, [phase, isHost, triggerFloatingEmoji]);

  // 5. Bot AI tự giải đề trong 90 giây (chỉ chạy trên máy Host)
  useEffect(() => {
    if (phase !== 'playing' || !isHost) return;

    const now = Date.now();
    const schedule: Record<string, number> = {};
    botsRef.current.forEach((b) => {
      schedule[b.id] = now + Math.floor(2500 + Math.random() * 4500);
    });
    botNextActionRef.current = schedule;

    const loop = setInterval(() => {
      if (phaseRef.current !== 'playing') return;
      const currentNow = Date.now();
      const maxQuestions = Math.max(questions.length, 10);
      let changed = false;

      const updatedBots = botsRef.current.map((bot) => {
        if (bot.finishedAll) return bot;
        const dueAt = botNextActionRef.current[bot.id] ?? currentNow + 5000;
        if (currentNow < dueAt) return bot;

        const tier = bot.botTier || 'medium';
        const cfg = BOT_TIER_CONFIG[tier];
        const isCorrect = Math.random() < cfg.accuracy;
        botNextActionRef.current[bot.id] = currentNow + getNextBotDelayMs(tier);
        changed = true;

        if (isCorrect) {
          const nextStreak = bot.streak + 1;
          const gained = 10 + Math.min(6, (nextStreak - 1) * 2);
          const nextCorrect = bot.correctCount + 1;
          triggerDeskFeedback(bot.id, 'correct', gained);
          channelRef.current?.send({
            type: 'broadcast',
            event: 'desk_event',
            payload: { participantId: bot.id, kind: 'correct', points: gained },
          });

          return {
            ...bot,
            score: bot.score + gained,
            correctCount: nextCorrect,
            streak: nextStreak,
            finishedAll: nextCorrect >= maxQuestions,
          };
        } else {
          triggerDeskFeedback(bot.id, 'wrong');
          channelRef.current?.send({
            type: 'broadcast',
            event: 'desk_event',
            payload: { participantId: bot.id, kind: 'wrong' },
          });
          return { ...bot, streak: 0 };
        }
      });

      if (changed) {
        broadcastBots(updatedBots);
      }
    }, 800);

    return () => clearInterval(loop);
  }, [phase, isHost, questions.length, broadcastBots, triggerDeskFeedback]);

  // 6. Tính thứ hạng & nhận thưởng XP khi kết thúc
  const rankedParticipants = useMemo(() => {
    return [...allParticipants].sort(
      (a, b) => b.score - a.score || b.correctCount - a.correctCount
    );
  }, [allParticipants]);

  const myFinalRank = useMemo(() => {
    if (!identity) return null;
    const idx = rankedParticipants.findIndex((p) => p.id === identity.id);
    return idx >= 0 ? idx + 1 : null;
  }, [rankedParticipants, identity]);

  useEffect(() => {
    if (phase !== 'finished' || !room || !identity || identity.isGuest || myFinalRank === null) {
      return;
    }
    if (claimedXp !== null) return;

    const claim = async () => {
      const { data } = await supabase.rpc('claim_arena_xp', {
        p_room_id: room.id,
        p_rank: myFinalRank,
      });
      setClaimedXp(typeof data === 'number' ? data : 0);
    };
    claim();
  }, [phase, room, identity, myFinalRank, claimedXp, supabase]);

  // --- CÁC HÀNH ĐỘNG TRONG SẢNH CHỜ ---
  const handleLeaveRoom = async () => {
    if (leavingRoom) return;
    setLeavingRoom(true);
    releasedExplicitlyRef.current = true;

    try {
      if (room && identity) {
        const { data: updatedSeats } = await supabase.rpc('release_arena_seat', {
          p_room_id: room.id,
          p_player_id: identity.id,
        });
        if (updatedSeats) {
          channelRef.current?.send({
            type: 'broadcast',
            event: 'seats_sync',
            payload: { seats: updatedSeats },
          });
        }
      }
    } finally {
      router.push('/arena');
    }
  };

  const handleSelectEmptySeat = async (seatIdx: number) => {
    if (!identity || !room || phase !== 'waiting') return;
    if (allParticipants.some((p) => p.seat === seatIdx)) return;

    const { data, error } = await supabase.rpc('claim_arena_seat', {
      p_room_id: room.id,
      p_player_id: identity.id,
      p_preferred_seat: seatIdx,
    });

    if (error || !data) return;

    const res = data as ClaimSeatResponse;
    if (res.seat >= 0) {
      broadcastSeats(res.seats, identity.id);
      await trackPresence(identity, { seat: res.seat });
    }
  };

  const handleSendEmoji = (emoji: string) => {
    if (!identity) return;
    triggerFloatingEmoji(identity.id, emoji);
    channelRef.current?.send({
      type: 'broadcast',
      event: 'emoji',
      payload: { participantId: identity.id, emoji },
    });
  };

  const handleAddOneBot = () => {
    if (!isHost || phase !== 'waiting') return;
    const occupied = new Set<number>([
      ...Object.keys(seatsRef.current).map(Number),
      ...humansRef.current.map((h) => h.seat),
      ...botsRef.current.map((b) => b.seat),
    ]);
    const freeSeat = Array.from({ length: 10 }, (_, i) => i).find((s) => !occupied.has(s));
    if (freeSeat === undefined) return;

    const usedNames = new Set([
      ...humansRef.current.map((h) => h.username),
      ...botsRef.current.map((b) => b.username),
    ]);
    const newBot = createArenaBot(freeSeat, usedNames);
    broadcastBots([...botsRef.current, newBot]);
  };

  const handleFillRoomWithBots = async () => {
    if (!isHost || phase !== 'waiting' || fillingBots) return;
    setFillingBots(true);

    const occupied = new Set<number>([
      ...Object.keys(seatsRef.current).map(Number),
      ...humansRef.current.map((h) => h.seat),
      ...botsRef.current.map((b) => b.seat),
    ]);
    const freeSeats = Array.from({ length: 10 }, (_, i) => i).filter((s) => !occupied.has(s));

    for (const seatIdx of freeSeats) {
      if (phaseRef.current !== 'waiting') break;
      const stillOccupied =
        String(seatIdx) in seatsRef.current ||
        humansRef.current.some((h) => h.seat === seatIdx) ||
        botsRef.current.some((b) => b.seat === seatIdx);
      if (stillOccupied) continue;

      const usedNames = new Set([
        ...humansRef.current.map((h) => h.username),
        ...botsRef.current.map((b) => b.username),
      ]);
      const newBot = createArenaBot(seatIdx, usedNames);
      broadcastBots([...botsRef.current, newBot]);

      await new Promise((res) => setTimeout(res, 280));
    }

    setFillingBots(false);
  };

  const handleRemoveBot = (botId: string) => {
    if (!isHost || phase !== 'waiting') return;
    broadcastBots(botsRef.current.filter((b) => b.id !== botId));
  };

  const handleClearAllBots = () => {
    if (!isHost || phase !== 'waiting') return;
    broadcastBots([]);
  };

  const handleCopyCode = async () => {
    if (!room) return;
    await navigator.clipboard.writeText(room.room_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleStartMatch = async () => {
    if (!isHost || !room || !identity || startingMatch) return;
    setStartingMatch(true);

    const { data, error } = await supabase.rpc('start_arena_room', {
      p_room_id: room.id,
    });

    if (error || !data) {
      setErrorMsg(error?.message || 'Không thể bắt đầu trận đấu.');
      setStartingMatch(false);
      return;
    }

    const startedRoom = data as ArenaRoom;
    setRoom(startedRoom);

    const resetBots = botsRef.current.map((b) => ({
      ...b,
      score: 0,
      correctCount: 0,
      streak: 0,
      finishedAll: false,
    }));
    broadcastBots(resetBots);

    setCurrentIndex(0);
    setPuzzleStatus('idle');
    setRevealedAnswer(null);
    setMyScore(0);
    setMyCorrect(0);
    setMyStreak(0);
    setMyFinishedAll(false);
    setClaimedXp(null);
    setTimeLeft(startedRoom.duration_seconds);
    setPhase('playing');

    await trackPresence(identity, {
      score: 0,
      correctCount: 0,
      streak: 0,
      finishedAll: false,
    });

    channelRef.current?.send({
      type: 'broadcast',
      event: 'match_start',
      payload: {
        startedAt: startedRoom.started_at,
        duration: startedRoom.duration_seconds,
      },
    });

    const { data: qs } = await supabase.rpc('get_arena_questions', {
      p_room_id: startedRoom.id,
    });
    if (qs) setQuestions(qs as SafeQuestion[]);
    setStartingMatch(false);
  };

  const handlePlayAgain = async () => {
    if (!isHost || !room || !identity) return;
    const { data } = await supabase.rpc('reset_arena_room', {
      p_room_id: room.id,
    });
    const resetRoom = (data as ArenaRoom) || { ...room, status: 'waiting', started_at: null };
    setRoom(resetRoom);

    const resetBots = botsRef.current.map((b) => ({
      ...b,
      score: 0,
      correctCount: 0,
      streak: 0,
      finishedAll: false,
    }));
    broadcastBots(resetBots);

    setPhase('waiting');
    setQuestions([]);
    setCurrentIndex(0);
    setPuzzleStatus('idle');
    setRevealedAnswer(null);
    setMyScore(0);
    setMyCorrect(0);
    setMyStreak(0);
    setMyFinishedAll(false);
    setClaimedXp(null);
    setTimeLeft(resetRoom.duration_seconds);

    await trackPresence(identity, {
      score: 0,
      correctCount: 0,
      streak: 0,
      finishedAll: false,
    });

    channelRef.current?.send({
      type: 'broadcast',
      event: 'match_reset',
      payload: { room: resetRoom },
    });
  };

  // --- CHẤM ĐIỂM TRONG TRẬN ---
  const currentQuestion = questions[currentIndex];

  const advanceQuestion = useCallback(
    async (nextScore: number, nextCorrect: number, nextStreak: number) => {
      if (!identity) return;
      if (currentIndex + 1 < questions.length) {
        setCurrentIndex((prev) => prev + 1);
        setPuzzleStatus('idle');
        setRevealedAnswer(null);
      } else {
        setMyFinishedAll(true);
        await trackPresence(identity, {
          score: nextScore,
          correctCount: nextCorrect,
          streak: nextStreak,
          finishedAll: true,
        });
      }
    },
    [currentIndex, questions.length, identity, trackPresence]
  );

  const handleVerifyAnswer = async (userAnswer: string) => {
    if (!currentQuestion || !identity || phase !== 'playing') return;
    setPuzzleStatus('checking');

    const { data, error } = await supabase.rpc('verify_question_answer', {
      p_question_id: currentQuestion.id,
      p_user_answer: userAnswer,
    });

    if (error || !data) {
      setPuzzleStatus('idle');
      return;
    }

    const res = data as VerifyAnswerResponse;
    if (res.is_correct) {
      const nextStreak = myStreak + 1;
      const gained = 10 + Math.min(6, (nextStreak - 1) * 2);
      const nextScore = myScore + gained;
      const nextCorrect = myCorrect + 1;

      setMyStreak(nextStreak);
      setMyScore(nextScore);
      setMyCorrect(nextCorrect);
      setPuzzleStatus('correct');
      setRevealedAnswer(res.full_answer);

      triggerDeskFeedback(identity.id, 'correct', gained);
      channelRef.current?.send({
        type: 'broadcast',
        event: 'desk_event',
        payload: { participantId: identity.id, kind: 'correct', points: gained },
      });

      await trackPresence(identity, {
        score: nextScore,
        correctCount: nextCorrect,
        streak: nextStreak,
      });

      setTimeout(() => {
        if (phaseRef.current === 'playing') {
          advanceQuestion(nextScore, nextCorrect, nextStreak);
        }
      }, 650);
    } else {
      setMyStreak(0);
      setPuzzleStatus('wrong');

      triggerDeskFeedback(identity.id, 'wrong');
      channelRef.current?.send({
        type: 'broadcast',
        event: 'desk_event',
        payload: { participantId: identity.id, kind: 'wrong' },
      });

      await trackPresence(identity, { streak: 0 });

      setTimeout(() => {
        setPuzzleStatus((prev) => (prev === 'wrong' ? 'idle' : prev));
      }, 700);
    }
  };

  const handleSkipQuestion = async () => {
    if (!identity || phase !== 'playing') return;
    setMyStreak(0);
    await trackPresence(identity, { streak: 0 });
    await advanceQuestion(myScore, myCorrect, 0);
  };

  // --- RENDER ---
  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-slate-50 flex items-center justify-center font-extrabold text-slate-400">
        Đang bước vào lớp học...
      </div>
    );
  }

  if (errorMsg || !room || !identity) {
    return (
      <div className="min-h-[100dvh] bg-slate-50 flex flex-col items-center justify-center p-6 text-center gap-4">
        <p className="text-lg font-extrabold text-rose-600">
          {errorMsg || 'Không thể tải phòng đấu.'}
        </p>
        <button
          onClick={() => router.push('/arena')}
          className="px-6 py-3 rounded-2xl bg-sky-500 text-white font-extrabold border-b-4 border-sky-700 cursor-pointer"
        >
          Quay lại Sảnh Đấu
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-slate-50 flex flex-col">
      {/* ========================================================= */}
      {/* GIAI ĐOẠN 1: SẢNH CHỜ LỚP HỌC 10 BÀN                     */}
      {/* ========================================================= */}
      {phase === 'waiting' && (
        <div className="max-w-2xl w-full mx-auto px-3 sm:px-4 py-4 pb-8 flex flex-col gap-3.5">
          {/* Thanh bảng đen lớp học trên cùng */}
          <div className="bg-emerald-900 rounded-3xl border-4 border-amber-700 p-4 text-white shadow-md">
            <div className="flex items-center justify-between gap-2 mb-3">
              <button
                disabled={leavingRoom}
                onClick={handleLeaveRoom}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-50 text-xs font-bold transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{leavingRoom ? 'Đang rời...' : 'Rời lớp'}</span>
              </button>

              <span className="px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-xs font-extrabold">
                Sĩ số: {allParticipants.length} / 10 bàn
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-emerald-200 font-bold">
                  Mã lớp học
                </p>
                <p className="text-2xl sm:text-3xl font-mono font-black tracking-[0.2em] text-amber-300">
                  {room.room_code}
                </p>
              </div>

              <button
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-white text-emerald-900 hover:bg-amber-50 font-extrabold text-xs border-b-4 border-emerald-950/30 transition cursor-pointer"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>Đã copy!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copy mã</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Thanh điều khiển Bot cho Chủ phòng */}
          {isHost && (
            <div className="bg-white rounded-2xl border-2 border-slate-200 p-2.5 flex flex-wrap items-center justify-between gap-2 shadow-xs">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  disabled={allParticipants.length >= 10 || fillingBots}
                  onClick={handleAddOneBot}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 disabled:opacity-40 text-indigo-700 border border-indigo-200 text-xs font-extrabold transition cursor-pointer"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>+1 Bot</span>
                </button>

                <button
                  type="button"
                  disabled={allParticipants.length >= 10 || fillingBots}
                  onClick={handleFillRoomWithBots}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-extrabold transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{fillingBots ? 'Đang gọi Bot...' : 'Lấp đầy 10 bàn'}</span>
                </button>
              </div>

              {bots.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAllBots}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Xóa Bot ({bots.length})</span>
                </button>
              )}
            </div>
          )}

          {/* Sơ đồ Lớp học 10 bàn (2 cột x 5 hàng) */}
          <ClassroomGrid
            variant="lobby"
            participants={allParticipants}
            myId={identity.id}
            hostId={effectiveHostId}
            isHost={isHost}
            deskFeedbackMap={deskFeedbackMap}
            emojiMap={emojiMap}
            onSelectEmptySeat={handleSelectEmptySeat}
            onRemoveBot={handleRemoveBot}
          />

          {/* Thanh thả biểu cảm nhanh */}
          <div className="bg-white rounded-2xl border-2 border-slate-200 px-3 py-2 flex items-center justify-between gap-1">
            <span className="text-[11px] font-extrabold text-slate-400 uppercase hidden sm:inline">
              Biểu cảm:
            </span>
            <div className="flex items-center justify-around flex-1 gap-1">
              {ARENA_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => handleSendEmoji(em)}
                  className="w-10 h-10 rounded-xl hover:bg-slate-100 active:scale-125 text-xl flex items-center justify-center transition cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          {/* Nút Bắt đầu trận đấu */}
          {isHost ? (
            <button
              type="button"
              disabled={startingMatch}
              onClick={handleStartMatch}
              className="w-full py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-600 disabled:bg-slate-300 text-white font-extrabold text-base border-b-4 border-emerald-700 shadow-sm flex items-center justify-center gap-2 transition active:translate-y-0.5 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-white" />
              <span>
                {startingMatch
                  ? 'ĐANG PHÁT ĐỀ CHO CẢ LỚP...'
                  : `BẮT ĐẦU THI ĐẤU (${allParticipants.length} NGƯỜI)`}
              </span>
            </button>
          ) : (
            <div className="w-full py-3.5 rounded-2xl bg-amber-50 border-2 border-amber-200 text-amber-800 text-sm font-extrabold text-center">
              Đang chờ Chủ lớp bắt đầu trận đấu... (Bạn đang ngồi Bàn {mySeat + 1})
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* GIAI ĐOẠN 2: ĐANG THI ĐẤU 90 GIÂY (MOBILE-FIRST)          */}
      {/* ========================================================= */}
      {phase === 'playing' && (
        <div className="max-w-2xl w-full mx-auto px-2.5 sm:px-4 pt-2.5 pb-6 flex-1 flex flex-col gap-3">
          {/* Thanh đồng hồ + Điểm cá nhân */}
          <div className="flex items-center justify-between gap-2 bg-white rounded-2xl border-2 border-slate-200 px-3 py-2 shadow-xs">
            <div className="flex items-center gap-2">
              <div
                className={`flex items-center gap-1 px-2.5 py-1 rounded-xl font-black text-sm ${
                  timeLeft <= 15
                    ? 'bg-rose-100 text-rose-600 animate-pulse'
                    : 'bg-sky-100 text-sky-700'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>{timeLeft}s</span>
              </div>
              <span className="text-xs font-extrabold text-slate-400">
                Câu {Math.min(currentIndex + 1, questions.length || 1)}/{questions.length || '...'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {myStreak >= 2 && (
                <span className="px-2 py-0.5 rounded-lg bg-orange-100 text-orange-600 text-xs font-black">
                  🔥 x{myStreak}
                </span>
              )}
              <div className="flex items-center gap-1 text-amber-500 font-black text-sm">
                <Zap className="w-4 h-4 fill-amber-400" />
                <span>{myScore}đ</span>
              </div>
            </div>
          </div>

          {/* Sân khấu 10 bàn mini (2 hàng x 5 cột) */}
          <ClassroomGrid
            variant="playing"
            participants={allParticipants}
            myId={identity.id}
            hostId={effectiveHostId}
            isHost={isHost}
            deskFeedbackMap={deskFeedbackMap}
            emojiMap={emojiMap}
          />

          {/* Khu vực giải đố */}
          <div className="flex-1 bg-white rounded-3xl border-2 border-slate-200 p-4 sm:p-6 shadow-sm flex flex-col justify-center">
            {questions.length === 0 ? (
              <p className="text-center font-bold text-slate-400 py-8">
                Đang phát đề thi...
              </p>
            ) : myFinishedAll ? (
              <div className="text-center py-8 flex flex-col items-center gap-3">
                <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                  <Trophy className="w-9 h-9" />
                </div>
                <h2 className="text-xl font-extrabold text-emerald-700">
                  Bạn đã giải hết toàn bộ câu hỏi!
                </h2>
                <p className="text-sm text-slate-500 font-medium">
                  Điểm hiện tại: <strong>{myScore}đ</strong>. Hãy quan sát các bạn cùng lớp trong {timeLeft} giây còn lại nhé!
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {currentQuestion?.type === 'letter_boxes' && currentQuestion.slots && (
                  <LetterBoxPuzzle
                    key={currentQuestion.id}
                    questionId={currentQuestion.id}
                    prompt={currentQuestion.prompt}
                    slots={currentQuestion.slots}
                    status={puzzleStatus}
                    revealedAnswer={revealedAnswer}
                    onSubmitAnswer={handleVerifyAnswer}
                  />
                )}

                {currentQuestion?.type === 'fill_blank' && (
                  <FillBlankPuzzle
                    key={currentQuestion.id}
                    questionId={currentQuestion.id}
                    prompt={currentQuestion.prompt}
                    status={puzzleStatus}
                    revealedAnswer={revealedAnswer}
                    onSubmitAnswer={handleVerifyAnswer}
                  />
                )}

                {/* Phản hồi nhanh + Nút bỏ qua câu khó */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <div className="text-xs font-extrabold">
                    {puzzleStatus === 'correct' && (
                      <span className="text-emerald-600">
                        Chính xác! ({revealedAnswer})
                      </span>
                    )}
                    {puzzleStatus === 'wrong' && (
                      <span className="text-rose-600">Chưa đúng, thử lại ngay!</span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleSkipQuestion}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold transition cursor-pointer"
                  >
                    <span>Bỏ qua câu này</span>
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* GIAI ĐOẠN 3: BẢNG VÀNG TỔNG KẾT + PHÁO GIẤY               */}
      {/* ========================================================= */}
      {phase === 'finished' && (
        <div className="relative overflow-hidden max-w-2xl w-full mx-auto px-3 sm:px-4 py-6 pb-12 flex flex-col gap-5">
          {myFinalRank !== null && myFinalRank <= 3 && (
            <div className="pointer-events-none absolute inset-x-0 top-0 h-56 overflow-hidden">
              {['bg-amber-400', 'bg-emerald-400', 'bg-sky-400', 'bg-rose-400', 'bg-purple-400'].map(
                (color, idx) => (
                  <React.Fragment key={idx}>
                    <span
                      className={`animate-confetti absolute w-2.5 h-2.5 rounded-sm ${color}`}
                      style={{
                        left: `${10 + idx * 19}%`,
                        animationDelay: `${idx * 0.35}s`,
                      }}
                    />
                    <span
                      className={`animate-confetti absolute w-2 h-3 rounded-sm ${color}`}
                      style={{
                        left: `${18 + idx * 17}%`,
                        animationDelay: `${0.8 + idx * 0.25}s`,
                      }}
                    />
                  </React.Fragment>
                )
              )}
            </div>
          )}

          <div className="bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 rounded-3xl p-5 text-white text-center border-b-4 border-orange-600 shadow-sm relative z-10">
            <Trophy className="w-11 h-11 mx-auto mb-1 drop-shadow" />
            <h1 className="text-2xl font-black">Hết giờ! Bảng Vàng Lớp Học</h1>
            <p className="text-sm font-bold text-white/95 mt-1">
              Bạn xếp hạng <strong>#{myFinalRank ?? '-'}</strong> với <strong>{myScore} điểm</strong>
            </p>
            {claimedXp !== null && claimedXp > 0 && (
              <span className="inline-flex items-center gap-1 mt-2 px-3 py-1 rounded-full bg-white text-amber-600 font-black text-xs shadow">
                <Zap className="w-3.5 h-3.5 fill-amber-500" />
                +{claimedXp} XP đã cộng vào hồ sơ!
              </span>
            )}
            {identity.isGuest && (
              <p className="text-xs text-white/90 mt-1.5">
                (Đăng nhập tài khoản để nhận điểm thưởng XP sau mỗi trận đấu)
              </p>
            )}
          </div>

          {rankedParticipants.length >= 3 && (
            <div className="grid grid-cols-3 gap-2 sm:gap-3 items-end pt-4">
              {[1, 0, 2].map((idx) => {
                const p = rankedParticipants[idx];
                const rank = idx + 1;
                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl border-2 border-b-4 p-2.5 flex flex-col items-center text-center relative ${
                      rank === 1
                        ? 'bg-amber-50 border-amber-400 pt-5 pb-4'
                        : rank === 2
                        ? 'bg-white border-slate-300 pt-3.5 pb-3'
                        : 'bg-orange-50/50 border-orange-300 pt-3 pb-3'
                    }`}
                  >
                    {rank === 1 && (
                      <Crown className="w-6 h-6 text-amber-500 fill-amber-400 -mt-9 mb-1" />
                    )}
                    <AvatarBadge username={p.username} avatarUrl={p.avatar_url} size="md" />
                    <p className="font-extrabold text-xs text-slate-800 truncate w-full mt-1.5">
                      {p.username}
                    </p>
                    {p.isBot && (
                      <span className="mt-0.5 px-1.5 py-[1px] rounded bg-indigo-600 text-white text-[9px] font-black">
                        BOT
                      </span>
                    )}
                    <p className="font-black text-sm text-amber-600 mt-1">{p.score}đ</p>
                  </div>
                );
              })}
            </div>
          )}

          <div className="bg-white rounded-3xl border-2 border-slate-200 overflow-hidden shadow-sm">
            {rankedParticipants.map((p, idx) => {
              const isMe = p.id === identity.id;
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between px-4 py-3 border-b last:border-b-0 border-slate-100 ${
                    isMe ? 'bg-emerald-50' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 text-center font-black text-sm text-slate-400">
                      #{idx + 1}
                    </span>
                    <AvatarBadge username={p.username} avatarUrl={p.avatar_url} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-extrabold text-sm text-slate-800 truncate">
                          {p.username}
                        </span>
                        {p.isBot && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[9px] font-black">
                            BOT
                          </span>
                        )}
                        {isMe && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-white text-[9px] font-black">
                            BẠN
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-semibold text-slate-400">
                        Đúng {p.correctCount} câu
                      </p>
                    </div>
                  </div>

                  <span className="font-black text-amber-500 text-sm shrink-0">
                    {p.score} điểm
                  </span>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {isHost && (
              <button
                type="button"
                onClick={handlePlayAgain}
                className="py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-sm border-b-4 border-emerald-700 flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>ĐẤU LẠI CÙNG PHÒNG</span>
              </button>
            )}
            <button
              type="button"
              disabled={leavingRoom}
              onClick={handleLeaveRoom}
              className={`py-3.5 rounded-2xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-extrabold text-sm border-b-4 border-slate-300 transition cursor-pointer ${
                !isHost ? 'sm:col-span-2' : ''
              }`}
            >
              {leavingRoom ? 'ĐANG RỜI LỚP...' : 'VỀ SẢNH ĐẤU'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ArenaRoomPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] bg-slate-50 flex items-center justify-center font-extrabold text-slate-400">
          Đang tải phòng đấu...
        </div>
      }
    >
      <ArenaRoomContent />
    </Suspense>
  );
}