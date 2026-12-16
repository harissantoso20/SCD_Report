import { createClient } from '@supabase/supabase-js';
import {
  verifySupabaseUser,
  isSuperAdminUser,
  isViewOnlyUser,
  SUPER_ADMIN_EMAIL
} from './auth.js';

const ALLOWED_ROLES = new Set(['admin', 'eksekutif', 'binaan']);

function resolveAccountRole(u) {
  if (isSuperAdminUser(u)) return 'super_admin';

  const program = (u.app_metadata?.program || u.user_metadata?.program || '').trim();
  const explicitRole = (u.app_metadata?.role || u.user_metadata?.role || '').trim().toLowerCase();

  if (explicitRole === 'binaan' || program) return 'binaan';
  if (explicitRole === 'eksekutif' || explicitRole === 'view_only' || isViewOnlyUser(u)) {
    return 'eksekutif';
  }
  return 'admin';
}

function serializeUser(u) {
  const role = resolveAccountRole(u);
  const program =
    role === 'binaan'
      ? (u.app_metadata?.program || u.user_metadata?.program || '').trim()
      : '';

  return {
    id: u.id,
    email: u.email || '',
    name: (u.user_metadata?.name || u.app_metadata?.name || '').trim(),
    role,
    program,
    email_confirmed_at: u.email_confirmed_at || null,
    last_sign_in_at: u.last_sign_in_at || null,
    created_at: u.created_at || null,
    is_super_admin: isSuperAdminUser(u)
  };
}

/**
 * Shared server-side handler for `/api/users`.
 * Strictly restricted to Super Admin (`comdevptba@gmail.com`).
 * Uses `SUPABASE_SERVICE_ROLE_KEY` exclusively on the server.
 */
