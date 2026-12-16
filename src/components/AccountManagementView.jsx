import React, { useState, useEffect, useMemo } from 'react';
import {
  Users, UserPlus, Shield, ShieldCheck, Eye, EyeOff, Edit2, Trash2,
  RefreshCw, Search, Clock, CheckCircle2, AlertTriangle, KeyRound,
  X, Save, Sparkles, Building2, Lock
} from 'lucide-react';
import { userManagementService } from '../services/userManagementService';
import { programService } from '../services/programService';
import { PROGRAMS } from '../utils/programAssets';

const ROLE_CONFIG = {
  super_admin: {
    label: 'Super Admin',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    desc: 'Akses penuh seluruh modul & manajemen akun'
  },
  admin: {
    label: 'Admin / PIC',
    badgeClass: 'bg-blue-50 text-[#1e3a8a] border-blue-200',
    desc: 'Akses penuh input, edit, dan laporan seluruh program'
  },
  eksekutif: {
    label: 'Eksekutif (View-Only)',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    desc: 'Hanya melihat Home, Dashboard, Log Book & Monitoring'
  },
  binaan: {
    label: 'Akun Binaan',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    desc: 'Terkunci khusus pada 1 program binaan yang ditugaskan'
  }
};

function formatDateTimeWIB(isoStr) {
  if (!isoStr) return '-';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '-';
  const datePart = d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
  const timePart = d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  return `${datePart} · ${timePart} WIB`;
}

function getLastSignInStatus(isoStr) {
  if (!isoStr) {
    return {
      relative: 'Belum pernah login',
      detail: 'Menunggu login pertama',
      dotClass: 'bg-gray-300',
      pillClass: 'bg-gray-100 text-gray-500 border-gray-200',
      isRecent: false,
      neverSignedIn: true
    };
  }

  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) {
    return {
      relative: 'Belum pernah login',
      detail: '-',
      dotClass: 'bg-gray-300',
      pillClass: 'bg-gray-100 text-gray-500 border-gray-200',
      isRecent: false,
      neverSignedIn: true
    };
  }

  const diffMs = Math.max(0, Date.now() - d.getTime());
  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  let relative = '';
  if (diffMin < 2) relative = 'Baru saja aktif';
  else if (diffMin < 60) relative = `${diffMin} menit yang lalu`;
  else if (diffHour < 24) relative = `${diffHour} jam yang lalu`;
  else if (diffDay === 1) relative = 'Kemarin';
  else if (diffDay < 30) relative = `${diffDay} hari yang lalu`;
  else {
    const months = Math.floor(diffDay / 30);
    relative = `${months} bulan yang lalu`;
  }

  const isWithin24h = diffHour < 24;
  const isWithin7d = diffDay < 7;

  return {
    relative,
    detail: formatDateTimeWIB(isoStr),
    dotClass: isWithin24h
      ? 'bg-emerald-500 animate-pulse'
      : isWithin7d
        ? 'bg-blue-500'
        : 'bg-slate-400',
    pillClass: isWithin24h
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : isWithin7d
        ? 'bg-blue-50 text-blue-800 border-blue-200'
        : 'bg-slate-100 text-slate-700 border-slate-200',
    isRecent: isWithin24h,
    neverSignedIn: false
  };
}

function generateStrongPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
  let result = '';
  const randomValues = new Uint32Array(12);
  window.crypto.getRandomValues(randomValues);
  for (let i = 0; i < 12; i++) {
    result += chars[randomValues[i] % chars.length];
  }
  return result;
}

