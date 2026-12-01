'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { RefreshCw, ChevronLeft, ChevronRight, History } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { AuditLog } from '@/types/database';

const PAGE_SIZE = 25;

const TABLE_LABELS: Record<string, string> = {
  chapters: 'Chương',
  levels: 'Màn chơi',
  questions: 'Câu hỏi',
  profiles: 'Tài khoản',
};

const ACTION_BADGES: Record<string, { label: string; cls: string }> = {
  INSERT: { label: 'Thêm mới', cls: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
  UPDATE: { label: 'Chỉnh sửa', cls: 'bg-sky-100 text-sky-700 border-sky-200' },
  DELETE: { label: 'Xóa', cls: 'bg-rose-100 text-rose-700 border-rose-200' },
};

const FIELD_LABELS: Record<string, string> = {
  title: 'Tiêu đề',
  description: 'Mô tả',
  order_index: 'Thứ tự',
  xp_reward: 'Điểm XP',
  chapter_id: 'Mã chương',
  level_id: 'Mã màn',
  type: 'Loại câu hỏi',
  prompt: 'Câu hỏi',
  answer: 'Đáp án',
  hint_indices: 'Vị trí gợi ý',
  role: 'Vai trò',
  is_active: 'Trạng thái kích hoạt',
  username: 'Tên người dùng',
};

function formatVal(val: unknown): string {
  if (val === null || val === undefined) return '(trống)';
  if (typeof val === 'boolean') return val ? 'Đang bật' : 'Vô hiệu hóa';
  if (Array.isArray(val)) return `[${val.join(', ')}]`;
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

function getChangedEntries(log: AuditLog) {
  const ignoreKeys = new Set(['updated_at', 'created_at']);
  const oldObj = log.old_data || {};
  const newObj = log.new_data || {};

  if (log.action === 'INSERT') {
    return Object.entries(newObj)
      .filter(([k]) => !ignoreKeys.has(k) && k !== 'id')
      .map(([key, val]) => ({ key, oldVal: null, newVal: val }));
  }

  if (log.action === 'DELETE') {
    return Object.entries(oldObj)
      .filter(([k]) => !ignoreKeys.has(k) && k !== 'id')
      .map(([key, val]) => ({ key, oldVal: val, newVal: null }));
  }

  const keys = Array.from(new Set([...Object.keys(oldObj), ...Object.keys(newObj)]));
  return keys
    .filter((k) => !ignoreKeys.has(k))
    .filter((k) => JSON.stringify(oldObj[k]) !== JSON.stringify(newObj[k]))
    .map((key) => ({ key, oldVal: oldObj[key], newVal: newObj[key] }));
}

export default function AuditLogViewer() {
  const supabase = createClient();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [tableFilter, setTableFilter] = useState<string>('all');
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [actorQuery, setActorQuery] = useState<string>('');
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    let query = supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

    if (tableFilter !== 'all') query = query.eq('table_name', tableFilter);
    if (actionFilter !== 'all') query = query.eq('action', actionFilter);
    if (actorQuery.trim()) query = query.ilike('actor_name', `%${actorQuery.trim()}%`);

    const { data } = await query;
    const rows = (data as AuditLog[]) || [];
    setHasMore(rows.length > PAGE_SIZE);
    setLogs(rows.slice(0, PAGE_SIZE));
    setLoading(false);
  }, [supabase, tableFilter, actionFilter, actorQuery, page]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <div className="bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-6 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2.5">
          <History className="w-6 h-6 text-sky-600" />
          <div>
            <h2 className="text-lg font-extrabold text-slate-800">Báo cáo lịch sử chỉnh sửa</h2>
            <p className="text-xs text-slate-500 font-medium">
              Tự động ghi nhận mọi thao tác thêm, sửa, xóa và thay đổi phân quyền
            </p>
          </div>
        </div>

        <button
          onClick={fetchLogs}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Bộ lọc */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
        <input
          type="text"
          value={actorQuery}
          onChange={(e) => {
            setActorQuery(e.target.value);
            setPage(0);
          }}
          placeholder="Lọc theo tên người thực hiện..."
          className="px-3.5 py-2 rounded-xl border-2 border-slate-200 focus:border-sky-500 outline-none text-sm font-medium"
        />

        <select
          value={tableFilter}
          onChange={(e) => {
            setTableFilter(e.target.value);
            setPage(0);
          }}
          className="px-3.5 py-2 rounded-xl border-2 border-slate-200 focus:border-sky-500 outline-none text-sm font-bold text-slate-700 bg-white"
        >
          <option value="all">Tất cả đối tượng</option>
          <option value="chapters">Chương</option>
          <option value="levels">Màn chơi</option>
          <option value="questions">Câu hỏi</option>
          <option value="profiles">Tài khoản</option>
        </select>

        <select
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(0);
          }}
          className="px-3.5 py-2 rounded-xl border-2 border-slate-200 focus:border-sky-500 outline-none text-sm font-bold text-slate-700 bg-white"
        >
          <option value="all">Tất cả hành động</option>
          <option value="INSERT">Thêm mới</option>
          <option value="UPDATE">Chỉnh sửa</option>
          <option value="DELETE">Xóa</option>
        </select>
      </div>

      {/* Danh sách log */}
      {loading ? (
        <div className="py-12 text-center font-bold text-slate-400">Đang tải lịch sử...</div>
      ) : logs.length === 0 ? (
        <div className="py-12 text-center font-bold text-slate-400 border-2 border-dashed border-slate-200 rounded-2xl">
          Chưa có bản ghi lịch sử nào phù hợp bộ lọc.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {logs.map((log) => {
            const badge = ACTION_BADGES[log.action] || ACTION_BADGES.UPDATE;
            const changes = getChangedEntries(log);
            const timeStr = new Date(log.created_at).toLocaleString('vi-VN');

            return (
              <div
                key={log.id}
                className="p-4 rounded-2xl border-2 border-slate-100 bg-slate-50/70 hover:border-slate-200 transition"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2.5 py-0.5 text-xs font-extrabold rounded-lg border ${badge.cls}`}>
                      {badge.label}
                    </span>
                    <span className="px-2.5 py-0.5 text-xs font-bold rounded-lg bg-slate-200 text-slate-700">
                      {TABLE_LABELS[log.table_name] || log.table_name} #{log.record_id.slice(0, 8)}
                    </span>
                    <span className="text-sm font-extrabold text-slate-800">{log.actor_name}</span>
                  </div>
                  <span className="text-xs font-semibold text-slate-400">{timeStr}</span>
                </div>

                {changes.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-200/70 flex flex-col gap-1 text-xs">
                    {changes.map((c) => (
                      <div key={c.key} className="flex flex-wrap items-baseline gap-1.5">
                        <span className="font-bold text-slate-600">
                          {FIELD_LABELS[c.key] || c.key}:
                        </span>
                        {log.action === 'UPDATE' ? (
                          <>
                            <span className="line-through text-rose-500 bg-rose-50 px-1.5 py-0.5 rounded">
                              {formatVal(c.oldVal)}
                            </span>
                            <span className="text-slate-400 font-bold">→</span>
                            <span className="text-emerald-700 bg-emerald-50 font-semibold px-1.5 py-0.5 rounded">
                              {formatVal(c.newVal)}
                            </span>
                          </>
                        ) : log.action === 'INSERT' ? (
                          <span className="text-emerald-700 font-semibold">{formatVal(c.newVal)}</span>
                        ) : (
                          <span className="text-rose-600 font-semibold">{formatVal(c.oldVal)}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Phân trang */}
      <div className="mt-5 flex items-center justify-between">
        <button
          disabled={page === 0 || loading}
          onClick={() => setPage((p) => Math.max(0, p - 1))}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-xs font-bold text-slate-700 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          Trang trước
        </button>

        <span className="text-xs font-bold text-slate-500">Trang {page + 1}</span>

        <button
          disabled={!hasMore || loading}
          onClick={() => setPage((p) => p + 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-xs font-bold text-slate-700 cursor-pointer"
        >
          Trang sau
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}