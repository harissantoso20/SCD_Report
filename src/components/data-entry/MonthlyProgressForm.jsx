import React from 'react';
import { TrendingUp } from '../Icons';

function handleBulletKeyDown(e, fieldKey, value, setMonthlyState) {
  if (e.key !== 'Enter' || e.shiftKey) return;

  e.preventDefault();
  const textarea = e.target;
  const text = value || '';
  const start = textarea.selectionStart ?? text.length;
  const end = textarea.selectionEnd ?? text.length;

  const beforeCursor = text.slice(0, start);
  const afterCursor = text.slice(end);

  const lineStartIdx = beforeCursor.lastIndexOf('\n') + 1;
  const currentLine = beforeCursor.slice(lineStartIdx);

  // 1. Lanjutkan penomoran jika baris diawali angka (1. ..., 2. ...)
  const numMatch = currentLine.match(/^(\s*)(\d+)([.)])\s*(.*)$/);
  if (numMatch) {
    const [, indent, numStr, sep, content] = numMatch;
    if (!content.trim()) {
      const updated = text.slice(0, lineStartIdx) + afterCursor;
      setMonthlyState((prev) => ({ ...prev, [fieldKey]: updated }));
      requestAnimationFrame(() => {
        textarea.selectionStart = textarea.selectionEnd = lineStartIdx;
      });
      return;
    }
    const nextPrefix = `\n${indent}${Number(numStr) + 1}${sep} `;
    const updated = beforeCursor + nextPrefix + afterCursor;
    const nextPos = beforeCursor.length + nextPrefix.length;
    setMonthlyState((prev) => ({ ...prev, [fieldKey]: updated }));
    requestAnimationFrame(() => {
      textarea.selectionStart = textarea.selectionEnd = nextPos;
    });
    return;
  }

  // 2. Lanjutkan bullet / sub-bullet (•, -, *)
  const bulletMatch = currentLine.match(/^(\s*)([•\-*▪▸])\s*(.*)$/);
  if (bulletMatch) {
    const [, indent, bulletChar, content] = bulletMatch;
    if (!content.trim()) {
      const updated = text.slice(0, lineStartIdx) + afterCursor;
      setMonthlyState((prev) => ({ ...prev, [fieldKey]: updated }));
      requestAnimationFrame(() => {
        textarea.selectionStart = textarea.selectionEnd = lineStartIdx;
      });
      return;
    }
    const normalizedBullet = bulletChar === '*' ? '•' : bulletChar;
    const nextPrefix = `\n${indent}${normalizedBullet} `;
    const updated = beforeCursor + nextPrefix + afterCursor;
    const nextPos = beforeCursor.length + nextPrefix.length;
    setMonthlyState((prev) => ({ ...prev, [fieldKey]: updated }));
    requestAnimationFrame(() => {
      textarea.selectionStart = textarea.selectionEnd = nextPos;
    });
    return;
  }

  // 3. Teks biasa -> tambahkan "• " pada baris saat ini & buat baris baru "\n• " di bawahnya
  if (currentLine.trim().length > 0) {
    const updatedBefore = text.slice(0, lineStartIdx) + '• ' + currentLine;
    const nextPrefix = '\n• ';
    const updated = updatedBefore + nextPrefix + afterCursor;
    const nextPos = updatedBefore.length + nextPrefix.length;
    setMonthlyState((prev) => ({ ...prev, [fieldKey]: updated }));
    requestAnimationFrame(() => {
      textarea.selectionStart = textarea.selectionEnd = nextPos;
    });
    return;
  }

  // 4. Baris kosong -> mulai dengan "• "
  const insertPrefix = start === 0 ? '• ' : '\n• ';
  const updated = beforeCursor + insertPrefix + afterCursor;
  const nextPos = beforeCursor.length + insertPrefix.length;
  setMonthlyState((prev) => ({ ...prev, [fieldKey]: updated }));
  requestAnimationFrame(() => {
    textarea.selectionStart = textarea.selectionEnd = nextPos;
  });
}

function cleanupTrailingEmptyBullet(fieldKey, value, setMonthlyState) {
  if (!value) return;
  const cleaned = value.replace(/(?:^|\n)\s*(?:[•\-*▪▸]|\d+[.)])\s*$/, '');
  if (cleaned !== value) {
    setMonthlyState((prev) => ({ ...prev, [fieldKey]: cleaned }));
  }
}

export default function MonthlyProgressForm({ monthLabels, monthlyState, setMonthlyState }) {
  return (
    <section className="border border-gray-200 rounded-md p-5 bg-white shadow-sm">
      <div className="flex flex-col md:flex-row justify-between items-end border-b border-gray-200 pb-3 mb-5 gap-5">
        <h2 className="text-[14px] font-bold text-[#25326a] uppercase flex gap-2">
          <TrendingUp size={18} className="text-[#1e3a8a]" />
          Progres Bulanan
        </h2>
        <div className="w-full md:w-[30%]">
          <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Realisasi Anggaran</label>
          <div className="relative">
            <span className="absolute left-3 top-2 text-[13px] font-bold">Rp.</span>
            <input
              type="text"
              className="w-full border border-gray-300 rounded-sm py-2 pl-9 pr-3 text-[13px] focus:ring-[#1e3a8a]"
              value={monthlyState.budget_realization_text}
              onChange={(e) =>
                setMonthlyState((prev) => ({ ...prev, budget_realization_text: e.target.value }))
              }
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-5">
        <div>
          <label className="block text-[13px] font-bold mb-1.5">
            Progress Bulan Ini ({monthLabels.current})
          </label>
          <textarea
            className="w-full border border-gray-300 rounded-sm p-3 text-[13px] min-h-[120px] leading-relaxed"
            value={monthlyState.past_month_realization}
            onChange={(e) =>
              setMonthlyState((prev) => ({ ...prev, past_month_realization: e.target.value }))
            }
            onKeyDown={(e) =>
              handleBulletKeyDown(
                e,
                'past_month_realization',
                monthlyState.past_month_realization,
                setMonthlyState
              )
            }
            onBlur={() =>
              cleanupTrailingEmptyBullet(
                'past_month_realization',
                monthlyState.past_month_realization,
                setMonthlyState
              )
            }
          />
        </div>

        <div>
          <label className="block text-[13px] font-bold mb-1.5">
            Rencana Kerja Bulan Depan ({monthLabels.next})
          </label>
          <textarea
            className="w-full border border-gray-300 rounded-sm p-3 text-[13px] min-h-[120px] leading-relaxed"
            value={monthlyState.next_month_plan}
            onChange={(e) =>
              setMonthlyState((prev) => ({ ...prev, next_month_plan: e.target.value }))
            }
            onKeyDown={(e) =>
              handleBulletKeyDown(
                e,
                'next_month_plan',
                monthlyState.next_month_plan,
                setMonthlyState
              )
            }
            onBlur={() =>
              cleanupTrailingEmptyBullet(
                'next_month_plan',
                monthlyState.next_month_plan,
                setMonthlyState
              )
            }
          />
        </div>
      </div>
    </section>
  );
}
