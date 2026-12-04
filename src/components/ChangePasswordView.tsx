import { useMemo, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  changeAccountPassword,
  getAuthProviderStatus,
  sendAccountPasswordResetEmail,
  setPasswordForGoogleAccount,
} from '../lib/firebase';
import { useNotification } from './NotificationProvider';
import { OperationProgressBar } from './OperationProgressBar';

interface ChangePasswordViewProps {
  user: User;
  displayName: string;
  roleLabel: string;
}

interface MappedPasswordError {
  message: string;
  isProviderDisabled: boolean;
}

const FIREBASE_AUTH_PROVIDERS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;

function mapPasswordAuthError(err: unknown): MappedPasswordError {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const raw = err instanceof Error ? err.message : String(err);

  if (
    code === 'auth/operation-not-allowed' ||
    raw.includes('auth/operation-not-allowed')
  ) {
    return {
      isProviderDisabled: true,
      message:
        'Metode login Email & Kata Sandi belum diaktifkan pada proyek Firebase ini. Aktifkan penyedia Email/Password di Firebase Console terlebih dahulu, atau gunakan login Google.',
    };
  }
  if (
    code === 'auth/wrong-password' ||
    code === 'auth/invalid-credential' ||
    raw.includes('auth/wrong-password') ||
    raw.includes('auth/invalid-credential')
  ) {
    return {
      isProviderDisabled: false,
      message:
        'Kata sandi saat ini tidak sesuai. Periksa kembali lalu coba lagi.',
    };
  }
  if (
    code === 'auth/weak-password' ||
    raw.includes('auth/weak-password')
  ) {
    return {
      isProviderDisabled: false,
      message:
        'Kata sandi baru terlalu lemah. Gunakan minimal 6 karakter dengan kombinasi huruf dan angka.',
    };
  }
  if (
    code === 'auth/requires-recent-login' ||
    raw.includes('auth/requires-recent-login')
  ) {
    return {
      isProviderDisabled: false,
      message:
        'Sesi login Anda sudah terlalu lama. Silakan keluar lalu masuk kembali sebelum mengubah kata sandi.',
    };
  }
  if (
    code === 'auth/too-many-requests' ||
    raw.includes('auth/too-many-requests')
  ) {
    return {
      isProviderDisabled: false,
      message:
        'Terlalu banyak percobaan gagal berturut-turut. Tunggu beberapa menit lalu coba lagi.',
    };
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    raw.includes('auth/popup-closed-by-user')
  ) {
    return {
      isProviderDisabled: false,
      message: 'Konfirmasi akun Google dibatalkan sebelum selesai.',
    };
  }
  if (
    code === 'auth/provider-already-linked' ||
    raw.includes('auth/provider-already-linked')
  ) {
    return {
      isProviderDisabled: false,
      message:
        'Akun ini sudah memiliki kata sandi. Gunakan formulir ubah kata sandi dengan memasukkan sandi saat ini.',
    };
  }

  return {
    isProviderDisabled: false,
    message: raw || 'Gagal memperbarui kata sandi. Silakan coba lagi.',
  };
}

