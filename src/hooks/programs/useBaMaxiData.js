import { useMemo } from 'react';
import useAppStore from '../../store/useAppStore';

const SPECIES_COLORS = [
  '#059669', '#1e3a8a', '#0284c7', '#10b981', '#0d9488',
  '#2563eb', '#65a30d', '#0891b2', '#4f46e5', '#16a34a'
];

const LOCATION_COLORS = [
  '#1e3a8a', '#059669', '#d97706', '#0284c7', '#7c3aed',
  '#e11d48', '#0d9488', '#ea580c', '#4f46e5', '#16a34a'
];

/**
 * @param {string} selectedLocation - 'ALL' atau nama lokasi spesifik
 * @param {string} selectedYearFilter - 'ALL_YEARS' (default: seluruh tahun) atau tahun spesifik seperti '2021'
 */
export function useBaMaxiData(selectedLocation = 'ALL', selectedYearFilter = 'ALL_YEARS') {
  const selectedDate = useAppStore((state) => state.globalDate);
  const salesData = useAppStore((state) => state.salesData) || [];

  const currentYear = useMemo(() => {
    if (!selectedDate) return String(new Date().getFullYear());
    return String(selectedDate).split('-')[0] || String(new Date().getFullYear());
  }, [selectedDate]);

  return useMemo(() => {
    // 1. Parse Master Lokasi (Statis)
    const locationMap = {};
    salesData.forEach((row) => {
      if (row.Bulan === 'MASTER_LOKASI' && row['Kategori Produk'] === 'bamaxi_lokasi') {
        const name = (row.Operasional || '').trim();
        if (!name || name === '-') return;
        const areaHa = parseFloat(String(row.Produk ?? '0').replace(',', '.')) || 0;
        locationMap[name] = {
          name,
          area_ha: areaHa
        };
      }
    });

    // 2. Parse Seluruh Baris Mangrove Tahunan
    const mangroveRecords = [];
    const recordedYearNums = [];

    salesData.forEach((row) => {
      if (row.Bulan === 'TAHUNAN' && row['Kategori Produk'] === 'bamaxi_mangrove') {
        const yearStr = String(row.Tahun || currentYear);
        const yearNum = Number(yearStr);
        const locName = (row.Operasional || '-').trim();
        const speciesName = (row.Produk || '-').trim();
        const qty = Number(row.Jumlah) || 0;
        if (qty <= 0 && (!speciesName || speciesName === '-')) return;

        if (!Number.isNaN(yearNum) && yearNum >= 2020) {
          recordedYearNums.push(yearNum);
        }
        if (locName && locName !== '-' && !locationMap[locName]) {
          locationMap[locName] = { name: locName, area_ha: 0 };
        }

        mangroveRecords.push({
          year: yearStr,
          location: locName,
          species: speciesName || 'Mangrove',
          qty
        });
      }
    });

    const masterLocations = Object.values(locationMap);

    // Bangun rentang tahun berkesinambungan mulai 2021 (atau 2020 jika ada datanya) s.d. tahun berjalan/terakhir
    const minRecorded = recordedYearNums.length > 0 ? Math.min(...recordedYearNums) : 2021;
    const startYear = Math.min(2021, minRecorded);
    const nowYear = new Date().getFullYear();
    const maxRecorded = recordedYearNums.length > 0 ? Math.max(...recordedYearNums) : nowYear;
    const endYear = Math.max(nowYear, Number(currentYear) || nowYear, maxRecorded);

    const availableYears = [];
    for (let y = startYear; y <= endYear; y += 1) {
      availableYears.push(String(y));
    }

    // Filter berdasarkan Lokasi yang dipilih di Dashboard
    const filteredLocations =
      selectedLocation === 'ALL'
        ? masterLocations
        : masterLocations.filter((l) => l.name === selectedLocation);

    const recordsByLocation =
      selectedLocation === 'ALL'
        ? mangroveRecords
        : mangroveRecords.filter((r) => r.location === selectedLocation);

    // Filter berdasarkan Tahun: default 'ALL_YEARS' (Seluruh Tahun) atau tahun spesifik
    const activeRecords =
      selectedYearFilter === 'ALL_YEARS'
        ? recordsByLocation
        : recordsByLocation.filter((r) => r.year === String(selectedYearFilter));

    const refYearNum =
      selectedYearFilter === 'ALL_YEARS' ? Number(currentYear) : Number(selectedYearFilter);
    const prevRefYear = String(refYearNum - 1);
    const prevYearRecords = recordsByLocation.filter((r) => r.year === prevRefYear);

    // 3. KPI Utama
    const totalLokasi = filteredLocations.length;
    const totalLuasHa = filteredLocations.reduce((sum, l) => sum + (l.area_ha || 0), 0);
    const totalBatang = activeRecords.reduce((sum, r) => sum + r.qty, 0);
    const prevYearBatang = prevYearRecords.reduce((sum, r) => sum + r.qty, 0);
    const cumulativeAllYearsBatang = recordsByLocation.reduce((sum, r) => sum + r.qty, 0);

    // 4. Komposisi Jenis Mangrove
    const speciesAgg = {};
    activeRecords.forEach((r) => {
      const key = r.species.trim();
      if (!key) return;
      if (!speciesAgg[key]) {
        speciesAgg[key] = { name: key, qty: 0, locations: new Set() };
      }
      speciesAgg[key].qty += r.qty;
      if (r.location && r.location !== '-') {
        speciesAgg[key].locations.add(r.location);
      }
    });

    const speciesChartData = Object.values(speciesAgg)
      .sort((a, b) => b.qty - a.qty)
      .map((item, idx) => ({
        name: item.name,
        qty: item.qty,
        locationCount: item.locations.size,
        share: totalBatang > 0 ? Number(((item.qty / totalBatang) * 100).toFixed(1)) : 0,
        fill: SPECIES_COLORS[idx % SPECIES_COLORS.length]
      }));

    // 5. Data Matriks per Lokasi
    const locationChartData = filteredLocations.map((loc) => {
      const locRecs = activeRecords.filter((r) => r.location === loc.name);
      const spMap = {};
      const yrMap = {};
      let sumBatang = 0;

      locRecs.forEach((r) => {
        sumBatang += r.qty;
        spMap[r.species] = (spMap[r.species] || 0) + r.qty;
        yrMap[r.year] = (yrMap[r.year] || 0) + r.qty;
      });

      const speciesDetails = Object.entries(spMap)
        .map(([name, qty]) => ({ name, qty }))
        .sort((a, b) => b.qty - a.qty);

      const yearDetails = Object.entries(yrMap)
        .map(([year, qty]) => ({ year, qty }))
        .sort((a, b) => Number(a.year) - Number(b.year));

      const density = loc.area_ha > 0 ? Math.round(sumBatang / loc.area_ha) : 0;

      return {
        location: loc.name,
        area_ha: Number((loc.area_ha || 0).toFixed(2)),
        batang: sumBatang,
        density,
        speciesCount: speciesDetails.length,
        speciesDetails,
        yearDetails
      };
    });

    locationChartData.sort((a, b) => b.batang - a.batang || b.area_ha - a.area_ha);

    // 6. Seri Lokasi & Grafik Sebaran Mangrove PER TAHUN (Non-Kumulatif, Beda Warna per Lokasi)
    // Gunakan safe key "loc_0", "loc_1" agar tanda titik pada "Kec." / "Kab." tidak merusak parser key Recharts
    const locationSeries = filteredLocations.map((loc, idx) => ({
      key: `loc_${idx}`,
      name: loc.name,
      area_ha: Number((loc.area_ha || 0).toFixed(2)),
      color: LOCATION_COLORS[idx % LOCATION_COLORS.length]
    }));

    const targetYearsForLocationChart =
      selectedYearFilter === 'ALL_YEARS' ? availableYears : [String(selectedYearFilter)];

    const yearlyByLocationData = targetYearsForLocationChart.map((yr) => {
      const row = {
        tahun: yr,
        total_tahun: 0,
        _speciesByKey: {}
      };

      locationSeries.forEach((ser) => {
        const recs = recordsByLocation.filter(
          (r) => r.year === yr && r.location === ser.name
        );
        const sumQty = recs.reduce((s, r) => s + r.qty, 0);
        row[ser.key] = sumQty;
        row.total_tahun += sumQty;

        const spMap = {};
        recs.forEach((r) => {
          spMap[r.species] = (spMap[r.species] || 0) + r.qty;
        });
        row._speciesByKey[ser.key] = Object.entries(spMap).map(([name, qty]) => ({
          name,
          qty
        }));
      });

      return row;
    });

    // 7. Tren Tahunan Lengkap (Penanaman per Tahun + Garis Total Kumulatif)
    let runningCumulative = 0;
    const yearlyTrendData = availableYears.map((yr) => {
      const yrRecs = recordsByLocation.filter((r) => r.year === yr);
      const yrBatang = yrRecs.reduce((s, r) => s + r.qty, 0);
      const yrSpeciesSet = new Set(yrRecs.map((r) => r.species.toLowerCase()));
      runningCumulative += yrBatang;
      return {
        tahun: yr,
        batang_tahunan: yrBatang,
        kumulatif: runningCumulative,
        jumlah_jenis: yrSpeciesSet.size
      };
    });

    const avgDensityPerHa = totalLuasHa > 0 ? Math.round(totalBatang / totalLuasHa) : 0;

    return {
      currentYear,
      prevYear: prevRefYear,
      startYear: String(startYear),
      endYear: String(endYear),
      masterLocations,
      availableYears,
      locationSeries,
      yearlyByLocationData,
      kpi: {
        totalLokasi,
        totalLuasHa,
        totalBatang,
        prevYearBatang,
        cumulativeAllYearsBatang,
        totalSpecies: speciesChartData.length,
        avgDensityPerHa
      },
      locationChartData,
      speciesChartData,
      yearlyTrendData
    };
  }, [salesData, currentYear, selectedLocation, selectedYearFilter]);
}