export default function AccountManagementView() {
  const [users, setUsers] = useState([]);
  const [programs, setPrograms] = useState(PROGRAMS);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [missingServiceKey, setMissingServiceKey] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  // Form Modal ('create' | 'edit' | null)
  const [modalMode, setModalMode] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [formState, setFormState] = useState({
    name: '',
    email: '',
    password: '',
    role: 'admin',
    program: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const loadUsersAndPrograms = async () => {
    setLoading(true);
    setErrorMsg('');
    setMissingServiceKey(false);
    try {
      const [fetchedUsers, fetchedPrograms] = await Promise.all([
        userManagementService.fetchUsers(),
        programService.fetchProgramList().catch(() => PROGRAMS)
      ]);
      setUsers(fetchedUsers);
      if (Array.isArray(fetchedPrograms) && fetchedPrograms.length > 0) {
        setPrograms(fetchedPrograms);
      }
    } catch (err) {
      if (err?.code === 'MISSING_SERVICE_ROLE_KEY') {
        setMissingServiceKey(true);
      }
      setErrorMsg(err?.message || 'Gagal memuat daftar akun pengguna.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsersAndPrograms();
  }, []);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (roleFilter !== 'all') {
        if (roleFilter === 'admin' && u.role !== 'admin' && u.role !== 'super_admin') return false;
        if (roleFilter !== 'admin' && u.role !== roleFilter) return false;
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        (u.email || '').toLowerCase().includes(q) ||
        (u.name || '').toLowerCase().includes(q) ||
        (u.program || '').toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, searchQuery]);

  const stats = useMemo(() => {
    const total = users.length;
    const admins = users.filter((u) => u.role === 'admin' || u.role === 'super_admin').length;
    const eksekutif = users.filter((u) => u.role === 'eksekutif').length;
    const binaan = users.filter((u) => u.role === 'binaan').length;
    const active24h = users.filter((u) => {
      if (!u.last_sign_in_at) return false;
      return Date.now() - new Date(u.last_sign_in_at).getTime() < 24 * 60 * 60 * 1000;
    }).length;
    return { total, admins, eksekutif, binaan, active24h };
  }, [users]);

  const openCreateModal = () => {
    setModalMode('create');
    setEditingUser(null);
    setFormState({
      name: '',
      email: '',
      password: '',
      role: 'admin',
      program: programs[0] || ''
    });
    setShowPassword(false);
    setFormError('');
  };

  const openEditModal = (u) => {
    setModalMode('edit');
    setEditingUser(u);
    setFormState({
      name: u.name || '',
      email: u.email || '',
      password: '',
      role: u.is_super_admin ? 'admin' : u.role,
      program: u.program || programs[0] || ''
    });
    setShowPassword(false);
    setFormError('');
  };

  const closeModal = () => {
    if (submitting) return;
    setModalMode(null);
    setEditingUser(null);
    setFormError('');
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);

    try {
      if (modalMode === 'create') {
        const created = await userManagementService.createUser({
          email: formState.email,
          password: formState.password,
          name: formState.name,
          role: formState.role,
          program: formState.role === 'binaan' ? formState.program : ''
        });
        setUsers((prev) => [created, ...prev]);
      } else if (modalMode === 'edit' && editingUser) {
        const updated = await userManagementService.updateUser({
          userId: editingUser.id,
          name: formState.name,
          role: editingUser.is_super_admin ? 'admin' : formState.role,
          program: formState.role === 'binaan' ? formState.program : '',
          password: formState.password.trim()
        });
        setUsers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      }
      setModalMode(null);
      setEditingUser(null);
    } catch (err) {
      setFormError(err?.message || 'Terjadi kesalahan saat menyimpan akun.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteUser = async (u) => {
    if (u.is_super_admin) return;
    const confirmed = window.confirm(
      `Hapus akun "${u.email}" secara permanen?\nPengguna ini tidak akan bisa login lagi ke MORA SCD.`
    );
    if (!confirmed) return;

    try {
      await userManagementService.deleteUser(u.id);
      setUsers((prev) => prev.filter((item) => item.id !== u.id));
    } catch (err) {
      alert(err?.message || 'Gagal menghapus akun.');
    }
  };

  return (
    <div className="space-y-6 pb-12 animate-fadeIn">
      {/* Setup Guide Banner when SUPABASE_SERVICE_ROLE_KEY is not configured yet */}
      {missingServiceKey && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-start gap-3">
            <KeyRound className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <h3 className="text-sm font-extrabold text-amber-950">
                Satu Langkah Konfigurasi Sekali Saja: Tambahkan <code className="bg-amber-100 px-1.5 py-0.5 rounded">SUPABASE_SERVICE_ROLE_KEY</code>
              </h3>
              <p className="text-xs text-amber-900 leading-relaxed">
                Agar penambahan & pengelolaan akun berjalan 100% tanpa koding SQL dan aman di sisi server, tambahkan kunci rahasia <strong>service_role</strong> Supabase ke environment server:
              </p>
              <ol className="list-decimal list-inside text-xs text-amber-900 space-y-1 pt-1">
                <li>Buka <strong>Supabase Dashboard → Project Settings → API</strong>, lalu salin key bagian <strong><code>service_role</code> (secret)</strong>.</li>
                <li>Untuk produksi: buka <strong>Vercel → Settings → Environment Variables</strong>, tambahkan <strong><code>SUPABASE_SERVICE_ROLE_KEY</code></strong> dengan tipe <strong>Secret 🔒</strong> (JANGAN gunakan awalan <code>VITE_</code>), lalu <em>Redeploy</em>.</li>
                <li>Untuk lokal: tempelkan nilainya pada baris <code>SUPABASE_SERVICE_ROLE_KEY=</code> di file <code>.env.local</code>.</li>
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* Header Section */}
      <div className="bg-white p-6 rounded-2xl shadow-xs border border-gray-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-[#1e3a8a] uppercase tracking-wider mb-1">
            <ShieldCheck className="w-4 h-4 text-[#1e3a8a]" />
            <span>Panel Khusus Super Admin · comdevptba@gmail.com</span>
          </div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight">
            Kelola Akun & Hak Akses Pengguna
          </h1>
          <p className="text-sm text-gray-500 mt-1 max-w-2xl">
            Tambah akun baru tanpa SQL, atur role akses (Admin/PIC, Eksekutif View-Only, atau Kelompok Binaan), reset password, dan pantau riwayat <strong>Last Sign In</strong> setiap akun.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={loadUsersAndPrograms}
            disabled={loading}
            className="p-2.5 text-gray-600 hover:text-gray-900 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors cursor-pointer"
            title="Segarkan Daftar Akun"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            disabled={missingServiceKey}
            className="flex items-center gap-2 px-5 py-2.5 bg-[#1e3a8a] hover:bg-blue-900 disabled:opacity-50 text-white rounded-xl text-sm font-bold shadow-md hover:shadow-lg transition-all cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Tambah Akun Baru</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <div className="text-gray-500 text-xs font-semibold mb-1">Total Akun</div>
          <div className="text-2xl font-black text-gray-900">{stats.total}</div>
          <div className="text-[11px] text-gray-400 mt-0.5">Terdaftar di Supabase Auth</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <div className="text-gray-500 text-xs font-semibold mb-1">Aktif 24 Jam Terakhir</div>
          <div className="text-2xl font-black text-emerald-600">{stats.active24h}</div>
          <div className="text-[11px] text-gray-400 mt-0.5">Berdasarkan Last Sign In</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <div className="text-gray-500 text-xs font-semibold mb-1">Admin / PIC</div>
          <div className="text-2xl font-black text-[#1e3a8a]">{stats.admins}</div>
          <div className="text-[11px] text-gray-400 mt-0.5">Akses penuh operasional</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <div className="text-gray-500 text-xs font-semibold mb-1">Eksekutif (View-Only)</div>
          <div className="text-2xl font-black text-amber-600">{stats.eksekutif}</div>
          <div className="text-[11px] text-gray-400 mt-0.5">Akses baca & pantau laporan</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs col-span-2 lg:col-span-1">
          <div className="text-gray-500 text-xs font-semibold mb-1">Kelompok Binaan</div>
          <div className="text-2xl font-black text-teal-700">{stats.binaan}</div>
          <div className="text-[11px] text-gray-400 mt-0.5">Khusus per program</div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari email, nama pengguna, atau program binaan..."
            className="w-full pl-9 pr-4 py-2 bg-gray-50 focus:bg-white border border-gray-200 rounded-lg text-xs md:text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-xs md:text-sm font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a] cursor-pointer"
          >
            <option value="all">Semua Role ({users.length})</option>
            <option value="admin">Admin / PIC</option>
            <option value="eksekutif">Eksekutif (View-Only)</option>
            <option value="binaan">Akun Binaan</option>
          </select>
        </div>
      </div>

      {/* Error Notice */}
      {errorMsg && !missingServiceKey && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Users Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3">
            <div className="w-8 h-8 border-4 border-[#1e3a8a] border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-semibold text-gray-500">Memuat daftar akun pengguna...</span>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-14 text-center text-gray-400 text-xs">
            Tidak ada akun yang cocok dengan filter pencarian.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-gray-200 text-gray-700 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3.5 px-4">Pengguna</th>
                  <th className="py-3.5 px-4">Role & Hak Akses</th>
                  <th className="py-3.5 px-4">Status Last Sign In</th>
                  <th className="py-3.5 px-4">Terdaftar Sejak</th>
                  <th className="py-3.5 px-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredUsers.map((u) => {
                  const roleInfo = ROLE_CONFIG[u.role] || ROLE_CONFIG.admin;
                  const signInStatus = getLastSignInStatus(u.last_sign_in_at);
                  const initial = ((u.name || u.email || '?')[0] || '?').toUpperCase();

                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Pengguna */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-full flex items-center justify-center font-black text-sm shrink-0 ${
                            u.is_super_admin
                              ? 'bg-[#1e3a8a] text-white'
                              : 'bg-blue-50 text-[#1e3a8a] border border-blue-200'
                          }`}>
                            {initial}
                          </div>
                          <div>
                            <div className="font-bold text-gray-900 flex items-center gap-1.5">
                              <span>{u.name || u.email.split('@')[0]}</span>
                              {u.email_confirmed_at && (
                                <CheckCircle2
                                  className="w-3.5 h-3.5 text-emerald-500 shrink-0"
                                  title="Email Terverifikasi"
                                />
                              )}
                            </div>
                            <div className="text-[11px] text-gray-500 font-mono">{u.email}</div>
                          </div>
                        </div>
                      </td>

                      {/* Role & Program */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col items-start gap-1">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${roleInfo.badgeClass}`}>
                            {u.is_super_admin ? <ShieldCheck className="w-3 h-3" /> : <Shield className="w-3 h-3" />}
                            <span>{roleInfo.label}</span>
                          </span>
                          {u.role === 'binaan' && u.program && (
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-gray-600">
                              <Building2 className="w-3 h-3 text-emerald-600" />
                              <span>{u.program}</span>
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Status Last Sign In */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${signInStatus.pillClass}`}>
                            <span className={`w-2 h-2 rounded-full ${signInStatus.dotClass}`} />
                            <span>{signInStatus.relative}</span>
                          </span>
                          <span className="text-[10.5px] text-gray-500 flex items-center gap-1 pl-1">
                            <Clock className="w-3 h-3 text-gray-400" />
                            <span>{signInStatus.detail}</span>
                          </span>
                        </div>
                      </td>

                      {/* Created At */}
                      <td className="py-3.5 px-4 whitespace-nowrap text-gray-600 text-[11px]">
                        {formatDateTimeWIB(u.created_at)}
                      </td>

                      {/* Aksi */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-[#1e3a8a] border border-blue-200 rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                            title="Ubah Role, Nama, atau Reset Password"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>Edit / Password</span>
                          </button>

                          {u.is_super_admin ? (
                            <span
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-gray-50 text-gray-400 border border-gray-200 rounded-lg text-[11px] font-semibold"
                              title="Akun Super Admin Utama dilindungi dari penghapusan"
                            >
                              <Lock className="w-3.5 h-3.5" />
                              <span>Utama</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u)}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 rounded-lg transition-colors cursor-pointer"
                              title="Hapus Akun"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Account Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={closeModal}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#1e3a8a] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {modalMode === 'create' ? <UserPlus className="w-5 h-5" /> : <Edit2 className="w-5 h-5" />}
                <div>
                  <h3 className="text-sm font-extrabold uppercase tracking-wide">
                    {modalMode === 'create' ? 'Tambah Akun Pengguna Baru' : 'Edit Akun & Reset Password'}
                  </h3>
                  <p className="text-[11px] text-blue-100">
                    {modalMode === 'create'
                      ? 'Akun langsung aktif dan siap login tanpa konfirmasi email manual'
                      : editingUser?.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 text-blue-200 hover:text-white rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="p-6 space-y-4 text-xs">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Nama Pengguna */}
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Nama Lengkap / Label Akun
                </label>
                <input
                  type="text"
                  value={formState.name}
                  onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                  placeholder="Contoh: Haris Santoso / Poktan Cahaya Tani"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]"
                />
              </div>

              {/* Email */}
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Alamat Email Login <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  value={formState.email}
                  disabled={modalMode === 'edit'}
                  onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                  placeholder="nama@bukitasam.co.id"
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm disabled:bg-gray-100 disabled:text-gray-500 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]"
                />
              </div>

              {/* Password */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider">
                    {modalMode === 'create' ? (
                      <>Password Login <span className="text-rose-500">*</span></>
                    ) : (
                      'Reset Password Baru (Kosongkan jika tidak diubah)'
                    )}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setFormState({ ...formState, password: generateStrongPassword() });
                      setShowPassword(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1e3a8a] hover:underline cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Buat Password Otomatis</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={formState.password}
                    onChange={(e) => setFormState({ ...formState, password: e.target.value })}
                    placeholder={modalMode === 'create' ? 'Minimal 6 karakter' : 'Isi hanya bila ingin mengganti password'}
                    required={modalMode === 'create'}
                    minLength={6}
                    className="w-full pl-3 pr-10 py-2 border border-gray-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Role Selection */}
              {!editingUser?.is_super_admin && (
                <div>
                  <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                    Role / Hak Akses <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {(['admin', 'eksekutif', 'binaan']).map((rKey) => {
                      const cfg = ROLE_CONFIG[rKey];
                      const selected = formState.role === rKey;
                      return (
                        <label
                          key={rKey}
                          className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                            selected
                              ? 'border-[#1e3a8a] bg-blue-50/50 ring-1 ring-[#1e3a8a]'
                              : 'border-gray-200 hover:bg-gray-50'
                          }`}
                        >
                          <input
                            type="radio"
                            name="account_role"
                            value={rKey}
                            checked={selected}
                            onChange={() => setFormState({ ...formState, role: rKey })}
                            className="mt-0.5 text-[#1e3a8a] focus:ring-[#1e3a8a]"
                          />
                          <div>
                            <div className="font-bold text-gray-900">{cfg.label}</div>
                            <div className="text-[11px] text-gray-500">{cfg.desc}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Program Dropdown for Binaan Role */}
              {!editingUser?.is_super_admin && formState.role === 'binaan' && (
                <div>
                  <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Program Binaan yang Ditugaskan <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formState.program}
                    onChange={(e) => setFormState({ ...formState, program: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a] cursor-pointer"
                  >
                    <option value="">-- Pilih Program Binaan --</option>
                    {programs.map((prog) => (
                      <option key={prog} value={prog}>
                        {prog}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Footer Actions */}
              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-bold transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2 bg-[#1e3a8a] hover:bg-blue-900 disabled:opacity-60 text-white rounded-lg font-bold shadow-sm transition-all cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{submitting ? 'Menyimpan...' : modalMode === 'create' ? 'Buat Akun' : 'Simpan Perubahan'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
