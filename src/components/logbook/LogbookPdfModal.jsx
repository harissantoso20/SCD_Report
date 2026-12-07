import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, FileText, Camera } from 'lucide-react';
import logoPTBA from '../../assets/logo/logo-ptba.png';
import logoMoraFlat from '../../assets/logo/logo-mora-flat.png';
import EvidenceImage from '../common/EvidenceImage';

const formatTime24 = (val) => {
  if (!val) return '';
  const parts = val.toString().split(':');
  if (parts.length >= 2) {
    return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
  }
  return val;
};

const INDO_MONTH_NAMES = {
  '01': 'Januari', '02': 'Februari', '03': 'Maret', '04': 'April',
  '05': 'Mei', '06': 'Juni', '07': 'Juli', '08': 'Agustus',
  '09': 'September', '10': 'Oktober', '11': 'November', '12': 'Desember'
};

const formatPeriodLabel = (month, year) => {
  if (month === 'all' && year === 'all') return 'Seluruh Periode';
  const monthName = INDO_MONTH_NAMES[month] || month;
  if (month !== 'all' && year !== 'all') return `${monthName} ${year}`;
  if (month !== 'all') return `Bulan ${monthName}`;
  return `Tahun ${year}`;
};

export default function LogbookPdfModal({
  isOpen,
  onClose,
  records = [],
  selectedProgram = 'all',
  selectedCategory = 'Semua Kategori',
  selectedPic = 'all',
  selectedMonth = 'all',
  selectedYear = 'all'
}) {
  const reportRef = useRef(null);
  const [includePhotos, setIncludePhotos] = useState(true);

  if (!isOpen) return null;

  const total = records.length;

  const handlePrint = () => {
    window.print();
  };

  const currentDateFormatted = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-slate-900/80 backdrop-blur-sm flex flex-col items-center justify-start p-2 sm:p-4 md:p-6 overflow-y-auto print:p-0 print:bg-white print:static print:block print:overflow-visible print:h-auto">
      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 6mm;
          }
          html, body {
            height: auto !important;
            overflow: visible !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          #logbook-report-document {
            width: 100% !important;
            max-width: none !important;
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
          }
          .logbook-print-table {
            width: 100% !important;
            border-collapse: collapse !important;
          }
          .logbook-print-table thead {
            display: table-header-group;
          }
          .logbook-record-group {
            break-inside: auto !important;
            page-break-inside: auto !important;
          }
          .logbook-work-row {
            break-inside: auto !important;
            page-break-inside: auto !important;
          }
          .logbook-evidence-row,
          .logbook-photo-card {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .logbook-appendix-page {
            break-before: page !important;
            page-break-before: always !important;
          }
        }
      `}</style>

      {/* Top Action Bar (Hidden when printed) */}
      <div className="w-full max-w-[1400px] bg-white border border-slate-200 rounded-t-xl px-5 py-3 flex items-center justify-between shadow-md mb-0 print:hidden">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-blue-50 text-[#1e3a8a] rounded-lg">
            <FileText size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-extrabold text-[#1e3a8a]">Pratinjau Cetak / Ekspor PDF Log Book</h3>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 rounded">
                Landscape
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium">
              {selectedProgram === 'all' ? 'Seluruh Program SCD' : selectedProgram} · Total {total} Kegiatan
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <label className="hidden sm:flex items-center gap-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200/80 px-3 py-1.5 rounded-lg cursor-pointer select-none transition-colors">
            <input
              type="checkbox"
              checked={includePhotos}
              onChange={(e) => setIncludePhotos(e.target.checked)}
              className="rounded border-slate-300 text-[#1e3a8a] focus:ring-[#1e3a8a] cursor-pointer"
            />
            <Camera size={13} className="text-[#1e3a8a]" />
            <span>Tampilkan Foto Eviden</span>
          </label>
          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-lg text-xs font-bold shadow-sm transition-all cursor-pointer"
          >
            <Printer size={15} />
            <span>Cetak / Simpan PDF (Landscape)</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            title="Tutup"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      {/* Printable Report Document Body */}
      <div
        ref={reportRef}
        id="logbook-report-document"
        className="w-full max-w-[1400px] bg-white border border-slate-200 border-t-0 print:border-none rounded-b-xl print:rounded-none p-6 sm:p-8 shadow-xl print:shadow-none text-slate-800 font-sans print:p-0 print:w-full print:max-w-none"
      >
        {/* Header Kop Dokumen */}
        <div className="border-b-2 border-[#1e3a8a] pb-4 print:pb-2 mb-4 print:mb-2 flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <img src={logoPTBA} alt="Logo PTBA" className="h-12 md:h-14 print:h-10 w-auto object-contain" />
            <img src={logoMoraFlat} alt="Logo MORA SCD" className="h-11 md:h-13 print:h-9 w-auto object-contain" />
            <div className="border-l-2 border-slate-300 pl-3">
              <h2 className="text-sm sm:text-base font-black text-[#1e3a8a] uppercase tracking-tight">
                JURNAL LOG BOOK KEGIATAN OPERASIONAL
              </h2>
              <p className="text-xs text-slate-600 font-bold">
                MORA SCD · SUSTAINABLE COMMUNITY DEVELOPMENT · PT BUKIT ASAM (PERSERO) TBK
              </p>
            </div>
          </div>
          <div className="text-right">
            <span className="px-2.5 py-1 bg-blue-50 border border-blue-200 text-[#1e3a8a] text-[10px] font-bold rounded uppercase tracking-wider block mb-1">
              Dokumen Resmi PIC
            </span>
            <p className="text-[10px] text-slate-500 font-medium">
              Tanggal Cetak: <span className="font-semibold text-slate-700">{currentDateFormatted}</span>
            </p>
          </div>
        </div>

        {/* Filter & Scope Metadata */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 print:p-2 mb-4 print:mb-2 text-xs grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Program:</span>
            <span className="font-bold text-[#1e3a8a]">{selectedProgram === 'all' ? 'Semua Program' : selectedProgram}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Kategori Aktivitas:</span>
            <span className="font-semibold text-slate-700">{selectedCategory}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">PIC Lapangan:</span>
            <span className="font-semibold text-slate-700">{selectedPic === 'all' ? 'Semua PIC' : selectedPic}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Periode:</span>
            <span className="font-semibold text-slate-700">{formatPeriodLabel(selectedMonth, selectedYear)}</span>
          </div>
        </div>

        {/* Ringkasan Statistik */}
        <div className="flex items-center justify-between bg-blue-50/50 border border-blue-200/60 rounded-lg px-4 py-2 print:py-1.5 mb-4 print:mb-2.5 text-xs page-break-inside-avoid">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#1e3a8a]">Total Kegiatan Tercatat:</span>
            <span className="px-2 py-0.5 rounded bg-[#1e3a8a] text-white font-extrabold text-xs">{total} Kegiatan</span>
          </div>
          <div className="text-slate-500 text-[11px] font-medium">
            Dokumen Jurnal Kegiatan PIC Lapangan
          </div>
        </div>

        {/* Tabel Rekap Log Book */}
        <div className="mb-4 print:mb-0">
          {records.length > 0 ? (
            <div className="overflow-x-auto print:overflow-visible rounded border border-slate-300">
              <table className="logbook-print-table w-full table-fixed text-[9.5px] print:text-[9px] text-left border-collapse">
                <thead className="bg-slate-100 text-slate-800 font-bold uppercase text-[9px] print:text-[8.5px] border-b border-slate-300">
                  <tr>
                    <th className="px-1.5 py-2 print:py-1.5 border-r border-slate-300 w-[3%] text-center">No</th>
                    <th className="px-2 py-2 print:py-1.5 border-r border-slate-300 w-[11%]">Tanggal & Waktu</th>
                    <th className="px-2 py-2 print:py-1.5 border-r border-slate-300 w-[12%]">Program</th>
                    <th className="px-2 py-2 print:py-1.5 border-r border-slate-300 w-[9%]">PIC</th>
                    <th className="px-2 py-2 print:py-1.5 border-r border-slate-300 w-[10%]">Kelompok Binaan</th>
                    <th className="px-2 py-2 print:py-1.5 border-r border-slate-300 w-[10%]">Stakeholder</th>
                    <th className="px-2 py-2 print:py-1.5 border-r border-slate-300 w-[15%]">Judul Kegiatan</th>
                    <th className="px-2 py-2 print:py-1.5 w-[30%]">Uraian Kegiatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {records.map((r, idx) => (
                    <tr key={r.id || idx} className="logbook-work-row hover:bg-slate-50/50">
                      <td className="px-1.5 py-2 print:py-1.5 text-center text-slate-600 font-bold align-top border-r border-slate-200 bg-slate-50/40">
                        {idx + 1}
                      </td>
                      <td className="px-2 py-2 print:py-1.5 align-top border-r border-slate-200 break-words">
                        <div className="font-bold text-slate-800">{r.tanggal}</div>
                        {(r.waktu_mulai || r.waktu_selesai) && (
                          <div className="text-[8.5px] text-slate-500 font-mono">
                            {formatTime24(r.waktu_mulai) || '00:00'} - {formatTime24(r.waktu_selesai) || 'Selesai'} WIB
                          </div>
                        )}
                        {r.lokasi && <div className="text-[8.5px] text-slate-400 break-words">{r.lokasi}</div>}
                      </td>
                      <td className="px-2 py-2 print:py-1.5 font-bold text-[#1e3a8a] align-top border-r border-slate-200 break-words">
                        <div>{r.program}</div>
                        <div className="text-[8.5px] font-normal text-slate-500">{r.kategori}</div>
                      </td>
                      <td className="px-2 py-2 print:py-1.5 font-medium text-slate-800 align-top border-r border-slate-200 break-words">
                        {r.pic_nama || '-'}
                      </td>
                      <td className="px-2 py-2 print:py-1.5 text-slate-700 align-top border-r border-slate-200 break-words">
                        {r.kelompok_binaan || r.ketua_kelompok || r.pihak_terlibat || '-'}
                      </td>
                      <td className="px-2 py-2 print:py-1.5 text-slate-600 text-[8.5px] align-top border-r border-slate-200 break-words">
                        {r.stakeholder || r.tim_pendamping || '-'}
                      </td>
                      <td className="px-2 py-2 print:py-1.5 font-bold text-slate-900 leading-snug align-top border-r border-slate-200 break-words">
                        {r.judul}
                      </td>
                      <td className="px-2 py-2 print:py-1.5 text-slate-700 text-[9px] align-top whitespace-pre-line leading-snug break-words">
                        {r.uraian_kegiatan}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-8 text-center text-slate-400 text-xs border border-dashed border-slate-200 rounded">
              Tidak ada data kegiatan yang dicetak.
            </div>
          )}
        </div>

        {/* ============================================================== */}
        {/* LEMBAR LAMPIRAN TERPISAH: FOTO EVIDEN KEGIATAN (DI AKHIR)      */}
        {/* ============================================================== */}
        {(() => {
          const recordsWithPhotos = records
            .map((r, idx) => ({
              record: r,
              logbookNo: idx + 1,
              photos: Array.isArray(r.foto_dokumentasi) ? r.foto_dokumentasi.filter(Boolean) : []
            }))
            .filter((item) => item.photos.length > 0);

          if (!includePhotos || recordsWithPhotos.length === 0) return null;

          return (
            <div className="logbook-appendix-page mt-8 pt-6 border-t-2 border-dashed border-slate-300 print:mt-0 print:pt-0 print:border-t-0">
              {/* Kop Lampiran */}
              <div className="border-b-2 border-[#1e3a8a] pb-3 print:pb-2 mb-3 print:mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <img src={logoPTBA} alt="Logo PTBA" className="h-10 md:h-12 print:h-9 w-auto object-contain" />
                  <img src={logoMoraFlat} alt="Logo MORA SCD" className="h-9 md:h-11 print:h-8 w-auto object-contain" />
                  <div className="border-l-2 border-slate-300 pl-3">
                    <h2 className="text-sm sm:text-base font-black text-[#1e3a8a] uppercase tracking-tight">
                      LAMPIRAN: DOKUMENTASI FOTO EVIDEN KEGIATAN
                    </h2>
                    <p className="text-[11px] text-slate-600 font-bold">
                      MORA SCD · {selectedProgram === 'all' ? 'Seluruh Program' : selectedProgram} · Periode: {formatPeriodLabel(selectedMonth, selectedYear)}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="px-2.5 py-1 bg-blue-50 border border-blue-200 text-[#1e3a8a] text-[10px] font-bold rounded uppercase tracking-wider inline-block">
                    {recordsWithPhotos.length} Kegiatan Berfoto
                  </span>
                </div>
              </div>

              {/* Tabel Terstruktur Kolom Eviden per Judul Pekerjaan */}
              <div className="overflow-x-auto print:overflow-visible rounded border border-slate-300">
                <table className="logbook-print-table w-full table-fixed text-[9.5px] print:text-[9px] text-left border-collapse">
                  <thead className="bg-slate-100 text-slate-800 font-bold uppercase text-[9px] print:text-[8.5px] border-b border-slate-300">
                    <tr>
                      <th className="px-1.5 py-2 print:py-1.5 border-r border-slate-300 w-[5%] text-center">No</th>
                      <th className="px-2 py-2 print:py-1.5 border-r border-slate-300 w-[16%]">Tanggal, Program & PIC</th>
                      <th className="px-2 py-2 print:py-1.5 border-r border-slate-300 w-[21%]">Judul Pekerjaan / Kegiatan</th>
                      <th className="px-2 py-2 print:py-1.5 w-[58%]">Dokumentasi Foto Eviden</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-300">
                    {recordsWithPhotos.map(({ record: r, logbookNo, photos }) => (
                      <tr key={`ev-${r.id || logbookNo}`} className="logbook-evidence-row hover:bg-slate-50/40">
                        <td className="px-1.5 py-2.5 text-center align-top border-r border-slate-200 bg-slate-50/50">
                          <span className="font-bold text-[#1e3a8a]">#{logbookNo}</span>
                        </td>
                        <td className="px-2 py-2.5 align-top border-r border-slate-200 break-words">
                          <div className="font-bold text-slate-800">{r.tanggal}</div>
                          <div className="text-[8.5px] font-bold text-[#1e3a8a] mt-0.5">{r.program}</div>
                          <div className="text-[8.5px] text-slate-600 mt-0.5">PIC: {r.pic_nama || '-'}</div>
                        </td>
                        <td className="px-2 py-2.5 align-top border-r border-slate-200 break-words">
                          <div className="font-bold text-slate-900 leading-snug">{r.judul}</div>
                          {r.lokasi && (
                            <div className="text-[8.5px] text-slate-500 mt-1">Lokasi: {r.lokasi}</div>
                          )}
                        </td>
                        <td className="px-2.5 py-2.5 align-top bg-slate-50/30">
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 print:grid-cols-4 gap-2">
                            {photos.map((photo, pIdx) => (
                              <div
                                key={pIdx}
                                className="logbook-photo-card bg-white border border-slate-200 rounded p-1 flex flex-col items-center"
                              >
                                <EvidenceImage
                                  src={photo}
                                  alt={`${r.judul || 'Eviden'} - Foto ${pIdx + 1}`}
                                  size="w800"
                                  className="w-full h-full object-contain"
                                  containerClassName="w-full h-24 print:h-24 bg-slate-50 rounded-sm overflow-hidden"
                                />
                                <span className="text-[8px] font-semibold text-slate-600 mt-0.5 text-center truncate w-full">
                                  Foto #{pIdx + 1}
                                </span>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

      </div>
    </div>,
    document.body
  );
}
