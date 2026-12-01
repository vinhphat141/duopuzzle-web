'use client';

import React, { useMemo, useState } from 'react';
import Papa from 'papaparse';
import {
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Chapter, Level, QuestionType } from '@/types/database';
import { normalizeVnText } from '@/components/teacher/QuestionFormModal';

interface CsvImporterProps {
  chapters: Chapter[];
  levels: Level[];
  onImported: () => Promise<void>;
}

interface ParsedRow {
  rowNumber: number;
  levelId: number | null;
  levelLabel: string;
  type: QuestionType | null;
  prompt: string;
  answer: string;
  hintIndices: number[];
  errors: string[];
}

function parseHintIndices(raw: string | undefined, answer: string, type: QuestionType | null): number[] {
  if (type !== 'letter_boxes') return [];
  const normChars = Array.from(normalizeVnText(answer));
  const cleaned = (raw || '').trim();

  if (!cleaned) {
    const firstIdx = normChars.findIndex((c) => c !== ' ' && c !== '-');
    return firstIdx >= 0 ? [firstIdx] : [];
  }

  const nums = cleaned
    .split(/[;|,\s]+/)
    .map((s) => Number(s.trim()))
    .filter(
      (n) =>
        Number.isInteger(n) &&
        n >= 0 &&
        n < normChars.length &&
        normChars[n] !== ' ' &&
        normChars[n] !== '-'
    );

  return Array.from(new Set(nums)).sort((a, b) => a - b);
}