export async function handleUsersRequest({ method, headers, body = {}, env = process.env }) {
  if (method !== 'GET' && method !== 'POST') {
    return {
      status: 405,
      body: { success: false, error: 'Method tidak diizinkan.' }
    };
  }

  // 1. Verify caller JWT
  const auth = await verifySupabaseUser(headers, env);
  if (!auth.ok) {
    return {
      status: auth.status,
      body: { success: false, error: auth.error }
    };
  }

  // 2. Enforce Super Admin email (`comdevptba@gmail.com`)
  if (!isSuperAdminUser(auth.user)) {
    return {
      status: 403,
      body: {
        success: false,
        error: `Akses ditolak: menu Kelola Akun hanya dapat diakses oleh akun Admin Utama (${SUPER_ADMIN_EMAIL}).`
      }
    };
  }

  // 3. Build Supabase Admin client using server-only service_role key
  const supabaseUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceRoleKey = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return {
      status: 503,
      body: {
        success: false,
        code: 'MISSING_SERVICE_ROLE_KEY',
        error:
          'SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di server. Tambahkan kunci service_role dari Supabase ke Environment Variables server.'
      }
    };
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });

  const action = method === 'GET' ? 'list' : String(body?.action || 'list').trim().toLowerCase();

  try {
    // ── LIST USERS ──
    if (action === 'list') {
      const { data, error } = await adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 500
      });

      if (error) {
        return {
          status: 502,
          body: { success: false, error: `Gagal memuat daftar akun: ${error.message}` }
        };
      }

      const users = (data?.users || []).map(serializeUser).sort((a, b) => {
        if (a.is_super_admin !== b.is_super_admin) return a.is_super_admin ? -1 : 1;
        const aTime = a.last_sign_in_at ? new Date(a.last_sign_in_at).getTime() : 0;
        const bTime = b.last_sign_in_at ? new Date(b.last_sign_in_at).getTime() : 0;
        if (bTime !== aTime) return bTime - aTime;
        return (a.email || '').localeCompare(b.email || '');
      });

      return {
        status: 200,
        body: { success: true, users }
      };
    }

    // ── CREATE USER ──
    if (action === 'create') {
      const email = String(body?.email || '').trim().toLowerCase();
      const password = String(body?.password || '');
      const name = String(body?.name || '').trim().slice(0, 120);
      const role = String(body?.role || 'admin').trim().toLowerCase();
      const program = role === 'binaan' ? String(body?.program || '').trim() : '';

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return {
          status: 400,
          body: { success: false, error: 'Format alamat email tidak valid.' }
        };
      }

      if (!password || password.length < 6) {
        return {
          status: 400,
          body: { success: false, error: 'Password minimal harus terdiri dari 6 karakter.' }
        };
      }

      if (!ALLOWED_ROLES.has(role)) {
        return {
          status: 400,
          body: { success: false, error: 'Tipe role akun tidak valid.' }
        };
      }

      if (role === 'binaan' && !program) {
        return {
          status: 400,
          body: { success: false, error: 'Pilih program binaan untuk akun Kelompok Binaan.' }
        };
      }

      const userMeta = {
        name,
        role,
        program: role === 'binaan' ? program : null
      };
      const appMeta = {
        role,
        program: role === 'binaan' ? program : null
      };

      const { data, error } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: userMeta,
        app_metadata: appMeta
      });

      if (error) {
        const msg = error.message?.toLowerCase().includes('already')
          ? 'Email tersebut sudah terdaftar. Gunakan fitur Edit untuk mengubah akun yang sudah ada.'
          : `Gagal membuat akun: ${error.message}`;
        return {
          status: 400,
          body: { success: false, error: msg }
        };
      }

      return {
        status: 201,
        body: {
          success: true,
          user: serializeUser(data.user)
        }
      };
    }

    // ── UPDATE USER (ROLE / NAME / PASSWORD RESET) ──
    if (action === 'update') {
      const userId = String(body?.userId || '').trim();
      if (!userId) {
        return {
          status: 400,
          body: { success: false, error: 'ID akun tidak ditemukan.' }
        };
      }

      const { data: existingData, error: fetchErr } = await adminClient.auth.admin.getUserById(userId);
      if (fetchErr || !existingData?.user) {
        return {
          status: 404,
          body: { success: false, error: 'Akun pengguna tidak ditemukan di Supabase.' }
        };
      }

      const targetUser = existingData.user;
      const targetIsSuper = isSuperAdminUser(targetUser);

      const name =
        body?.name !== undefined
          ? String(body.name || '').trim().slice(0, 120)
          : (targetUser.user_metadata?.name || '');

      let role = String(body?.role || 'admin').trim().toLowerCase();
      if (targetIsSuper) {
        role = 'admin'; // Super Admin role cannot be downgraded
      } else if (!ALLOWED_ROLES.has(role)) {
        return {
          status: 400,
          body: { success: false, error: 'Tipe role akun tidak valid.' }
        };
      }

      const program = !targetIsSuper && role === 'binaan' ? String(body?.program || '').trim() : '';
      if (!targetIsSuper && role === 'binaan' && !program) {
        return {
          status: 400,
          body: { success: false, error: 'Pilih program binaan untuk akun Kelompok Binaan.' }
        };
      }

      const newPassword = body?.password ? String(body.password) : '';
      if (newPassword && newPassword.length < 6) {
        return {
          status: 400,
          body: { success: false, error: 'Password baru minimal harus terdiri dari 6 karakter.' }
        };
      }

      const updateAttrs = {
        email_confirm: true,
        user_metadata: {
          ...(targetUser.user_metadata || {}),
          name,
          role,
          program: role === 'binaan' ? program : null
        },
        app_metadata: {
          ...(targetUser.app_metadata || {}),
          role,
          program: role === 'binaan' ? program : null
        }
      };

      if (newPassword) {
        updateAttrs.password = newPassword;
      }

      const { data: updated, error: updateErr } = await adminClient.auth.admin.updateUserById(
        userId,
        updateAttrs
      );

      if (updateErr) {
        return {
          status: 400,
          body: { success: false, error: `Gagal memperbarui akun: ${updateErr.message}` }
        };
      }

      return {
        status: 200,
        body: {
          success: true,
          user: serializeUser(updated.user)
        }
      };
    }

    // ── DELETE USER ──
    if (action === 'delete') {
      const userId = String(body?.userId || '').trim();
      if (!userId) {
        return {
          status: 400,
          body: { success: false, error: 'ID akun tidak ditemukan.' }
        };
      }

      const { data: existingData, error: fetchErr } = await adminClient.auth.admin.getUserById(userId);
      if (fetchErr || !existingData?.user) {
        return {
          status: 404,
          body: { success: false, error: 'Akun pengguna tidak ditemukan.' }
        };
      }

      if (isSuperAdminUser(existingData.user) || existingData.user.id === auth.user.id) {
        return {
          status: 400,
          body: {
            success: false,
            error: `Akun Super Admin utama (${SUPER_ADMIN_EMAIL}) tidak dapat dihapus.`
          }
        };
      }

      const { error: delErr } = await adminClient.auth.admin.deleteUser(userId);
      if (delErr) {
        return {
          status: 400,
          body: { success: false, error: `Gagal menghapus akun: ${delErr.message}` }
        };
      }

      return {
        status: 200,
        body: { success: true, deletedId: userId }
      };
    }

    return {
      status: 400,
      body: { success: false, error: `Aksi "${action}" tidak dikenali.` }
    };
  } catch (err) {
    console.error('[API Users] Unexpected error:', err?.message || err);
    return {
      status: 500,
      body: { success: false, error: 'Terjadi kesalahan internal saat mengelola akun pengguna.' }
    };
  }
}
