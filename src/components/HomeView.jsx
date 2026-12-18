import React, { useEffect, useRef, useState } from 'react';
import useAppStore from '../store/useAppStore';
import * as L from 'leaflet';
import { MapPin, Lightbulb, TrendingUp, AlertCircle, CheckCircle, ChevronDown } from './Icons';
import { Maximize, Minimize, X, Info } from 'lucide-react';
import logoSDGs from '../assets/logo/logo-sdgs.png';
import { generateText } from '../lib/geminiClient';
import ReactMarkdown from 'react-markdown';
import { getDashboardProgram } from '../utils/programAssets';
import MapSearchBar from './MapSearchBar';

const INDO_MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

export default function HomeView() {
  const { 
    homeData, 
    isHomeLoading, 
    isReportLoading, 
    fetchHomeData, 
    error, 
    globalDate, 
    setGlobalDate,
    setGlobalProgram,
    setActiveTab,
    programList
  } = useAppStore();
  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const initialBoundsRef = useRef(null);
  const [markersList, setMarkersList] = useState([]);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [aiReportStatement, setAiReportStatement] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);
  const [modalConfig, setModalConfig] = useState(null);

  const handleNavigateToProgram = (targetProg) => {
    if (!targetProg) return;
    setGlobalProgram(targetProg);
    setActiveTab('Dashboard');
    if (modalConfig) setModalConfig(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    window.__navigateToProgram = (prog) => {
      handleNavigateToProgram(prog);
    };
    return () => {
      delete window.__navigateToProgram;
    };
  }, [setGlobalProgram, setActiveTab, modalConfig]);

  useEffect(() => {
    fetchHomeData();
  }, [fetchHomeData]);

  // --- Leaflet Map Cleanup ---
  useEffect(() => {
    return () => {
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, []);

  // --- Leaflet Map Initialization ---
  useEffect(() => {
    if (!homeData || !mapRef.current) return;
    
    // Only initialize the map once
    if (mapInstance.current) return;

    // Default view: Tanjung Enim / Muara Enim area
    const map = L.map(mapRef.current, {
      zoomControl: false // Disable default to move it later
    }).setView([-3.755, 103.787], 11);
    
    L.control.zoom({
      position: 'bottomright'
    }).addTo(map);
    
    mapInstance.current = map;
    L.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
      attribution: '&copy; Google Maps Satellite',
      maxZoom: 20
    }).addTo(map);

    const bounds = L.latLngBounds([]);
    let hasValidCoords = false;
    const markersArr = [];

    homeData.mapData.forEach((loc, idx) => {
      const lat = parseFloat(loc.Latitude ?? loc.latitude ?? loc.Lat ?? loc.lat);
      const lng = parseFloat(loc.Longitude ?? loc.longitude ?? loc.Lng ?? loc.lng);
      
      if (!isNaN(lat) && !isNaN(lng)) {
        hasValidCoords = true;
        bounds.extend([lat, lng]);
        
        const programName = loc['Program PPM'] || loc.Program || '-';
        const desaName = loc['Desa/Kelurahan'] || loc.Desa || '';
        const kecamatan = loc.Kecamatan || '';
        const kabupaten = loc.Kabupaten || '';
        const sektor = loc.Sektor || '-';
        const targetProg = getDashboardProgram(programName, desaName, programList);
        const googleMapsUrl = loc['Link Google Map'] || loc.map_link || loc.Lokasi || `https://www.google.com/maps?q=${lat},${lng}`;
        
        const getSektorBadge = (sektorName) => {
          const s = (sektorName || '').toLowerCase();
          if (s.includes('kebun') || s.includes('tani') || s.includes('agric') || s.includes('melon')) {
            return { icon: '🌱', bg: '#059669', border: '#10b981', darkText: '#065f46' };
          }
          if (s.includes('ternak') || s.includes('puyuh') || s.includes('itik') || s.includes('telur')) {
            return { icon: '🥚', bg: '#d97706', border: '#f59e0b', darkText: '#92400e' };
          }
          if (s.includes('ikan') || s.includes('ras') || s.includes('air')) {
            return { icon: '🐟', bg: '#2563eb', border: '#3b82f6', darkText: '#1e40af' };
          }
          if (s.includes('industri') || s.includes('maggot') || s.includes('olah') || s.includes('siba')) {
            return { icon: '🏭', bg: '#7c3aed', border: '#8b5cf6', darkText: '#5b21b6' };
          }
          if (s.includes('infra') || s.includes('insfra') || s.includes('plts') || s.includes('irigasi') || s.includes('bangun')) {
            return { icon: '⚡', bg: '#0284c7', border: '#0ea5e9', darkText: '#0369a1' };
          }
          return { icon: '📍', bg: '#1e3a8a', border: '#3b82f6', darkText: '#1e3a8a' };
        };

        const badge = getSektorBadge(sektor);
        
        let cleanProgramName = (programName && programName !== '-' && programName.toLowerCase() !== 'null')
          ? programName.trim().replace(/\.+$/, '')
          : (desaName ? `Desa ${desaName.replace(/^Desa\s+/i, '')}` : 'Titik Program');

        const safeProgramName = cleanProgramName.replace(/"/g, '&quot;');

        const customIcon = L.divIcon({
          className: 'custom-program-div-icon',
          html: `
            <div style="position: absolute; bottom: 0; left: 0; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; cursor: pointer; pointer-events: auto;" class="group select-none" title="${safeProgramName}">
              <div style="background: rgba(255, 255, 255, 0.95); border: 1.5px solid ${badge.border}; color: ${badge.darkText}; box-shadow: 0 4px 14px rgba(0,0,0,0.4);"
                   class="flex items-center gap-1.5 px-2.5 py-1 rounded-full shadow-lg backdrop-blur-md transition-all duration-200 group-hover:scale-110 group-hover:bg-[#1e3a8a] group-hover:text-white group-hover:border-white group-hover:shadow-2xl">
                <span class="text-xs shrink-0">${badge.icon}</span>
                <span class="text-[11px] font-bold whitespace-nowrap tracking-tight max-w-[210px] truncate">${safeProgramName}</span>
              </div>
              <div style="width: 0; height: 0; border-left: 5px solid transparent; border-right: 5px solid transparent; border-top: 6px solid ${badge.border}; filter: drop-shadow(0 2px 2px rgba(0,0,0,0.3)); margin-top: -1px;"></div>
              <div style="width: 8px; height: 8px; border-radius: 9999px; background-color: ${badge.bg}; border: 1.5px solid #ffffff; box-shadow: 0 1px 3px rgba(0,0,0,0.4); margin-top: -3px;"></div>
            </div>
          `,
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        });

        const marker = L.marker([lat, lng], { icon: customIcon }).addTo(map);
        
        marker.bindPopup(`
          <div class="text-xs p-1.5 min-w-[170px]">
            ${targetProg ? `
              <button onclick="window.__navigateToProgram('${targetProg}')" 
                 class="text-left font-bold text-[#1e3a8a] hover:underline cursor-pointer border-none bg-transparent p-0 text-sm block border-b border-gray-100 pb-1 mb-1 w-full"
                 title="Buka dashboard ${targetProg}">
                ${programName}
              </button>
            ` : `
              <b class="text-[#1e3a8a] text-sm block border-b border-gray-100 pb-1 mb-1">${programName}</b>
            `}
            <span class="text-gray-600 font-medium">${loc['Desa/Kelurahan'] || loc.Desa}, ${loc.Kecamatan}, ${loc.Kabupaten}</span><br/>
            <div class="mt-1.5 inline-block bg-blue-100 text-blue-800 px-2 py-0.5 rounded text-[10px] font-bold">
              Sektor: ${loc.Sektor || '-'}
            </div>
            <div class="mt-2.5 pt-2 border-t border-gray-200 flex flex-col gap-1.5">
              ${targetProg ? `
                <button onclick="window.__navigateToProgram('${targetProg}')" 
                   class="flex items-center justify-center gap-1.5 w-full bg-[#1e3a8a] hover:bg-blue-800 text-white px-3 py-1.5 rounded text-[11px] font-bold transition-colors no-underline shadow-sm cursor-pointer border-none">
                  📊 Buka Dashboard ↗
                </button>
              ` : ''}
              <a href="${googleMapsUrl}" target="_blank" rel="noopener noreferrer" 
                 class="flex items-center justify-center gap-1.5 w-full bg-gray-100 hover:bg-gray-200 text-gray-800 px-3 py-1 rounded text-[10.5px] font-bold transition-colors no-underline">
                📍 Buka di Google Maps ↗
              </a>
            </div>
          </div>
        `, {
          offset: [0, -32]
        });

        markersArr.push({
          id: `${lat}-${lng}-${idx}`,
          marker,
          lat,
          lng,
          programName,
          desaName,
          kecamatan,
          kabupaten,
          sektor,
          targetProg,
          googleMapsUrl,
          raw: loc
        });
      }
    });

    setMarkersList(markersArr);
    initialBoundsRef.current = bounds;

    if (hasValidCoords) {
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 13 });
    }
  }, [homeData]);

  // Handle map resize when toggling full screen
  useEffect(() => {
    if (mapInstance.current) {
      setTimeout(() => {
        mapInstance.current.invalidateSize();
      }, 100);
    }
  }, [isFullScreen]);

  // Period management
  const currentMonthStr = globalDate ? globalDate.split('-')[1] : "01";
  const currentYearStr = globalDate ? globalDate.split('-')[0] : "2026";
  const monthName = INDO_MONTHS[parseInt(currentMonthStr, 10) - 1];
  
  const handleMonthChange = (e) => {
    setGlobalDate(`${currentYearStr}-${e.target.value}-01`);
  };

  const handleYearChange = (e) => {
    setGlobalDate(`${e.target.value}-${currentMonthStr}-01`);
  };

  // Helper to generate rule-based standard summary when AI is rate-limited or offline
  const generateLocalSummary = (data, month, year) => {
    if (!data) return "Data tidak tersedia.";
    const totalOmzet = (data.salesData || []).reduce((acc, curr) => acc + (Number(curr.Omzet) || 0), 0);
    const formattedOmzet = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(totalOmzet);

    const progCount = data.totalProgram?.program ?? (typeof data.totalProgram === 'number' ? data.totalProgram : (data.totalProgram?.count ?? 0));
    const desaLokasiCount = data.totalLokasi?.desa ?? (typeof data.totalLokasi === 'number' ? data.totalLokasi : 0);
    const kecCount = data.totalLokasi?.kec ? ` (${data.totalLokasi.kec} Kecamatan, ${data.totalLokasi.kab || 0} Kabupaten)` : '';

    const sortedSales = [...(data.salesData || [])]
      .filter(s => (Number(s.Omzet) || 0) > 0)
      .sort((a, b) => (Number(b.Omzet) || 0) - (Number(a.Omzet) || 0));

    const topProgram = sortedSales[0] 
      ? `${sortedSales[0].Program} (${new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(sortedSales[0].Omzet)})`
      : 'Belum tercatat omzet pada periode ini';

    const lowestProgram = sortedSales.length > 1 
      ? `${sortedSales[sortedSales.length - 1].Program} (${new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(sortedSales[sortedSales.length - 1].Omzet)})`
      : sortedSales[0] ? topProgram : '-';

    return `### Executive Summary Program Pemberdayaan (SCD) — Periode ${month} ${year}

**1. Distribusi Sektor & Jangkauan Program**
Pada periode **${month} ${year}**, tercatat total **${progCount} Program** yang aktif membina kelompok masyarakat di **${desaLokasiCount} Desa/Kelurahan**${kecCount} di wilayah Ring 1 TEMS dan sekitarnya. Program terdistribusi ke berbagai sektor pemberdayaan strategis meliputi Perkebunan, Peternakan, Industri, Perikanan, dan Infrastruktur.

**2. Pencapaian Finansial**
Total akumulasi omzet penjualan seluruh kelompok binaan pada periode ini mencapai **${formattedOmzet}**. Kontribusi omzet tertinggi dicatatkan oleh **${topProgram}**, sedangkan omzet terendah adalah **${lowestProgram}**.

**3. Progres & Realisasi Program**
Secara umum, realisasi program berjalan sesuai target kerja bulanan dengan fokus pada stabilitas sarana produksi, penguatan kelembagaan kelompok, dan kesinambungan kemitraan pasar lokal.`;
  };

  const fetchAiReport = async (forceRefresh = false) => {
    if (!homeData) return;
    
    setIsAiLoading(true);
    setAiError(null);
    const prompt = `
Kamu adalah Senior Data Analyst korporat. Tugasmu adalah membuat "Executive Summary" untuk seluruh ekosistem program pemberdayaan (SCD) pada periode ${monthName} ${currentYearStr}.

Berikut adalah data agregat seluruh program (format JSON):
${JSON.stringify({
  totalProgram: homeData.totalProgram,
  totalLokasi: homeData.totalLokasi,
  sektorCount: homeData.sektorCount,
  sektorPrograms: homeData.sektorPrograms,
  salesDataSummary: homeData.salesData?.map(s => ({ Program: s.Program, Omzet: s.Omzet, Keterangan: s.Keterangan })),
  progressSummary: homeData.monthlyProgress?.map(p => ({ Program: p.Program, Target: p.Target, Realisasi: p.Realisasi }))
}, null, 2)}

Instruksi:
1. Buat laporan yang sangat objektif dan to the point seperti papan informasi (dashboard) korporat. Hindari gaya bercerita atau sapaan ("Tim yang hebat", dll).
2. FORMATTING PENTING: Beri 1 baris kosong (enter/spasi ganda) sebelum menuliskan nomor urut baru (misal sebelum "1.", "2.", dst) agar teks tidak terkesan menumpuk.
3. Pada bagian "Distribusi Sektor Program", JABARKAN nama-nama program apa saja yang masuk di masing-masing sektor berdasarkan data.
4. Pada bagian "Pencapaian Finansial", TOTALKAN seluruh omzet dari semua program. HANYA sebutkan 1 program penyumbang omzet tertinggi dan 1 program penyumbang omzet terendah. TIDAK PERLU menjabarkan omzet program-program lainnya agar ringkas.
5. Pada laporan "Progres Program", berikan SUMMARY/KESIMPULAN UMUM dari keseluruhan realisasi dan rencana tindak lanjut. JANGAN menyebutkan progres setiap program satu per satu.
6. Gunakan bahasa Indonesia profesional dan baku layaknya penyajian data statistik. Format menggunakan Markdown (gunakan bold untuk angka penting).
`;

    try {
      const response = await generateText(prompt, undefined, forceRefresh);
      setAiReportStatement(response);
      setAiError(null);
    } catch (err) {
      console.error("Gemini Error:", err);
      setAiError(err.message);
      setAiReportStatement(prev => prev || generateLocalSummary(homeData, monthName, currentYearStr));
    } finally {
      setIsAiLoading(false);
    }
  };

  useEffect(() => {
    fetchAiReport(false);
  }, [homeData, monthName, currentYearStr]);

  if (isHomeLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh]">
        <div className="w-12 h-12 border-4 border-[#1e3a8a] border-t-transparent rounded-full animate-spin"></div>
        <p className="mt-4 text-gray-500 font-medium animate-pulse">Memuat Executive Summary...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 p-6 rounded-md border border-red-200 flex items-start gap-4">
        <AlertCircle className="text-red-500 flex-shrink-0" size={24} />
        <div>
          <h3 className="text-red-800 font-bold">Gagal Memuat Data</h3>
          <p className="text-red-600 text-sm mt-1">{error}</p>
        </div>
      </div>
    );
  }

  if (!homeData) return null;

  const currentPeriodStr = `${monthName} ${currentYearStr}`;

  const sectorIcons = {
    'Perkebunan': <span className="text-green-600">🌱</span>,
    'Peternakan': <span className="text-orange-600">🐄</span>,
    'Industri': <span className="text-gray-600">🏭</span>,
    'Perikanan': <span className="text-blue-500">🐟</span>,
    'Infrastruktur': <span className="text-purple-600">🏗️</span>
  };

  const renderModalContent = () => {
    if (!modalConfig || !homeData) return null;

    if (modalConfig.type === 'GROUPED_BY_LOCATION') {
      return (
        <div className="flex flex-col gap-6">
          {Object.entries(homeData.groupedByLocation).map(([region, desaObj], idx) => (
            <div key={idx}>
              <h4 className="font-bold text-gray-700 bg-gray-100 px-3 py-2 rounded-md mb-3">{region}</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Object.entries(desaObj).map(([desa, programs], vIdx) => (
                  <div key={vIdx} className="border border-gray-200 rounded p-3 bg-gray-50 hover:bg-blue-50/60 transition-colors">
                    <p className="font-bold text-blue-700 mb-2">{desa}</p>
                    <ul className="flex flex-col gap-2 pl-4 list-disc marker:text-gray-400">
                      {programs.map((prog, pIdx) => {
                        const targetProg = getDashboardProgram(prog, desa, programList);
                        return (
                          <li key={pIdx} className="text-sm text-gray-700 leading-tight">
                            {targetProg ? (
                              <button
                                type="button"
                                onClick={() => handleNavigateToProgram(targetProg)}
                                className="text-left text-slate-800 hover:text-[#1e3a8a] hover:underline underline-offset-2 font-medium transition-colors cursor-pointer"
                                title={`Buka dashboard ${targetProg}`}
                              >
                                {prog}
                              </button>
                            ) : (
                              <span className="text-slate-600">{prog}</span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (modalConfig.type === 'ALL_LOCATIONS_RING_1') {
      return (
        <div className="flex flex-col gap-6">
          {Object.entries(homeData.allGroupedByLocation || {}).map(([region, desaObj], idx) => (
            <div key={idx}>
              <h4 className="font-bold text-gray-700 bg-gray-100 px-3 py-2 rounded-md mb-3">{region}</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Object.entries(desaObj).map(([desa, programs], vIdx) => (
                  <div key={vIdx} className="border border-gray-200 rounded p-3 bg-gray-50 hover:bg-blue-50/60 transition-colors">
                    <p className="font-bold text-blue-700 mb-2">{desa}</p>
                    {programs.length > 0 ? (
                      <ul className="flex flex-col gap-2 pl-4 list-disc marker:text-gray-400">
                        {programs.map((prog, pIdx) => {
                          const targetProg = getDashboardProgram(prog, desa, programList);
                          return (
                            <li key={pIdx} className="text-sm text-gray-700 leading-tight">
                              {targetProg ? (
                                <button
                                  type="button"
                                  onClick={() => handleNavigateToProgram(targetProg)}
                                  className="text-left text-slate-800 hover:text-[#1e3a8a] hover:underline underline-offset-2 font-medium transition-colors cursor-pointer"
                                  title={`Buka dashboard ${targetProg}`}
                                >
                                  {prog}
                                </button>
                              ) : (
                                <span className="text-slate-600">{prog}</span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="text-sm text-gray-400 italic flex items-center gap-1.5">
                        <span className="text-gray-300 text-[10px]">●</span> Belum ada program
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (modalConfig.type === 'GROUPED_BY_SECTOR') {
      const sektorData = {};
      homeData.mapData.forEach(item => {
        const sektor = item.Sektor || 'Lainnya';
        const program = item['Program PPM'] || item.Program || '';
        const desa = item['Desa/Kelurahan'] || item.Desa || '';
        
        if (program && program !== '-') {
          let targetSektor = sektor;
          const s = (sektor || '').toLowerCase();
          if (s.includes('kebun') || s.includes('tani') || s.includes('agric')) targetSektor = 'Perkebunan';
          else if (s.includes('ternak') || s.includes('hewan')) targetSektor = 'Peternakan';
          else if (s.includes('industri') || s.includes('olah') || s.includes('pabrik')) targetSektor = 'Industri';
          else if (s.includes('ikan') || s.includes('lele') || s.includes('air')) targetSektor = 'Perikanan';
          else if (s.includes('infra') || s.includes('insfra') || s.includes('plts') || s.includes('bangun')) targetSektor = 'Infrastruktur';
          
          if (!sektorData[targetSektor]) sektorData[targetSektor] = {};
          if (!sektorData[targetSektor][program]) sektorData[targetSektor][program] = new Set();
          if (desa && desa !== '-') sektorData[targetSektor][program].add(desa);
        }
      });

      return (
        <div className="flex flex-col gap-6">
          {Object.entries(sektorData).map(([sektor, progObj], idx) => (
            <div key={idx}>
              <h4 className="font-bold text-white bg-[#1e3a8a] px-3 py-2 rounded-md mb-3 flex items-center gap-2">
                {sectorIcons[sektor] || '📦'} {sektor}
              </h4>
              <div className="flex flex-col gap-3">
                {Object.entries(progObj).map(([prog, desaSet], pIdx) => {
                  const desaFirst = Array.from(desaSet)[0] || '';
                  const targetProg = getDashboardProgram(prog, desaFirst, programList);
                  return (
                    <div key={pIdx} className="border-l-4 border-[#1e3a8a]/40 pl-3 py-1 hover:border-[#1e3a8a] transition-colors">
                      <div className="flex items-center gap-2">
                        {targetProg ? (
                          <button
                            type="button"
                            onClick={() => handleNavigateToProgram(targetProg)}
                            className="text-left font-bold text-gray-800 hover:text-[#1e3a8a] hover:underline underline-offset-2 transition-colors cursor-pointer"
                            title={`Buka dashboard ${targetProg}`}
                          >
                            {prog}
                          </button>
                        ) : (
                          <p className="font-bold text-gray-800">{prog}</p>
                        )}
                      </div>
                      <p className="text-sm text-gray-500 mt-1">
                        <span className="font-medium">Lokasi:</span> {Array.from(desaSet).join(', ') || '-'}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (modalConfig.type === 'LUAR_RING_1') {
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {homeData.luarRing1Programs.map((prog, i) => {
            const targetProg = getDashboardProgram(prog.title, prog.desa, programList);
            return (
              <div key={i} className="border border-gray-200 rounded p-3 bg-gray-50 flex flex-col gap-2 hover:bg-orange-50 transition-colors">
                <div className="flex items-start gap-3">
                  <span className="text-orange-500 text-lg leading-none">☀️</span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {targetProg ? (
                      <button
                        type="button"
                        onClick={() => handleNavigateToProgram(targetProg)}
                        className="text-sm font-bold text-[#1e3a8a] hover:underline underline-offset-2 leading-snug text-left cursor-pointer transition-colors"
                        title={`Buka dashboard ${targetProg}`}
                      >
                        {prog.title}
                      </button>
                    ) : (
                      <span className="text-sm font-bold text-[#1e3a8a] leading-snug">{prog.title}</span>
                    )}
                  </div>
                </div>
                <div className="pl-8 text-xs text-gray-600 font-medium">
                  Desa {prog.desa}, Kec. {prog.kecamatan}, Kab. {prog.kabupaten}, {prog.provinsi}
                </div>
                {prog.map_link && (
                  <div className="pl-8 mt-1">
                    <a href={prog.map_link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 bg-[#1e3a8a] text-white hover:bg-blue-800 px-3 py-1.5 rounded text-[11px] font-bold transition-colors no-underline shadow-sm">
                      📍 Buka di Google Maps ↗
                    </a>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      );
    }

    return null;
  };

  return (
    <div className="flex flex-col gap-6 -mt-4 md:-mt-6 lg:-mx-auto -mx-4 md:-mx-6 lg:max-w-none">
      
      {/* MAP WRAPPER (FULL BLEED / FULL SCREEN CONDITIONAL) */}
      <div className={isFullScreen ? "fixed inset-0 z-[9999] bg-slate-900 p-4 md:p-6 flex flex-col" : "relative w-full h-[540px] md:h-[680px] bg-slate-200 overflow-hidden shadow-sm border-b border-gray-300"}>
        
        {isFullScreen && (
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-3 bg-slate-900/90 backdrop-blur-md p-3 rounded-xl border border-slate-700">
            <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <MapPin size={22} className="text-blue-400" />
              SEBARAN LOKASI RING 1 (FULL SCREEN)
            </h2>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <MapSearchBar
                mapInstance={mapInstance.current}
                markersList={markersList}
                initialBounds={initialBoundsRef.current}
                onNavigateToProgram={handleNavigateToProgram}
                isFullScreen={true}
              />
              <button 
                onClick={() => setIsFullScreen(false)}
                className="bg-red-500 hover:bg-red-600 text-white px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer text-xs shrink-0"
              >
                <Minimize size={16} /> Tutup
              </button>
            </div>
          </div>
        )}

        <div className="relative w-full h-full rounded overflow-hidden shadow-sm" style={{ flex: isFullScreen ? 1 : 'unset' }}>
          <div ref={mapRef} className="w-full h-full z-0"></div>
          
          {/* MAP TITLE & SEARCH OVERLAY (Top) */}
          {!isFullScreen && (
            <div className="absolute top-0 left-0 right-0 z-[400] pointer-events-none">
              <div className="bg-white/95 backdrop-blur-md p-3 sm:p-4 md:p-5 shadow-sm border-b-4 border-[#1e3a8a] w-full pointer-events-auto flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-[#1e3a8a] tracking-tight">Sebaran Lokasi Ring 1</h1>
                  <h2 className="text-xs sm:text-sm font-semibold text-gray-500">Tanjung Enim Mining Site PT Bukit Asam (Persero) Tbk.</h2>
                </div>

                <div className="flex items-center gap-2">
                  <MapSearchBar
                    mapInstance={mapInstance.current}
                    markersList={markersList}
                    initialBounds={initialBoundsRef.current}
                    onNavigateToProgram={handleNavigateToProgram}
                  />
                  <button 
                    onClick={() => setIsFullScreen(true)}
                    className="bg-white hover:bg-slate-50 text-slate-700 p-2.5 rounded-xl shadow-xs border border-slate-200 transition-colors cursor-pointer shrink-0"
                    title="Lihat Peta Penuh"
                  >
                    <Maximize size={16} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4 SUMMARY CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 -mt-16 relative z-10 px-4 md:px-6 max-w-[1800px] mx-auto w-full">
        
        {/* Card 1 */}
        <div 
          onClick={() => setModalConfig({ title: 'Detail Jumlah Lokasi Ring 1', type: 'ALL_LOCATIONS_RING_1' })}
          className="bg-white rounded-md shadow-lg border border-gray-100 p-5 flex items-start gap-4 hover:-translate-y-1 hover:shadow-xl transition-all cursor-pointer"
        >
          <div className="bg-blue-50 p-3 rounded-full text-blue-700 mt-1">
            <MapPin size={28} />
          </div>
          <div>
            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wide">Jumlah Lokasi Ring 1</p>
            <div className="mt-1">
              <span className="text-3xl font-extrabold text-[#1e3a8a]">{homeData.totalLokasi.desa}</span>
              <span className="text-sm text-gray-500 ml-2 font-medium">Desa/Kelurahan</span>
            </div>
            <div className="flex flex-col gap-0.5 mt-2 text-sm font-semibold text-[#25326a]">
              <span>{homeData.totalLokasi.kec} Kecamatan</span>
              <span>{homeData.totalLokasi.kab} Kabupaten</span>
            </div>
          </div>
        </div>

        {/* Card 2 */}
        <div 
          onClick={() => setModalConfig({ title: 'Detail Jumlah Program Ring 1', type: 'GROUPED_BY_LOCATION' })}
          className="bg-white rounded-md shadow-lg border border-gray-100 p-5 flex items-start gap-4 hover:-translate-y-1 hover:shadow-xl transition-all cursor-pointer"
        >
          <div className="bg-yellow-50 p-3 rounded-full text-yellow-600 mt-1">
            <Lightbulb size={28} />
          </div>
          <div>
            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wide">Jumlah Program</p>
            <div className="mt-1">
              <span className="text-3xl font-extrabold text-[#1e3a8a]">{homeData.totalProgram.program}</span>
              <span className="text-sm text-gray-500 ml-2 font-medium">Program</span>
            </div>
            <div className="mt-2 text-sm font-semibold text-[#25326a]">
              <span>{homeData.totalProgram.desa} Desa/Kelurahan</span>
            </div>
          </div>
        </div>

        {/* Card 3 */}
        <div 
          onClick={() => setModalConfig({ title: 'Detail Program Per Sektor', type: 'GROUPED_BY_SECTOR' })}
          className="bg-white rounded-md shadow-lg border border-gray-100 p-5 hover:-translate-y-1 hover:shadow-xl transition-all cursor-pointer"
        >
          <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wide border-b border-gray-100 pb-2 mb-3">Jumlah Program Per Sektor</p>
          <div className="flex flex-col gap-2">
            {Object.entries(homeData.sektorCount).map(([sektor, count]) => (
              <div key={sektor} className="flex items-center gap-2">
                <span className="text-lg w-6 text-center">{sectorIcons[sektor] || '📦'}</span>
                <span className="font-bold text-lg text-[#1e3a8a] w-6">{count}</span>
                <span className="text-sm font-medium text-gray-700">{sektor}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Card 4 */}
        <div 
          onClick={() => setModalConfig({ title: 'Detail Program di Luar Ring 1', type: 'LUAR_RING_1' })}
          className="bg-white rounded-md shadow-lg border border-gray-100 p-5 hover:-translate-y-1 hover:shadow-xl transition-all cursor-pointer"
        >
          <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wide border-b border-gray-100 pb-2 mb-3">Program di Luar Ring 1</p>
          <div className="flex items-start gap-2 mb-2">
            <span className="text-xl">☀️</span>
            <span className="font-bold text-xl text-[#1e3a8a]">{homeData.luarRing1Programs.length}</span>
            <span className="text-sm font-medium text-gray-700 leading-tight">Infrastruktur</span>
          </div>
          <div className="flex flex-col gap-1.5 pl-9 relative">
            <div className="absolute left-3.5 top-0 bottom-2 w-px bg-gray-200"></div>
            {homeData.luarRing1Programs.slice(0,3).map((prog, i) => (
              <div key={i} className="text-xs text-gray-500 relative">
                <div className="absolute -left-5.5 top-1.5 w-4 h-px bg-gray-200"></div>
                {prog.title}
              </div>
            ))}
            {homeData.luarRing1Programs.length > 3 && (
               <div className="text-xs text-gray-400 italic relative">
                 <div className="absolute -left-5.5 top-1.5 w-4 h-px bg-gray-200"></div>
                 + {homeData.luarRing1Programs.length - 3} lokasi lainnya
               </div>
            )}
          </div>
        </div>

      </div>

      {/* LOWER SECTION */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-4 px-4 md:px-6 max-w-[1800px] mx-auto w-full mb-8">
        
        {/* Left Column: Report Statement */}
        <div className="lg:col-span-7 relative min-h-[500px] lg:min-h-0">
          <div className="absolute inset-0 bg-white p-6 rounded-md shadow-sm border border-gray-200 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-gray-200 pb-4 mb-4 flex-shrink-0">
              <div className="flex items-center gap-2">
                <h3 className="text-[15px] font-bold text-[#25326a]">Report Statement</h3>
              </div>
              <div className="flex items-center gap-2">
                {/* Month Dropdown */}
                <div className="relative">
                  <select 
                    className="appearance-none bg-[#2c3e80] border border-transparent text-white font-bold text-[13px] rounded pl-3 pr-8 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer shadow-sm"
                    value={currentMonthStr}
                    onChange={handleMonthChange}
                  >
                    {INDO_MONTHS.map((m, i) => {
                      const val = (i + 1).toString().padStart(2, '0');
                      return <option key={val} value={val}>{m.substring(0, 3)}</option>;
                    })}
                  </select>
                  <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 text-white/80 pointer-events-none" size={14} strokeWidth={2.5} />
                </div>

                {/* Year Dropdown */}
                <div className="relative">
                  <select 
                    className="appearance-none bg-[#2c3e80] border border-transparent text-white font-bold text-[13px] rounded pl-3 pr-8 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer shadow-sm"
                    value={currentYearStr}
                    onChange={handleYearChange}
                  >
                    {[2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029].map(y => (
                      <option key={y} value={y.toString()}>{y}</option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 text-white/80 pointer-events-none" size={14} strokeWidth={2.5} />
                </div>
              </div>
            </div>
            
            <div className="relative flex-1 flex flex-col min-h-0">
              {/* Loading Overlay for Report Statement */}
              {(isReportLoading || isAiLoading) && (
                <div className="absolute inset-0 z-10 bg-white/70 backdrop-blur-[2px] flex flex-col items-center justify-center rounded-md">
                  <div className="w-8 h-8 border-4 border-[#1e3a8a] border-t-transparent rounded-full animate-spin"></div>
                  <p className="mt-3 text-[#1e3a8a] font-bold text-xs animate-pulse">
                    {isAiLoading ? "AI sedang menyusun laporan analitik..." : "Memuat Ulang Laporan..."}
                  </p>
                </div>
              )}

              {/* AI Warning Banner (if error occurred but fallback summary displayed) */}
              {aiError && (
                <div className="bg-amber-50 border border-amber-200 rounded-md p-3 mb-3 text-xs text-amber-900 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 flex-shrink-0">
                  <div className="flex items-start gap-2">
                    <Info size={15} className="text-amber-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-amber-800">Menampilkan Ringkasan Standar:</p>
                      <p className="text-amber-700 mt-0.5">{aiError}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0 self-end sm:self-auto">
                    <button 
                      type="button"
                      onClick={() => fetchAiReport(true)}
                      disabled={isAiLoading}
                      className="px-2.5 py-1 bg-amber-600 text-white rounded font-medium hover:bg-amber-700 transition-colors text-[11px]"
                    >
                      Coba Lagi
                    </button>
                  </div>
                </div>
              )}
              
              <div className="text-[13px] text-gray-700 leading-relaxed overflow-y-auto minimal-scrollbar flex-1 flex flex-col gap-3">
                <div className="markdown-content">
                  <ReactMarkdown>{aiReportStatement}</ReactMarkdown>
                </div>
              </div>
            </div>

          </div>
        </div>

        {/* Right Column: Program Berjalan */}
        <div className="lg:col-span-5 bg-white p-6 rounded-md shadow-sm border border-gray-200 flex flex-col">
          <h3 className="text-[14px] font-bold text-gray-600 uppercase tracking-wider border-b-2 border-gray-200 pb-3 mb-6 flex-shrink-0">
            PROGRAM BERJALAN DI LOKASI RING 1 TEMS
          </h3>
          
          <div className="flex flex-col gap-5 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
            {Object.entries(homeData.groupedByLocation).map(([region, desaObj], idx) => (
              <div key={idx} className="border border-gray-100 rounded-md p-4 bg-gray-50/50 hover:bg-gray-50 transition-colors">
                <h4 className="font-bold text-[#1e3a8a] border-b border-gray-200 pb-2 mb-3">{region}</h4>
                
                <div className="flex flex-col gap-3">
                  {Object.entries(desaObj).map(([desa, programs], vIdx) => (
                    <div key={vIdx} className="pl-2 border-l-2 border-[#1e3a8a]/30">
                      <p className="text-sm font-bold text-blue-600 mb-1">{desa}</p>
                      <ul className="flex flex-col gap-1.5">
                        {programs.map((prog, pIdx) => {
                          const targetProg = getDashboardProgram(prog, desa, programList);
                          return (
                            <li key={pIdx} className="text-[13px] text-gray-600 flex items-start gap-2">
                              <span className="text-gray-400 mt-1.5 shrink-0">•</span> 
                              {targetProg ? (
                                <button
                                  type="button"
                                  onClick={() => handleNavigateToProgram(targetProg)}
                                  className="text-left text-slate-700 hover:text-[#1e3a8a] hover:underline underline-offset-2 font-medium transition-colors cursor-pointer py-0.5"
                                  title={`Buka dashboard ${targetProg}`}
                                >
                                  {prog}
                                </button>
                              ) : (
                                <span className="py-0.5 text-slate-500">{prog}</span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* SDGs Footer */}
      <div className="px-4 md:px-6 max-w-[1800px] mx-auto w-full mb-12">
        <div className="flex justify-center items-center overflow-hidden">
          <img src={logoSDGs} alt="SDGs Goals" className="w-full h-auto object-contain mix-blend-multiply opacity-90 hover:opacity-100 transition-opacity cursor-pointer" title="Sustainable Development Goals" />
        </div>
      </div>

      {/* INFOGRAPHIC MODAL */}
      {modalConfig && (
        <div className="fixed inset-0 z-[10000] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 md:p-6 animate-in fade-in duration-200">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-5 border-b border-gray-100 bg-gray-50/80">
              <h3 className="font-extrabold text-xl text-[#1e3a8a] flex items-center gap-2">
                <Lightbulb className="text-yellow-500" size={24} />
                {modalConfig.title}
              </h3>
              <button 
                onClick={() => setModalConfig(null)} 
                className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-colors"
                title="Tutup"
              >
                <X size={24} strokeWidth={2.5} />
              </button>
            </div>
            
            {/* Modal Body */}
            <div className="p-6 overflow-y-auto custom-scrollbar flex-1 bg-white">
              {renderModalContent()}
            </div>
          </div>
        </div>
      )}


    </div>
  );
}
