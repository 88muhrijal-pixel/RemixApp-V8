import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Lock,
  Mail,
  Minus,
  Moon,
  QrCode,
  Shield,
  ShieldCheck,
  Sun,
  User as UserIcon,
  UserCog,
  UserPlus,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  registerWithEmail,
  sendAccountPasswordResetEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase';
import { ROLE_METADATA, USER_ROLES } from '../types/inventory';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { useNotification } from './NotificationProvider';
import {
  handleTitleCaseCompositionEnd,
  handleTitleCaseInput,
  toTitleCase,
} from '../utils/textCase';

type EmailAuthMode = 'login' | 'register' | 'reset';

interface MappedAuthError {
  title: string;
  message: string;
  actionKind?:
    | 'firebase_providers'
    | 'firebase_authorized_domains'
    | 'google_oauth_consent'
    | 'switch_to_register'
    | 'switch_to_login';
}

const DARK_MODE_STORAGE_KEY = 'inventa_dark_mode_v1';

const FIREBASE_AUTH_PROVIDERS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;
const FIREBASE_AUTH_SETTINGS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;
const GOOGLE_OAUTH_CONSENT_URL = `https://console.cloud.google.com/apis/credentials/consent?project=${firebaseConfig.projectId}`;

function mapFirebaseAuthError(err: unknown, mode: EmailAuthMode | 'google'): MappedAuthError {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (raw.includes('auth/api-key-not-valid') || raw.includes('api-key-not-valid')) {
    return {
      title: 'API Key Firebase Tidak Valid',
      actionKind: 'firebase_providers',
      message:
        'Kunci API (API Key) Firebase di file konfigurasi tidak valid. Periksa file firebase-applet-config.json atau pastikan API Key project Firebase aktif.',
    };
  }
  if (raw.includes('auth/unauthorized-domain')) {
    const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
    const hostInfo = currentHost ? ` (${currentHost})` : '';
    return {
      title: 'Domain Belum Diizinkan (Unauthorized Domain)',
      actionKind: 'firebase_authorized_domains',
      message:
        `Domain${hostInfo} belum terdaftar di daftar Authorized domains Firebase Authentication. Buka Firebase Console → Authentication → Settings → Authorized domains untuk menambahkannya, atau masuk menggunakan Email & Kata Sandi di bawah.`,
    };
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return {
      title: 'Metode Email/Password Belum Aktif',
      actionKind: 'firebase_providers',
      message:
        'Penyedia Email/Password belum diaktifkan di Firebase Console project ini. Admin perlu mengaktifkan Email/Password pada Authentication → Sign-in method, atau pengguna dapat masuk melalui Akun Google.',
    };
  }
  if (raw.includes('auth/email-already-in-use')) {
    return {
      title: 'Email Sudah Terdaftar',
      actionKind: 'switch_to_login',
      message:
        'Alamat email ini sudah terdaftar di sistem autentikasi (meskipun database inventaris telah diformat). Silakan masuk melalui tab "Masuk", atau gunakan "Lupa Sandi".',
    };
  }
  if (raw.includes('auth/weak-password')) {
    return {
      title: 'Kata Sandi Terlalu Lemah',
      message: 'Gunakan kata sandi minimal 6 karakter dengan kombinasi huruf dan angka.',
    };
  }
  if (
    raw.includes('auth/invalid-credential') ||
    raw.includes('auth/wrong-password') ||
    raw.includes('auth/user-not-found')
  ) {
    return {
      title: 'Kredensial Tidak Cocok',
      message: 'Email atau kata sandi tidak sesuai. Periksa kembali atau gunakan "Lupa Sandi".',
    };
  }
  if (raw.includes('auth/invalid-email')) {
    return {
      title: 'Format Email Tidak Valid',
      message: 'Pastikan alamat email ditulis dengan format yang benar.',
    };
  }
  if (raw.includes('auth/too-many-requests')) {
    return {
      title: 'Terlalu Banyak Percobaan',
      message: 'Akses sementara dibatasi demi keamanan. Tunggu beberapa menit lalu coba lagi.',
    };
  }
  if (
    lower.includes('access_denied') ||
    lower.includes('403') ||
    lower.includes('verification') ||
    raw.includes('auth/user-cancelled')
  ) {
    return {
      title: 'Akses Google OAuth Dibatasi (Error 403)',
      actionKind: 'google_oauth_consent',
      message:
        'Aplikasi Google OAuth masih dalam mode Testing. Gunakan "Daftar Akun Baru via Email" di bawah, atau minta Admin menambahkan email Anda ke Test Users.',
    };
  }
  if (
    raw.includes('auth/popup-closed-by-user') ||
    raw.includes('auth/cancelled-popup-request')
  ) {
    return {
      title: 'Jendela Masuk Google Ditutup',
      actionKind: mode === 'google' ? 'switch_to_register' : undefined,
      message:
        'Jendela login Google ditutup sebelum selesai. Silakan daftar atau masuk menggunakan Email & Kata Sandi.',
    };
  }
  return {
    title: mode === 'register' ? 'Gagal Mendaftar Akun' : 'Gagal Masuk Akun',
    message: raw || 'Terjadi kendala saat proses autentikasi. Silakan coba lagi.',
  };
}

