'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Flame,
  Zap,
  Trophy,
  Swords,
  ShieldCheck,
  BookOpenCheck,
  LogOut,
  User,
  Ban,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Profile } from '@/types/database';
import { getGuestProgress } from '@/lib/utils/guestStorage';
import AvatarBadge from '@/components/shared/AvatarBadge';

export default function Navbar() {
  const supabase = createClient();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [fallbackName, setFallbackName] = useState('Người chơi');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [guestXp, setGuestXp] = useState(0);

  useEffect(() => {
    const loadUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setIsLoggedIn(true);
        setFallbackName(user.email?.split('@')[0] || 'Người chơi');

        const { data } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .maybeSingle();

        if (data) setProfile(data as Profile);
      } else {
        setIsLoggedIn(false);
        setProfile(null);
        setGuestXp(getGuestProgress().guestXp);
      }
    };
    loadUser();
  }, [supabase]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  const displayName = profile?.username || fallbackName;
  const isDisabled = profile?.is_active === false;
  const isStaff = !isDisabled && (profile?.role === 'teacher' || profile?.role === 'admin');
  const isAdmin = !isDisabled && profile?.role === 'admin';

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b-2 border-slate-200">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2 font-extrabold text-xl text-emerald-600 tracking-tight shrink-0">
            <span className="w-9 h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-sm">
              D
            </span>
            <span className="hidden sm:inline">DuoPuzzle</span>
          </Link>

          <nav className="flex items-center gap-1.5 sm:gap-3">
            <Link
              href="/arena"
              prefetch={false}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold text-xs sm:text-sm text-sky-600 bg-sky-50 hover:bg-sky-100 border border-sky-200 transition"
            >
              <Swords className="w-4 h-4" />
              <span className="hidden sm:inline">Đấu 10 Người</span>
            </Link>

            <Link
              href="/leaderboard"
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold text-xs sm:text-sm text-amber-600 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition"
            >
              <Trophy className="w-4 h-4" />
              <span className="hidden sm:inline">Xếp hạng</span>
            </Link>

            {isStaff && (
              <Link
                href="/teacher"
                prefetch={false}
                className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold text-xs sm:text-sm text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 transition"
              >
                <BookOpenCheck className="w-4 h-4" />
                <span className="hidden sm:inline">Soạn đề</span>
              </Link>
            )}

            {isAdmin && (
              <Link
                href="/admin"
                prefetch={false}
                className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold text-xs sm:text-sm text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 transition"
              >
                <ShieldCheck className="w-4 h-4" />
                <span className="hidden sm:inline">Admin</span>
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <div className="flex items-center gap-1 text-orange-500 font-extrabold text-sm" title="Chuỗi ngày chơi">
              <Flame className="w-4 h-4 sm:w-5 sm:h-5 fill-orange-500" />
              <span>{profile?.current_streak ?? 0}</span>
            </div>

            <div className="flex items-center gap-1 text-amber-500 font-extrabold text-sm" title="Điểm kinh nghiệm XP">
              <Zap className="w-4 h-4 sm:w-5 sm:h-5 fill-amber-400" />
              <span>{isLoggedIn ? (profile?.total_xp ?? 0) : guestXp}</span>
            </div>

            {isLoggedIn ? (
              <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200">
                <Link
                  href="/profile"
                  title="Chỉnh sửa hồ sơ"
                  className="flex items-center gap-2 px-1.5 py-1 rounded-xl hover:bg-slate-100 transition"
                >
                  <AvatarBadge username={displayName} avatarUrl={profile?.avatar_url} size="sm" />
                  <span className="text-sm font-bold text-slate-700 hidden md:inline max-w-[100px] truncate">
                    {displayName}
                  </span>
                </Link>
                <button
                  onClick={handleLogout}
                  title="Đăng xuất"
                  className="p-2 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white text-xs sm:text-sm font-bold rounded-xl border-b-4 border-emerald-700 transition"
              >
                <User className="w-4 h-4" />
                <span>Đăng nhập</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {isDisabled && (
        <div className="bg-rose-600 text-white text-xs sm:text-sm font-bold py-2.5 px-4 text-center flex items-center justify-center gap-2">
          <Ban className="w-4 h-4 shrink-0" />
          <span>
            Tài khoản của bạn đang bị Admin vô hiệu hóa tạm thời. Bạn không thể lưu tiến độ hoặc truy cập khu vực quản trị.
          </span>
        </div>
      )}
    </>
  );
}