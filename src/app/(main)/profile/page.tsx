'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Check, Sparkles } from 'lucide-react';
import Navbar from '@/components/shared/Navbar';
import AvatarBadge from '@/components/shared/AvatarBadge';
import { createClient } from '@/lib/supabase/client';
import { AVATAR_PRESETS } from '@/lib/utils/avatars';

function ProfileFormContent() {
  const supabase = createClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isOnboarding = searchParams.get('onboarding') === '1';

  const [userId, setUserId] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState<string>('preset:owl');
  const [googleAvatarUrl, setGoogleAvatarUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    const loadProfile = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace('/login');
        return;
      }

      setUserId(user.id);
      const oauthPic = user.user_metadata?.avatar_url as string | undefined;
      if (oauthPic && oauthPic.startsWith('http')) {
        setGoogleAvatarUrl(oauthPic);
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (profile) {
        setUsername(profile.username || '');
        setSelectedAvatar(profile.avatar_url || oauthPic || 'preset:owl');
      } else {
        const fallbackName =
          user.user_metadata?.full_name ||
          user.email?.split('@')[0] ||
          `Player_${user.id.slice(0, 6)}`;
        setUsername(fallbackName);
        setSelectedAvatar(oauthPic || 'preset:owl');
      }

      setLoading(false);
    };

    loadProfile();
  }, [router, supabase]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;

    const cleanName = username.trim();
    if (cleanName.length < 2) {
      setFeedback({ type: 'error', text: 'Tên hiển thị cần ít nhất 2 ký tự.' });
      return;
    }

    setSaving(true);
    setFeedback(null);

    const { error } = await supabase.from('profiles').upsert(
      {
        id: userId,
        username: cleanName,
        avatar_url: selectedAvatar,
        is_onboarded: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    if (error) {
      setFeedback({ type: 'error', text: `Không thể lưu hồ sơ: ${error.message}` });
      setSaving(false);
      return;
    }

    if (isOnboarding) {
      window.location.href = '/';
    } else {
      setFeedback({ type: 'success', text: 'Đã cập nhật hồ sơ thành công!' });
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    if (!userId) {
      window.location.href = '/';
      return;
    }

    setSaving(true);
    const cleanName = username.trim() || `Player_${userId.slice(0, 6)}`;
    await supabase.from('profiles').upsert(
      {
        id: userId,
        username: cleanName,
        avatar_url: selectedAvatar,
        is_onboarded: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    window.location.href = '/';
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {!isOnboarding && <Navbar />}

      <main className="max-w-lg mx-auto px-4 pt-8">
        {!isOnboarding && (
          <div className="mb-4">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-slate-800 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Quay lại bản đồ</span>
            </Link>
          </div>
        )}

        <div className="bg-white rounded-3xl border-2 border-slate-200 shadow-sm p-6 sm:p-8">
          <div className="flex flex-col items-center text-center mb-6">
            {isOnboarding && (
              <span className="inline-flex items-center gap-1 px-3 py-1 mb-3 rounded-full bg-emerald-100 text-emerald-700 text-xs font-extrabold uppercase">
                <Sparkles className="w-3.5 h-3.5" />
                Chào mừng bạn mới
              </span>
            )}
            <h1 className="text-2xl font-extrabold text-slate-800">
              {isOnboarding ? 'Thiết lập nhân vật của bạn' : 'Chỉnh sửa hồ sơ'}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Tên và ảnh đại diện sẽ hiển thị trên Bảng xếp hạng và Phòng đấu Online.
            </p>
          </div>

          {loading ? (
            <div className="py-12 text-center font-bold text-slate-400">
              Đang tải hồ sơ...
            </div>
          ) : (
            <form onSubmit={handleSave} className="flex flex-col gap-6">
              {/* Xem trước Avatar */}
              <div className="flex flex-col items-center gap-2">
                <AvatarBadge username={username} avatarUrl={selectedAvatar} size="lg" />
                <p className="font-extrabold text-slate-700 text-base">
                  {username.trim() || 'Tên của bạn'}
                </p>
              </div>

              {/* Ô nhập tên hiển thị */}
              <div>
                <label className="block text-sm font-extrabold text-slate-700 mb-2">
                  Tên hiển thị (Nickname)
                </label>
                <input
                  type="text"
                  required
                  maxLength={30}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Nhập tên hiển thị..."
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-sky-500 outline-none font-bold text-slate-800"
                />
              </div>

              {/* Bộ chọn Avatar có sẵn */}
              <div>
                <label className="block text-sm font-extrabold text-slate-700 mb-3">
                  Chọn ảnh đại diện
                </label>
                <div className="grid grid-cols-4 gap-3">
                  {googleAvatarUrl && (
                    <button
                      type="button"
                      onClick={() => setSelectedAvatar(googleAvatarUrl)}
                      className={`relative p-2 rounded-2xl border-2 flex flex-col items-center gap-1 transition cursor-pointer ${
                        selectedAvatar === googleAvatarUrl
                          ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <img
                        src={googleAvatarUrl}
                        alt="Google"
                        className="w-11 h-11 rounded-full object-cover"
                      />
                      <span className="text-[11px] font-bold text-slate-600 truncate w-full text-center">
                        Google
                      </span>
                      {selectedAvatar === googleAvatarUrl && (
                        <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}
                    </button>
                  )}

                  {AVATAR_PRESETS.map((preset) => {
                    const isSelected = selectedAvatar === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setSelectedAvatar(preset.id)}
                        className={`relative p-2.5 rounded-2xl border-2 flex flex-col items-center gap-1 transition cursor-pointer ${
                          isSelected
                            ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`w-11 h-11 rounded-full border-2 flex items-center justify-center text-2xl ${preset.bgClass}`}
                        >
                          {preset.emoji}
                        </span>
                        <span className="text-[11px] font-bold text-slate-600 truncate w-full text-center">
                          {preset.label.split(' ')[0]}
                        </span>
                        {isSelected && (
                          <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {feedback && (
                <p
                  className={`text-sm font-bold text-center ${
                    feedback.type === 'error' ? 'text-rose-600' : 'text-emerald-600'
                  }`}
                >
                  {feedback.text}
                </p>
              )}

              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-600 disabled:bg-slate-300 text-white font-extrabold rounded-2xl border-b-4 border-emerald-700 transition cursor-pointer"
                >
                  {saving
                    ? 'ĐANG LƯU...'
                    : isOnboarding
                    ? 'LƯU & BẮT ĐẦU CHƠI'
                    : 'LƯU THAY ĐỔI'}
                </button>

                {isOnboarding && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSkip}
                    className="w-full py-2.5 text-sm font-bold text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                  >
                    Bỏ qua, vào chơi ngay
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center font-bold text-slate-400">
          Đang tải hồ sơ...
        </div>
      }
    >
      <ProfileFormContent />
    </Suspense>
  );
}