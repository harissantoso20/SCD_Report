import { supabase } from '../lib/supabaseClient';

// Helper: convert File to base64
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      // reader.result is 'data:image/jpeg;base64,...'
      const base64Data = reader.result.split(',')[1];
      resolve(base64Data);
    };
    reader.onerror = (error) => reject(error);
    reader.readAsDataURL(file);
  });
}

export const evidenceService = {
  fetchEvidenceData: async (fuzzyKeyword, targetYear, monthNames) => {
    const { data, error } = await supabase
      .from('SCD_Report_Evidence')
      .select('*')
      .ilike('Program', fuzzyKeyword)
      .eq('Tahun', targetYear)
      .in('Bulan', monthNames);

    if (error) throw error;
    return data || [];
  },

  /**
   * Upload file securely through `/api/upload-evidence` server proxy.
   * Returns `{ fileUrl, folderUrl }` so callers can link directly to the activity folder.
   */
  uploadFileWithDetailsToGDrive: async (file, metadata = {}) => {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData?.session?.access_token;

    if (!accessToken) {
      throw new Error('Sesi login tidak ditemukan. Silakan login kembali sebelum mengunggah berkas.');
    }

    const base64 = await fileToBase64(file);
    const payload = {
      fileName: file.name,
      mimeType: file.type || 'image/jpeg',
      base64,
      program: String(metadata.program || ''),
      month: String(metadata.month || ''),
      year: String(metadata.year || new Date().getFullYear()),
      activityFolder: String(metadata.activityFolder || '')
    };

    const response = await fetch('/api/upload-evidence', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`
      },
      body: JSON.stringify(payload)
    });

    let resData = null;
    try {
      resData = await response.json();
    } catch {
      throw new Error(`Upload ke Google Drive gagal: HTTP ${response.status}`);
    }

    if (!response.ok || !resData?.success) {
      throw new Error(resData?.error || `Upload ke Google Drive gagal (HTTP ${response.status})`);
    }

    return {
      fileUrl: resData.fileUrl,
      folderUrl: resData.folderUrl || ''
    };
  },

  /**
   * Upload file securely through `/api/upload-evidence` server proxy.
   * Keeps Google Apps Script URL & shared secret strictly on the server.
   */
  uploadFileToGDrive: async (file, metadata = {}) => {
    const result = await evidenceService.uploadFileWithDetailsToGDrive(file, metadata);
    return result.fileUrl;
  },

  /**
   * Organize existing Google Drive files into dedicated per-activity subfolders via `/api/upload-evidence`.
   * Used to migrate legacy logbook photos so every job has its own neat folder & folderUrl.
   */
  organizeActivityFoldersInGDrive: async (items = []) => {
    if (!Array.isArray(items) || items.length === 0) return [];

    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData?.session?.access_token;

    if (!accessToken) {
      throw new Error('Sesi login tidak ditemukan. Silakan login kembali sebelum merapikan folder.');
    }

    const response = await fetch('/api/upload-evidence', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`
      },
      body: JSON.stringify({
        action: 'organize_activity_folders',
        items
      })
    });

    let resData = null;
    try {
      resData = await response.json();
    } catch {
      throw new Error(`Sinkronisasi folder Google Drive gagal (HTTP ${response.status}).`);
    }

    if (!response.ok || !resData?.success) {
      throw new Error(resData?.error || `Sinkronisasi folder gagal (HTTP ${response.status}).`);
    }

    return Array.isArray(resData.results) ? resData.results : [];
  },

  saveEvidence: async (globalProgram, targetMonth, targetYear, evidenceItems = []) => {
    // 1. Upload any new files to Google Drive
    const finalUrls = [];

    for (const item of evidenceItems) {
      if (item.type === 'file' && item.file) {
        const gdriveUrl = await evidenceService.uploadFileToGDrive(item.file, {
          program: globalProgram,
          month: targetMonth,
          year: targetYear
        });
        finalUrls.push(gdriveUrl);
      } else if (item.type === 'url' && item.url) {
        finalUrls.push(item.url);
      } else if (typeof item === 'string' && item.trim() !== '') {
        finalUrls.push(item.trim());
      }
    }

    // 2. Clear previous entries for this program/month/year
    const { error: delErr } = await supabase
      .from('SCD_Report_Evidence')
      .delete()
      .eq('Program', globalProgram)
      .eq('Bulan', targetMonth)
      .eq('Tahun', targetYear);

    if (delErr) throw delErr;

    // 3. Insert newly saved URLs
    if (finalUrls.length > 0) {
      const records = finalUrls.map((url) => ({
        Program: globalProgram,
        Bulan: targetMonth,
        Tahun: targetYear,
        File_Url: url
      }));

      const { error: insErr } = await supabase
        .from('SCD_Report_Evidence')
        .insert(records);

      if (insErr) throw insErr;
    }

    return finalUrls;
  }
};
