'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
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
  Map as MapIcon,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Profile } from '@/types/database';
import { getGuestProgress } from '@/lib/utils/guestStorage';
import AvatarBadge from '@/components/shared/AvatarBadge';

export default function Navbar() {
  const supabase = createClient();
  const pathname = usePathname();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [fallbackName, setFallbackName] = useState('Người chơi');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [guestXp, setGuestXp] = useState(0);

  useEffect(() => {
    const loadUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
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

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <>
      {/* TOP BAR */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b-2 border-slate-200">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 h-14 sm:h-16 flex items-center justify-between gap-2">
          <Link
            href="/"
            className="flex items-center gap-2 font-extrabold text-lg sm:text-xl text-emerald-600 tracking-tight shrink-0"
          >
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-sm text-base sm:text-lg">
              D
            </span>
            <span>DuoPuzzle</span>
          </Link>

          {/* Menu ngang chỉ hiện trên màn hình Desktop/Tablet (md trở lên) */}
          <nav className="hidden md:flex items-center gap-3">
            <Link
              href="/arena"
              prefetch={false}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-sm border transition ${
                isActive('/arena')
                  ? 'bg-sky-500 text-white border-sky-600'
                  : 'text-sky-600 bg-sky-50 hover:bg-sky-100 border-sky-200'
              }`}
            >
              <Swords className="w-4 h-4" />
              <span>Đấu 10 Người</span>
            </Link>

            <Link
              href="/leaderboard"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-sm border transition ${
                isActive('/leaderboard')
                  ? 'bg-amber-500 text-white border-amber-600'
                  : 'text-amber-600 bg-amber-50 hover:bg-amber-100 border-amber-200'
              }`}
            >
              <Trophy className="w-4 h-4" />
              <span>Xếp hạng</span>
            </Link>

            {isStaff && (
              <Link
                href="/teacher"
                prefetch={false}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-sm border transition ${
                  isActive('/teacher')
                    ? 'bg-teal-600 text-white border-teal-700'
                    : 'text-teal-700 bg-teal-50 hover:bg-teal-100 border-teal-200'
                }`}
              >
                <BookOpenCheck className="w-4 h-4" />
                <span>Soạn đề</span>
              </Link>
            )}

            {isAdmin && (
              <Link
                href="/admin"
                prefetch={false}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-sm border transition ${
                  isActive('/admin')
                    ? 'bg-purple-600 text-white border-purple-700'
                    : 'text-purple-700 bg-purple-50 hover:bg-purple-100 border-purple-200'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Admin</span>
              </Link>
            )}
          </nav>

          {/* Cụm chỉ số & tài khoản */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div
              className="flex items-center gap-1 text-orange-500 font-extrabold text-xs sm:text-sm"
              title="Chuỗi ngày chơi"
            >
              <Flame className="w-4 h-4 sm:w-5 sm:h-5 fill-orange-500" />
              <span>{profile?.current_streak ?? 0}</span>
            </div>

            <div
              className="flex items-center gap-1 text-amber-500 font-extrabold text-xs sm:text-sm"
              title="Điểm kinh nghiệm XP"
            >
              <Zap className="w-4 h-4 sm:w-5 sm:h-5 fill-amber-400" />
              <span>{isLoggedIn ? (profile?.total_xp ?? 0) : guestXp}</span>
            </div>

            {isLoggedIn ? (
              <div className="flex items-center gap-1 pl-1.5 sm:pl-2 border-l border-slate-200">
                <Link
                  href="/profile"
                  title="Chỉnh sửa hồ sơ"
                  className="flex items-center gap-2 px-1 py-1 rounded-xl hover:bg-slate-100 transition"
                >
                  <AvatarBadge username={displayName} avatarUrl={profile?.avatar_url} size="sm" />
                  <span className="text-sm font-bold text-slate-700 hidden lg:inline max-w-[110px] truncate">
                    {displayName}
                  </span>
                </Link>
                <button
                  onClick={handleLogout}
                  title="Đăng xuất"
                  className="p-1.5 sm:p-2 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="flex items-center gap-1 px-3 py-1.5 sm:px-3.5 sm:py-2 bg-emerald-500 hover:bg-emerald-600 text-white text-xs sm:text-sm font-bold rounded-xl border-b-4 border-emerald-700 transition"
              >
                <User className="w-4 h-4" />
                <span>Đăng nhập</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Banner tài khoản bị khóa */}
      {isDisabled && (
        <div className="bg-rose-600 text-white text-xs sm:text-sm font-bold py-2.5 px-4 text-center flex items-center justify-center gap-2">
          <Ban className="w-4 h-4 shrink-0" />
          <span>
            Tài khoản của bạn đang bị Admin vô hiệu hóa tạm thời. Bạn không thể lưu tiến độ hoặc truy cập khu vực quản trị.
          </span>
        </div>
      )}

      {/* BOTTOM NAV CHỈ HIỆN TRÊN ĐIỆN THOẠI (< md) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t-2 border-slate-200 h-16 px-1">
        <div className="h-full max-w-md mx-auto flex items-center justify-around">
          <BottomNavItem
            href="/"
            label="Hành trình"
            active={isActive('/')}
            activeColor="text-emerald-600"
            icon={<MapIcon className="w-5 h-5" />}
          />
          <BottomNavItem
            href="/arena"
            label="Đấu 10"
            active={isActive('/arena')}
            activeColor="text-sky-600"
            prefetch={false}
            icon={<Swords className="w-5 h-5" />}
          />
          <BottomNavItem
            href="/leaderboard"
            label="Xếp hạng"
            active={isActive('/leaderboard')}
            activeColor="text-amber-600"
            icon={<Trophy className="w-5 h-5" />}
          />
          {isStaff && (
            <BottomNavItem
              href="/teacher"
              label="Soạn đề"
              active={isActive('/teacher')}
              activeColor="text-teal-600"
              prefetch={false}
              icon={<BookOpenCheck className="w-5 h-5" />}
            />
          )}
          {isAdmin && (
            <BottomNavItem
              href="/admin"
              label="Admin"
              active={isActive('/admin')}
              activeColor="text-purple-600"
              prefetch={false}
              icon={<ShieldCheck className="w-5 h-5" />}
            />
          )}
        </div>
      </nav>
    </>
  );
}

function BottomNavItem({
  href,
  label,
  active,
  activeColor,
  icon,
  prefetch,
}: {
  href: string;
  label: string;
  active: boolean;
  activeColor: string;
  icon: React.ReactNode;
  prefetch?: boolean;
}) {
  return (
    <Link
      href={href}
      prefetch={prefetch}
      className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-full rounded-xl transition ${
        active ? `${activeColor} font-extrabold` : 'text-slate-400 font-bold hover:text-slate-600'
      }`}
    >
      <span
        className={`p-1 rounded-xl transition ${active ? 'bg-slate-100 scale-105' : ''}`}
      >
        {icon}
      </span>
      <span className="text-[10px] leading-none">{label}</span>
    </Link>
  );
}