export function ChangePasswordView({
  user,
  displayName,
  roleLabel,
}: ChangePasswordViewProps) {
  const { notifySuccess, notifyWarning, notifyError } = useNotification();
  const [providerRefreshTick, setProviderRefreshTick] = useState(0);

  const providerStatus = useMemo(() => {
    void providerRefreshTick;
    return getAuthProviderStatus(user);
  }, [user, providerRefreshTick]);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);

  const passwordChecks = useMemo(() => {
    const hasMinLength = newPassword.length >= 6;
    const hasRecommendedLength = newPassword.length >= 8;
    const hasLetterAndDigit =
      /[a-zA-Z]/.test(newPassword) && /[0-9]/.test(newPassword);
    const hasMixedOrSymbol =
      (/[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword)) ||
      /[^a-zA-Z0-9]/.test(newPassword);

    let score = 0;
    if (hasMinLength) score += 1;
    if (hasRecommendedLength) score += 1;
    if (hasLetterAndDigit) score += 1;
    if (hasMixedOrSymbol) score += 1;

    const strengthLabel =
      newPassword.length === 0
        ? 'Belum diisi'
        : score <= 1
          ? 'Lemah'
          : score === 2
            ? 'Cukup'
            : score === 3
              ? 'Baik'
              : 'Kuat';

    const strengthColor =
      score <= 1
        ? 'bg-[#DD4B39]'
        : score === 2
          ? 'bg-[#F39C12]'
          : score === 3
            ? 'bg-[#3C8DBC]'
            : 'bg-[#00A65A]';

    return {
      hasMinLength,
      hasRecommendedLength,
      hasLetterAndDigit,
      hasMixedOrSymbol,
      score,
      strengthLabel,
      strengthColor,
    };
  }, [newPassword]);

  const passwordsMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;
  const isSameAsCurrent =
    providerStatus.hasPassword &&
    currentPassword.length > 0 &&
    newPassword === currentPassword;

  const canSubmit =
    !submitting &&
    !sendingReset &&
    (!providerStatus.hasPassword || currentPassword.length > 0) &&
    passwordChecks.hasMinLength &&
    passwordsMatch &&
    !isSameAsCurrent;

  const showPasswordAuthError = (err: unknown) => {
    const mapped = mapPasswordAuthError(err);
    if (mapped.isProviderDisabled) {
      notifyError('Metode Email/Password Belum Aktif', mapped.message, {
        detail: (
          <div className="space-y-1.5">
            <p className="font-semibold">
              Langkah mengaktifkan di Firebase Console ({firebaseConfig.projectId}):
            </p>
            <ol className="list-decimal space-y-1 pl-4">
              <li>
                Buka halaman <strong>Authentication → Sign-in method</strong> lewat tombol di bawah.
              </li>
              <li>
                Klik <strong>Add new provider</strong> lalu pilih <strong>Email/Password</strong>.
              </li>
              <li>
                Aktifkan <strong>Enable</strong> pada opsi <strong>Email/Password</strong>, lalu klik <strong>Save</strong>.
              </li>
              <li>
                Kembali ke menu ini dan klik <strong>Aktifkan Kata Sandi</strong> lagi.
              </li>
            </ol>
          </div>
        ),
        secondaryAction: {
          label: 'Buka Pengaturan Auth Firebase',
          href: FIREBASE_AUTH_PROVIDERS_URL,
        },
      });
    } else {
      notifyError('Gagal Memperbarui Sandi', mapped.message);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (providerStatus.hasPassword && !currentPassword) {
      notifyWarning(
        'Sandi Saat Ini Diperlukan',
        'Masukkan kata sandi saat ini untuk verifikasi.',
      );
      return;
    }
    if (newPassword.length < 6) {
      notifyWarning(
        'Sandi Terlalu Pendek',
        'Kata sandi baru minimal harus terdiri dari 6 karakter.',
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      notifyWarning(
        'Konfirmasi Tidak Cocok',
        'Konfirmasi kata sandi baru tidak sama dengan kata sandi baru.',
      );
      return;
    }
    if (providerStatus.hasPassword && newPassword === currentPassword) {
      notifyWarning(
        'Sandi Harus Berbeda',
        'Kata sandi baru harus berbeda dari kata sandi saat ini.',
      );
      return;
    }

    setSubmitting(true);
    try {
      if (providerStatus.hasPassword) {
        await changeAccountPassword(currentPassword, newPassword);
        notifySuccess(
          'Kata Sandi Diperbarui!',
          'Kata sandi akun berhasil diperbarui. Gunakan kata sandi baru pada login berikutnya.',
        );
      } else {
        await setPasswordForGoogleAccount(newPassword);
        setProviderRefreshTick((t) => t + 1);
        notifySuccess(
          'Kata Sandi Aktif!',
          'Kata sandi berhasil ditambahkan ke akun Anda. Kini Anda dapat masuk menggunakan Google maupun Email & Kata Sandi.',
        );
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      showPasswordAuthError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendResetEmail = async () => {
    if (!user.email || sendingReset || submitting) return;
    setSendingReset(true);
    try {
      await sendAccountPasswordResetEmail(user.email);
      notifySuccess(
        'Email Reset Terkirim!',
        `Tautan pengaturan ulang kata sandi telah dikirim ke ${user.email}. Periksa kotak masuk atau folder spam Anda.`,
      );
    } catch (err) {
      showPasswordAuthError(err);
    } finally {
      setSendingReset(false);
    }
  };

  const linkedMethodsText = [
    providerStatus.hasGoogle ? 'Google' : null,
    providerStatus.hasPassword ? 'Email & Kata Sandi' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="space-y-5">
      <OperationProgressBar
        active={submitting || sendingReset}
        tone="blue"
        label={
          submitting
            ? 'Memperbarui kata sandi akun...'
            : 'Mengirim email reset kata sandi...'
        }
      />

      <div className="grid grid-cols-1 gap-5 @[880px]/main:grid-cols-12">
        {/* Form Ubah / Buat Kata Sandi */}
        <section className="overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs @[880px]/main:col-span-7">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-4 py-4 sm:px-5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:bg-sky-500/15 dark:text-sky-400">
                <KeyRound className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                  {providerStatus.hasPassword
                    ? 'Ubah Kata Sandi Akun'
                    : 'Buat Kata Sandi Login Email'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {providerStatus.hasPassword
                    ? `Perbarui kata sandi masuk untuk ${user.email ?? displayName}.`
                    : `Akun ${user.email ?? displayName} saat ini masuk via Google. Tambahkan kata sandi agar bisa masuk juga memakai Email & Sandi.`}
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 p-4 sm:p-5">
            {providerStatus.hasPassword && (
              <div>
                <label
                  htmlFor="edit-current-password"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Kata Sandi Saat Ini <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="edit-current-password"
                    type={showCurrent ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Masukkan kata sandi yang sedang digunakan"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 py-2.5 pl-9 pr-10 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    aria-label={
                      showCurrent
                        ? 'Sembunyikan sandi saat ini'
                        : 'Lihat sandi saat ini'
                    }
                  >
                    {showCurrent ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="edit-new-password"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Kata Sandi Baru <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="edit-new-password"
                  type={showNew ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 py-2.5 pl-9 pr-10 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  aria-label={
                    showNew
                      ? 'Sembunyikan sandi baru'
                      : 'Lihat sandi baru'
                  }
                >
                  {showNew ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              {/* Indikator Kekuatan Sandi */}
              <div className="mt-2.5 space-y-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/50 p-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-slate-600 dark:text-slate-400">
                    Kekuatan Kata Sandi
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {passwordChecks.strengthLabel}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={`h-1.5 rounded-full transition-colors ${
                        passwordChecks.score >= step
                          ? passwordChecks.strengthColor
                          : 'bg-slate-200 dark:bg-slate-700'
                      }`}
                    />
                  ))}
                </div>
                <div className="grid grid-cols-1 gap-1 pt-0.5 text-[11px] sm:grid-cols-2">
                  <div
                    className={`flex items-center gap-1.5 ${
                      passwordChecks.hasMinLength
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    <span>Minimal 6 karakter (wajib)</span>
                  </div>
                  <div
                    className={`flex items-center gap-1.5 ${
                      passwordChecks.hasLetterAndDigit
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    <span>Kombinasi huruf &amp; angka</span>
                  </div>
                </div>
              </div>

              {isSameAsCurrent && (
                <p className="mt-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                  Kata sandi baru tidak boleh sama dengan kata sandi saat ini.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="edit-confirm-password"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Konfirmasi Kata Sandi Baru <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="edit-confirm-password"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang kata sandi baru"
                  className={`w-full rounded-xl border bg-white dark:bg-slate-800 py-2.5 pl-9 pr-10 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                    confirmPassword.length > 0 && !passwordsMatch
                      ? 'border-red-400 dark:border-red-600 focus:border-red-500 focus:ring-red-500/15'
                      : 'border-slate-200 dark:border-slate-700 focus:border-blue-500 focus:ring-blue-500/15'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  aria-label={
                    showConfirm
                      ? 'Sembunyikan konfirmasi sandi'
                      : 'Lihat konfirmasi sandi'
                  }
                >
                  {showConfirm ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {confirmPassword.length > 0 && !passwordsMatch && (
                <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                  Konfirmasi kata sandi belum cocok.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2.5 border-t border-slate-100 dark:border-slate-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
              {user.email ? (
                <button
                  type="button"
                  disabled={sendingReset || submitting}
                  onClick={handleSendResetEmail}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>
                    {sendingReset
                      ? 'Mengirim Email...'
                      : 'Kirim Link Reset ke Email'}
                  </span>
                </button>
              ) : (
                <span />
              )}

              <button
                type="submit"
                disabled={!canSubmit}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Menyimpan Sandi...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>
                      {providerStatus.hasPassword
                        ? 'Simpan Kata Sandi Baru'
                        : 'Aktifkan Kata Sandi'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        {/* Panel Informasi Keamanan Akun */}
        <section className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs @[880px]/main:col-span-5">
          <div>
            <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 px-4 py-4 sm:px-5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                <ShieldCheck className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                  Informasi Keamanan Akun
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Ringkasan identitas dan metode autentikasi aktif
                </p>
              </div>
            </div>

            <div className="space-y-4 p-4 text-xs sm:p-5">
              <dl className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/50">
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Nama Pengguna</dt>
                  <dd className="truncate font-semibold text-slate-900 dark:text-white">
                    {displayName}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Email Terdaftar</dt>
                  <dd className="truncate font-mono text-slate-800 dark:text-slate-200">
                    {user.email || '-'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Level Akses</dt>
                  <dd className="font-semibold text-slate-900 dark:text-white">{roleLabel}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Metode Login</dt>
                  <dd className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {linkedMethodsText || 'Autentikasi Aktif'}
                  </dd>
                </div>
              </dl>

              <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/40 p-3.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                <p className="font-semibold text-slate-800 dark:text-white">
                  Panduan Keamanan Kata Sandi:
                </p>
                <ul className="space-y-1.5">
                  <li>
                    • Gunakan minimal 8 karakter yang menggabungkan huruf besar,
                    huruf kecil, angka, dan simbol.
                  </li>
                  <li>
                    • Hindari memakai kata sandi yang sama dengan akun email atau
                    layanan lain.
                  </li>
                  <li>
                    • Jika lupa kata sandi saat ini, gunakan tombol{' '}
                    <strong>Kirim Link Reset ke Email</strong> untuk verifikasi
                    ulang via email terdaftar.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
