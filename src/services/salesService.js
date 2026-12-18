import { supabase } from '../lib/supabaseClient';
import { safeInteger, safeString } from '../utils/sanitize';
import { isBaMaxiProgram } from '../utils/programUtils';

export const salesService = {
  fetchSalesData: async (fuzzyKeyword, globalProgram, targetYear, targetMonth) => {
    const isBaMaxi = isBaMaxiProgram(globalProgram);
    const targetYearNum = Number(targetYear);
    const prevYearStr = (targetYearNum - 1).toString();

    let query = supabase
      .from('SCD_Report_Sales_Data')
      .select('*')
      .ilike('Program', fuzzyKeyword);

    // Untuk BA-MAXI, ambil seluruh histori tahunan sekaligus MASTER_LOKASI statis
    if (!isBaMaxi) {
      query = query.in('Tahun', [targetYear, prevYearStr]);
    }

    const { data, error } = await query;
    if (error) throw error;

    let extraFields = {};
    let tablesData = isBaMaxi ? { bamaxi_lokasi: [], bamaxi_mangrove: [] } : {};
    let salesData = data || [];

    if (salesData.length > 0) {
      // Deduplicate salesData to mitigate Supabase RLS DELETE failure
      const dedupMap = {};
      salesData.forEach(row => {
        const key = `${row.Program}_${row.Tahun}_${row.Bulan}_${row['Kategori Produk']}_${row.Produk}_${row.Operasional}`;
        if (!dedupMap[key] || dedupMap[key].id < row.id) {
          dedupMap[key] = row;
        }
      });
      salesData = Object.values(dedupMap);

      if (isBaMaxi) {
        const lokasiList = [];
        const mangroveList = [];

        salesData
          .slice()
          .sort((a, b) => (a.id || 0) - (b.id || 0))
          .forEach((row) => {
            const cat = row['Kategori Produk'];
            if (row.Bulan === 'MASTER_LOKASI' && cat === 'bamaxi_lokasi') {
              const locName = row.Operasional && row.Operasional !== '-' ? row.Operasional : '';
              const areaVal = row.Produk && row.Produk !== '-' ? row.Produk : '';
              if (locName) {
                lokasiList.push({
                  id: row.id || (Date.now() + Math.random()),
                  location_name: locName,
                  original_name: locName,
                  area_ha: areaVal
                });
              }
            } else if (
              row.Bulan === 'TAHUNAN' &&
              cat === 'bamaxi_mangrove' &&
              String(row.Tahun) === String(targetYear)
            ) {
              mangroveList.push({
                id: row.id || (Date.now() + Math.random()),
                location_name: row.Operasional && row.Operasional !== '-' ? row.Operasional : '',
                species_name: row.Produk && row.Produk !== '-' ? row.Produk : '',
                qty: row.Jumlah !== null && row.Jumlah !== undefined ? String(row.Jumlah) : ''
              });
            }
          });

        tablesData.bamaxi_lokasi = lokasiList;
        tablesData.bamaxi_mangrove = mangroveList;
        return { extraFields, tablesData, salesData };
      }

      salesData.forEach(row => {
        if (!targetMonth || row.Bulan === targetMonth) {
          if (row.Operasional && row.Operasional !== '-') {
            extraFields[row.Operasional] = row['Value Operasional'];
          }
          if (row['Kategori Produk'] && row['Kategori Produk'] !== '-') {
            const cat = row['Kategori Produk'];
            if (!tablesData[cat]) tablesData[cat] = [];
            if (cat === 'operasional') {
              tablesData[cat].push({
                id: row.id || (Date.now() + Math.random()),
                item_pengeluaran: row.Produk,
                qty: row.Jumlah,
                satuan: row.Satuan_1,
                harga_satuan: row['Harga Satuan'],
                total_harga: row.Omzet
              });
            } else if (cat === 'panen' || cat === 'penjualan') {
              tablesData[cat].push({
                id: row.id || (Date.now() + Math.random()),
                product_name: row.Produk,
                qty_buah: row['Value Operasional'] !== null && row['Value Operasional'] !== undefined && row['Value Operasional'] !== 0 ? row['Value Operasional'] : '',
                qty_kg: row.Jumlah !== null && row.Jumlah !== undefined && row.Jumlah !== 0 ? row.Jumlah : '',
                qty: row.Jumlah,
                unit: row.Satuan_1 || 'Kg',
                unit_price: row['Harga Satuan'] || '',
                revenue: row.Omzet || ''
              });
            } else {
              tablesData[cat].push({
                id: row.id || (Date.now() + Math.random()),
                product_name: row.Produk,
                qty: row.Jumlah,
                unit: row.Satuan_1,
                unit_price: row['Harga Satuan'],
                revenue: row.Omzet
              });
            }
          }
        }
      });
    }

    return { extraFields, tablesData, salesData };
  },

  upsertSalesData: async (globalProgram, monthNames, targetMonth, targetYear, payload, fuzzyKeyword) => {
    const isBaMaxi = isBaMaxiProgram(globalProgram);
    const programFilter = fuzzyKeyword || `%${globalProgram.trim()}%`;

    // ── KHUSUS PROGRAM BA-MAXI: Master Lokasi Statis + Data Mangrove Tahunan ──
    if (isBaMaxi) {
      const lokasiRows = payload.tablesData?.bamaxi_lokasi || [];
      const mangroveRows = payload.tablesData?.bamaxi_mangrove || [];

      const validLokasi = lokasiRows.filter(
        (loc) => loc && typeof loc.location_name === 'string' && loc.location_name.trim() !== ''
      );

      // 1. Sinkronkan perubahan nama lokasi ke histori tahun-tahun lain di Supabase agar relasi tidak putus
      for (const loc of validLokasi) {
        const oldName = (loc.original_name || '').trim();
        const newName = loc.location_name.trim();
        if (oldName && newName && oldName !== newName) {
          await supabase
            .from('SCD_Report_Sales_Data')
            .update({ Operasional: newName })
            .ilike('Program', programFilter)
            .eq('Bulan', 'TAHUNAN')
            .eq('Kategori Produk', 'bamaxi_mangrove')
            .eq('Operasional', oldName);
        }
      }

      // 2. Hapus Master Lokasi lama & Data Mangrove Tahunan untuk targetYear saja
      const { error: delMasterErr } = await supabase
        .from('SCD_Report_Sales_Data')
        .delete()
        .ilike('Program', programFilter)
        .eq('Bulan', 'MASTER_LOKASI');
      if (delMasterErr) throw delMasterErr;

      const { error: delYearErr } = await supabase
        .from('SCD_Report_Sales_Data')
        .delete()
        .ilike('Program', programFilter)
        .eq('Bulan', 'TAHUNAN')
        .eq('Tahun', targetYear);
      if (delYearErr) throw delYearErr;

      const baMaxiPayloads = [];

      // 3. Siapkan payload Master Lokasi Statis (Tahun: 2000, Bulan: MASTER_LOKASI)
      validLokasi.forEach((loc) => {
        const cleanArea = String(loc.area_ha ?? '')
          .replace(',', '.')
          .replace(/[^0-9.]/g, '')
          .trim() || '0';

        baMaxiPayloads.push({
          "Program": globalProgram,
          "Bulan": "MASTER_LOKASI",
          "Tahun": 2000,
          "Operasional": safeString(loc.location_name.trim()),
          "Value Operasional": 0,
          "Satuan": "Ha",
          "Kategori Produk": "bamaxi_lokasi",
          "Produk": safeString(cleanArea),
          "Jumlah": 0,
          "Satuan_1": "Ha",
          "Harga Satuan": 0,
          "Omzet": 0
        });
      });

      // 4. Siapkan payload Data Mangrove Tahunan (Tahun: targetYear, Bulan: TAHUNAN)
      const fallbackLoc = validLokasi[0]?.location_name?.trim() || '-';
      mangroveRows.forEach((item) => {
        const species = (item?.species_name || '').trim();
        const qtyVal = safeInteger(item?.qty);
        if (!species && qtyVal <= 0) return;

        const linkedLocation = (item?.location_name || '').trim() || fallbackLoc;
        baMaxiPayloads.push({
          "Program": globalProgram,
          "Bulan": "TAHUNAN",
          "Tahun": targetYear,
          "Operasional": safeString(linkedLocation),
          "Value Operasional": 0,
          "Satuan": "Ha",
          "Kategori Produk": "bamaxi_mangrove",
          "Produk": safeString(species || '-'),
          "Jumlah": qtyVal,
          "Satuan_1": "Batang",
          "Harga Satuan": 0,
          "Omzet": 0
        });
      });

      if (baMaxiPayloads.length > 0) {
        const { error: insErr } = await supabase
          .from('SCD_Report_Sales_Data')
          .insert(baMaxiPayloads);
        if (insErr) throw insErr;
      }
      return;
    }

    // ── PROGRAM REGULER (BULANAN) ──
    // 1. Delete old sales data
    const { error: delErr } = await supabase.from('SCD_Report_Sales_Data')
      .delete()
      .ilike('Program', programFilter)
      .in('Bulan', monthNames)
      .eq('Tahun', targetYear);
      
    if (delErr) throw delErr;

    const salesPayloads = [];
    const { tablesData, extraFields } = payload;

    // 2. Sanitize and prepare new sales data
    if (extraFields) {
      Object.entries(extraFields).forEach(([field, value]) => {
        let opSatuan = "Kegiatan"; 
        if (field === "Masa Tanam") opSatuan = "Bulan";
        else if (field === "Luas Lahan") opSatuan = "Ha";
        else if (field === "Bibit") opSatuan = "Batang";
        else if (field === "Pupuk") opSatuan = "Kg";
        else if (field === "Pakan") opSatuan = "Kg";
        else if (field === "Total Siklus" || field === "Total DOC/DOD" || field === "Total Panen (Ekor)" || field === "Populasi Hewan Ternak") opSatuan = "Ekor";
        else if (field === "FCR" || field === "Tingkat Kematian (%)" || field === "Keseragaman (%)" || field === "Index Performa") opSatuan = "%";
        else if (field === "Bahan Baku" || field === "Total Panen (Kg)") opSatuan = "Kg";
        else if (field === "Energi Dihasilkan" || field === "Energi Dimanfaatkan" || field === "Potensi Pengurangan Emisi") opSatuan = "kWh";
        else if (field === "Jumlah Anggota" || field === "Mitra Kerja") opSatuan = "Orang";
        else if (field === "Penjualan Domestik" || field === "Penjualan Ekspor") opSatuan = "Rp";
        else if (field === "Sampah Organik" || field === "Sampah Non Organik" || field === "Minyak Jelantah") opSatuan = "Kg";

        salesPayloads.push({
          "Program": globalProgram,
          "Bulan": targetMonth,
          "Tahun": targetYear,
          "Operasional": safeString(field),
          "Value Operasional": safeInteger(value),
          "Satuan": opSatuan,
          "Kategori Produk": "-",
          "Produk": "-",
          "Jumlah": 0,
          "Satuan_1": "-",
          "Harga Satuan": 0,
          "Omzet": 0
        });
      });
    }

    if (tablesData) {
      Object.entries(tablesData).forEach(([category, items]) => {
        items.forEach(item => {
          if (category === 'operasional') {
            if (item.item_pengeluaran) {
              salesPayloads.push({
                "Program": globalProgram,
                "Bulan": targetMonth,
                "Tahun": targetYear,
                "Operasional": "-",
                "Value Operasional": 0,
                "Satuan": "-",
                "Kategori Produk": "operasional",
                "Produk": safeString(item.item_pengeluaran),
                "Jumlah": safeInteger(item.qty),
                "Satuan_1": safeString(item.satuan),
                "Harga Satuan": safeInteger(item.harga_satuan),
                "Omzet": safeInteger(item.total_harga)
              });
            }
          } else if (item.product_name) {
            const hasQtyBuah = item.qty_buah !== undefined && item.qty_buah !== null && item.qty_buah !== '';
            const finalQty = item.qty_kg !== undefined && item.qty_kg !== '' ? safeInteger(item.qty_kg) : safeInteger(item.qty);

            const defaultUnit = category.includes('pembesaran') 
              ? (category.includes('batang') ? 'Batang' : 'Ekor') 
              : 'Kg';

            salesPayloads.push({
              "Program": globalProgram,
              "Bulan": targetMonth,
              "Tahun": targetYear,
              "Operasional": hasQtyBuah ? "Qty Buah" : "-",
              "Value Operasional": hasQtyBuah ? safeInteger(item.qty_buah) : 0,
              "Satuan": hasQtyBuah ? "Buah" : "-",
              "Kategori Produk": safeString(item.jenis_produk || category),
              "Produk": safeString(item.product_name),
              "Jumlah": safeInteger(finalQty),
              "Satuan_1": safeString(item.unit || defaultUnit),
              "Harga Satuan": safeInteger(item.unit_price),
              "Omzet": safeInteger(item.revenue)
            });
          }
        });
      });
    }

    // 3. Insert into DB
    if (salesPayloads.length > 0) {
      const { error: insErr } = await supabase.from('SCD_Report_Sales_Data').insert(salesPayloads);
      if (insErr) throw insErr;
    }
  }
};
