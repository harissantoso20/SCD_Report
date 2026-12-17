import React from 'react';
import useAppStore from '../../store/useAppStore';

import { MapPin, Users, CheckCircle, TrendingUp, TableIcon, Paperclip } from '../Icons';
import EvidenceGallery from './EvidenceGallery';

/**
 * Merender teks Progress / Rencana Kerja menjadi daftar poin vertikal yang rapi & mudah dibaca.
 * Mendukung:
 * - Baris yang dipisahkan Enter (\n) -> otomatis diberi pointer bullet ke bawah
 * - Penomoran utama (1. / 2. / 3.)
 * - Sub-poin (- / • dengan spasi di awal atau berada di bawah penomoran utama)
 * - Data lama yang sempat tersimpan satu baris dengan pola "1. ... - ... 2. ..."
 */
function FormattedProgressList({ text, emptyText }) {
  const raw = typeof text === 'string' ? text.trim() : '';
  if (!raw || raw === '-') {
    return <p className="text-gray-400 italic">{emptyText}</p>;
  }

  // Pecah per baris Enter; jika data lama belum memiliki \n tapi punya pola "1. ... 2. ..." atau " : - ...", bantu rapikan otomatis
  let rawLines = raw.split(/\r?\n/);
  if (rawLines.length === 1) {
    rawLines = raw
      .replace(/\s+(?=\d+\.\s+[A-Za-z])/g, '\n')
      .replace(/([:\dA-Za-z])\s+-\s+(?=[A-Za-z])/g, '$1\n- ')
      .split(/\r?\n/);
  }

  const validLines = rawLines
    .map((line) => line.replace(/\s+$/, ''))
    .filter((line) => {
      const t = line.trim();
      return t.length > 0 && !/^([•\-*▪▸]|\d+[.)])$/.test(t);
    });

  if (validLines.length === 0) {
    return <p className="text-gray-400 italic">{emptyText}</p>;
  }

  const hasNumberedMainPoints = validLines.some((line) => /^\s*\d+[.)]\s+\S/.test(line));

  return (
    <ul className="space-y-1.5 not-italic">
      {validLines.map((line, idx) => {
        // 1. Poin bernomor (1. ..., 2. ...)
        const numMatch = line.match(/^\s*(\d+[.)])\s+(.+)$/);
        if (numMatch) {
          return (
            <li key={idx} className="flex items-start gap-2 text-gray-800">
              <span className="font-bold text-[#1e3a8a] shrink-0 min-w-[18px] leading-relaxed">
                {numMatch[1]}
              </span>
              <span className="leading-relaxed">{numMatch[2].trim()}</span>
            </li>
          );
        }

        // 2. Poin dengan simbol bullet / strip (•, -, *)
        const bulletMatch = line.match(/^(\s*)([•\-*▪▸])\s*(.+)$/);
        if (bulletMatch) {
          const [, leadingSpace, symbol, content] = bulletMatch;
          const isSubPoint =
            leadingSpace.length >= 2 || (hasNumberedMainPoints && symbol === '-');

          if (isSubPoint) {
            return (
              <li key={idx} className="flex items-start gap-2 pl-6 text-gray-700">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-400 mt-[8px] shrink-0"></span>
                <span className="leading-relaxed">{content.trim()}</span>
              </li>
            );
          }

          return (
            <li key={idx} className="flex items-start gap-2.5 text-gray-800">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1e3a8a] mt-[8px] shrink-0"></span>
              <span className="leading-relaxed">{content.trim()}</span>
            </li>
          );
        }

        // 3. Baris teks biasa (hasil tekan Enter) -> tampilkan dengan pointer bullet ke bawah
        return (
          <li key={idx} className="flex items-start gap-2.5 text-gray-800">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1e3a8a] mt-[8px] shrink-0"></span>
            <span className="leading-relaxed">{line.trim()}</span>
          </li>
        );
      })}
    </ul>
  );
}

