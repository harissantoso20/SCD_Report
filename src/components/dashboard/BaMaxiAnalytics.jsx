import React, { useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  CartesianGrid,
  XAxis,
  YAxis,
  LabelList
} from 'recharts';
import {
  Trees,
  MapPin,
  Layers,
  TrendingUp,
  PieChart as PieIcon,
  BarChart2,
  Sprout
} from 'lucide-react';
import { useBaMaxiData } from '../../hooks/programs/useBaMaxiData';
import GeminiInsight from './GeminiInsight';
import BeneficiaryPanel from './BeneficiaryPanel';

const formatNumber = (val) => new Intl.NumberFormat('id-ID').format(Number(val) || 0);
const formatHa = (val) =>
  new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(
    Number(val) || 0
  );
const formatShort = (val) => {
  const n = Number(val) || 0;
  if (n === 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)} Jt`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')} Rb`;
  return String(n);
};

const renderPieLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }) => {
  if (percent < 0.06) return null;
  const RADIAN = Math.PI / 180;
  const radius = innerRadius + (outerRadius - innerRadius) * 0.55;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  return (
    <text
      x={x}
      y={y}
      fill="white"
      textAnchor="middle"
      dominantBaseline="central"
      style={{ fontSize: '11px', fontWeight: 'bold' }}
    >
      {`${(percent * 100).toFixed(0)}%`}
    </text>
  );
};

/* Label kustom angka kumulatif pada titik garis hijau agar jelas & tidak bertumpuk dengan label batang tahun pertama */
const renderCumulativeLineLabel = (trendData) => (props) => {
  const { x, y, value, index } = props;
  if (!value || value <= 0) return null;
  const row = trendData?.[index];
  const isSameAsBar = row && row.batang_tahunan === value;
  const yOffset = isSameAsBar ? -22 : -12;
  const textStr = formatNumber(value);
  const pillW = Math.max(38, textStr.length * 6.5 + 10);

  return (
    <g>
      <rect
        x={x - pillW / 2}
        y={y + yOffset - 10}
        width={pillW}
        height={15}
        rx={4}
        fill="#ecfdf5"
        stroke="#6ee7b7"
        strokeWidth={1}
      />
      <text
        x={x}
        y={y + yOffset + 1}
        textAnchor="middle"
        fill="#047857"
        style={{ fontSize: '10px', fontWeight: 800 }}
      >
        {textStr}
      </text>
    </g>
  );
};

