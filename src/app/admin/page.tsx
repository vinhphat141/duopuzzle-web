'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Users,
  Layers,
  History,
  Power,
  Trash2,
  Search,
  BookOpenCheck,
  AlertTriangle,
} from 'lucide-react';
import Navbar from '@/components/shared/Navbar';
import AvatarBadge from '@/components/shared/AvatarBadge';
import AuditLogViewer from '@/components/staff/AuditLogViewer';
import { createClient } from '@/lib/supabase/client';
import { Chapter, Level, Profile, UserRole } from '@/types/database';

type AdminTab = 'users' | 'content' | 'logs';

export default function AdminDashboardPage() {
  const supabase = createClient();
  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [currentAdminId, setCurrentAdminId] = useState<string | null>(null);

  // State tab Users
  const [users, setUsers] = useState<Profile[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');

  // State tab Content Control
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [levels, setLevels] = useState<Level[]>([]);
  const [questionCounts, setQuestionCounts] = useState<Record<number, number>>({});

  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    const [
      { data: { user } },
      { data: profData },
      { data: chapData },
      { data: lvlData },
      { data: qData },
    ] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from('profiles').select('*').order('updated_at', { ascending: false }),
      supabase.from('chapters').select('*').order('order_index'),
      supabase.from('levels').select('*').order('order_index'),
      supabase.from('questions').select('id, level_id'),
    ]);

    if (user) setCurrentAdminId(user.id);
    if (profData) setUsers(profData as Profile[]);
    if (chapData) setChapters(chapData as Chapter[]);
    if (lvlData) setLevels(lvlData as Level[]);

    const counts: Record<number, number> = {};
    (qData || []).forEach((q: { level_id: number }) => {
      counts[q.level_id] = (counts[q.level_id] || 0) + 1;
    });
    setQuestionCounts(counts);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  // --- Thao tác Người dùng ---
  const handleChangeRole = async (target: Profile, newRole: UserRole) => {
    if (target.id === currentAdminId) {
      showToast('error', 'Bạn không thể tự thay đổi vai trò của chính mình.');
      return;
    }

    const { error } = await supabase
      .from('profiles')
      .update({ role: newRole, updated_at: new Date().toISOString() })
      .eq('id', target.id);

    if (error) {
      showToast('error', error.message);
      return;
    }

    setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, role: newRole } : u)));
    showToast('success', `Đã đổi vai trò của ${target.username} sang ${newRole.toUpperCase()}.`);
  };

  const handleToggleUserActive = async (target: Profile) => {
    if (target.id === currentAdminId) {
      showToast('error', 'Bạn không thể tự vô hiệu hóa tài khoản của chính mình.');
      return;
    }

    const nextActive = !target.is_active;
    const confirmMsg = nextActive
      ? `Kích hoạt lại tài khoản "${target.username}"?`
      : `Vô hiệu hóa tạm thời tài khoản "${target.username}"? Người này sẽ bị chặn truy cập quản trị và không thể lưu tiến độ mới.`;

    if (!window.confirm(confirmMsg)) return;

    const { error } = await supabase
      .from('profiles')
      .update({ is_active: nextActive, updated_at: new Date().toISOString() })
      .eq('id', target.id);

    if (error) {
      showToast('error', error.message);
      return;
    }

    setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, is_active: nextActive } : u)));
    showToast(
      'success',
      nextActive
        ? `Đã mở khóa tài khoản ${target.username}.`
        : `Đã vô hiệu hóa tạm thời tài khoản ${target.username}.`
    );
  };

  // --- Thao tác Chương / Màn chơi ---
  const handleToggleChapterActive = async (chapter: Chapter) => {
    const nextActive = !chapter.is_active;
    const { error } = await supabase
      .from('chapters')
      .update({ is_active: nextActive })
      .eq('id', chapter.id);

    if (error) {
      showToast('error', error.message);
      return;
    }

    setChapters((prev) =>
      prev.map((c) => (c.id === chapter.id ? { ...c, is_active: nextActive } : c))
    );
    showToast(
      'success',
      nextActive
        ? `Đã kích hoạt lại "${chapter.title}".`
        : `Đã ẩn tạm thời "${chapter.title}" khỏi bản đồ người chơi.`
    );
  };

  const handleToggleLevelActive = async (level: Level) => {
    const nextActive = !level.is_active;
    const { error } = await supabase
      .from('levels')
      .update({ is_active: nextActive })
      .eq('id', level.id);

    if (error) {
      showToast('error', error.message);
      return;
    }

    setLevels((prev) =>
      prev.map((l) => (l.id === level.id ? { ...l, is_active: nextActive } : l))
    );
    showToast(
      'success',
      nextActive
        ? `Đã mở lại màn "${level.title}".`
        : `Đã ẩn tạm thời màn "${level.title}".`
    );
  };

  const handleDeleteChapter = async (chapter: Chapter) => {
    const childLevels = levels.filter((l) => l.chapter_id === chapter.id);
    const totalQs = childLevels.reduce((sum, l) => sum + (questionCounts[l.id] || 0), 0);

    const confirmed = window.confirm(
      `CẢNH BÁO XÓA DÂY CHUYỀN!\n\nXóa chương "${chapter.title}" sẽ xóa vĩnh viễn:\n- ${childLevels.length} màn chơi\n- ${totalQs} câu hỏi\n- Toàn bộ tiến độ của người chơi trong chương này.\n\nNếu chỉ muốn tạm ẩn để sửa lỗi, hãy bấm nút Vô hiệu hóa thay vì Xóa.\nBạn chắc chắn muốn XÓA VĨNH VIỄN?`
    );
    if (!confirmed) return;

    const { error } = await supabase.from('chapters').delete().eq('id', chapter.id);
    if (error) {
      showToast('error', error.message);
      return;
    }

    setChapters((prev) => prev.filter((c) => c.id !== chapter.id));
    setLevels((prev) => prev.filter((l) => l.chapter_id !== chapter.id));
    showToast('success', `Đã xóa chương "${chapter.title}".`);
  };

  const handleDeleteLevel = async (level: Level) => {
    const qCount = questionCounts[level.id] || 0;
    const confirmed = window.confirm(
      `CẢNH BÁO!\n\nXóa màn "${level.title}" sẽ xóa vĩnh viễn ${qCount} câu hỏi và lịch sử hoàn thành màn này của người chơi.\nBạn chắc chắn muốn xóa?`
    );
    if (!confirmed) return;

    const { error } = await supabase.from('levels').delete().eq('id', level.id);
    if (error) {
      showToast('error', error.message);
      return;
    }

    setLevels((prev) => prev.filter((l) => l.id !== level.id));
    showToast('success', `Đã xóa màn "${level.title}".`);
  };

  const filteredUsers = users.filter((u) => {
    const matchRole = roleFilter === 'all' || u.role === roleFilter;
    const matchName = u.username.toLowerCase().includes(userSearch.trim().toLowerCase());
    return matchRole && matchName;
  });

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      <Navbar />

      <main className="max-w-5xl mx-auto px-4 pt-8">
        {/* Header Admin */}
        <div className="bg-gradient-to-r from-purple-600 to-indigo-600 rounded-3xl p-6 text-white border-b-4 border-indigo-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-8 h-8 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold">Bảng điều khiển Admin</h1>
              <p className="text-sm text-white/90 font-medium mt-0.5">
                Phân quyền thành viên, vô hiệu hóa tạm thời & kiểm soát toàn bộ hệ thống
              </p>
            </div>
          </div>

          <Link
            href="/teacher"
            prefetch={false}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white text-purple-700 hover:bg-purple-50 font-extrabold text-sm rounded-2xl border-b-4 border-purple-200 transition shrink-0 self-start sm:self-auto"
          >
            <BookOpenCheck className="w-4 h-4" />
            <span>Mở trang Soạn đề (/teacher)</span>
          </Link>
        </div>

        {/* Toast thông báo */}
        {toast && (
          <div
            className={`mb-5 px-4 py-3 rounded-2xl border-2 font-bold text-sm ${
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-rose-50 border-rose-300 text-rose-700'
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* Thanh chuyển Tab */}
        <div className="flex flex-wrap gap-2 mb-6">
          <button
            onClick={() => setActiveTab('users')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl font-extrabold text-sm border-2 transition cursor-pointer ${
              activeTab === 'users'
                ? 'bg-purple-600 text-white border-purple-700 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Thành viên ({users.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('content')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl font-extrabold text-sm border-2 transition cursor-pointer ${
              activeTab === 'content'
                ? 'bg-purple-600 text-white border-purple-700 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Kiểm soát Chương & Màn ({chapters.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('logs')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl font-extrabold text-sm border-2 transition cursor-pointer ${
              activeTab === 'logs'
                ? 'bg-purple-600 text-white border-purple-700 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Báo cáo chỉnh sửa</span>
          </button>
        </div>

        {/* TAB 1: QUẢN LÝ THÀNH VIÊN */}
        {activeTab === 'users' && (
          <div className="bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row gap-3 mb-5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Tìm kiếm tên người chơi..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-purple-500 outline-none text-sm font-medium"
                />
              </div>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="px-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-purple-500 outline-none text-sm font-bold text-slate-700 bg-white"
              >
                <option value="all">Tất cả vai trò</option>
                <option value="admin">Admin</option>
                <option value="teacher">Teacher</option>
                <option value="player">Player</option>
              </select>
            </div>

            {loading ? (
              <div className="py-12 text-center font-bold text-slate-400">Đang tải danh sách...</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b-2 border-slate-100 text-xs font-extrabold uppercase text-slate-400">
                      <th className="py-3 pr-4">Người dùng</th>
                      <th className="py-3 px-3">XP</th>
                      <th className="py-3 px-3">Vai trò</th>
                      <th className="py-3 px-3">Trạng thái</th>
                      <th className="py-3 pl-3 text-right">Vô hiệu hóa tạm</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredUsers.map((u) => {
                      const isSelf = u.id === currentAdminId;
                      return (
                        <tr
                          key={u.id}
                          className={!u.is_active ? 'bg-rose-50/50' : 'hover:bg-slate-50/80'}
                        >
                          <td className="py-3.5 pr-4">
                            <div className="flex items-center gap-3">
                              <AvatarBadge username={u.username} avatarUrl={u.avatar_url} size="sm" />
                              <div>
                                <p className="font-extrabold text-slate-800">
                                  {u.username}{' '}
                                  {isSelf && (
                                    <span className="ml-1 px-1.5 py-0.5 text-[10px] bg-purple-100 text-purple-700 rounded">
                                      Bạn
                                    </span>
                                  )}
                                </p>
                                <p className="text-xs text-slate-400 font-mono">{u.id.slice(0, 8)}</p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-3 font-extrabold text-amber-500">
                            {u.total_xp.toLocaleString()}
                          </td>

                          <td className="py-3.5 px-3">
                            <select
                              disabled={isSelf}
                              value={u.role}
                              onChange={(e) => handleChangeRole(u, e.target.value as UserRole)}
                              className="px-3 py-1.5 rounded-xl border-2 border-slate-200 font-bold text-xs bg-white disabled:opacity-50 cursor-pointer"
                            >
                              <option value="player">Player</option>
                              <option value="teacher">Teacher</option>
                              <option value="admin">Admin</option>
                            </select>
                          </td>

                          <td className="py-3.5 px-3">
                            <span
                              className={`inline-block px-2.5 py-1 rounded-lg text-xs font-extrabold ${
                                u.is_active
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {u.is_active ? 'Hoạt động' : 'Đang bị khóa'}
                            </span>
                          </td>

                          <td className="py-3.5 pl-3 text-right">
                            <button
                              disabled={isSelf}
                              onClick={() => handleToggleUserActive(u)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border-2 transition cursor-pointer disabled:opacity-30 ${
                                u.is_active
                                  ? 'border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              }`}
                            >
                              <Power className="w-3.5 h-3.5" />
                              <span>{u.is_active ? 'Khóa tạm' : 'Mở khóa'}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: KIỂM SOÁT CHƯƠNG & MÀN (VÔ HIỆU HÓA TẠM + XÓA VĨNH VIỄN) */}
        {activeTab === 'content' && (
          <div className="flex flex-col gap-5">
            <div className="p-4 rounded-2xl bg-amber-50 border-2 border-amber-200 flex items-start gap-3 text-sm text-amber-900">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <p className="font-medium">
                <strong>Mẹo an toàn:</strong> Khi một bộ đề có lỗi nhưng người chơi đã làm qua, hãy dùng nút{' '}
                <strong>Ẩn tạm</strong> thay vì <strong>Xóa</strong> để giữ nguyên tiến độ và điểm XP của người chơi.
              </p>
            </div>

            {chapters.map((chapter) => {
              const chapLevels = levels.filter((l) => l.chapter_id === chapter.id);
              return (
                <div
                  key={chapter.id}
                  className={`bg-white rounded-3xl border-2 p-5 shadow-sm ${
                    chapter.is_active ? 'border-slate-200' : 'border-rose-300 bg-rose-50/30'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-extrabold text-lg text-slate-800">{chapter.title}</h3>
                        {!chapter.is_active && (
                          <span className="px-2 py-0.5 text-xs font-extrabold rounded-md bg-rose-100 text-rose-700">
                            Đang ẩn tạm
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        ID: {chapter.id} • {chapLevels.length} màn chơi
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleToggleChapterActive(chapter)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border-2 transition cursor-pointer ${
                          chapter.is_active
                            ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>{chapter.is_active ? 'Ẩn tạm chương' : 'Hiện lại chương'}</span>
                      </button>

                      <button
                        onClick={() => handleDeleteChapter(chapter)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border-2 border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Xóa</span>
                      </button>
                    </div>
                  </div>

                  {/* Danh sách màn con */}
                  <div className="mt-3 flex flex-col gap-2">
                    {chapLevels.length === 0 ? (
                      <p className="text-xs text-slate-400 italic py-2">Chương này chưa có màn chơi nào.</p>
                    ) : (
                      chapLevels.map((lvl) => (
                        <div
                          key={lvl.id}
                          className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl border ${
                            lvl.is_active
                              ? 'bg-slate-50 border-slate-200/80'
                              : 'bg-rose-50/60 border-rose-200'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="text-xs font-extrabold text-slate-400">#{lvl.order_index}</span>
                            <span className="font-bold text-sm text-slate-800">{lvl.title}</span>
                            <span className="text-xs font-semibold text-slate-500">
                              ({questionCounts[lvl.id] || 0} câu • +{lvl.xp_reward} XP)
                            </span>
                            {!lvl.is_active && (
                              <span className="px-2 py-0.5 text-[11px] font-extrabold rounded bg-rose-100 text-rose-700">
                                Đang ẩn
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleToggleLevelActive(lvl)}
                              className="px-2.5 py-1 rounded-lg text-xs font-bold border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                            >
                              {lvl.is_active ? 'Ẩn tạm' : 'Mở lại'}
                            </button>
                            <button
                              onClick={() => handleDeleteLevel(lvl)}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-100 transition cursor-pointer"
                              title="Xóa màn chơi"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 3: BÁO CÁO CHỈNH SỬA */}
        {activeTab === 'logs' && <AuditLogViewer />}
      </main>
    </div>
  );
}