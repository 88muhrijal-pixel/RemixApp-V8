import { useEffect, useState, type FormEvent } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Power,
  Shield,
  ShieldCheck,
  ShieldPlus,
  Trash2,
  X,
} from 'lucide-react';
import {
  BOOTSTRAPPED_ADMIN_EMAILS,
  createPrimaryAdminAccount,
  deletePrimaryAdminAccount,
  isBootstrappedAdminEmail,
  updatePrimaryAdminAccount,
} from '../lib/firebase';
import type {
  PrimaryAdminAccount,
  PrimaryAdminProvisionMethod,
  UserProfile,
} from '../types/inventory';
import { useNotification } from './NotificationProvider';
import {
  handleTitleCaseCompositionEnd,
  handleTitleCaseInput,
  toTitleCase,
} from '../utils/textCase';

interface PrimaryAdminPanelProps {
  users: UserProfile[];
  primaryAdmins: PrimaryAdminAccount[];
  loadingPrimaryAdmins?: boolean;
  openPrimaryAdminRequest?: { tick: number } | null;
  onConsumePrimaryAdminRequest?: () => void;
}

export function PrimaryAdminPanel({
  users,
  primaryAdmins,
  loadingPrimaryAdmins = false,
  openPrimaryAdminRequest = null,
  onConsumePrimaryAdminRequest,
}: PrimaryAdminPanelProps) {
  const { notifySuccess, notifyError } = useNotification();

  const [createPrimaryOpen, setCreatePrimaryOpen] = useState(false);
  const [primaryMethod, setPrimaryMethod] = useState<PrimaryAdminProvisionMethod>('google');
  const [primaryEmail, setPrimaryEmail] = useState('');
  const [primaryName, setPrimaryName] = useState('');
  const [primaryPassword, setPrimaryPassword] = useState('');
  const [primaryShowPassword, setPrimaryShowPassword] = useState(false);
  const [primaryDepartment, setPrimaryDepartment] = useState('');
  const [primaryJobTitle, setPrimaryJobTitle] = useState('Admin Utama');
  const [primaryActive, setPrimaryActive] = useState(true);
  const [creatingPrimaryAdmin, setCreatingPrimaryAdmin] = useState(false);
  const [busyPrimaryId, setBusyPrimaryId] = useState<string | null>(null);
  const [deletePrimaryTarget, setDeletePrimaryTarget] =
    useState<PrimaryAdminAccount | null>(null);
  const [deletingPrimaryAdmin, setDeletingPrimaryAdmin] = useState(false);

  const handleOpenCreatePrimaryAdminModal = () => {
    setPrimaryMethod('google');
    setPrimaryEmail('');
    setPrimaryName('');
    setPrimaryPassword('');
    setPrimaryShowPassword(false);
    setPrimaryDepartment('');
    setPrimaryJobTitle('Admin Utama');
    setPrimaryActive(true);
    setCreatePrimaryOpen(true);
  };

  useEffect(() => {
    if (openPrimaryAdminRequest?.tick) {
      handleOpenCreatePrimaryAdminModal();
      onConsumePrimaryAdminRequest?.();
    }
  }, [openPrimaryAdminRequest?.tick, onConsumePrimaryAdminRequest]);

  const additionalPrimaryAdmins = primaryAdmins.filter(
    (admin) => !isBootstrappedAdminEmail(admin.email),
  );

  const handleSubmitCreatePrimaryAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (creatingPrimaryAdmin) return;
    const cleanEmail = primaryEmail.trim().toLowerCase();
    const cleanName = toTitleCase(primaryName.trim());
    if (!cleanEmail || !cleanName) return;

    setCreatingPrimaryAdmin(true);
    try {
      const result = await createPrimaryAdminAccount(
        {
          email: cleanEmail,
          displayName: cleanName,
          isActive: primaryActive,
          department: toTitleCase(primaryDepartment.trim()),
          jobTitle: toTitleCase(primaryJobTitle.trim()),
          method: primaryMethod,
          password: primaryMethod === 'email_password' ? primaryPassword : '',
        },
        users,
      );
      setCreatePrimaryOpen(false);
      notifySuccess(
        'Akun Admin Utama Ditambahkan!',
        primaryMethod === 'email_password'
          ? `${cleanName} (${result.email}) berhasil dibuat dengan akses Admin Utama penuh. Email verifikasi telah dikirim ke alamat tersebut.`
          : `${cleanName} (${result.email}) berhasil ditetapkan sebagai Admin Utama dengan kontrol penuh.`,
        { sound: 'create' },
      );
    } catch (err) {
      notifyError(
        'Gagal Menambah Admin Utama',
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat menambahkan akun Admin Utama.',
      );
    } finally {
      setCreatingPrimaryAdmin(false);
    }
  };

  const handleTogglePrimaryAdminActive = async (admin: PrimaryAdminAccount) => {
    if (isBootstrappedAdminEmail(admin.email)) return;
    const nextActive = !admin.isActive;
    setBusyPrimaryId(admin.id);
    try {
      await updatePrimaryAdminAccount(admin.id, {
        displayName: admin.displayName,
        isActive: nextActive,
        department: admin.department,
        jobTitle: admin.jobTitle,
      });
      notifySuccess(
        nextActive ? 'Admin Utama Diaktifkan' : 'Admin Utama Dinonaktifkan',
        nextActive
          ? `Akses Admin Utama untuk ${admin.displayName} telah diaktifkan kembali.`
          : `Akses Admin Utama untuk ${admin.displayName} dinonaktifkan sementara.`,
        { sound: 'update' },
      );
    } catch (err) {
      notifyError(
        'Gagal Mengubah Status Admin Utama',
        err instanceof Error ? err.message : 'Gagal memperbarui status Admin Utama.',
      );
    } finally {
      setBusyPrimaryId(null);
    }
  };

  const handleConfirmDeletePrimaryAdmin = async () => {
    if (!deletePrimaryTarget || deletingPrimaryAdmin) return;
    const targetName = deletePrimaryTarget.displayName;
    const targetEmail = deletePrimaryTarget.email;
    setDeletingPrimaryAdmin(true);
    try {
      await deletePrimaryAdminAccount(deletePrimaryTarget.id);
      setDeletePrimaryTarget(null);
      notifySuccess(
        'Akses Admin Utama Dicabut',
        `${targetName} (${targetEmail}) dihapus dari daftar Admin Utama.`,
        { sound: 'delete' },
      );
    } catch (err) {
      notifyError(
        'Gagal Mencabut Akses Admin Utama',
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat mencabut akses Admin Utama.',
      );
    } finally {
      setDeletingPrimaryAdmin(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-2xl border border-amber-200/90 bg-white shadow-xs dark:border-amber-900/60 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-amber-100 bg-amber-50/50 px-5 py-4 @[760px]/main:flex-row @[760px]/main:items-center @[760px]/main:justify-between dark:border-amber-900/40 dark:bg-amber-950/25">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-800/70 dark:bg-amber-900/50 dark:text-amber-300">
              <ShieldCheck className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Daftar Akun Admin Utama
                </h2>
                <span className="rounded-md bg-amber-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">
                  {BOOTSTRAPPED_ADMIN_EMAILS.length + additionalPrimaryAdmins.length} Akun
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Akun Admin Utama memiliki kendali penuh atas manajemen level, otorisasi CRUD &amp; menu, reset riwayat, backup database, serta dapat mengangkat Admin Utama baru.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenCreatePrimaryAdminModal}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-amber-700 whitespace-nowrap shrink-0 cursor-pointer dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
          >
            <ShieldPlus className="h-3.5 w-3.5" />
            <span>Tambah Admin Utama</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {/* Root Founder rows (selalu terkunci permanen) */}
          <div className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    Pendiri Utama Aplikasi
                  </p>
                  <span className="rounded-md bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white dark:bg-slate-700">
                    Permanen
                  </span>
                </div>
                <p className="truncate font-mono text-xs text-slate-500 dark:text-slate-400">
                  {BOOTSTRAPPED_ADMIN_EMAILS.join(' · ')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-center">
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Aktif Permanen
              </span>
              <span className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                <Lock className="h-3 w-3" />
                <span>Dilindungi</span>
              </span>
            </div>
          </div>

          {loadingPrimaryAdmins ? (
            <div className="px-5 py-4 text-xs text-slate-500 dark:text-slate-400">
              Memuat daftar Admin Utama tambahan...
            </div>
          ) : additionalPrimaryAdmins.length === 0 ? (
            <div className="px-5 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Belum ada Admin Utama tambahan. Klik{' '}
              <strong className="font-semibold text-slate-700 dark:text-slate-200">
                Tambah Admin Utama
              </strong>{' '}
              di kanan atas untuk menunjuk pengelola Admin Utama baru.
            </div>
          ) : (
            additionalPrimaryAdmins.map((admin) => {
              const isBusy = busyPrimaryId === admin.id;
              return (
                <div
                  key={admin.id}
                  className={`flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
                    admin.isActive
                      ? ''
                      : 'bg-slate-50/70 opacity-85 dark:bg-slate-800/40'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      <Shield className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {admin.displayName}
                        </p>
                        <span
                          className={`text-[11px] font-semibold ${
                            admin.isActive
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          · {admin.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </div>
                      <p className="truncate font-mono text-xs text-slate-500 dark:text-slate-400">
                        {admin.email}
                      </p>
                      {(admin.jobTitle || admin.department || admin.grantedByEmail) && (
                        <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {[
                            admin.jobTitle,
                            admin.department,
                            admin.grantedByEmail
                              ? `Ditunjuk oleh ${admin.grantedByEmail}`
                              : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="inline-flex items-center self-end divide-x divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:self-center dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-800">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleTogglePrimaryAdminActive(admin)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer ${
                        admin.isActive
                          ? 'text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/60'
                          : 'text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/60'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>{admin.isActive ? 'Nonaktifkan' : 'Aktifkan'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setDeletePrimaryTarget(admin)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50 cursor-pointer dark:text-red-400 dark:hover:bg-red-950/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Cabut Akses</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Modal: Tambah Akun Admin Utama */}
      {createPrimaryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-primary-admin-title"
        >
          <form
            onSubmit={handleSubmitCreatePrimaryAdmin}
            className="max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300">
                  <ShieldPlus className="h-5 w-5" />
                </span>
                <div>
                  <h2
                    id="create-primary-admin-title"
                    className="font-display text-base font-semibold text-slate-900 dark:text-white"
                  >
                    Tambah Akun Admin Utama
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Berikan otorisasi tertinggi setara Admin Utama (kelola level, otorisasi CRUD, reset riwayat, backup database, dan tambah Admin Utama lain).
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={creatingPrimaryAdmin}
                onClick={() => setCreatePrimaryOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Tutup modal tambah admin utama"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Metode Penambahan Akun
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPrimaryMethod('google')}
                    className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      primaryMethod === 'google'
                        ? 'border-amber-500 bg-amber-50/70 text-slate-900 ring-1 ring-amber-500/20 dark:border-amber-500/80 dark:bg-amber-950/40 dark:text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
                    }`}
                  >
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold">Akun Google / Terdaftar</p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Login via Google atau angkat akun yang sudah ada.
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrimaryMethod('email_password')}
                    className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      primaryMethod === 'email_password'
                        ? 'border-amber-500 bg-amber-50/70 text-slate-900 ring-1 ring-amber-500/20 dark:border-amber-500/80 dark:bg-amber-950/40 dark:text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
                    }`}
                  >
                    <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold">Email &amp; Kata Sandi Baru</p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Buat akun login langsung tanpa keluar dari sesi ini.
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Alamat Email <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  maxLength={160}
                  value={primaryEmail}
                  onChange={(e) => setPrimaryEmail(e.target.value)}
                  placeholder="admin.baru@perusahaan.com"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nama Lengkap <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={primaryName}
                  onChange={(e) => handleTitleCaseInput(e, setPrimaryName)}
                  onCompositionEnd={(e) => handleTitleCaseCompositionEnd(e, setPrimaryName)}
                  onBlur={() => setPrimaryName((prev) => toTitleCase(prev))}
                  placeholder="Nama lengkap Admin Utama"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              {primaryMethod === 'email_password' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Kata Sandi Awal <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={primaryShowPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={128}
                      value={primaryPassword}
                      onChange={(e) => setPrimaryPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-3 pr-10 text-xs text-slate-900 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setPrimaryShowPassword((v) => !v)}
                      aria-label={primaryShowPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700 cursor-pointer dark:hover:text-slate-200"
                    >
                      {primaryShowPassword ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Tautan verifikasi email otomatis dikirim agar akun baru dapat langsung mengakses fitur Admin Utama.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Jabatan (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={primaryJobTitle}
                    onChange={(e) => handleTitleCaseInput(e, setPrimaryJobTitle)}
                    onCompositionEnd={(e) => handleTitleCaseCompositionEnd(e, setPrimaryJobTitle)}
                    onBlur={() => setPrimaryJobTitle((prev) => toTitleCase(prev))}
                    placeholder="Contoh: Admin Utama / Kepala IT"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Departemen (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={primaryDepartment}
                    onChange={(e) => handleTitleCaseInput(e, setPrimaryDepartment)}
                    onCompositionEnd={(e) => handleTitleCaseCompositionEnd(e, setPrimaryDepartment)}
                    onBlur={() => setPrimaryDepartment((prev) => toTitleCase(prev))}
                    placeholder="Contoh: Manajemen Sistem"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/50">
                <div>
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    Status Akses Admin Utama Awal
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {primaryActive
                      ? 'Langsung memiliki hak penuh Admin Utama'
                      : 'Disimpan dalam keadaan nonaktif sementara'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={primaryActive}
                  onClick={() => setPrimaryActive((v) => !v)}
                  className={`rounded-lg border px-3 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    primaryActive
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-red-200 bg-red-50 text-red-700 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-300'
                  }`}
                >
                  {primaryActive ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
              <button
                type="button"
                disabled={creatingPrimaryAdmin}
                onClick={() => setCreatePrimaryOpen(false)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={
                  creatingPrimaryAdmin ||
                  !primaryEmail.trim() ||
                  !primaryName.trim() ||
                  (primaryMethod === 'email_password' && primaryPassword.length < 6)
                }
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
              >
                <ShieldPlus className="h-3.5 w-3.5" />
                <span>
                  {creatingPrimaryAdmin ? 'Menyimpan...' : 'Simpan Admin Utama'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Konfirmasi Cabut Akses Admin Utama */}
      {deletePrimaryTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-primary-admin-title"
        >
          <div className="max-h-[92dvh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2
              id="delete-primary-admin-title"
              className="font-display text-base font-semibold text-slate-900 dark:text-white"
            >
              Cabut Akses Admin Utama?
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Anda akan mencabut hak istimewa <strong className="text-slate-900 dark:text-white">Admin Utama</strong> dari{' '}
              <strong className="text-slate-900 dark:text-white">{deletePrimaryTarget.displayName}</strong>{' '}
              (<span className="font-mono">{deletePrimaryTarget.email}</span>). Akun tersebut tidak akan lagi dapat mengelola level akses, matriks CRUD, atau menambah Admin Utama lain.
            </p>

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
              <button
                type="button"
                disabled={deletingPrimaryAdmin}
                onClick={() => setDeletePrimaryTarget(null)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingPrimaryAdmin}
                onClick={handleConfirmDeletePrimaryAdmin}
                className="w-full rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2"
              >
                {deletingPrimaryAdmin ? 'Memproses...' : 'Ya, Cabut Akses'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