/* Tooltip kustom untuk Grafik Sebaran Mangrove per Tahun (Seluruh Lokasi) */
const YearlyLocationTooltip = ({ active, payload, label, locationSeries }) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  const seriesMap = {};
  (locationSeries || []).forEach((s) => {
    seriesMap[s.key] = s;
  });

  const activeItems = payload.filter((p) => (Number(p.value) || 0) > 0);

  return (
    <div className="bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg shadow-lg p-3 text-xs max-w-[340px]">
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-1.5 mb-2">
        <span className="font-extrabold text-[#1e3a8a]">Tahun {label}</span>
        <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
          Total: {formatNumber(row?.total_tahun || 0)} Batang
        </span>
      </div>

      {activeItems.length === 0 ? (
        <p className="text-slate-400 italic">Tidak ada penanaman tercatat di tahun {label}.</p>
      ) : (
        <div className="space-y-2">
          {activeItems.map((item) => {
            const ser = seriesMap[item.dataKey];
            const spList = row?._speciesByKey?.[item.dataKey] || [];
            return (
              <div key={item.dataKey} className="border-b border-slate-50 last:border-b-0 pb-1.5 last:pb-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-xs mt-0.5 shrink-0"
                      style={{ backgroundColor: item.color }}
                    ></span>
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 leading-snug">{ser?.name || item.name}</p>
                      {ser?.area_ha > 0 && (
                        <p className="text-[10px] text-slate-500">Luas Lahan: {formatHa(ser.area_ha)} Ha</p>
                      )}
                    </div>
                  </div>
                  <strong className="text-slate-900 shrink-0 whitespace-nowrap">
                    {formatNumber(item.value)} Batang
                  </strong>
                </div>
                {spList.length > 0 && (
                  <p className="text-[10.5px] text-emerald-700 font-medium pl-4 mt-0.5">
                    Jenis: {spList.map((s) => `${s.name} (${formatNumber(s.qty)})`).join(', ')}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const BaMaxiAnalytics = React.memo(function BaMaxiAnalytics() {
  const [selectedLocation, setSelectedLocation] = useState('ALL');
  const [selectedYearFilter, setSelectedYearFilter] = useState('ALL_YEARS');

  const {
    prevYear,
    startYear,
    endYear,
    masterLocations,
    availableYears,
    locationSeries,
    yearlyByLocationData,
    kpi,
    locationChartData,
    speciesChartData,
    yearlyTrendData
  } = useBaMaxiData(selectedLocation, selectedYearFilter);

  const periodLabel =
    selectedYearFilter === 'ALL_YEARS'
      ? `Seluruh Tahun (${startYear}–${endYear})`
      : `Tahun ${selectedYearFilter}`;

  const yoyDiff = kpi.totalBatang - kpi.prevYearBatang;
  const yoyPct =
    selectedYearFilter !== 'ALL_YEARS' && kpi.prevYearBatang > 0
      ? ((yoyDiff / kpi.prevYearBatang) * 100).toFixed(1)
      : null;

  const pieData =
    speciesChartData.length > 0
      ? speciesChartData
      : [{ name: 'Belum Ada Data', qty: 1, realQty: 0, share: 0, fill: '#cbd5e1' }];

  return (
    <div className="flex flex-col gap-5">
      {/* ── FILTER BAR INTERAKTIF LOKASI & CAKUPAN TAHUN ── */}
      <div className="bg-white rounded-lg shadow-xs border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Trees size={18} className="text-emerald-600" />
          <span className="text-xs font-extrabold text-[#1e3a8a] uppercase tracking-wider">
            Analitik Konservasi Mangrove BA-MAXI ({startYear}–{endYear})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 uppercase">Lokasi:</span>
            <select
              value={selectedLocation}
              onChange={(e) => setSelectedLocation(e.target.value)}
              className="bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[#1e3a8a] text-xs font-bold rounded px-2.5 py-1.5 focus:outline-none cursor-pointer max-w-[260px] truncate"
            >
              <option value="ALL">Semua Lokasi ({masterLocations.length})</option>
              {masterLocations.map((loc) => (
                <option key={loc.name} value={loc.name}>
                  {loc.name} ({formatHa(loc.area_ha)} Ha)
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 uppercase">Cakupan Tahun:</span>
            <select
              value={selectedYearFilter}
              onChange={(e) => setSelectedYearFilter(e.target.value)}
              className="bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200 text-emerald-800 text-xs font-bold rounded px-2.5 py-1.5 focus:outline-none cursor-pointer"
            >
              <option value="ALL_YEARS">Seluruh Tahun ({startYear}–{endYear})</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  Tahun {yr}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* ── ROW 1: 4 KPI CARDS ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg border border-slate-200 p-4 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 left-0 w-1 h-full bg-[#1e3a8a]"></div>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Titik Lokasi Konservasi
              </p>
              <p className="text-2xl font-black text-[#1e3a8a] mt-1">
                {formatNumber(kpi.totalLokasi)}{' '}
                <span className="text-xs font-bold text-slate-500">Lokasi</span>
              </p>
            </div>
            <div className="p-2.5 bg-blue-50 text-[#1e3a8a] rounded-lg">
              <MapPin size={20} />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 mt-2 font-medium">
            Data statis area konservasi BA-MAXI
          </p>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 p-4 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 left-0 w-1 h-full bg-sky-500"></div>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Total Luas Lahan
              </p>
              <p className="text-2xl font-black text-sky-700 mt-1">
                {formatHa(kpi.totalLuasHa)}{' '}
                <span className="text-xs font-bold text-slate-500">Ha</span>
              </p>
            </div>
            <div className="p-2.5 bg-sky-50 text-sky-600 rounded-lg">
              <Layers size={20} />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 mt-2 font-medium">
            Cakupan lahan rehabilitasi mangrove
          </p>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 p-4 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 left-0 w-1 h-full bg-emerald-600"></div>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Total Mangrove ({selectedYearFilter === 'ALL_YEARS' ? `${startYear}–${endYear}` : selectedYearFilter})
              </p>
              <p className="text-2xl font-black text-emerald-700 mt-1">
                {formatNumber(kpi.totalBatang)}{' '}
                <span className="text-xs font-bold text-slate-500">Batang</span>
              </p>
            </div>
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-lg">
              <Trees size={20} />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 mt-2 font-medium">
            {yoyPct !== null ? (
              <span>
                <strong className={Number(yoyPct) >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                  {Number(yoyPct) >= 0 ? `+${yoyPct}%` : `${yoyPct}%`}
                </strong>{' '}
                dibanding {prevYear} · Kumulatif: <strong>{formatNumber(kpi.cumulativeAllYearsBatang)}</strong> Batang
              </span>
            ) : (
              <span>
                Akumulasi penanaman seluruh tahun ({startYear}–{endYear})
              </span>
            )}
          </p>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 p-4 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 left-0 w-1 h-full bg-teal-500"></div>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Keragaman & Kepadatan
              </p>
              <p className="text-2xl font-black text-teal-700 mt-1">
                {formatNumber(kpi.totalSpecies)}{' '}
                <span className="text-xs font-bold text-slate-500">Jenis Mangrove</span>
              </p>
            </div>
            <div className="p-2.5 bg-teal-50 text-teal-600 rounded-lg">
              <Sprout size={20} />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 mt-2 font-medium">
            Rata-rata kepadatan:{' '}
            <strong className="text-slate-700">{formatNumber(kpi.avgDensityPerHa)} Batang/Ha</strong>
          </p>
        </div>
      </div>

      {/* ── ROW 2: TREN PENANAMAN MANGROVE SELURUH TAHUN + LABEL KUMULATIF PADA GARIS ── */}
      <section className="bg-white rounded-lg shadow-xs border border-slate-200 p-4 md:p-5 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-3">
          <h3 className="text-[13px] font-bold text-[#1e3a8a] uppercase tracking-wider flex items-center gap-2">
            <TrendingUp size={18} className="text-[#1e3a8a]" />
            Tren Realisasi Penanaman Mangrove Seluruh Tahun ({startYear}–{endYear})
          </h3>
          <div className="flex items-center gap-4 text-[11px] font-semibold text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-[#1e3a8a] inline-block"></span>
              Penanaman per Tahun (Batang)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-emerald-600 inline-block"></span>
              <span className="w-2 h-2 rounded-full bg-emerald-600 inline-block -ml-2"></span>
              Total Kumulatif (Batang)
            </span>
          </div>
        </div>

        <div className="h-[310px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={yearlyTrendData}
              margin={{ top: 36, right: 28, left: 0, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis
                dataKey="tahun"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11.5, fill: '#1e293b', fontWeight: 700 }}
                interval={0}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 10, fill: '#64748b' }}
                tickFormatter={formatShort}
              />
              <Tooltip
                formatter={(val, name) => [`${formatNumber(val)} Batang`, name]}
                labelFormatter={(lbl) => `Tahun ${lbl}`}
              />
              <Bar
                dataKey="batang_tahunan"
                name="Penanaman Tahunan"
                fill="#1e3a8a"
                radius={[4, 4, 0, 0]}
                maxBarSize={54}
              >
                <LabelList
                  dataKey="batang_tahunan"
                  position="top"
                  style={{ fontSize: '10px', fill: '#1e3a8a', fontWeight: 'bold' }}
                  formatter={(v) => (v > 0 ? `${formatNumber(v)}` : '')}
                />
              </Bar>
              <Line
                type="monotone"
                dataKey="kumulatif"
                name="Total Kumulatif"
                stroke="#059669"
                strokeWidth={2.5}
                dot={{ r: 4.5, fill: '#059669', stroke: '#fff', strokeWidth: 1.5 }}
                activeDot={{ r: 6 }}
              >
                <LabelList
                  dataKey="kumulatif"
                  content={renderCumulativeLineLabel(yearlyTrendData)}
                />
              </Line>
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* ── ROW 3: SEBARAN MANGROVE PER TAHUN (SELURUH LOKASI DENGAN WARNA BERBEDA + LEGEND) & KOMPOSISI JENIS ── */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Grafik Sebaran Mangrove per Tahun (Non-Kumulatif, Seluruh Lokasi Beda Warna) */}
        <section className="xl:col-span-7 bg-white rounded-lg shadow-xs border border-slate-200 p-4 md:p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-3">
              <h3 className="text-[13px] font-bold text-[#1e3a8a] uppercase tracking-wider flex items-center gap-2">
                <BarChart2 size={18} className="text-emerald-600" />
                Sebaran Penanaman Mangrove per Tahun Berdasarkan Lokasi (Non-Kumulatif)
              </h3>
            </div>

            {/* Legend Lokasi dengan Warna Berbeda & Info Luas Lahan */}
            {locationSeries.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-3 bg-slate-50/80 border border-slate-100 rounded-md px-3 py-2">
                {locationSeries.map((ser) => (
                  <div key={ser.key} className="flex items-center gap-1.5 text-[11px]">
                    <span
                      className="w-3 h-3 rounded-xs shrink-0"
                      style={{ backgroundColor: ser.color }}
                    ></span>
                    <span className="font-bold text-slate-700">{ser.name}</span>
                    <span className="text-slate-500 font-semibold">({formatHa(ser.area_ha)} Ha)</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="h-[310px] w-full">
            {locationSeries.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 italic border border-dashed border-slate-200 rounded">
                Belum ada data lokasi dan penanaman mangrove. Silakan input melalui menu Data Entry.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={yearlyByLocationData}
                  margin={{ top: 24, right: 16, left: 0, bottom: 8 }}
                  barGap={4}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis
                    dataKey="tahun"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11.5, fill: '#1e293b', fontWeight: 700 }}
                    interval={0}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    tickFormatter={formatShort}
                  />
                  <Tooltip
                    content={<YearlyLocationTooltip locationSeries={locationSeries} />}
                  />
                  {locationSeries.map((ser) => (
                    <Bar
                      key={ser.key}
                      dataKey={ser.key}
                      name={ser.name}
                      fill={ser.color}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={38}
                    >
                      <LabelList
                        dataKey={ser.key}
                        position="top"
                        style={{ fontSize: '9.5px', fill: ser.color, fontWeight: 'bold' }}
                        formatter={(v) => (v > 0 ? formatShort(v) : '')}
                      />
                    </Bar>
                  ))}
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Grafik Komposisi Jenis Mangrove */}
        <section className="xl:col-span-5 bg-white rounded-lg shadow-xs border border-slate-200 p-4 md:p-5 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
            <h3 className="text-[13px] font-bold text-[#1e3a8a] uppercase tracking-wider flex items-center gap-2">
              <PieIcon size={18} className="text-sky-600" />
              Komposisi Jenis Mangrove ({periodLabel})
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center flex-1 min-h-[280px]">
            <div className="h-[230px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="qty"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={88}
                    paddingAngle={speciesChartData.length > 1 ? 2 : 0}
                    labelLine={false}
                    label={speciesChartData.length > 0 ? renderPieLabel : false}
                  >
                    {pieData.map((entry, idx) => (
                      <Cell key={`cell-${idx}`} fill={entry.fill} />
                    ))}
                  </Pie>
                  {speciesChartData.length > 0 && (
                    <Tooltip
                      formatter={(val, name) => [`${formatNumber(val)} Batang`, name]}
                    />
                  )}
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="flex flex-col gap-2 max-h-[240px] overflow-y-auto pr-1 minimal-scrollbar">
              {speciesChartData.length === 0 ? (
                <p className="text-xs text-slate-400 italic text-center">
                  Belum ada jenis mangrove tercatat.
                </p>
              ) : (
                speciesChartData.map((sp, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-2 p-2 rounded bg-slate-50 border border-slate-100 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: sp.fill }}
                      ></span>
                      <div className="truncate">
                        <p className="font-bold text-slate-800 truncate">{sp.name}</p>
                        <p className="text-[10px] text-slate-500">
                          {sp.locationCount} Lokasi · {sp.share}%
                        </p>
                      </div>
                    </div>
                    <span className="font-extrabold text-[#1e3a8a] shrink-0">
                      {formatNumber(sp.qty)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>

      {/* ── ROW 4: MATRIKS RINCIAN LOKASI × LUAS LAHAN × JENIS MANGROVE ── */}
      <section className="bg-white rounded-lg shadow-xs border border-slate-200 p-4 md:p-5">
        <h3 className="text-[13px] font-bold text-[#1e3a8a] uppercase tracking-wider border-b border-slate-100 pb-3 mb-4 flex items-center gap-2">
          <Layers size={18} className="text-emerald-600" />
          Matriks Keterhubungan Lokasi, Luas Lahan & Jenis Mangrove ({periodLabel})
        </h3>
        <div className="overflow-x-auto minimal-scrollbar">
          <table className="w-full text-[12.5px] text-left border-collapse">
            <thead className="bg-slate-50 text-slate-700 uppercase font-bold text-[11px]">
              <tr>
                <th className="px-3 py-2.5 border-b border-slate-200 w-10 text-center">No</th>
                <th className="px-4 py-2.5 border-b border-slate-200">Lokasi Konservasi</th>
                <th className="px-4 py-2.5 border-b border-slate-200 text-right">Luas Lahan</th>
                <th className="px-4 py-2.5 border-b border-slate-200">Rincian Jenis & Jumlah Mangrove</th>
                <th className="px-4 py-2.5 border-b border-slate-200 text-right">Total Mangrove</th>
                <th className="px-4 py-2.5 border-b border-slate-200 text-right">Kepadatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {locationChartData.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400 italic">
                    Belum ada data lokasi dan mangrove tercatat.
                  </td>
                </tr>
              ) : (
                locationChartData.map((loc, idx) => (
                  <tr key={loc.location} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-3 py-3 text-center text-slate-500 font-semibold align-top">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-3 font-bold text-[#1e3a8a] align-top">
                      <div>{loc.location}</div>
                      {selectedYearFilter === 'ALL_YEARS' && loc.yearDetails?.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {loc.yearDetails.map((yd) => (
                            <span
                              key={yd.year}
                              className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600"
                            >
                              {yd.year}: {formatNumber(yd.qty)}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-sky-700 align-top whitespace-nowrap">
                      {formatHa(loc.area_ha)} Ha
                    </td>
                    <td className="px-4 py-3 align-top">
                      {loc.speciesDetails.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {loc.speciesDetails.map((sp, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold"
                            >
                              <span>{sp.name}:</span>
                              <strong>{formatNumber(sp.qty)} Batang</strong>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-400 italic text-xs">Belum ada penanaman tercatat</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold text-emerald-700 align-top whitespace-nowrap">
                      {formatNumber(loc.batang)} Batang
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-600 align-top whitespace-nowrap">
                      {loc.area_ha > 0 ? `${formatNumber(loc.density)} Batang/Ha` : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── ROW 5: AI INSIGHT & DATA ANGGOTA BINAAN ── */}
      <GeminiInsight
        programName="Program Konservasi Mangrove BA-MAXI"
        period={periodLabel}
        quantitativeData={{
          rentang_tahun: `${startYear}-${endYear}`,
          total_lokasi_konservasi: kpi.totalLokasi,
          total_luas_lahan_ha: kpi.totalLuasHa,
          total_mangrove_batang: kpi.totalBatang,
          rata_rata_kepadatan_batang_per_ha: kpi.avgDensityPerHa,
          tren_tahunan: yearlyTrendData,
          rincian_per_lokasi: locationChartData.map((l) => ({
            lokasi: l.location,
            luas_ha: l.area_ha,
            total_batang: l.batang,
            per_tahun: l.yearDetails,
            jenis: l.speciesDetails
          })),
          komposisi_jenis_mangrove: speciesChartData.map((s) => ({
            jenis: s.name,
            jumlah_batang: s.qty,
            persentase: `${s.share}%`
          }))
        }}
        qualitativeData={{
          fokus: 'Rehabilitasi ekosistem pesisir, konservasi lahan mangrove berkelanjutan sejak 2021, dan penyerapan karbon biru (blue carbon) melalui program BA-MAXI PT Bukit Asam',
          kpi: 'Cakupan luas lahan konservasi (Ha), pertumbuhan populasi mangrove lintas tahun (Batang), keragaman spesies mangrove, dan kepadatan tegakan per hektar'
        }}
      />

      <BeneficiaryPanel />
    </div>
  );
});

export default BaMaxiAnalytics;
