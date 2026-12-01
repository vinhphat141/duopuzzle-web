'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BookOpenCheck,
  FileSpreadsheet,
  History,
  Plus,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  ShieldCheck,
  Layers,
  HelpCircle,
  Lock,
} from 'lucide-react';
import Navbar from '@/components/shared/Navbar';
import AuditLogViewer from '@/components/staff/AuditLogViewer';
import QuestionFormModal, { QuestionFormPayload } from '@/components/teacher/QuestionFormModal';
import CsvImporter from '@/components/teacher/CsvImporter';
import { createClient } from '@/lib/supabase/client';
import { Chapter, Level, Question, UserRole } from '@/types/database';

type TeacherTab = 'editor' | 'csv' | 'logs';

export default function TeacherPortalPage() {
  const supabase = createClient();
  const [activeTab, setActiveTab] = useState<TeacherTab>('editor');
  const [userRole, setUserRole] = useState<UserRole | null>(null);

  // Dữ liệu nội dung
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [levels, setLevels] = useState<Level[]>([]);
  const [questionCounts, setQuestionCounts] = useState<Record<number, number>>({});
  const [selectedLevelId, setSelectedLevelId] = useState<number | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  // Modal tạo/sửa Chương
  const [chapterModalOpen, setChapterModalOpen] = useState(false);
  const [editingChapter, setEditingChapter] = useState<Chapter | null>(null);
  const [chapTitle, setChapTitle] = useState('');
  const [chapDesc, setChapDesc] = useState('');

  // Modal tạo/sửa Màn chơi
  const [levelModalOpen, setLevelModalOpen] = useState(false);
  const [editingLevel, setEditingLevel] = useState<Level | null>(null);
  const [lvlChapterId, setLvlChapterId] = useState<number>(0);
  const [lvlTitle, setLvlTitle] = useState('');
  const [lvlXp, setLvlXp] = useState<number>(20);

  // Modal tạo/sửa Câu hỏi
  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const loadStructure = useCallback(async () => {
    const [
      { data: { user } },
      { data: chapData },
      { data: lvlData },
      { data: qMeta },
    ] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from('chapters').select('*').order('order_index').order('id'),
      supabase.from('levels').select('*').order('order_index').order('id'),
      supabase.from('questions').select('id, level_id'),
    ]);

    if (user) {
      const { data: prof } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();
      if (prof?.role) setUserRole(prof.role as UserRole);
    }

    const chaps = (chapData as Chapter[]) || [];
    const lvls = (lvlData as Level[]) || [];
    setChapters(chaps);
    setLevels(lvls);

    const counts: Record<number, number> = {};
    (qMeta || []).forEach((q: { level_id: number }) => {
      counts[q.level_id] = (counts[q.level_id] || 0) + 1;
    });
    setQuestionCounts(counts);

    setSelectedLevelId((prev) => {
      if (prev && lvls.some((l) => l.id === prev)) return prev;
      return lvls[0]?.id ?? null;
    });

    setLoading(false);
  }, [supabase]);

  const loadQuestionsForLevel = useCallback(
    async (levelId: number | null) => {
      if (!levelId) {
        setQuestions([]);
        return;
      }
      setLoadingQuestions(true);
      const { data } = await supabase
        .from('questions')
        .select('*')
        .eq('level_id', levelId)
        .order('order_index')
        .order('id');
      setQuestions((data as Question[]) || []);
      setLoadingQuestions(false);
    },
    [supabase]
  );

  useEffect(() => {
    loadStructure();
  }, [loadStructure]);

  useEffect(() => {
    loadQuestionsForLevel(selectedLevelId);
  }, [selectedLevelId, loadQuestionsForLevel]);

  const selectedLevel = useMemo(
    () => levels.find((l) => l.id === selectedLevelId) || null,
    [levels, selectedLevelId]
  );

  const selectedChapter = useMemo(
    () => (selectedLevel ? chapters.find((c) => c.id === selectedLevel.chapter_id) || null : null),
    [chapters, selectedLevel]
  );

  // --- CRUD CHƯƠNG ---
  const openCreateChapter = () => {
    setEditingChapter(null);
    setChapTitle('');
    setChapDesc('');
    setChapterModalOpen(true);
  };

  const openEditChapter = (chap: Chapter) => {
    setEditingChapter(chap);
    setChapTitle(chap.title);
    setChapDesc(chap.description || '');
    setChapterModalOpen(true);
  };

  const handleSaveChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = chapTitle.trim();
    if (!title) return;

    setSaving(true);
    if (editingChapter) {
      const { error } = await supabase
        .from('chapters')
        .update({ title, description: chapDesc.trim() || null })
        .eq('id', editingChapter.id);

      if (error) {
        showToast('error', error.message);
      } else {
        showToast('success', `Đã cập nhật chương "${title}".`);
        setChapterModalOpen(false);
        await loadStructure();
      }
    } else {
      const nextOrder =
        chapters.length > 0 ? Math.max(...chapters.map((c) => c.order_index)) + 1 : 1;
      const { error } = await supabase.from('chapters').insert({
        title,
        description: chapDesc.trim() || null,
        order_index: nextOrder,
      });

      if (error) {
        showToast('error', error.message);
      } else {
        showToast('success', `Đã tạo chương mới "${title}".`);
        setChapterModalOpen(false);
        await loadStructure();
      }
    }
    setSaving(false);
  };

  const handleMoveChapter = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= chapters.length) return;

    const current = chapters[index];
    const neighbor = chapters[targetIdx];
    const orderA = current.order_index === neighbor.order_index ? index + 1 : current.order_index;
    const orderB = current.order_index === neighbor.order_index ? targetIdx + 1 : neighbor.order_index;

    const [{ error: e1 }, { error: e2 }] = await Promise.all([
      supabase.from('chapters').update({ order_index: orderB }).eq('id', current.id),
      supabase.from('chapters').update({ order_index: orderA }).eq('id', neighbor.id),
    ]);

    if (e1 || e2) {
      showToast('error', (e1 || e2)?.message || 'Không thể đổi thứ tự chương.');
      return;
    }
    await loadStructure();
  };

  // --- CRUD MÀN CHƠI ---
  const openCreateLevel = (chapterId: number) => {
    setEditingLevel(null);
    setLvlChapterId(chapterId);
    setLvlTitle('');
    setLvlXp(20);
    setLevelModalOpen(true);
  };

  const openEditLevel = (lvl: Level) => {
    setEditingLevel(lvl);
    setLvlChapterId(lvl.chapter_id);
    setLvlTitle(lvl.title);
    setLvlXp(lvl.xp_reward);
    setLevelModalOpen(true);
  };

  const handleSaveLevel = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = lvlTitle.trim();
    if (!title || !lvlChapterId) return;

    setSaving(true);
    if (editingLevel) {
      const { error } = await supabase
        .from('levels')
        .update({
          chapter_id: lvlChapterId,
          title,
          xp_reward: Math.max(5, Number(lvlXp) || 20),
        })
        .eq('id', editingLevel.id);

      if (error) {
        showToast('error', error.message);
      } else {
        showToast('success', `Đã cập nhật màn "${title}".`);
        setLevelModalOpen(false);
        await loadStructure();
      }
    } else {
      const siblingLevels = levels.filter((l) => l.chapter_id === lvlChapterId);
      const nextOrder =
        siblingLevels.length > 0
          ? Math.max(...siblingLevels.map((l) => l.order_index)) + 1
          : 1;

      const { data: inserted, error } = await supabase
        .from('levels')
        .insert({
          chapter_id: lvlChapterId,
          title,
          xp_reward: Math.max(5, Number(lvlXp) || 20),
          order_index: nextOrder,
        })
        .select('id')
        .single();

      if (error) {
        showToast('error', error.message);
      } else {
        showToast('success', `Đã tạo màn chơi mới "${title}".`);
        setLevelModalOpen(false);
        await loadStructure();
        if (inserted?.id) setSelectedLevelId(inserted.id);
      }
    }
    setSaving(false);
  };

  const handleMoveLevel = async (chapLevels: Level[], index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= chapLevels.length) return;

    const current = chapLevels[index];
    const neighbor = chapLevels[targetIdx];
    const orderA = current.order_index === neighbor.order_index ? index + 1 : current.order_index;
    const orderB = current.order_index === neighbor.order_index ? targetIdx + 1 : neighbor.order_index;

    const [{ error: e1 }, { error: e2 }] = await Promise.all([
      supabase.from('levels').update({ order_index: orderB }).eq('id', current.id),
      supabase.from('levels').update({ order_index: orderA }).eq('id', neighbor.id),
    ]);

    if (e1 || e2) {
      showToast('error', (e1 || e2)?.message || 'Không thể đổi thứ tự màn chơi.');
      return;
    }
    await loadStructure();
  };

  // --- CRUD CÂU HỎI ---
  const handleSaveQuestion = async (payload: QuestionFormPayload) => {
    if (!selectedLevelId) return;
    setSaving(true);

    if (editingQuestion) {
      const { error } = await supabase
        .from('questions')
        .update({
          type: payload.type,
          prompt: payload.prompt,
          answer: payload.answer,
          hint_indices: payload.hint_indices,
        })
        .eq('id', editingQuestion.id);

      if (error) {
        showToast('error', error.message);
      } else {
        showToast('success', `Đã cập nhật câu hỏi #${editingQuestion.id}.`);
        setQuestionModalOpen(false);
        await loadQuestionsForLevel(selectedLevelId);
      }
    } else {
      const nextOrder =
        questions.length > 0 ? Math.max(...questions.map((q) => q.order_index)) + 1 : 1;

      const { error } = await supabase.from('questions').insert({
        level_id: selectedLevelId,
        type: payload.type,
        prompt: payload.prompt,
        answer: payload.answer,
        hint_indices: payload.hint_indices,
        order_index: nextOrder,
      });

      if (error) {
        showToast('error', error.message);
      } else {
        showToast('success', 'Đã thêm câu hỏi mới vào màn chơi.');
        setQuestionModalOpen(false);
        await Promise.all([loadQuestionsForLevel(selectedLevelId), loadStructure()]);
      }
    }

    setSaving(false);
  };

  const handleDeleteQuestion = async (q: Question) => {
    if (!window.confirm(`Xóa câu hỏi "${q.prompt.slice(0, 60)}"?`)) return;

    const { error } = await supabase.from('questions').delete().eq('id', q.id);
    if (error) {
      showToast('error', error.message);
      return;
    }

    showToast('success', `Đã xóa câu hỏi #${q.id}.`);
    await Promise.all([loadQuestionsForLevel(selectedLevelId), loadStructure()]);
  };

  const handleMoveQuestion = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= questions.length) return;

    const current = questions[index];
    const neighbor = questions[targetIdx];
    const orderA = current.order_index === neighbor.order_index ? index + 1 : current.order_index;
    const orderB = current.order_index === neighbor.order_index ? targetIdx + 1 : neighbor.order_index;

    const [{ error: e1 }, { error: e2 }] = await Promise.all([
      supabase.from('questions').update({ order_index: orderB }).eq('id', current.id),
      supabase.from('questions').update({ order_index: orderA }).eq('id', neighbor.id),
    ]);

    if (e1 || e2) {
      showToast('error', (e1 || e2)?.message || 'Không thể đổi thứ tự câu hỏi.');
      return;
    }
    await loadQuestionsForLevel(selectedLevelId);
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      <Navbar />

      <main className="max-w-6xl mx-auto px-4 pt-8">
        {/* Header Teacher */}
        <div className="bg-gradient-to-r from-teal-600 to-emerald-600 rounded-3xl p-6 text-white border-b-4 border-emerald-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-8 h-8 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold">Xưởng Soạn Đề (Teacher Portal)</h1>
              <p className="text-sm text-white/90 font-medium mt-0.5">
                Tạo và chỉnh sửa Chương, Màn chơi, Câu hỏi và nạp hàng loạt qua CSV
              </p>
            </div>
          </div>

          {userRole === 'admin' && (
            <Link
              href="/admin"
              prefetch={false}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white text-purple-700 hover:bg-purple-50 font-extrabold text-sm rounded-2xl border-b-4 border-purple-200 transition shrink-0 self-start sm:self-auto"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Quay lại Admin (/admin)</span>
            </Link>
          )}
        </div>

        {/* Toast */}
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
            onClick={() => setActiveTab('editor')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl font-extrabold text-sm border-2 transition cursor-pointer ${
              activeTab === 'editor'
                ? 'bg-teal-600 text-white border-teal-700 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Quản lý nội dung</span>
          </button>

          <button
            onClick={() => setActiveTab('csv')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl font-extrabold text-sm border-2 transition cursor-pointer ${
              activeTab === 'csv'
                ? 'bg-teal-600 text-white border-teal-700 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Import CSV</span>
          </button>

          <button
            onClick={() => setActiveTab('logs')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl font-extrabold text-sm border-2 transition cursor-pointer ${
              activeTab === 'logs'
                ? 'bg-teal-600 text-white border-teal-700 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Báo cáo chỉnh sửa</span>
          </button>
        </div>

        {/* TAB 1: QUẢN LÝ NỘI DUNG 2 CỘT */}
        {activeTab === 'editor' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* CỘT TRÁI: CHƯƠNG & MÀN CHƠI */}
            <section className="lg:col-span-5 bg-white rounded-3xl border-2 border-slate-200 p-5 shadow-sm flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-extrabold text-slate-800 text-base">
                  Chương &amp; Màn chơi
                </h2>
                <button
                  type="button"
                  onClick={openCreateChapter}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs border-b-2 border-teal-800 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm Chương</span>
                </button>
              </div>

              {loading ? (
                <div className="py-10 text-center text-sm font-bold text-slate-400">
                  Đang tải cấu trúc bài học...
                </div>
              ) : chapters.length === 0 ? (
                <div className="py-10 text-center text-sm font-bold text-slate-400 border-2 border-dashed border-slate-200 rounded-2xl">
                  Chưa có chương nào. Hãy bấm &quot;Thêm Chương&quot; để bắt đầu.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {chapters.map((chap, chapIdx) => {
                    const chapLevels = levels.filter((l) => l.chapter_id === chap.id);
                    return (
                      <div
                        key={chap.id}
                        className={`rounded-2xl border-2 p-3.5 ${
                          chap.is_active
                            ? 'border-slate-200 bg-slate-50/70'
                            : 'border-rose-200 bg-rose-50/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-2.5">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[11px] font-extrabold text-slate-400">
                                #{chap.order_index}
                              </span>
                              <h3 className="font-extrabold text-sm text-slate-800 truncate">
                                {chap.title}
                              </h3>
                              {!chap.is_active && (
                                <span className="px-1.5 py-0.5 text-[10px] font-extrabold bg-rose-100 text-rose-700 rounded">
                                  Admin đang ẩn
                                </span>
                              )}
                            </div>
                            {chap.description && (
                              <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                                {chap.description}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={chapIdx === 0}
                              onClick={() => handleMoveChapter(chapIdx, -1)}
                              title="Chuyển chương lên"
                              className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={chapIdx === chapters.length - 1}
                              onClick={() => handleMoveChapter(chapIdx, 1)}
                              title="Chuyển chương xuống"
                              className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditChapter(chap)}
                              title="Sửa chương"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-100 transition cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Danh sách màn con */}
                        <div className="flex flex-col gap-1.5">
                          {chapLevels.map((lvl, lvlIdx) => {
                            const isSelected = lvl.id === selectedLevelId;
                            return (
                              <div
                                key={lvl.id}
                                onClick={() => setSelectedLevelId(lvl.id)}
                                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border-2 transition cursor-pointer ${
                                  isSelected
                                    ? 'bg-teal-50 border-teal-500 text-teal-950 shadow-xs'
                                    : 'bg-white border-slate-200/80 hover:border-slate-300 text-slate-700'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[11px] font-extrabold text-slate-400">
                                      ID {lvl.id}
                                    </span>
                                    <span className="font-bold text-xs sm:text-sm truncate">
                                      {lvl.title}
                                    </span>
                                    {!lvl.is_active && (
                                      <span className="px-1.5 py-0.5 text-[10px] font-extrabold bg-rose-100 text-rose-700 rounded">
                                        Ẩn
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-500 font-semibold">
                                    {questionCounts[lvl.id] || 0} câu hỏi • +{lvl.xp_reward} XP
                                  </p>
                                </div>

                                <div
                                  className="flex items-center gap-0.5 shrink-0"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    disabled={lvlIdx === 0}
                                    onClick={() => handleMoveLevel(chapLevels, lvlIdx, -1)}
                                    title="Đẩy lên"
                                    className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={lvlIdx === chapLevels.length - 1}
                                    onClick={() => handleMoveLevel(chapLevels, lvlIdx, 1)}
                                    title="Đẩy xuống"
                                    className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditLevel(lvl)}
                                    title="Sửa màn chơi"
                                    className="p-1 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-100 cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}

                          <button
                            type="button"
                            onClick={() => openCreateLevel(chap.id)}
                            className="mt-1 py-1.5 rounded-xl border-2 border-dashed border-slate-300 hover:border-teal-500 hover:text-teal-700 text-slate-500 text-xs font-extrabold flex items-center justify-center gap-1 transition cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Thêm màn vào chương này</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="p-3 rounded-2xl bg-slate-100 text-slate-500 text-[11px] font-semibold flex items-start gap-2">
                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
                <span>
                  Để tránh xóa nhầm tiến độ người chơi, quyền ẩn tạm hoặc xóa Chương/Màn chỉ mở tại trang <strong>Admin</strong>.
                </span>
              </div>
            </section>

            {/* CỘT PHẢI: DANH SÁCH CÂU HỎI CỦA MÀN ĐANG CHỌN */}
            <section className="lg:col-span-7 bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-6 shadow-sm">
              {!selectedLevel ? (
                <div className="py-16 text-center text-slate-400 font-bold">
                  Hãy chọn hoặc tạo một Màn chơi ở cột bên trái để xem và soạn câu hỏi.
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-100">
                    <div>
                      <p className="text-xs font-extrabold uppercase text-teal-600">
                        {selectedChapter?.title || 'Chương'} • Màn ID #{selectedLevel.id}
                      </p>
                      <h2 className="text-xl font-extrabold text-slate-800 mt-0.5">
                        {selectedLevel.title}
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuestion(null);
                        setQuestionModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs sm:text-sm border-b-4 border-teal-800 transition cursor-pointer self-start sm:self-auto"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Thêm câu hỏi</span>
                    </button>
                  </div>

                  {loadingQuestions ? (
                    <div className="py-12 text-center font-bold text-slate-400">
                      Đang tải danh sách câu hỏi...
                    </div>
                  ) : questions.length === 0 ? (
                    <div className="py-14 text-center border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center gap-2">
                      <HelpCircle className="w-8 h-8 text-slate-300" />
                      <p className="font-extrabold text-slate-600">Màn này chưa có câu hỏi nào</p>
                      <p className="text-xs text-slate-400">
                        Bấm &quot;Thêm câu hỏi&quot; ở trên hoặc chuyển sang tab Import CSV để nạp nhanh.
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {questions.map((q, idx) => (
                        <div
                          key={q.id}
                          className="p-4 rounded-2xl border-2 border-slate-100 bg-slate-50/70 hover:border-slate-200 transition flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 mb-1.5">
                              <span className="text-xs font-extrabold text-slate-400">
                                Câu {idx + 1}
                              </span>
                              <span
                                className={`px-2 py-0.5 text-[11px] font-extrabold rounded-md ${
                                  q.type === 'letter_boxes'
                                    ? 'bg-teal-100 text-teal-800'
                                    : 'bg-sky-100 text-sky-800'
                                }`}
                              >
                                {q.type === 'letter_boxes' ? 'Ô chữ cái' : 'Điền chỗ trống'}
                              </span>
                              {q.type === 'letter_boxes' && (
                                <span className="text-[11px] font-mono text-slate-500">
                                  Gợi ý: [{(q.hint_indices || []).join(', ')}]
                                </span>
                              )}
                            </div>

                            <p className="font-bold text-sm text-slate-800 break-words">
                              {q.prompt}
                            </p>
                            <p className="text-xs font-extrabold text-emerald-700 mt-1.5">
                              Đáp án: <span className="bg-emerald-100 px-2 py-0.5 rounded">{q.answer}</span>
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveQuestion(idx, -1)}
                              title="Chuyển lên"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === questions.length - 1}
                              onClick={() => handleMoveQuestion(idx, 1)}
                              title="Chuyển xuống"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingQuestion(q);
                                setQuestionModalOpen(true);
                              }}
                              title="Chỉnh sửa câu hỏi"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-100 transition cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteQuestion(q)}
                              title="Xóa câu hỏi"
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-100 transition cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: IMPORT CSV */}
        {activeTab === 'csv' && (
          <CsvImporter
            chapters={chapters}
            levels={levels}
            onImported={async () => {
              await loadStructure();
              await loadQuestionsForLevel(selectedLevelId);
            }}
          />
        )}

        {/* TAB 3: BÁO CÁO CHỈNH SỬA (DÙNG CHUNG VỚI ADMIN) */}
        {activeTab === 'logs' && <AuditLogViewer />}
      </main>

      {/* MODAL TẠO / SỬA CHƯƠNG */}
      {chapterModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl border-2 border-slate-200 shadow-xl p-6">
            <h3 className="text-lg font-extrabold text-slate-800 mb-4">
              {editingChapter ? 'Chỉnh sửa Chương' : 'Tạo Chương mới'}
            </h3>
            <form onSubmit={handleSaveChapter} className="flex flex-col gap-4">
              <div>
                <label className="block text-xs font-extrabold uppercase text-slate-500 mb-1.5">
                  Tên chương
                </label>
                <input
                  type="text"
                  required
                  value={chapTitle}
                  onChange={(e) => setChapTitle(e.target.value)}
                  placeholder="VD: Chương 4: Khoa học Vũ trụ"
                  className="w-full px-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-teal-500 outline-none font-bold text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase text-slate-500 mb-1.5">
                  Mô tả ngắn
                </label>
                <textarea
                  rows={2}
                  value={chapDesc}
                  onChange={(e) => setChapDesc(e.target.value)}
                  placeholder="Mô tả chủ đề của chương..."
                  className="w-full px-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-teal-500 outline-none font-medium text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setChapterModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-sm cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 text-white font-extrabold text-sm border-b-4 border-teal-800 cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : 'Lưu chương'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL TẠO / SỬA MÀN CHƠI */}
      {levelModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl border-2 border-slate-200 shadow-xl p-6">
            <h3 className="text-lg font-extrabold text-slate-800 mb-4">
              {editingLevel ? 'Chỉnh sửa Màn chơi' : 'Tạo Màn chơi mới'}
            </h3>
            <form onSubmit={handleSaveLevel} className="flex flex-col gap-4">
              <div>
                <label className="block text-xs font-extrabold uppercase text-slate-500 mb-1.5">
                  Thuộc chương
                </label>
                <select
                  value={lvlChapterId}
                  onChange={(e) => setLvlChapterId(Number(e.target.value))}
                  className="w-full px-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-teal-500 outline-none font-bold text-sm bg-white"
                >
                  {chapters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase text-slate-500 mb-1.5">
                  Tên màn chơi
                </label>
                <input
                  type="text"
                  required
                  value={lvlTitle}
                  onChange={(e) => setLvlTitle(e.target.value)}
                  placeholder="VD: Hệ Mặt Trời"
                  className="w-full px-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-teal-500 outline-none font-bold text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase text-slate-500 mb-1.5">
                  Điểm thưởng XP
                </label>
                <input
                  type="number"
                  min={5}
                  max={500}
                  step={5}
                  required
                  value={lvlXp}
                  onChange={(e) => setLvlXp(Number(e.target.value))}
                  className="w-full px-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-teal-500 outline-none font-bold text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLevelModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-sm cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 text-white font-extrabold text-sm border-b-4 border-teal-800 cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : 'Lưu màn chơi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL TẠO / SỬA CÂU HỎI */}
      <QuestionFormModal
        isOpen={questionModalOpen}
        initialQuestion={editingQuestion}
        saving={saving}
        onClose={() => setQuestionModalOpen(false)}
        onSubmit={handleSaveQuestion}
      />
    </div>
  );
}