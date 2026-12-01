'use client';

import React, { useEffect, useRef, useState } from 'react';
import { X, AlertTriangle, Plus, RotateCcw } from 'lucide-react';
import { Question, QuestionType } from '@/types/database';

export function normalizeVnText(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase();
}

export interface QuestionFormPayload {
  type: QuestionType;
  prompt: string;
  answer: string;
  hint_indices: number[];
}

interface QuestionFormModalProps {
  isOpen: boolean;
  initialQuestion: Question | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (payload: QuestionFormPayload) => Promise<void>;
}

export default function QuestionFormModal({
  isOpen,
  initialQuestion,
  saving,
  onClose,
  onSubmit,
}: QuestionFormModalProps) {
  const [type, setType] = useState<QuestionType>('letter_boxes');
  const [prompt, setPrompt] = useState('');
  const [answer, setAnswer] = useState('');
  const [hintIndices, setHintIndices] = useState<number[]>([0]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const promptRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialQuestion) {
      setType(initialQuestion.type);
      setPrompt(initialQuestion.prompt);
      setAnswer(initialQuestion.answer);
      setHintIndices(initialQuestion.hint_indices || []);
    } else {
      setType('letter_boxes');
      setPrompt('');
      setAnswer('');
      setHintIndices([0]);
    }
    setErrorMsg(null);
  }, [isOpen, initialQuestion]);

  if (!isOpen) return null;

  const normalizedChars = Array.from(normalizeVnText(answer));

  const validHintIndices = hintIndices.filter(
    (idx) =>
      idx >= 0 &&
      idx < normalizedChars.length &&
      normalizedChars[idx] !== ' ' &&
      normalizedChars[idx] !== '-'
  );

  const toggleHintIndex = (idx: number) => {
    if (normalizedChars[idx] === ' ' || normalizedChars[idx] === '-') return;
    setHintIndices((prev) => {
      const cleaned = prev.filter((i) => i < normalizedChars.length);
      if (cleaned.includes(idx)) {
        return cleaned.filter((i) => i !== idx);
      }
      return [...cleaned, idx].sort((a, b) => a - b);
    });
  };

  const handleInsertBlank = () => {
    const el = promptRef.current;
    if (!el) {
      setPrompt((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}___`);
      return;
    }

    const start = el.selectionStart ?? prompt.length;
    const end = el.selectionEnd ?? prompt.length;
    const updated = `${prompt.slice(0, start)}___${prompt.slice(end)}`;
    setPrompt(updated);

    requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + 3;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPrompt = prompt.trim();
    const cleanAnswer = answer.trim();

    if (!cleanPrompt) {
      setErrorMsg('Vui lòng nhập nội dung câu hỏi.');
      return;
    }
    if (!cleanAnswer) {
      setErrorMsg('Vui lòng nhập đáp án.');
      return;
    }
    if (type === 'fill_blank' && !cleanPrompt.includes('___')) {
      setErrorMsg('Câu hỏi dạng Điền từ bắt buộc phải có chuỗi "___" (3 dấu gạch dưới).');
      return;
    }

    setErrorMsg(null);
    await onSubmit({
      type,
      prompt: cleanPrompt,
      answer: cleanAnswer,
      hint_indices: type === 'letter_boxes' ? validHintIndices : [],
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-2xl rounded-3xl border-2 border-slate-200 shadow-xl overflow-hidden my-auto">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-lg font-extrabold text-slate-800">
            {initialQuestion ? `Chỉnh sửa câu hỏi #${initialQuestion.id}` : 'Thêm câu hỏi mới'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="p-6 flex flex-col gap-5 max-h-[82vh] overflow-y-auto">
          {/* Chọn chế độ câu hỏi */}
          <div>
            <label className="block text-xs font-extrabold uppercase text-slate-500 mb-2">
              Loại câu hỏi
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setType('letter_boxes')}
                className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer ${
                  type === 'letter_boxes'
                    ? 'border-teal-500 bg-teal-50 text-teal-900'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                }`}
              >
                <p className="font-extrabold text-sm">Ô chữ cái (Letter Boxes)</p>
                <p className="text-xs opacity-80 mt-0.5">Gõ từng chữ cái vào các ô vuông</p>
              </button>

              <button
                type="button"
                onClick={() => setType('fill_blank')}
                className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer ${
                  type === 'fill_blank'
                    ? 'border-sky-500 bg-sky-50 text-sky-900'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                }`}
              >
                <p className="font-extrabold text-sm">Điền vào chỗ trống (Fill Blank)</p>
                <p className="text-xs opacity-80 mt-0.5">Điền từ còn thiếu thay cho ___</p>
              </button>
            </div>
          </div>

          {/* Nội dung câu hỏi */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-extrabold uppercase text-slate-500">
                Nội dung câu hỏi / Gợi ý
              </label>
              {type === 'fill_blank' && (
                <button
                  type="button"
                  onClick={handleInsertBlank}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-100 hover:bg-sky-200 text-sky-700 text-xs font-extrabold transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Chèn ___</span>
                </button>
              )}
            </div>

            <textarea
              ref={promptRef}
              rows={3}
              required
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                type === 'letter_boxes'
                  ? 'VD: Thành phố ngàn hoa nổi tiếng của tỉnh Lâm Đồng?'
                  : 'VD: Thủ đô của nước Việt Nam là ___.'
              }
              className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-teal-500 outline-none font-medium text-sm text-slate-800"
            />

            {type === 'fill_blank' && prompt.trim().length > 0 && !prompt.includes('___') && (
              <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs font-bold text-amber-800">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Chưa có chuỗi <code>___</code> trong câu hỏi. Hãy bấm nút &quot;Chèn ___&quot; ở trên.</span>
              </div>
            )}
          </div>

          {/* Đáp án chuẩn */}
          <div>
            <label className="block text-xs font-extrabold uppercase text-slate-500 mb-2">
              Đáp án chuẩn (Có thể gõ tiếng Việt có dấu)
            </label>
            <input
              type="text"
              required
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="VD: Đà Lạt"
              className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-teal-500 outline-none font-bold text-slate-800"
            />
          </div>

          {/* Live Preview chọn ô gợi ý cho letter_boxes */}
          {type === 'letter_boxes' && (
            <div className="p-4 rounded-2xl bg-slate-50 border-2 border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <p className="text-xs font-extrabold uppercase text-slate-600">
                    Xem trước ô chữ &amp; Bấm vào ô để chọn gợi ý
                  </p>
                  <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                    Ô màu xanh sẽ hiện sẵn chữ cái cho người chơi. Đang chọn:{' '}
                    <span className="font-mono font-bold text-teal-700">
                      [{validHintIndices.join(', ')}]
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const firstCharIdx = normalizedChars.findIndex(
                        (c) => c !== ' ' && c !== '-'
                      );
                      setHintIndices(firstCharIdx >= 0 ? [firstCharIdx] : []);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-bold text-slate-600 cursor-pointer"
                  >
                    Chỉ chữ đầu
                  </button>
                  <button
                    type="button"
                    onClick={() => setHintIndices([])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-bold text-slate-600 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Bỏ hết</span>
                  </button>
                </div>
              </div>

              {normalizedChars.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-4 text-center">
                  Nhập đáp án ở trên để hiển thị các ô chữ cái xem trước...
                </p>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-1.5 py-2">
                  {normalizedChars.map((ch, idx) => {
                    if (ch === ' ') {
                      return <div key={idx} className="w-4 h-10" title="Khoảng trắng" />;
                    }
                    if (ch === '-') {
                      return (
                        <span key={idx} className="px-1 font-black text-slate-400 select-none">
                          -
                        </span>
                      );
                    }

                    const isHint = validHintIndices.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => toggleHintIndex(idx)}
                        title={`Vị trí ${idx} — bấm để ${isHint ? 'tắt' : 'bật'} gợi ý`}
                        className={`w-10 h-11 rounded-xl border-2 border-b-4 font-extrabold text-base flex flex-col items-center justify-center transition cursor-pointer select-none ${
                          isHint
                            ? 'bg-teal-100 border-teal-500 text-teal-800 shadow-xs'
                            : 'bg-white border-slate-300 text-slate-400 hover:border-teal-400 hover:text-slate-700'
                        }`}
                      >
                        <span>{ch}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <p className="text-sm font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-2xl font-bold text-sm text-slate-600 bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-2xl font-extrabold text-sm text-white bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 border-b-4 border-teal-800 transition cursor-pointer"
            >
              {saving ? 'ĐANG LƯU...' : initialQuestion ? 'CẬP NHẬT CÂU HỎI' : 'THÊM CÂU HỎI'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}