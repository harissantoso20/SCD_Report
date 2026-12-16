/**
 * Server-side Supabase JWT verification helper.
 * Ensures only authenticated MORA SCD users can invoke serverless API endpoints.
 */

export const SUPER_ADMIN_EMAIL = 'comdevptba@gmail.com';

export const VIEW_ONLY_EMAILS = new Set([
  'apurnomo@bukitasam.co.id',
  'santoso.official03@gmail.com',
  'listati@bukitasam.co.id'
]);

/**
 * Check if an authenticated Supabase user is the designated Super Admin.
 */
export function isSuperAdminUser(user) {
  if (!user) return false;
  return (user.email || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

/**
 * Check if an authenticated Supabase user has view-only / executive restrictions.
 * Honors explicit role metadata ('admin' | 'binaan' | 'eksekutif' | 'view_only') first,
 * then falls back to legacy VIEW_ONLY_EMAILS.
 */
export function isViewOnlyUser(user) {
  if (!user) return true;
  if (isSuperAdminUser(user)) return false;

  const explicitRole = (
    user.app_metadata?.role ||
    user.user_metadata?.role ||
    ''
  ).trim().toLowerCase();

  if (explicitRole === 'eksekutif' || explicitRole === 'view_only') return true;
  if (explicitRole === 'admin' || explicitRole === 'binaan') return false;

  const email = (user.email || '').trim().toLowerCase();
  return VIEW_ONLY_EMAILS.has(email);
}

/**
 * Extract Bearer token from an Authorization header (case-insensitive header map).
 */
export function extractBearerToken(headers = {}) {
  const authHeader =
    headers.authorization ||
    headers.Authorization ||
    '';

  if (typeof authHeader !== 'string') return '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

/**
 * Verify a Supabase JWT against Supabase Auth `/auth/v1/user`.
 * Returns `{ ok: true, user }` or `{ ok: false, status, error }`.
 */
export async function verifySupabaseUser(headers, env = process.env) {
  const token = extractBearerToken(headers);
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Akses ditolak: token autentikasi tidak ditemukan. Silakan login terlebih dahulu.'
    };
  }

  const supabaseUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = (env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      ok: false,
      status: 500,
      error: 'Konfigurasi server autentikasi belum lengkap (SUPABASE_URL / SUPABASE_ANON_KEY).'
    };
  }

  try {
    const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${token}`
      }
    });

    if (!response.ok) {
      return {
        ok: false,
        status: 401,
        error: 'Sesi login tidak valid atau telah kedaluwarsa. Silakan login ulang.'
      };
    }

    const user = await response.json();
    if (!user || !user.id) {
      return {
        ok: false,
        status: 401,
        error: 'Identitas pengguna tidak valid.'
      };
    }

    return { ok: true, user };
  } catch (err) {
    console.error('[API Auth] Failed to verify Supabase token:', err?.message || err);
    return {
      ok: false,
      status: 502,
      error: 'Gagal memverifikasi sesi login ke server autentikasi.'
    };
  }
}