const CAPABILITY_ROWS = [
  { label: 'Dashboard, Grafik & Pencarian', key: 'canView' as const },
  { label: 'Ekspor CSV & Cetak Label QR', key: 'canExport' as const },
  { label: 'Tambah & Ubah Data Barang', key: 'canCreate' as const },
  { label: 'Ubah Status Operasional', key: 'canChangeStatus' as const },
  { label: 'Hapus Aset Inventaris', key: 'canDelete' as const },
  { label: 'Kelola Level Pengguna', key: 'canManageUsers' as const },
];

export function LoginScreen() {
  const { notifyError, notifyWarning, notifySuccess } = useNotification();
  const [emailMode, setEmailMode] = useState<EmailAuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [oauthNoticeOpen, setOauthNoticeOpen] = useState(false);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      if (localStorage.getItem(DARK_MODE_STORAGE_KEY) === 'true') return true;
    } catch {
      // ignore
    }
    return document.documentElement.classList.contains('dark');
  });

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const emailPanelRef = useRef<HTMLDivElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const scrollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(DARK_MODE_STORAGE_KEY, String(darkMode));
      if (darkMode) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    } catch {
      // ignore
    }
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const channel = new BroadcastChannel('inventa_workspace_sync');
        channel.postMessage({ type: 'dark_mode_updated', payload: darkMode });
        channel.close();
      } catch {
        // ignore
      }
    }
  }, [darkMode]);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === DARK_MODE_STORAGE_KEY && e.newValue) {
        setDarkMode(e.newValue === 'true');
      }
    };
    window.addEventListener('storage', handleStorage);
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('inventa_workspace_sync');
        channel.onmessage = (event) => {
          if (event.data?.type === 'dark_mode_updated') {
            setDarkMode(Boolean(event.data.payload));
          }
        };
      } catch {
        channel = null;
      }
    }
    return () => {
      window.removeEventListener('storage', handleStorage);
      channel?.close();
    };
  }, []);

  const openEmailMode = (targetMode: EmailAuthMode) => {
    setEmailMode(targetMode);
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = window.setTimeout(() => {
      scrollTimerRef.current = null;
      emailPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      if (targetMode === 'register') {
        nameInputRef.current?.focus();
      } else {
        emailInputRef.current?.focus();
      }
    }, 60);
  };

  const showAuthError = (err: unknown, mode: EmailAuthMode | 'google') => {
    const mapped = mapFirebaseAuthError(err, mode);
    if (mapped.actionKind === 'firebase_authorized_domains') {
      openEmailMode('login');
      notifyError(mapped.title, mapped.message, {
        secondaryAction: { label: 'Tambah Domain di Firebase', href: FIREBASE_AUTH_SETTINGS_URL },
      });
    } else if (mapped.actionKind === 'firebase_providers') {
      notifyError(mapped.title, mapped.message, {
        secondaryAction: { label: 'Buka Pengaturan Firebase', href: FIREBASE_AUTH_PROVIDERS_URL },
      });
    } else if (mapped.actionKind === 'google_oauth_consent') {
      setOauthNoticeOpen(true);
      notifyError(mapped.title, mapped.message, {
        secondaryAction: { label: 'Buka OAuth Consent Screen', href: GOOGLE_OAUTH_CONSENT_URL },
      });
    } else if (mapped.actionKind === 'switch_to_register') {
      notifyError(mapped.title, mapped.message, {
        secondaryAction: { label: 'Daftar via Email', onClick: () => openEmailMode('register') },
      });
    } else if (mapped.actionKind === 'switch_to_login') {
      notifyError(mapped.title, mapped.message, {
        secondaryAction: { label: 'Masuk Sekarang (Login)', onClick: () => openEmailMode('login') },
      });
    } else {
      notifyError(mapped.title, mapped.message);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (emailMode === 'reset') {
      if (!email.trim()) {
        notifyWarning('Email Diperlukan', 'Masukkan alamat email akun yang ingin diatur ulang.');
        return;
      }
      setSubmitting(true);
      try {
        await sendAccountPasswordResetEmail(email);
        notifySuccess(
          'Tautan Reset Terkirim',
          `Email pengaturan ulang kata sandi telah dikirim ke ${email.trim()}.`,
          { sound: 'create' },
        );
        setEmailMode('login');
      } catch (err) {
        showAuthError(err, 'reset');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (emailMode === 'register') {
      if (!fullName.trim()) {
        notifyWarning('Nama Lengkap Diperlukan', 'Silakan isi nama lengkap Anda.');
        return;
      }
      if (!email.trim() || !password) {
        notifyWarning('Data Belum Lengkap', 'Email dan kata sandi wajib diisi.');
        return;
      }
      if (password.length < 6) {
        notifyWarning('Kata Sandi Terlalu Pendek', 'Kata sandi minimal 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        notifyWarning('Konfirmasi Sandi Tidak Cocok', 'Kata sandi dan konfirmasi harus sama.');
        return;
      }

      setSubmitting(true);
      try {
        await registerWithEmail(toTitleCase(fullName.trim()), email, password);
        notifySuccess(
          'Pendaftaran Akun Berhasil!',
          `Akun ${email.trim()} telah dibuat. Akun baru menunggu konfirmasi & persetujuan dari Admin Utama sebelum dapat masuk ke sistem.`,
          { sound: 'create' },
        );
        setEmailMode('login');
      } catch (err) {
        showAuthError(err, 'register');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      notifyWarning('Data Belum Lengkap', 'Email dan kata sandi wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await signInWithEmail(email, password);
      const name = res.user.displayName || res.user.email || 'Pengguna';
      notifySuccess('Berhasil Masuk!', `Selamat datang kembali, ${name}!`);
    } catch (err) {
      showAuthError(err, 'login');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    try {
      const res = await signInWithGoogle();
      const name = res.user.displayName || res.user.email || 'Pengguna';
      notifySuccess('Berhasil Masuk!', `Selamat datang kembali, ${name}!`);
    } catch (err) {
      showAuthError(err, 'google');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh flex-col bg-[#F8FAFC] text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Subtle Blueprint Ledger Grid Matching PageLoadingScreen */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-55 [background-image:linear-gradient(to_right,rgba(148,163,184,0.14)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,0.14)_1px,transparent_1px)] [background-size:40px_40px] [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_80%)] dark:opacity-30 dark:[background-image:linear-gradient(to_right,rgba(71,85,105,0.22)_1px,transparent_1px),linear-gradient(to_bottom,rgba(71,85,105,0.22)_1px,transparent_1px)]"
      />

      {/* Top Navigation Bar (3-zone contract) */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/85">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand Title */}
          <a
            href="#top"
            className="inline-flex items-center whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3C8DBC]"
          >
            <BrandLogo size="md" />
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav
            aria-label="Navigasi halaman masuk"
            className="hidden items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300 md:flex"
          >
            <a
              href="#login-panel"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 hover:underline hover:underline-offset-4 dark:hover:text-white"
            >
              Portal Masuk
            </a>
            <a
              href="#fitunggulan"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 hover:underline hover:underline-offset-4 dark:hover:text-white"
            >
              Fitur Utama
            </a>
            <a
              href="#level-akses"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 hover:underline hover:underline-offset-4 dark:hover:text-white"
            >
              Hak Akses
            </a>
          </nav>

          {/* Zone 3: Theme Toggle + Install + Primary Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              title={darkMode ? 'Mode Terang' : 'Mode Gelap'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8DBC] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <PWAInstallButton compact tone="surface" />

            <button
              type="button"
              onClick={() =>
                openEmailMode(emailMode === 'register' ? 'login' : 'register')
              }
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8DBC] dark:bg-[#3C8DBC] dark:hover:bg-[#3278a3] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {emailMode === 'register' ? (
                <>
                  <span>Masuk Akun</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  <UserPlus className="h-3.5 w-3.5 text-[#0EB983] dark:text-white" />
                  <span>Daftar Akun</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        id="top"
        className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-4 py-8 sm:px-6 lg:px-8 lg:py-12"
      >
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Right on Desktop / First on Mobile: Focused Authentication Portal */}
          <section
            id="login-panel"
            aria-labelledby="auth-portal-title"
            className="order-1 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:order-2 lg:col-span-5 lg:sticky lg:top-24 sm:p-8"
          >
            {/* Unboxed Metadata & Title */}
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Portal Autentikasi</span>
                <span aria-hidden="true">·</span>
                <span>Akses Terkontrol</span>
              </div>
              <h2
                id="auth-portal-title"
                className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white"
              >
                {emailMode === 'register'
                  ? 'Daftar Akun Baru'
                  : emailMode === 'reset'
                    ? 'Atur Ulang Kata Sandi'
                    : 'Masuk ke Sistem'}
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                {emailMode === 'register'
                  ? 'Buat akun dengan email untuk mengajukan akses inventaris.'
                  : emailMode === 'reset'
                    ? 'Kami akan mengirim tautan pemulihan ke email terdaftar.'
                    : 'Gunakan Akun Google organisasi atau email terdaftar Anda.'}
              </p>
            </div>

            {/* Primary Google Sign-In Button */}
            <div className="mt-6">
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={googleLoading || submitting}
                className="flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 shadow-2xs transition-colors hover:bg-slate-50 hover:border-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8DBC] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700/80 dark:hover:border-slate-600 cursor-pointer"
              >
                <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span className="whitespace-nowrap">
                  {googleLoading ? 'Menghubungkan ke Google...' : 'Masuk dengan Google'}
                </span>
              </button>

              {/* Contextual OAuth Help Disclosure (Hidden by default until clicked or 403 triggered) */}
              <div className="mt-2.5 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => setOauthNoticeOpen((prev) => !prev)}
                  aria-expanded={oauthNoticeOpen}
                  className="inline-flex items-center gap-1 font-medium text-slate-500 transition-colors hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                >
                  <span>Kendala masuk Google?</span>
                  {oauthNoticeOpen ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
                {emailMode !== 'register' && (
                  <button
                    type="button"
                    onClick={() => openEmailMode('register')}
                    className="font-semibold text-[#3C8DBC] transition-colors hover:underline dark:text-sky-400 cursor-pointer"
                  >
                    Daftar via Email
                  </button>
                )}
              </div>

              {oauthNoticeOpen && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs leading-relaxed text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-100">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="space-y-2">
                      <p className="font-semibold">
                        Mengatasi Error 403 / Akses Google Dibatasi
                      </p>
                      <p className="text-amber-900/90 dark:text-amber-200/90">
                        Jika OAuth masih dalam mode Testing, silakan daftar langsung melalui tab{' '}
                        <strong>Daftar Baru</strong> di bawah atau minta Admin menambahkan email Anda di{' '}
                        <a
                          href={GOOGLE_OAUTH_CONSENT_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold underline hover:opacity-80"
                        >
                          Google Cloud Console
                        </a>
                        .
                      </p>
                      <button
                        type="button"
                        onClick={() => openEmailMode('register')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 cursor-pointer"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>Daftar Akun via Email</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Hairline Divider */}
            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                atau lanjutkan dengan email
              </span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>

            {/* Immediate Email & Password Auth Panel */}
            <div ref={emailPanelRef} className="space-y-4">
              {/* Segmented Mode Tabs */}
              <div
                className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80"
                role="tablist"
                aria-label="Mode autentikasi email"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={emailMode === 'login'}
                  onClick={() => setEmailMode('login')}
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    emailMode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" />
                  <span>Masuk</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={emailMode === 'register'}
                  onClick={() => setEmailMode('register')}
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    emailMode === 'register'
                      ? 'bg-white text-emerald-700 shadow-xs dark:bg-slate-900 dark:text-emerald-400'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5 shrink-0" />
                  <span>Daftar Baru</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={emailMode === 'reset'}
                  onClick={() => setEmailMode('reset')}
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    emailMode === 'reset'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <KeyRound className="h-3.5 w-3.5 shrink-0" />
                  <span>Reset Sandi</span>
                </button>
              </div>

              {emailMode === 'register' && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/75 px-3.5 py-2.5 text-xs leading-relaxed text-sky-900 dark:border-sky-800/60 dark:bg-sky-950/35 dark:text-sky-200">
                  Pendaftaran akun baru otomatis masuk ke antrean persetujuan{' '}
                  <strong>Admin Utama</strong> sebelum dapat mengakses sistem.
                </div>
              )}

              <form onSubmit={handleEmailSubmit} className="space-y-4">
                {emailMode === 'register' && (
                  <div>
                    <label
                      htmlFor="auth-fullname"
                      className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Nama Lengkap
                    </label>
                    <div className="relative">
                      <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        ref={nameInputRef}
                        id="auth-fullname"
                        type="text"
                        required
                        maxLength={120}
                        value={fullName}
                        onChange={(e) => handleTitleCaseInput(e, setFullName)}
                        onCompositionEnd={(e) => handleTitleCaseCompositionEnd(e, setFullName)}
                        onBlur={() => setFullName((prev) => toTitleCase(prev))}
                        placeholder="Contoh: Ahmad Rijal"
                        className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#3C8DBC] focus:outline-none focus:ring-3 focus:ring-[#3C8DBC]/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-sky-500 dark:focus:ring-sky-500/20"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Alamat Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      ref={emailInputRef}
                      id="auth-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@perusahaan.com"
                      className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#3C8DBC] focus:outline-none focus:ring-3 focus:ring-[#3C8DBC]/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-sky-500 dark:focus:ring-sky-500/20"
                    />
                  </div>
                </div>

                {emailMode !== 'reset' && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Kata Sandi
                      </label>
                      {emailMode === 'login' && (
                        <button
                          type="button"
                          onClick={() => setEmailMode('reset')}
                          className="text-xs font-medium text-[#3C8DBC] hover:underline dark:text-sky-400 cursor-pointer"
                        >
                          Lupa kata sandi?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete={
                          emailMode === 'register' ? 'new-password' : 'current-password'
                        }
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-11 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#3C8DBC] focus:outline-none focus:ring-3 focus:ring-[#3C8DBC]/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-sky-500 dark:focus:ring-sky-500/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                        aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {emailMode === 'register' && (
                  <div>
                    <label
                      htmlFor="auth-confirm-password"
                      className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Konfirmasi Kata Sandi
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="auth-confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ulangi kata sandi"
                        className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#3C8DBC] focus:outline-none focus:ring-3 focus:ring-[#3C8DBC]/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-sky-500 dark:focus:ring-sky-500/20"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || googleLoading}
                  className={`flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white shadow-xs transition-all focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${
                    emailMode === 'register'
                      ? 'bg-[#0EB983] hover:bg-[#0ca474] focus-visible:outline-[#0EB983]'
                      : 'bg-[#3C8DBC] hover:bg-[#3278a3] focus-visible:outline-[#3C8DBC]'
                  }`}
                >
                  <span>
                    {submitting
                      ? 'Memproses...'
                      : emailMode === 'register'
                        ? 'Daftar & Ajukan Akses'
                        : emailMode === 'reset'
                          ? 'Kirim Tautan Reset Sandi'
                          : 'Masuk dengan Email'}
                  </span>
                  {!submitting && <ArrowRight className="h-4 w-4" />}
                </button>
              </form>
            </div>

            {/* Quiet Card Footer Note */}
            <p className="mt-6 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <strong className="font-semibold text-slate-700 dark:text-slate-200">
                Otorisasi Akun Baru:
              </strong>{' '}
              Setiap pendaftaran mandiri dikonfirmasi oleh Admin Utama sebelum aktif sebagai{' '}
              <strong>Viewer</strong> atau <strong>Operator</strong>.
            </p>
          </section>

          {/* Left on Desktop / Second on Mobile: Editorial System Overview & Role Matrix */}
          <div className="order-2 flex flex-col gap-8 lg:order-1 lg:col-span-7">
            <div>
              {/* Unboxed Metadata Kicker */}
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-[#3C8DBC] dark:text-sky-400">
                  InventaApp
                </span>
                <span aria-hidden="true">·</span>
                <span>Manajemen Aset &amp; Inventaris</span>
                <span aria-hidden="true">·</span>
                <span>QR Code &amp; Audit Mutasi</span>
              </div>

              <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl lg:text-[40px] lg:leading-[1.15] [text-wrap:balance]">
                Kontrol inventaris terpadu dengan persetujuan Admin Utama
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
                Kelola pencatatan barang, pindai kode QR secara instan, pantau riwayat mutasi pengguna secara real-time, dan pastikan setiap akun baru diverifikasi sebelum mengakses data aset.
              </p>
            </div>

            {/* Feature Highlights (Flat Architectural Cards, Natural Title Case) */}
            <div id="fitunggulan" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200/90 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <QrCode className="h-5 w-5 text-[#3C8DBC] dark:text-sky-400" aria-hidden="true" />
                <h3 className="mt-3 font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Scan &amp; Label QR
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Pemindai kamera langsung &amp; galeri cetak label ukuran A4 maupun thermal.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/90 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <History className="h-5 w-5 text-[#0EB983] dark:text-emerald-400" aria-hidden="true" />
                <h3 className="mt-3 font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Jejak Audit Mutasi
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Pencatatan kronologis setiap perpindahan pemegang, lokasi, dan status unit.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/90 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <ShieldCheck className="h-5 w-5 text-[#3C8DBC] dark:text-sky-400" aria-hidden="true" />
                <h3 className="mt-3 font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Verifikasi Admin
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Kontrol aktif terima atau tolak pendaftaran akun baru serta batas peran.
                </p>
              </div>
            </div>

            {/* Role Access Matrix (Single-Elevation Table) */}
            <section
              id="level-akses"
              aria-labelledby="role-matrix-title"
              className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
                <h2
                  id="role-matrix-title"
                  className="font-display text-sm font-bold text-slate-900 dark:text-white"
                >
                  Matriks Hak Akses per Level Pengguna
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Pembagian kewenangan otomatis pada antarmuka dan aturan database Firestore.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                      <th className="px-5 py-3 font-semibold">Hak Akses Modul</th>
                      {USER_ROLES.map((role) => (
                        <th
                          key={role}
                          className="px-3 py-3 text-center font-semibold text-slate-900 dark:text-white"
                        >
                          {ROLE_METADATA[role].label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {CAPABILITY_ROWS.map((row) => (
                      <tr
                        key={row.key}
                        className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-5 py-2.5 font-medium text-slate-700 dark:text-slate-200">
                          {row.label}
                        </td>
                        {USER_ROLES.map((role) => {
                          const allowed = ROLE_METADATA[role][row.key];
                          return (
                            <td key={role} className="px-3 py-2.5 text-center">
                              {allowed ? (
                                <Check
                                  className="mx-auto h-4 w-4 text-[#0EB983] dark:text-emerald-400"
                                  aria-label="Diizinkan"
                                />
                              ) : (
                                <Minus
                                  className="mx-auto h-4 w-4 text-slate-300 dark:text-slate-600"
                                  aria-label="Tidak diizinkan"
                                />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 divide-y divide-slate-200/80 border-t border-slate-200/80 bg-slate-50/60 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/40 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                    <Shield className="h-3.5 w-3.5 text-[#3C8DBC] dark:text-sky-400" />
                    <span>Admin Utama</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {ROLE_METADATA.admin.shortDesc}
                  </p>
                </div>
                <div className="p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                    <UserCog className="h-3.5 w-3.5 text-[#0EB983] dark:text-emerald-400" />
                    <span>Operator</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {ROLE_METADATA.operator.shortDesc}
                  </p>
                </div>
                <div className="p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                    <UserIcon className="h-3.5 w-3.5 text-slate-400" />
                    <span>Viewer</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {ROLE_METADATA.viewer.shortDesc}
                  </p>
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="relative z-10 border-t border-slate-200/70 bg-white/60 py-4 dark:border-slate-800/70 dark:bg-slate-950/60">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 dark:text-slate-400 sm:flex-row sm:px-6 lg:px-8">
          <span>InventaApp · Sistem Manajemen Inventaris &amp; Pelacakan Aset</span>
          <span>Autentikasi Firebase &amp; Otorisasi Peran Terpadu</span>
        </div>
      </footer>
    </div>
  );
}
