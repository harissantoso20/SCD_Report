/**
 * ==============================================================================
 * GOOGLE APPS SCRIPT - SERVICE UPLOAD EVIDEN SCD REPORT PT BUKIT ASAM (PERSERO) TBK.
 * ==============================================================================
 * Skrip ini berfungsi sebagai backend webhook untuk mengunggah foto dokumentasi &
 * scan presensi langsung ke Google Drive terpusat secara otomatis dan terorganisir.
 *
 * FITUR KEAMANAN:
 * 1. Verifikasi shared secret (`UPLOAD_SECRET` di Project Settings -> Script Properties)
 *    agar tidak ada pihak luar yang bisa menyalahgunakan endpoint upload.
 * 2. Validasi whitelist MIME type (hanya gambar, PDF, dan dokumen Office).
 * 3. Otomatis mengorganisir folder: SCD_Report_Evidence / [Program] / [Tahun] / [Bulan].
 * ==============================================================================
 */

var ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/csv"
];

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return responseJSON({ success: false, error: "Tidak ada data yang dikirim." });
    }

    // 1. Parse data JSON dari server proxy aplikasi web
    var data;
    try {
      data = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return responseJSON({ success: false, error: "Format payload bukan JSON valid." });
    }

    // 2. Verifikasi Shared Secret (Atur property UPLOAD_SECRET di Project Settings -> Script Properties)
    var configuredSecret = PropertiesService.getScriptProperties().getProperty("UPLOAD_SECRET");
    if (configuredSecret && String(configuredSecret).trim() !== "") {
      var incomingSecret = String(data.uploadSecret || "").trim();
      if (!incomingSecret || incomingSecret !== String(configuredSecret).trim()) {
        return responseJSON({
          success: false,
          error: "Unauthorized: kunci autentikasi unggahan tidak valid."
        });
      }
    }

    // 2b. Mode Rapikan / Migrasi Arsip Foto Lama ke Subfolder Masing-Masing Pekerjaan
    if (data.action === "organize_activity_folders") {
      var items = Array.isArray(data.items) ? data.items : [];
      var rootOrgFolder = getOrCreateFolder(DriveApp.getRootFolder(), "SCD_Report_Evidence");
      var folderCache = {};
      var results = [];

      var getCachedSubfolder = function(parentObj, cachePrefix, name) {
        var key = cachePrefix + "/" + name;
        if (!folderCache[key]) {
          folderCache[key] = getOrCreateFolder(parentObj, name);
        }
        return folderCache[key];
      };

      for (var i = 0; i < items.length; i++) {
        var it = items[i] || {};
        var itemProg = String(it.program || "Umum").trim().substring(0, 150);
        var itemYear = String(it.year || new Date().getFullYear()).trim().substring(0, 10);
        var itemMonth = String(it.month || "Lainnya").trim().substring(0, 50);
        var itemAct = String(it.activityFolder || ("Kegiatan_" + (it.id || i)))
          .replace(/[<>:"/\\|?*]/g, "_")
          .trim()
          .substring(0, 100);

        var pFolder = getCachedSubfolder(rootOrgFolder, "root", itemProg);
        var yFolder = getCachedSubfolder(pFolder, "root/" + itemProg, itemYear);
        var mFolder = getCachedSubfolder(yFolder, "root/" + itemProg + "/" + itemYear, itemMonth);
        var aFolder = getCachedSubfolder(mFolder, "root/" + itemProg + "/" + itemYear + "/" + itemMonth, itemAct);

        try {
          aFolder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        } catch (shareErr) {
          Logger.log("Share folder warning: " + shareErr.toString());
        }

        var fileIds = Array.isArray(it.fileIds) ? it.fileIds : [];
        var movedCount = 0;
        for (var j = 0; j < fileIds.length; j++) {
          var fid = String(fileIds[j] || "").trim();
          if (!fid) continue;
          try {
            var existingFile = DriveApp.getFileById(fid);
            existingFile.moveTo(aFolder);
            movedCount++;
          } catch (moveErr) {
            Logger.log("Skip move file " + fid + ": " + moveErr.toString());
          }
        }

        results.push({
          id: it.id,
          folderUrl: aFolder.getUrl(),
          movedCount: movedCount
        });
      }

      return responseJSON({
        success: true,
        results: results
      });
    }

    var fileName = String(data.fileName || ("eviden_" + new Date().getTime() + ".jpg"))
      .replace(/[<>:"/\\|?*]/g, "_")
      .substring(0, 200);
    var mimeType = String(data.mimeType || "image/jpeg").toLowerCase().trim();
    var base64Data = data.base64;
    var program = String(data.program || "Umum").trim().substring(0, 150);
    var year = String(data.year || new Date().getFullYear()).trim().substring(0, 10);
    var month = String(data.month || "Lainnya").trim().substring(0, 50);
    var activityFolder = String(data.activityFolder || "")
      .replace(/[<>:"/\\|?*]/g, "_")
      .trim()
      .substring(0, 100);

    if (!base64Data) {
      return responseJSON({ success: false, error: "Data base64 file tidak ditemukan." });
    }

    if (ALLOWED_MIME_TYPES.indexOf(mimeType) === -1) {
      return responseJSON({ success: false, error: "Tipe file tidak diizinkan." });
    }

    // 3. Dapatkan atau buat struktur folder di Google Drive
    var rootFolder = getOrCreateFolder(DriveApp.getRootFolder(), "SCD_Report_Evidence");
    var programFolder = getOrCreateFolder(rootFolder, program);
    var yearFolder = getOrCreateFolder(programFolder, year);
    var targetFolder = getOrCreateFolder(yearFolder, month);
    var finalFolder = activityFolder ? getOrCreateFolder(targetFolder, activityFolder) : targetFolder;

    // Pastikan folder tujuan bisa dibuka via link (untuk kolom Link Folder di Excel/Web)
    try {
      finalFolder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (folderPermErr) {
      Logger.log("Folder permission warning: " + folderPermErr.toString());
    }

    // 4. Konversi base64 string menjadi file Blob
    var decoded = Utilities.base64Decode(base64Data);
    var blob = Utilities.newBlob(decoded, mimeType, fileName);

    // 5. Simpan file ke folder Google Drive
    var file = finalFolder.createFile(blob);

    // 6. Berikan izin akses baca via link (untuk preview di aplikasi)
    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (permErr) {
      Logger.log("Permission warning: " + permErr.toString());
    }

    return responseJSON({
      success: true,
      fileUrl: file.getUrl(),
      fileId: file.getId(),
      fileName: fileName,
      folderUrl: finalFolder.getUrl(),
      folderPath: "SCD_Report_Evidence/" + program + "/" + year + "/" + month + (activityFolder ? "/" + activityFolder : "")
    });

  } catch (error) {
    Logger.log("Upload error: " + error.toString());
    return responseJSON({
      success: false,
      error: "Terjadi kesalahan internal saat menyimpan berkas."
    });
  }
}

/**
 * Handle GET request untuk health check minimal (tanpa membocorkan info sensitif)
 */
function doGet() {
  return responseJSON({
    status: "online",
    timestamp: new Date().toISOString()
  });
}

/**
 * Helper untuk mencari folder berdasarkan nama, jika belum ada maka otomatis dibuat
 */
function getOrCreateFolder(parentFolder, folderName) {
  var folders = parentFolder.getFoldersByName(folderName);
  if (folders.hasNext()) {
    return folders.next();
  }
  return parentFolder.createFolder(folderName);
}

/**
 * Helper untuk mengembalikan respons JSON
 */
function responseJSON(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