export default function ProgramSummary() {
  const programContext = useAppStore((state) => state.programContext);
  const monthlyProgress = useAppStore((state) => state.monthlyProgress);

  return (
    <section className="bg-white rounded-md shadow-sm border border-gray-200 p-5 md:p-6">
      <h2 className="text-[14px] font-bold text-[#25326a] uppercase tracking-wider border-b border-gray-200 pb-2 mb-5 flex items-center gap-2">
        <TableIcon size={18} className="text-[#1e3a8a]" />
        RINGKASAN PROGRAM
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
        <div className="flex flex-col gap-5 border-r border-gray-100 pr-4">
          <div>
            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-widest mb-1.5 flex items-center gap-1.5"><MapPin size={14}/> LOKASI</p>
            <p className="text-[13px] font-semibold text-gray-800 leading-relaxed">{programContext?.location || "-"}</p>
          </div>
          <div>
            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-widest mb-1.5 flex items-center gap-1.5"><Users size={14}/> PENERIMA MANFAAT</p>
            <p className="text-[13px] font-semibold text-gray-800 leading-relaxed">{programContext?.beneficiaries || "-"}</p>
          </div>
        </div>

        <div className="flex flex-col gap-5 border-r border-gray-100 pr-4">
          <div>
            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-widest mb-1.5 flex items-center gap-1.5"><CheckCircle size={14}/> OBJEKTIF</p>
            <p className="text-[13px] font-medium text-gray-700 leading-relaxed text-justify">{programContext?.objective || "-"}</p>
          </div>
        </div>

        <div className="flex flex-col gap-5 border-r border-gray-100 pr-4">
          <div>
            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-widest mb-1.5 flex items-center gap-1.5"><CheckCircle size={14}/> KPI</p>
            <p className="text-[13px] font-medium text-gray-700 leading-relaxed text-justify whitespace-pre-wrap">{programContext?.kpi || "-"}</p>
          </div>
          <div>
            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-widest mb-1.5 flex items-center gap-1.5"><TrendingUp size={14}/> TPB/SDGS</p>
            <p className="text-[13px] font-semibold text-[#1e3a8a]">{programContext?.tpb || "-"}</p>
          </div>
        </div>

        <div className="flex flex-col gap-4 justify-center pl-2">
          <div className="bg-[#f8f9fa] p-4 rounded-md border border-gray-200 shadow-sm relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-[#1e3a8a]"></div>
            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-widest mb-1">ANGGARAN</p>
            <p className="text-[18px] font-extrabold text-[#1e3a8a] tracking-tight">{programContext?.budget_text || "-"}</p>
          </div>
          <div className="bg-[#f8f9fa] p-4 rounded-md border border-gray-200 shadow-sm relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-green-500"></div>
            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-widest mb-1">REALISASI BIAYA</p>
            <p className="text-[18px] font-extrabold text-green-600 tracking-tight">{monthlyProgress?.budget_realization_text || "-"}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8 pt-6 border-t border-gray-100">
        <div>
          <p className="text-[12px] font-bold text-[#25326a] uppercase tracking-wider mb-2">PROGRESS BULAN INI</p>
          <div className="bg-gray-50 p-4 rounded border border-gray-200 text-[13px] min-h-[80px]">
            <FormattedProgressList
              text={monthlyProgress?.past_month_realization}
              emptyText="Belum ada rekapan progress bulan ini."
            />
          </div>
        </div>
        <div>
          <p className="text-[12px] font-bold text-[#25326a] uppercase tracking-wider mb-2">RENCANA KERJA BULAN DEPAN</p>
          <div className="bg-gray-50 p-4 rounded border border-gray-200 text-[13px] min-h-[80px]">
            <FormattedProgressList
              text={monthlyProgress?.next_month_plan}
              emptyText="Belum ada rencana kerja bulan depan."
            />
          </div>
        </div>
      </div>

      <div>
        <p className="text-[14px] font-bold text-[#25326a] uppercase tracking-wider border-b border-gray-200 pb-2 mb-4 flex items-center gap-2">
          <Paperclip size={18} className="text-[#1e3a8a]" /> EVIDEN PROGRES (GALERI)
        </p>
        <EvidenceGallery />
      </div>
    </section>
  );
}
