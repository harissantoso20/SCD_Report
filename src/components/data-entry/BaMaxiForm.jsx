import React, { useMemo } from 'react';
import useAppStore from '../../store/useAppStore';
import { MapPin, Plus } from '../Icons';
import { Trash2, Trees, Layers } from 'lucide-react';
import { isBaMaxiProgram } from '../../utils/programUtils';

const formatNumber = (val) => new Intl.NumberFormat('id-ID').format(Number(val) || 0);
const formatHa = (val) => {
  const num = parseFloat(String(val ?? '').replace(',', '.'));
  if (Number.isNaN(num)) return '0';
  return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(num);
};

export default function BaMaxiForm({ selectedProgram, tablesData = {}, handleTableChange }) {
  const selectedDate = useAppStore((state) => state.globalDate);
  const activeYear = useMemo(() => {
    if (!selectedDate) return new Date().getFullYear();
    const d = new Date(selectedDate);
    return Number.isNaN(d.getTime()) ? new Date().getFullYear() : d.getFullYear();
  }, [selectedDate]);

  const rawLokasi = tablesData.bamaxi_lokasi || [];
  const rawMangrove = tablesData.bamaxi_mangrove || [];

  // Tampilkan minimal 1 baris input kosong jika belum ada data sama sekali
  const lokasiRows =
    rawLokasi.length > 0
      ? rawLokasi
      : [{ id: 'init-loc-1', location_name: '', original_name: '', area_ha: '' }];

  const validLocations = useMemo(
    () =>
      lokasiRows.filter(
        (loc) => loc && typeof loc.location_name === 'string' && loc.location_name.trim() !== ''
      ),
    [lokasiRows]
  );

  const defaultLocationName = validLocations[0]?.location_name?.trim() || '';

  const mangroveRows =
    rawMangrove.length > 0
      ? rawMangrove
      : [
          {
            id: 'init-mgv-1',
            location_name: defaultLocationName,
            species_name: '',
            qty: ''
          }
        ];

  // Hitung statistik terhubung per lokasi untuk indikator langsung di form
  const locationSummary = useMemo(() => {
    const map = {};
    validLocations.forEach((loc) => {
      const key = loc.location_name.trim();
      map[key] = {
        location_name: key,
        area_ha: parseFloat(String(loc.area_ha ?? '0').replace(',', '.')) || 0,
        total_batang: 0,
        species: []
      };
    });

    mangroveRows.forEach((m) => {
      const locKey = (m.location_name || '').trim();
      const species = (m.species_name || '').trim();
      const qty = parseInt(m.qty, 10) || 0;
      if (!locKey || (!species && qty <= 0)) return;

      if (!map[locKey]) {
        map[locKey] = {
          location_name: locKey,
          area_ha: 0,
          total_batang: 0,
          species: []
        };
      }
      map[locKey].total_batang += qty;
      map[locKey].species.push({ name: species || '-', qty });
    });

    return map;
  }, [validLocations, mangroveRows]);

  const totalLuasHa = useMemo(
    () =>
      validLocations.reduce(
        (acc, loc) => acc + (parseFloat(String(loc.area_ha ?? '0').replace(',', '.')) || 0),
        0
      ),
    [validLocations]
  );

  const totalBatangTahunIni = useMemo(
    () => mangroveRows.reduce((acc, m) => acc + (parseInt(m.qty, 10) || 0), 0),
    [mangroveRows]
  );

  const uniqueSpeciesCount = useMemo(() => {
    const set = new Set();
    mangroveRows.forEach((m) => {
      const s = (m.species_name || '').trim().toLowerCase();
      if (s) set.add(s);
    });
    return set.size;
  }, [mangroveRows]);

  // ── HANDLERS PANEL 1: MASTER LOKASI (STATIS) ──
  const handleLokasiFieldChange = (id, field, val) => {
    const baseList = [...lokasiRows];
    const idx = baseList.findIndex((r) => r.id === id);
    if (idx === -1) return;

    const prevName = (baseList[idx].location_name || '').trim();
    const updatedRow = { ...baseList[idx], [field]: val };
    baseList[idx] = updatedRow;
    handleTableChange('bamaxi_lokasi', baseList);

    // Sinkronisasi otomatis ke baris Mangrove Tahunan yang terhubung ke nama lokasi ini
    if (field === 'location_name') {
      const nextTrimmed = val.trim();
      if (rawMangrove.length > 0) {
        let changed = false;
        const syncedMangrove = rawMangrove.map((m) => {
          const mLoc = (m.location_name || '').trim();
          if ((prevName && mLoc === prevName) || (!mLoc && idx === 0 && nextTrimmed)) {
            changed = true;
            return { ...m, location_name: val };
          }
          return m;
        });
        if (changed) {
          handleTableChange('bamaxi_mangrove', syncedMangrove);
        }
      }
    }
  };

  const handleAddLokasiRow = () => {
    const nextRows = [
      ...lokasiRows,
      {
        id: `loc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        location_name: '',
        original_name: '',
        area_ha: ''
      }
    ];
    handleTableChange('bamaxi_lokasi', nextRows);
  };

  const handleRemoveLokasiRow = (id) => {
    const target = lokasiRows.find((r) => r.id === id);
    const targetName = (target?.location_name || '').trim();
    const linkedCount = targetName
      ? mangroveRows.filter(
          (m) =>
            (m.location_name || '').trim() === targetName &&
            ((m.species_name || '').trim() !== '' || (parseInt(m.qty, 10) || 0) > 0)
        ).length
      : 0;

    if (linkedCount > 0) {
      const ok = window.confirm(
        `Lokasi "${targetName}" terhubung dengan ${linkedCount} baris data mangrove tahun ${activeYear}. Hapus lokasi beserta data mangrove yang terhubung di tahun ini?`
      );
      if (!ok) return;
    }

    const remainingLokasi = lokasiRows.filter((r) => r.id !== id);
    handleTableChange('bamaxi_lokasi', remainingLokasi);

    if (targetName && rawMangrove.length > 0) {
      const remainingMangrove = rawMangrove.filter(
        (m) => (m.location_name || '').trim() !== targetName
      );
      handleTableChange('bamaxi_mangrove', remainingMangrove);
    }
  };

  // ── HANDLERS PANEL 2: DATA MANGROVE TAHUNAN ──
  const handleMangroveFieldChange = (id, field, val) => {
    const baseList = [...mangroveRows];
    const idx = baseList.findIndex((r) => r.id === id);
    if (idx === -1) return;

    const currentRow = baseList[idx];
    const resolvedLocation =
      field === 'location_name'
        ? val
        : (currentRow.location_name || '').trim() || defaultLocationName;

    baseList[idx] = {
      ...currentRow,
      location_name: resolvedLocation,
      [field]: val
    };
    handleTableChange('bamaxi_mangrove', baseList);
  };

  const handleAddMangroveRow = (presetLocationName = '') => {
    const chosenLoc = presetLocationName || defaultLocationName;
    const baseList = rawMangrove.length > 0 ? [...rawMangrove] : [...mangroveRows];
    baseList.push({
      id: `mgv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      location_name: chosenLoc,
      species_name: '',
      qty: ''
    });
    handleTableChange('bamaxi_mangrove', baseList);
  };

  const handleRemoveMangroveRow = (id) => {
    const remaining = mangroveRows.filter((r) => r.id !== id);
    handleTableChange('bamaxi_mangrove', remaining);
  };

  // Daftar opsi lokasi untuk dropdown (termasuk fallback jika ada nama lokasi historis)
  const locationOptions = useMemo(() => {
    const names = validLocations.map((l) => ({
      name: l.location_name.trim(),
      area_ha: l.area_ha
    }));
    const existingSet = new Set(names.map((n) => n.name));
    mangroveRows.forEach((m) => {
      const mLoc = (m.location_name || '').trim();
      if (mLoc && !existingSet.has(mLoc)) {
        existingSet.add(mLoc);
        names.push({ name: mLoc, area_ha: '0' });
      }
    });
    return names;
  }, [validLocations, mangroveRows]);

  return (
    <div className="flex flex-col gap-8 w-full">
      {/* ══════════════════════════════════════════════════════════════════
          PANEL 1: DATA STATIS (EDITABLE) — LOKASI & LUAS LAHAN (HA)
      ══════════════════════════════════════════════════════════════════ */}
      <div className="flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 pb-2.5 mb-4">
          <h3 className="text-[14px] font-bold text-[#25326a] uppercase tracking-wider flex items-center gap-2">
            <MapPin size={18} className="text-[#1e3a8a]" />
            1. Master Lokasi & Luas Lahan Konservasi
          </h3>
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded bg-blue-50 text-[#1e3a8a] border border-blue-200 uppercase tracking-wide">
            Data Statis · Editable
          </span>
        </div>

        <div className="overflow-x-auto border border-gray-200 shadow-xs bg-white rounded-md">
          <table className="w-full text-[13px] text-left border-collapse">
            <thead className="bg-[#f8f9fa] text-[#25326a] uppercase font-bold text-[12px]">
              <tr>
                <th className="px-3 py-3 border-b border-gray-200 w-12 text-center">No</th>
                <th className="px-4 py-3 border-b border-gray-200">Nama Lokasi</th>
                <th className="px-4 py-3 border-b border-gray-200 w-52">Luas Lahan (Ha)</th>
                <th className="px-4 py-3 border-b border-gray-200 w-56">Mangrove Terhubung ({activeYear})</th>
                <th className="px-3 py-3 border-b border-gray-200 w-20 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {lokasiRows.map((row, idx) => {
                const trimmedName = (row.location_name || '').trim();
                const stat = trimmedName ? locationSummary[trimmedName] : null;
                return (
                  <tr key={row.id} className="hover:bg-blue-50/40 transition-colors">
                    <td className="px-3 py-2.5 text-center font-semibold text-gray-500">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-2.5">
                      <input
                        type="text"
                        placeholder="Ketik nama lokasi..."
                        className="w-full border border-gray-300 px-3 py-1.5 rounded focus:outline-none focus:border-[#1e3a8a] font-semibold text-gray-800"
                        value={row.location_name}
                        onChange={(e) =>
                          handleLokasiFieldChange(row.id, 'location_name', e.target.value)
                        }
                      />
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center border border-gray-300 rounded bg-white focus-within:border-[#1e3a8a] overflow-hidden">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="0"
                          className="w-full px-3 py-1.5 focus:outline-none font-medium text-gray-800"
                          value={row.area_ha}
                          onChange={(e) =>
                            handleLokasiFieldChange(row.id, 'area_ha', e.target.value)
                          }
                        />
                        <span className="px-2.5 py-1.5 bg-gray-50 border-l border-gray-200 text-xs font-bold text-gray-600 select-none">
                          Ha
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      {stat && stat.species.length > 0 ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {stat.species.length} Jenis · {formatNumber(stat.total_batang)} Batang
                        </span>
                      ) : (
                        <span className="text-xs text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveLokasiRow(row.id)}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                        title="Hapus lokasi"
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
          <button
            type="button"
            onClick={handleAddLokasiRow}
            className="flex items-center gap-1.5 bg-[#1e3a8a] hover:bg-blue-900 text-white px-3.5 py-1.5 rounded text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            <Plus size={14} /> Tambah Lokasi
          </button>
          <div className="flex items-center gap-4 text-xs font-bold text-gray-700 bg-gray-50 px-3.5 py-1.5 rounded border border-gray-200">
            <span>Total Lokasi: <strong className="text-[#1e3a8a]">{validLocations.length}</strong></span>
            <span className="text-gray-300">|</span>
            <span>Total Luas Lahan: <strong className="text-emerald-700">{formatHa(totalLuasHa)} Ha</strong></span>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          PANEL 2: DATA PERIODIK (TAHUNAN) — JENIS & JUMLAH MANGROVE
      ══════════════════════════════════════════════════════════════════ */}
      <div className="flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 pb-2.5 mb-4">
          <h3 className="text-[14px] font-bold text-[#25326a] uppercase tracking-wider flex items-center gap-2">
            <Trees size={18} className="text-emerald-600" />
            2. Data Penanaman Mangrove Tahunan (Tahun {activeYear})
          </h3>
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 uppercase tracking-wide">
            Periodik Tahunan · Tahun {activeYear}
          </span>
        </div>

        {locationOptions.length === 0 ? (
          <div className="p-5 bg-amber-50/70 border border-amber-200 rounded-md text-xs text-amber-900 font-medium">
            Silakan isi minimal <strong>1 Nama Lokasi</strong> pada tabel <em>Master Lokasi & Luas Lahan</em> di atas terlebih dahulu agar jenis dan jumlah mangrove dapat terhubung ke lokasi.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto border border-gray-200 shadow-xs bg-white rounded-md">
              <table className="w-full text-[13px] text-left border-collapse">
                <thead className="bg-[#f8f9fa] text-[#25326a] uppercase font-bold text-[12px]">
                  <tr>
                    <th className="px-3 py-3 border-b border-gray-200 w-12 text-center">No</th>
                    <th className="px-4 py-3 border-b border-gray-200 w-1/3">Lokasi (Terhubung)</th>
                    <th className="px-4 py-3 border-b border-gray-200">Jenis Mangrove</th>
                    <th className="px-4 py-3 border-b border-gray-200 w-56">Jumlah Mangrove (Batang)</th>
                    <th className="px-3 py-3 border-b border-gray-200 w-32 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {mangroveRows.map((row, idx) => {
                    const selectedLoc =
                      (row.location_name || '').trim() || locationOptions[0]?.name || '';
                    return (
                      <tr key={row.id} className="hover:bg-emerald-50/30 transition-colors">
                        <td className="px-3 py-2.5 text-center font-semibold text-gray-500">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-2.5">
                          <select
                            className="w-full border border-gray-300 px-3 py-1.5 rounded bg-white focus:outline-none focus:border-[#1e3a8a] font-semibold text-gray-800 cursor-pointer"
                            value={selectedLoc}
                            onChange={(e) =>
                              handleMangroveFieldChange(row.id, 'location_name', e.target.value)
                            }
                          >
                            {locationOptions.map((opt) => (
                              <option key={opt.name} value={opt.name}>
                                {opt.name} ({formatHa(opt.area_ha)} Ha)
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-2.5">
                          <input
                            type="text"
                            placeholder="Ketik jenis mangrove..."
                            className="w-full border border-gray-300 px-3 py-1.5 rounded focus:outline-none focus:border-[#1e3a8a] text-gray-800 font-medium"
                            value={row.species_name}
                            onChange={(e) =>
                              handleMangroveFieldChange(row.id, 'species_name', e.target.value)
                            }
                          />
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center border border-gray-300 rounded bg-white focus-within:border-[#1e3a8a] overflow-hidden">
                            <input
                              type="number"
                              min="0"
                              placeholder="0"
                              className="w-full px-3 py-1.5 focus:outline-none font-semibold text-gray-800"
                              value={row.qty}
                              onChange={(e) =>
                                handleMangroveFieldChange(row.id, 'qty', e.target.value)
                              }
                            />
                            <span className="px-2.5 py-1.5 bg-gray-50 border-l border-gray-200 text-xs font-bold text-gray-600 select-none">
                              Batang
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleAddMangroveRow(selectedLoc)}
                              className="px-2 py-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded transition-colors cursor-pointer"
                              title={`Tambah jenis mangrove lain di lokasi ${selectedLoc}`}
                            >
                              + Jenis
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveMangroveRow(row.id)}
                              className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                              title="Hapus baris"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
              <button
                type="button"
                onClick={() => handleAddMangroveRow()}
                className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 rounded text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                <Plus size={14} /> Tambah Baris Mangrove
              </button>
              <div className="flex items-center gap-4 text-xs font-bold text-gray-700 bg-gray-50 px-3.5 py-1.5 rounded border border-gray-200">
                <span>Jenis Mangrove ({activeYear}): <strong className="text-[#1e3a8a]">{uniqueSpeciesCount} Jenis</strong></span>
                <span className="text-gray-300">|</span>
                <span>Total Mangrove ({activeYear}): <strong className="text-emerald-700">{formatNumber(totalBatangTahunIni)} Batang</strong></span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          RINGKASAN KETERHUBUNGAN LOKASI × JENIS MANGROVE
      ══════════════════════════════════════════════════════════════════ */}
      {Object.keys(locationSummary).length > 0 && (
        <div className="bg-slate-50/80 border border-slate-200 rounded-md p-4">
          <h4 className="text-xs font-bold text-[#25326a] uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <Layers size={15} className="text-[#1e3a8a]" />
            Ringkasan Terhubung per Lokasi — Tahun {activeYear}
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {Object.values(locationSummary).map((loc) => (
              <div
                key={loc.location_name}
                className="bg-white border border-slate-200 rounded p-3 shadow-2xs flex flex-col justify-between gap-2"
              >
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
                  <div>
                    <p className="text-xs font-extrabold text-[#1e3a8a]">{loc.location_name}</p>
                    <p className="text-[11px] font-semibold text-slate-500">
                      Luas Lahan: <span className="text-slate-800">{formatHa(loc.area_ha)} Ha</span>
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-extrabold shrink-0">
                    {formatNumber(loc.total_batang)} Batang
                  </span>
                </div>

                {loc.species.length > 0 ? (
                  <ul className="space-y-1 text-[11.5px]">
                    {loc.species.map((sp, i) => (
                      <li key={i} className="flex items-center justify-between text-slate-700">
                        <span className="truncate pr-2 font-medium">• {sp.name}</span>
                        <span className="font-bold text-slate-900 shrink-0">
                          {formatNumber(sp.qty)} Batang
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-slate-400 italic">
                    Belum ada data mangrove di tahun {activeYear}.
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
