import React, { useState, useMemo } from 'react';
import useAppStore from '../../store/useAppStore';
import { PROGRAMS, PROGRAM_IMAGES } from '../../utils/programAssets';
import { ChevronDown } from '../Icons';
import { FileText, FileSpreadsheet } from 'lucide-react';
import ExecutiveReportModal from './ExecutiveReportModal';
import { exportOperationalReportXlsx } from '../../utils/operationalExcelExport';

const INDO_MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

export default function DashboardHeader() {
  const [isReportOpen, setIsReportOpen] = useState(false);
  const selectedProgram = useAppStore((state) => state.globalProgram);
  const setSelectedProgram = useAppStore((state) => state.setGlobalProgram);
  const selectedDate = useAppStore((state) => state.globalDate);
  const setSelectedDate = useAppStore((state) => state.setGlobalDate);
  const programListFromStore = useAppStore((state) => state.programList);
  const programContext = useAppStore((state) => state.programContext);
  const assignedProgram = useAppStore((state) => state.assignedProgram);
  const monthlyProgress = useAppStore((state) => state.monthlyProgress);
  const salesData = useAppStore((state) => state.salesData) || [];
  const beneficiariesList = useAppStore((state) => state.beneficiariesList) || [];
  const pltsLocations = useAppStore((state) => state.pltsLocations) || [];
  
  const availablePrograms = programListFromStore?.length > 0 ? programListFromStore : PROGRAMS;
  
  const bannerImage = React.useMemo(() => {
    const sLow = selectedProgram?.toLowerCase() || "";
    const key = Object.keys(PROGRAM_IMAGES).find(k => {
      const kLow = k.toLowerCase();
      return kLow === sLow || 
             (sLow.includes('maggot') && kLow.includes('maggot')) ||
             (sLow.includes('plts') && kLow.includes('plts')) ||
             (sLow.includes('ikan air tawar') && kLow.includes('ikan air tawar')) ||
             (sLow.includes('siba') && kLow.includes('siba')) ||
             (sLow.includes('puyuh') && sLow.includes('seleman') && kLow.includes('puyuh') && kLow.includes('seleman')) ||
             (sLow.includes('puyuh') && sLow.includes('darmo') && kLow.includes('puyuh') && kLow.includes('darmo')) ||
             (sLow.includes('ecogrow') && kLow.includes('ecogrow')) ||
             (sLow.includes('cahaya tani') && kLow.includes('cahaya tani')) ||
             (sLow.includes('itik petelur') && kLow.includes('itik petelur')) ||
             (sLow.includes('suscomdev lingkar tambang') && kLow.includes('suscomdev lingkar tambang')) ||
             (sLow.includes('suscomdev prabumenang') && kLow.includes('suscomdev prabumenang')) ||
             (sLow.includes('ras system') && kLow.includes('ras system')) ||
             (sLow.includes('ba-maxi') && kLow.includes('ba-maxi')) ||
             (sLow.includes('taman kehati') && kLow.includes('taman kehati')) ||
             (sLow.includes('sirah pulau') && kLow.includes('sirah pulau')) ||
             (sLow.includes('proklim') && kLow.includes('proklim'));
    });
    return PROGRAM_IMAGES[key] || PROGRAM_IMAGES["default"];
  }, [selectedProgram]);

  const desc = programContext?.description || "Meningkatkan kesejahteraan masyarakat lingkar tambang melalui program pemberdayaan ekonomi dan pelestarian lingkungan yang berkelanjutan.";

  const currentMonthStr = selectedDate ? selectedDate.split('-')[1] : "01";
  const currentYearStr = selectedDate ? selectedDate.split('-')[0] : "2026";
  
  const handleMonthChange = (e) => {
    setSelectedDate(`${currentYearStr}-${e.target.value}-01`);
  };

  const handleYearChange = (e) => {
    setSelectedDate(`${e.target.value}-${currentMonthStr}-01`);
  };

  const handleDownloadOperationalXlsx = () => {
    const currentMonthIdx = Number(currentMonthStr) - 1;
    const currentMonthName = INDO_MONTHS[currentMonthIdx] || 'Januari';

    exportOperationalReportXlsx({
      programName: selectedProgram,
      currentMonthName,
      currentMonthStr,
      currentYearStr,
      monthlyProgress,
      salesData,
      beneficiariesList,
      pltsLocations,
      programDescription: desc
    });
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-stretch">
      <div className="lg:w-1/2 flex flex-col justify-center gap-5">
        <div>
          <h2 className="text-3xl font-extrabold text-[#1e3a8a] mb-3 tracking-tight leading-tight">
            {selectedProgram}
          </h2>
          <p className="text-gray-600 font-medium text-[13.5px] pr-4 leading-relaxed border-l-4 border-[#1e3a8a] pl-3 text-justify">
            {desc}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 relative z-50">
          {/* Program Dropdown */}
          <div className="relative">
            {assignedProgram ? (
              <div className="bg-white border-2 border-[#1e3a8a] text-[#1e3a8a] font-bold text-[13px] rounded-lg px-4 py-2.5 shadow-sm flex items-center gap-2 uppercase tracking-wide">
                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                <span>{selectedProgram.toUpperCase()}</span>
                <span className="text-[10px] bg-blue-100 text-[#1e3a8a] px-2 py-0.5 rounded font-semibold ml-1">Akun Binaan</span>
              </div>
            ) : (
              <>
                <select 
                  className="appearance-none bg-[#f8f9fa] border border-gray-200 text-[#25326a] font-bold text-[13px] rounded-lg pl-4 pr-10 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a] cursor-pointer shadow-sm uppercase tracking-wide"
                  value={selectedProgram} 
                  onChange={(e) => setSelectedProgram(e.target.value)}
                >
                  {availablePrograms.map(prog => (
                    <option key={prog} value={prog}>{prog.toUpperCase()}</option>
                  ))}
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-[#25326a] pointer-events-none" size={18} strokeWidth={2.5} />
              </>
            )}
          </div>

          {/* Month Dropdown */}
          <div className="relative">
            <select 
              className="appearance-none bg-[#2c3e80] border border-transparent text-white font-bold text-[14px] rounded-lg pl-4 pr-10 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer shadow-sm"
              value={currentMonthStr}
              onChange={handleMonthChange}
            >
              {INDO_MONTHS.map((m, i) => {
                const val = (i + 1).toString().padStart(2, '0');
                return <option key={val} value={val}>{m}</option>;
              })}
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-white/80 pointer-events-none" size={18} strokeWidth={2.5} />
          </div>

          {/* Year Dropdown */}
          <div className="relative">
            <select 
              className="appearance-none bg-[#2c3e80] border border-transparent text-white font-bold text-[14px] rounded-lg pl-4 pr-10 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer shadow-sm"
              value={currentYearStr}
              onChange={handleYearChange}
            >
              {[2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029].map(y => (
                <option key={y} value={y.toString()}>{y}</option>
              ))}
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-white/80 pointer-events-none" size={18} strokeWidth={2.5} />
          </div>

          {/* Tombol Laporan Bulanan (PDF) */}
          <button
            type="button"
            onClick={() => setIsReportOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white font-bold text-[13px] rounded-lg shadow-sm transition-all cursor-pointer whitespace-nowrap"
            title="Download & Cetak Laporan Eksekutif Bulanan (PDF)"
          >
            <FileText size={16} />
            <span>Laporan Bulanan (PDF)</span>
          </button>

          {/* Tombol Laporan Operasional (XLSX) - Disembunyikan sementara sesuai kebutuhan setup variabel tabel */}
          {/* 
          <button
            type="button"
            onClick={handleDownloadOperationalXlsx}
            className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-[13px] rounded-lg shadow-sm transition-all cursor-pointer whitespace-nowrap"
            title="Download Laporan Operasional Lengkap ke Excel (.xlsx)"
          >
            <FileSpreadsheet size={16} />
            <span>Laporan Operasional (XLSX)</span>
          </button>
          */}
        </div>
      </div>

      <div className="lg:w-1/2 rounded-md overflow-hidden border border-gray-200 shadow-sm relative min-h-[220px] lg:min-h-0">
        <img src={bannerImage} alt={`Banner ${selectedProgram}`} className="absolute inset-0 w-full h-full object-cover object-center" />
      </div>

      {/* Modal Laporan Eksekutif Bulanan (PDF) */}
      {isReportOpen && (
        <ExecutiveReportModal 
          isOpen={isReportOpen} 
          onClose={() => setIsReportOpen(false)} 
        />
      )}
    </div>
  );
}
