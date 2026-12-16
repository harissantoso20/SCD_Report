import { supabase } from '../lib/supabaseClient';

async function getAuthHeaders() {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;

  if (!accessToken) {
    throw new Error('Sesi login tidak ditemukan. Silakan login kembali.');
  }

  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${accessToken}`
  };
}

export const userManagementService = {
  fetchUsers: async () => {
    const headers = await getAuthHeaders();
    const response = await fetch('/api/users', {
      method: 'GET',
      headers
    });

    let data = null;
    try {
      data = await response.json();
    } catch {
      throw new Error(`Server tidak merespons format JSON valid (HTTP ${response.status}).`);
    }

    if (!response.ok || !data?.success) {
      const err = new Error(data?.error || `Gagal memuat daftar akun (HTTP ${response.status}).`);
      err.code = data?.code || null;
      throw err;
    }

    return data.users || [];
  },

  createUser: async ({ email, password, name, role, program }) => {
    const headers = await getAuthHeaders();
    const response = await fetch('/api/users', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'create',
        email,
        password,
        name,
        role,
        program
      })
    });

    const data = await response.json();
    if (!response.ok || !data?.success) {
      throw new Error(data?.error || 'Gagal membuat akun baru.');
    }
    return data.user;
  },

  updateUser: async ({ userId, name, role, program, password }) => {
    const headers = await getAuthHeaders();
    const response = await fetch('/api/users', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'update',
        userId,
        name,
        role,
        program,
        ...(password ? { password } : {})
      })
    });

    const data = await response.json();
    if (!response.ok || !data?.success) {
      throw new Error(data?.error || 'Gagal memperbarui akun.');
    }
    return data.user;
  },

  deleteUser: async (userId) => {
    const headers = await getAuthHeaders();
    const response = await fetch('/api/users', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'delete',
        userId
      })
    });

    const data = await response.json();
    if (!response.ok || !data?.success) {
      throw new Error(data?.error || 'Gagal menghapus akun.');
    }
    return true;
  }
};