export default function CsvImporter({ chapters, levels, onImported }: CsvImporterProps) {
  const supabase = createClient();
  const [importMode, setImportMode] = useState<'single_level' | 'by_column'>('single_level');
  const [targetLevelId, setTargetLevelId] = useState<number>(levels[0]?.id ?? 0);
  const [fileName, setFileName] = useState<string>('');
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [resultMsg, setResultMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const levelMap = useMemo(() => {
    const map = new Map<number, Level>();
    levels.forEach((l) => map.set(l.id, l));
    return map;
  }, [levels]);

  const effectiveTargetLevelId = levelMap.has(targetLevelId)
    ? targetLevelId
    : (levels[0]?.id ?? 0);

  const handleDownloadTemplate = () => {
    let csvContent = '';
    if (importMode === 'single_level') {
      csvContent = [
        'type,prompt,answer,hint_indices',
        'letter_boxes,"Thành phố ngàn hoa của tỉnh Lâm Đồng?",Đà Lạt,0;3',
        'fill_blank,"Thủ đô của Việt Nam là ___.",Hà Nội,',
      ].join('\r\n');
    } else {
      const sampleId = effectiveTargetLevelId || 1;
      csvContent = [
        'level_id,type,prompt,answer,hint_indices',
        `${sampleId},letter_boxes,"Thành phố ngàn hoa của tỉnh Lâm Đồng?",Đà Lạt,0;3`,
        `${sampleId},fill_blank,"Thủ đô của Việt Nam là ___.",Hà Nội,`,
      ].join('\r\n');
    }

    // Thêm UTF-8 BOM (\uFEFF) để Excel trên Windows mở đúng tiếng Việt có dấu
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download =
      importMode === 'single_level'
        ? 'mau_cau_hoi_1_man.csv'
        : 'mau_cau_hoi_nhieu_man.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setResultMsg(null);

    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.replace(/^\uFEFF/, '').trim().toLowerCase(),
      complete: (results) => {
        const rows: ParsedRow[] = results.data.map((raw, idx) => {
          const errors: string[] = [];
          const rawType = (raw.type || '').trim().toLowerCase();
          const type: QuestionType | null =
            rawType === 'letter_boxes' || rawType === 'fill_blank' ? rawType : null;

          if (!type) {
            errors.push('Cột type phải là "letter_boxes" hoặc "fill_blank"');
          }

          const prompt = (raw.prompt || '').trim();
          const answer = (raw.answer || '').trim();

          if (!prompt) errors.push('Thiếu câu hỏi (prompt)');
          if (!answer) errors.push('Thiếu đáp án (answer)');
          if (type === 'fill_blank' && prompt && !prompt.includes('___')) {
            errors.push('Câu fill_blank thiếu chuỗi "___"');
          }

          let resolvedLevelId: number | null = null;
          if (importMode === 'single_level') {
            resolvedLevelId = effectiveTargetLevelId || null;
            if (!resolvedLevelId || !levelMap.has(resolvedLevelId)) {
              errors.push('Chưa chọn màn chơi đích hợp lệ');
            }
          } else {
            const parsedId = Number((raw.level_id || '').trim());
            if (!Number.isInteger(parsedId) || !levelMap.has(parsedId)) {
              errors.push(`Mã level_id "${raw.level_id || ''}" không tồn tại`);
            } else {
              resolvedLevelId = parsedId;
            }
          }

          const lvlObj = resolvedLevelId ? levelMap.get(resolvedLevelId) : undefined;
          const hintIndices = parseHintIndices(raw.hint_indices, answer, type);

          return {
            rowNumber: idx + 2,
            levelId: resolvedLevelId,
            levelLabel: lvlObj ? `#${lvlObj.id} ${lvlObj.title}` : 'Không hợp lệ',
            type,
            prompt,
            answer,
            hintIndices,
            errors,
          };
        });

        setParsedRows(rows);
      },
      error: (err) => {
        setResultMsg({ type: 'error', text: `Lỗi đọc file CSV: ${err.message}` });
      },
    });

    // Reset input để có thể chọn lại cùng 1 file sau khi sửa
    e.target.value = '';
  };

  const validRows = parsedRows.filter((r) => r.errors.length === 0);
  const errorCount = parsedRows.length - validRows.length;

  const handleConfirmImport = async () => {
    if (validRows.length === 0) return;
    setImporting(true);
    setResultMsg(null);

    try {
      const uniqueLevelIds = Array.from(
        new Set(validRows.map((r) => r.levelId!).filter(Boolean))
      );

      // Lấy order_index lớn nhất hiện tại của từng màn để đánh số tiếp nối
      const { data: existingQs, error: fetchErr } = await supabase
        .from('questions')
        .select('level_id, order_index')
        .in('level_id', uniqueLevelIds);

      if (fetchErr) throw fetchErr;

      const maxOrderByLevel = new Map<number, number>();
      (existingQs || []).forEach((q: { level_id: number; order_index: number }) => {
        const cur = maxOrderByLevel.get(q.level_id) ?? 0;
        if (q.order_index > cur) maxOrderByLevel.set(q.level_id, q.order_index);
      });

      const payload = validRows.map((row) => {
        const lvlId = row.levelId!;
        const nextOrder = (maxOrderByLevel.get(lvlId) ?? 0) + 1;
        maxOrderByLevel.set(lvlId, nextOrder);

        return {
          level_id: lvlId,
          type: row.type!,
          prompt: row.prompt,
          answer: row.answer,
          hint_indices: row.hintIndices,
          order_index: nextOrder,
        };
      });

      const { error: insertErr } = await supabase.from('questions').insert(payload);
      if (insertErr) throw insertErr;

      setResultMsg({
        type: 'success',
        text: `Đã nạp thành công ${payload.length} câu hỏi vào hệ thống!`,
      });
      setParsedRows([]);
      setFileName('');
      await onImported();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi không xác định khi nạp dữ liệu';
      setResultMsg({ type: 'error', text: msg });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-6 shadow-sm flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <FileSpreadsheet className="w-7 h-7 text-teal-600 shrink-0" />
          <div>
            <h2 className="text-lg font-extrabold text-slate-800">Nạp hàng loạt câu hỏi từ CSV</h2>
            <p className="text-xs text-slate-500 font-medium">
              File mẫu đã tích hợp UTF-8 BOM giúp mở và gõ tiếng Việt trực tiếp trên Excel không lỗi font.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200 font-extrabold text-xs transition cursor-pointer self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          <span>Tải file CSV mẫu</span>
        </button>
      </div>

      {/* Chọn chế độ nạp */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="flex flex-col gap-2">
          <label className="text-xs font-extrabold uppercase text-slate-500">
            Chế độ gắn Màn chơi
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setImportMode('single_level');
                setParsedRows([]);
              }}
              className={`flex-1 py-2.5 px-3 rounded-xl border-2 text-xs font-extrabold transition cursor-pointer ${
                importMode === 'single_level'
                  ? 'border-teal-500 bg-teal-50 text-teal-800'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Nạp vào 1 màn chọn sẵn
            </button>
            <button
              type="button"
              onClick={() => {
                setImportMode('by_column');
                setParsedRows([]);
              }}
              className={`flex-1 py-2.5 px-3 rounded-xl border-2 text-xs font-extrabold transition cursor-pointer ${
                importMode === 'by_column'
                  ? 'border-teal-500 bg-teal-50 text-teal-800'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Đọc cột level_id trong CSV
            </button>
          </div>
        </div>

        {importMode === 'single_level' && (
          <div className="flex flex-col gap-2">
            <label className="text-xs font-extrabold uppercase text-slate-500">
              Chọn màn chơi đích
            </label>
            <select
              value={effectiveTargetLevelId}
              onChange={(e) => {
                setTargetLevelId(Number(e.target.value));
                setParsedRows([]);
              }}
              className="px-3.5 py-2.5 rounded-xl border-2 border-slate-200 focus:border-teal-500 outline-none text-sm font-bold text-slate-700 bg-white"
            >
              {chapters.map((chap) => {
                const chapLevels = levels.filter((l) => l.chapter_id === chap.id);
                if (chapLevels.length === 0) return null;
                return (
                  <optgroup key={chap.id} label={chap.title}>
                    {chapLevels.map((lvl) => (
                      <option key={lvl.id} value={lvl.id}>
                        [ID {lvl.id}] {lvl.title}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
          </div>
        )}
      </div>

      {/* Khu vực chọn file */}
      <label className="border-2 border-dashed border-slate-300 hover:border-teal-500 hover:bg-teal-50/30 rounded-2xl p-8 flex flex-col items-center justify-center gap-2 text-center transition cursor-pointer">
        <Upload className="w-8 h-8 text-teal-600" />
        <p className="font-extrabold text-sm text-slate-700">
          {fileName ? `Đã chọn file: ${fileName}` : 'Bấm để chọn file .CSV từ máy tính'}
        </p>
        <p className="text-xs text-slate-400 font-medium">
          Cột <code>hint_indices</code> có thể để trống (mặc định gợi ý chữ đầu) hoặc phân tách bằng dấu chấm phẩy (VD: <code>0;3</code>)
        </p>
        <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
      </label>

      {resultMsg && (
        <div
          className={`p-4 rounded-2xl border-2 text-sm font-bold flex items-center gap-2.5 ${
            resultMsg.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
              : 'bg-rose-50 border-rose-300 text-rose-700'
          }`}
        >
          {resultMsg.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0" />
          )}
          <span>{resultMsg.text}</span>
        </div>
      )}

      {/* Bảng xem trước & kiểm tra lỗi */}
      {parsedRows.length > 0 && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <div className="flex flex-wrap items-center gap-3 text-sm font-extrabold">
              <span className="text-slate-700">Tổng số dòng: {parsedRows.length}</span>
              <span className="text-emerald-600">Hợp lệ: {validRows.length}</span>
              {errorCount > 0 && <span className="text-rose-600">Lỗi (sẽ bỏ qua): {errorCount}</span>}
            </div>

            <button
              type="button"
              disabled={importing || validRows.length === 0}
              onClick={handleConfirmImport}
              className="px-5 py-2.5 rounded-2xl bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 text-white font-extrabold text-xs sm:text-sm border-b-4 border-teal-800 transition cursor-pointer"
            >
              {importing
                ? 'ĐANG NẠP DỮ LIỆU...'
                : `XÁC NHẬN NẠP ${validRows.length} CÂU HỢP LỆ`}
            </button>
          </div>

          <div className="overflow-x-auto border-2 border-slate-200 rounded-2xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-extrabold uppercase">
                <tr>
                  <th className="py-2.5 px-3">Dòng</th>
                  <th className="py-2.5 px-3">Màn chơi</th>
                  <th className="py-2.5 px-3">Loại</th>
                  <th className="py-2.5 px-3">Câu hỏi</th>
                  <th className="py-2.5 px-3">Đáp án</th>
                  <th className="py-2.5 px-3">Gợi ý</th>
                  <th className="py-2.5 px-3">Kiểm tra</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {parsedRows.map((row) => {
                  const hasErr = row.errors.length > 0;
                  return (
                    <tr key={row.rowNumber} className={hasErr ? 'bg-rose-50/70' : 'bg-white'}>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-400">
                        {row.rowNumber}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-700 whitespace-nowrap">
                        {row.levelLabel}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600">
                        {row.type || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-800 max-w-[240px] truncate">
                        {row.prompt || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-800">
                        {row.answer || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-teal-700">
                        {row.type === 'letter_boxes' ? `[${row.hintIndices.join(',')}]` : '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        {hasErr ? (
                          <span className="text-rose-600 font-bold">{row.errors.join('; ')}</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-600 font-extrabold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Hợp lệ
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}