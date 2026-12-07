import { verifySupabaseUser, isViewOnlyUser } from './auth.js';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv'
]);

// ~10 MB decoded binary limit (~13.5 MB base64)
const MAX_BASE64_LENGTH = 14 * 1024 * 1024;

/**
 * Shared server-side handler for `/api/upload-evidence`.
 * Keeps `GDRIVE_UPLOAD_URL` and `GDRIVE_UPLOAD_SECRET` strictly on the server.
 */
export async function handleUploadEvidenceRequest({ method, headers, body, env = process.env }) {
  if (method !== 'POST') {
    return {
      status: 405,
      body: { success: false, error: 'Method tidak diizinkan. Gunakan POST.' }
    };
  }

  // 1. Verify authenticated Supabase user
  const auth = await verifySupabaseUser(headers, env);
  if (!auth.ok) {
    return {
      status: auth.status,
      body: { success: false, error: auth.error }
    };
  }

  // 2. Block view-only / executive accounts from uploading files
  if (isViewOnlyUser(auth.user)) {
    return {
      status: 403,
      body: {
        success: false,
        error: 'Akses ditolak: akun View-Only / Eksekutif tidak diizinkan mengunggah berkas.'
      }
    };
  }

  // 3. Read server-only Google Apps Script webhook URL & optional secret
  const gdriveUploadUrl = (env.GDRIVE_UPLOAD_URL || '').trim();
  const gdriveUploadSecret = (env.GDRIVE_UPLOAD_SECRET || '').trim();

  if (!gdriveUploadUrl) {
    return {
      status: 500,
      body: {
        success: false,
        error: 'Endpoint unggah Google Drive belum dikonfigurasi di server (GDRIVE_UPLOAD_URL).'
      }
    };
  }

  // 3b. Mode Rapikan / Migrasi Arsip Foto Lama ke Subfolder Masing-Masing Pekerjaan
  if (body?.action === 'organize_activity_folders') {
    const rawItems = Array.isArray(body?.items) ? body.items : [];
    if (rawItems.length === 0) {
      return {
        status: 400,
        body: { success: false, error: 'Daftar kegiatan untuk dirapikan kosong.' }
      };
    }
    if (rawItems.length > 25) {
      return {
        status: 400,
        body: { success: false, error: 'Maksimal 25 kegiatan per batch sinkronisasi.' }
      };
    }

    const sanitizedItems = rawItems.map((it) => ({
      id: it?.id,
      program: String(it?.program || 'Umum').trim().slice(0, 150),
      year: String(it?.year || new Date().getFullYear()).trim().slice(0, 10),
      month: String(it?.month || 'Lainnya').trim().slice(0, 50),
      activityFolder: String(it?.activityFolder || '')
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
        .trim()
        .slice(0, 100),
      fileIds: Array.isArray(it?.fileIds)
        ? it.fileIds
            .map((fid) => String(fid || '').trim())
            .filter((fid) => /^[a-zA-Z0-9_-]{10,120}$/.test(fid))
            .slice(0, 50)
        : []
    }));

    const orgPayload = {
      action: 'organize_activity_folders',
      items: sanitizedItems,
      requestedBy: auth.user.email || auth.user.id
    };

    if (gdriveUploadSecret) {
      orgPayload.uploadSecret = gdriveUploadSecret;
    }

    try {
      const response = await fetch(gdriveUploadUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8'
        },
        body: JSON.stringify(orgPayload)
      });

      if (!response.ok) {
        return {
          status: 502,
          body: {
            success: false,
            error: `Sinkronisasi folder Google Drive gagal (HTTP ${response.status}).`
          }
        };
      }

      const resData = await response.json();
      if (!resData?.success) {
        return {
          status: 502,
          body: {
            success: false,
            error: resData?.error || 'Google Apps Script menolak permintaan sinkronisasi folder. Pastikan kode terbaru sudah di-deploy (New version).'
          }
        };
      }

      return {
        status: 200,
        body: {
          success: true,
          results: Array.isArray(resData.results) ? resData.results : []
        }
      };
    } catch (err) {
      console.error('[API Organize] Failed forwarding to GDrive:', err?.message || err);
      return {
        status: 502,
        body: {
          success: false,
          error: 'Gagal terhubung ke layanan penyimpanan Google Drive.'
        }
      };
    }
  }

  // 4. Validate payload fields
  const rawBase64 = typeof body?.base64 === 'string' ? body.base64.trim() : '';
  if (!rawBase64) {
    return {
      status: 400,
      body: { success: false, error: 'Data berkas (base64) tidak ditemukan.' }
    };
  }

  if (rawBase64.length > MAX_BASE64_LENGTH) {
    return {
      status: 413,
      body: { success: false, error: 'Ukuran berkas terlalu besar untuk diunggah.' }
    };
  }

  const mimeType = (typeof body?.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '') || 'image/jpeg';
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return {
      status: 400,
      body: {
        success: false,
        error: `Tipe berkas tidak diizinkan (${mimeType}). Hanya gambar, PDF, dan dokumen Office yang diperbolehkan.`
      }
    };
  }

  const rawFileName = typeof body?.fileName === 'string' ? body.fileName.trim() : `eviden_${Date.now()}.jpg`;
  const safeFileName = rawFileName.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').slice(0, 200) || `eviden_${Date.now()}.jpg`;

  const forwardPayload = {
    fileName: safeFileName,
    mimeType,
    base64: rawBase64,
    program: String(body?.program || 'Umum').trim().slice(0, 150),
    month: String(body?.month || '').trim().slice(0, 50),
    year: String(body?.year || new Date().getFullYear()).trim().slice(0, 10),
    activityFolder: String(body?.activityFolder || '').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim().slice(0, 100),
    uploadedBy: auth.user.email || auth.user.id
  };

  if (gdriveUploadSecret) {
    forwardPayload.uploadSecret = gdriveUploadSecret;
  }

  try {
    const response = await fetch(gdriveUploadUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify(forwardPayload)
    });

    if (!response.ok) {
      return {
        status: 502,
        body: {
          success: false,
          error: `Upload ke Google Drive gagal (HTTP ${response.status}).`
        }
      };
    }

    const resData = await response.json();
    if (!resData?.success) {
      return {
        status: 502,
        body: {
          success: false,
          error: resData?.error || 'Google Drive menolak unggahan berkas.'
        }
      };
    }

    return {
      status: 200,
      body: {
        success: true,
        fileUrl: resData.fileUrl,
        fileId: resData.fileId,
        fileName: resData.fileName,
        folderUrl: resData.folderUrl || ''
      }
    };
  } catch (err) {
    console.error('[API Upload] Failed forwarding to GDrive:', err?.message || err);
    return {
      status: 502,
      body: {
        success: false,
        error: 'Gagal terhubung ke layanan penyimpanan Google Drive.'
      }
    };
  }
}
