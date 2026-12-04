import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import type { Timestamp } from 'firebase/firestore';
import {
  Briefcase,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  ShieldCheck,
  ShieldPlus,
  Smartphone,
  Trash2,
  Upload,
  User as UserIcon,
  UserCircle2,
  XCircle,
} from 'lucide-react';
import {
  getAuthProviderStatus,
  updateOwnUserProfile,
} from '../lib/firebase';
import {
  DEFAULT_CAPABILITY_DEFINITIONS,
  FIELD_LIMITS,
  isCapabilityEnabledForPolicy,
  isCoreCapabilityKey,
  type RoleCapabilities,
  type RolePermissionsConfig,
  type UserProfile,
  type UserRole,
} from '../types/inventory';
import { compressAvatarToDataUrl } from '../utils/imageUtils';
import { CameraCaptureModal } from './CameraCaptureModal';
import { useNotification } from './NotificationProvider';
import {
  handleTitleCaseCompositionEnd,
  handleTitleCaseInput,
  toTitleCase,
} from '../utils/textCase';
import { OperationProgressBar } from './OperationProgressBar';

interface UserProfileViewProps {
  user: User;
  userProfile: UserProfile | null;
  displayName: string;
  effectiveRole: UserRole;
  permissions: RoleCapabilities;
  rolePermissions?: RolePermissionsConfig;
  isPrimaryAdmin: boolean;
  isPreviewActive: boolean;
  canOpenSettings: boolean;
  isAdmin: boolean;
  onOpenSettingsTab?: (tab: 'appearance' | 'password' | 'levels' | 'primary_admins' | 'session_security') => void;
  onOpenAddPrimaryAdmin?: () => void;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatTimestampId(ts?: Timestamp | null, fallbackIso?: string): string {
  try {
    if (ts && typeof ts.toDate === 'function') {
      return ts.toDate().toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    if (fallbackIso) {
      const parsed = new Date(fallbackIso);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleString('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    }
  } catch {
    // ignore date format errors
  }
  return 'Belum tercatat';
}

export function UserProfileView({
  user,
  userProfile,
  displayName,
  effectiveRole,
  permissions,
  rolePermissions,
  isPrimaryAdmin,
  isPreviewActive,
  canOpenSettings,
  isAdmin,
  onOpenSettingsTab,
  onOpenAddPrimaryAdmin,
}: UserProfileViewProps) {
  const { notifySuccess, notifyWarning, notifyError } = useNotification();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);

  const initialFormValues = useMemo(
    () => ({
      displayName: userProfile?.displayName || displayName || user.displayName || '',
      phone: userProfile?.phone ?? '',
      department: userProfile?.department ?? '',
      jobTitle: userProfile?.jobTitle ?? '',
      location: userProfile?.location ?? '',
      bio: userProfile?.bio ?? '',
      photoDataUrl: userProfile?.photoDataUrl ?? '',
    }),
    [userProfile, displayName, user.displayName],
  );

  const [formValues, setFormValues] = useState(initialFormValues);
  const [saving, setSaving] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);
  const copyUidTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyUidTimerRef.current !== null) {
        window.clearTimeout(copyUidTimerRef.current);
      }
    };
  }, []);

  const lastSyncedSignatureRef = useRef(JSON.stringify(initialFormValues));

  const isDirty = useMemo(
    () => JSON.stringify(formValues) !== lastSyncedSignatureRef.current,
    [formValues],
  );

  useEffect(() => {
    const incomingSig = JSON.stringify(initialFormValues);
    if (incomingSig !== lastSyncedSignatureRef.current && !isDirty) {
      lastSyncedSignatureRef.current = incomingSig;
      setFormValues(initialFormValues);
    } else if (!isDirty) {
      lastSyncedSignatureRef.current = incomingSig;
    }
  }, [initialFormValues, isDirty]);

  const providerStatus = useMemo(() => getAuthProviderStatus(user), [user]);
  const loginMethodLabel = useMemo(() => {
    const methods: string[] = [];
    if (providerStatus.hasGoogle) methods.push('Google');
    if (providerStatus.hasPassword) methods.push('Email & Kata Sandi');
    return methods.length > 0 ? methods.join(' + ') : 'Autentikasi Aktif';
  }, [providerStatus]);

  const activeAvatarSrc = formValues.photoDataUrl || user.photoURL || '';
  const hasCustomPhoto = Boolean(formValues.photoDataUrl);

  const resolvedCapabilities = useMemo(() => {
    const defs =
      rolePermissions?.capabilityDefinitions && rolePermissions.capabilityDefinitions.length > 0
        ? rolePermissions.capabilityDefinitions
        : DEFAULT_CAPABILITY_DEFINITIONS;
    const rolePolicy = rolePermissions?.roles?.[effectiveRole];
    return defs.map((cap) => {
      const allowed =
        isPrimaryAdmin && !isPreviewActive
          ? true
          : isCoreCapabilityKey(cap.key)
            ? Boolean(permissions[cap.key])
            : isCapabilityEnabledForPolicy(rolePolicy, cap.key);
      return {
        ...cap,
        allowed,
      };
    });
  }, [rolePermissions, effectiveRole, isPrimaryAdmin, isPreviewActive, permissions]);

  const handlePhotoFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setProcessingPhoto(true);
    try {
      const compressed = await compressAvatarToDataUrl(file);
      setFormValues((prev) => ({ ...prev, photoDataUrl: compressed }));
      notifySuccess(
        'Foto Profil Siap',
        'Pratinjau foto profil telah diperbarui. Klik "Simpan Profil" untuk menyimpan perubahan.',
      );
    } catch (err) {
      notifyError(
        'Gagal Memproses Foto',
        err instanceof Error ? err.message : 'File foto profil tidak dapat diproses.',
      );
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    setFormValues((prev) => ({ ...prev, photoDataUrl: '' }));
  };

  const handleResetForm = () => {
    setFormValues(initialFormValues);
    lastSyncedSignatureRef.current = JSON.stringify(initialFormValues);
  };

  const handleCopyUid = async () => {
    try {
      await navigator.clipboard.writeText(user.uid);
      setCopiedUid(true);
      if (copyUidTimerRef.current !== null) {
        window.clearTimeout(copyUidTimerRef.current);
      }
      copyUidTimerRef.current = window.setTimeout(() => {
        copyUidTimerRef.current = null;
        setCopiedUid(false);
      }, 1800);
    } catch {
      notifyWarning('Salin Manual', `UID Anda: ${user.uid}`);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = formValues.displayName.trim();
    if (!trimmedName) {
      notifyWarning(
        'Nama Lengkap Diperlukan',
        'Masukkan nama lengkap Anda sebelum menyimpan profil.',
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        displayName: toTitleCase(trimmedName).slice(0, FIELD_LIMITS.userDisplayNameMax),
        phone: formValues.phone.trim().slice(0, FIELD_LIMITS.userPhoneMax),
        department: toTitleCase(formValues.department.trim()).slice(0, FIELD_LIMITS.userDepartmentMax),
        jobTitle: toTitleCase(formValues.jobTitle.trim()).slice(0, FIELD_LIMITS.userJobTitleMax),
        location: toTitleCase(formValues.location.trim()).slice(0, FIELD_LIMITS.userLocationMax),
        bio: toTitleCase(formValues.bio.trim()).slice(0, FIELD_LIMITS.userBioMax),
        photoDataUrl: formValues.photoDataUrl.trim(),
      };
      const syncState = await updateOwnUserProfile(user.uid, payload);
      lastSyncedSignatureRef.current = JSON.stringify(payload);
      setFormValues(payload);
      notifySuccess(
        'Profil Disimpan!',
        syncState === 'queued'
          ? 'Perubahan profil disimpan secara lokal dan akan otomatis tersinkronisasi saat koneksi kembali.'
          : 'Informasi profil pengguna Anda berhasil diperbarui.',
        { sound: 'update' },
      );
    } catch (err) {
      notifyError(
        'Gagal Menyimpan Profil',
        err instanceof Error ? err.message : 'Terjadi kendala saat menyimpan profil pengguna.',
      );
    } finally {
      setSaving(false);
    }
  };

  const roleBadgeClass =
    effectiveRole === 'admin'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
      : effectiveRole === 'operator'
        ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300'
        : effectiveRole === 'viewer'
          ? 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
          : 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300';

  return (
    <div className="space-y-6">
      <OperationProgressBar
        active={saving || processingPhoto}
        tone="blue"
        label={
          processingPhoto
            ? 'Memproses dan mengoptimalkan foto profil...'
            : 'Menyimpan perubahan profil ke database...'
        }
      />

      {/* Profile Hero Banner */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="h-20 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 sm:h-24" />
        <div className="px-4 pb-5 sm:px-6">
          <div className="-mt-11 flex flex-col gap-4 @[760px]/main:flex-row @[760px]/main:items-end @[760px]/main:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              {/* Avatar Frame */}
              <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border-4 border-white bg-gradient-to-br from-blue-600 via-indigo-600 to-blue-700 shadow-lg dark:border-slate-900">
                {activeAvatarSrc ? (
                  <img
                    src={activeAvatarSrc}
                    alt={formValues.displayName || displayName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center font-display text-2xl font-bold text-white">
                    {getInitials(formValues.displayName || displayName)}
                  </div>
                )}
                <span
                  className="absolute right-1.5 bottom-1.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-400 dark:border-slate-900"
                  title="Akun Aktif"
                />
              </div>

              <div className="min-w-0 space-y-1.5 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl dark:text-white">
                    {formValues.displayName.trim() || displayName}
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider uppercase ${roleBadgeClass}`}
                  >
                    <Shield className="h-3 w-3" />
                    <span>
                      {isPrimaryAdmin && !isPreviewActive
                        ? 'Admin Utama'
                        : permissions.label}
                      {isPreviewActive ? ' (Pratinjau)' : ''}
                    </span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5 font-mono">
                    <Mail className="h-3.5 w-3.5 text-slate-400 dark:text-slate-400" />
                    {user.email || '-'}
                  </span>
                  {user.emailVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>Email Terverifikasi</span>
                    </span>
                  )}
                  {(formValues.jobTitle.trim() || formValues.department.trim()) && (
                    <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                      <Briefcase className="h-3.5 w-3.5" />
                      <span>
                        {[formValues.jobTitle.trim(), formValues.department.trim()]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Avatar Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoFileSelected}
                className="hidden"
              />
              <input
                ref={nativeCameraInputRef}
                type="file"
                accept="image/*"
                capture="user"
                onChange={handlePhotoFileSelected}
                className="hidden"
              />

              <button
                type="button"
                disabled={processingPhoto || saving}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Unggah Foto</span>
              </button>

              <button
                type="button"
                disabled={processingPhoto || saving}
                onClick={() => setCameraModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-50 cursor-pointer dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-900/50"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Ambil Foto</span>
              </button>

              <button
                type="button"
                disabled={processingPhoto || saving}
                onClick={() => nativeCameraInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 cursor-pointer sm:hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>Kamera HP</span>
              </button>

              {hasCustomPhoto && (
                <button
                  type="button"
                  disabled={processingPhoto || saving}
                  onClick={handleRemovePhoto}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50 cursor-pointer dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Hapus Foto</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 @[900px]/main:grid-cols-12">
        {/* Editable Profile Form */}
        <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs @[900px]/main:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                <UserCircle2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                  Identitas &amp; Biodata Pengguna
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Perbarui nama tampilan, jabatan, divisi, dan kontak kerja Anda
                </p>
              </div>
            </div>
            {isDirty && (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/70">
                Belum Disimpan
              </span>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-display-name"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Nama Lengkap <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-display-name"
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.userDisplayNameMax}
                    value={formValues.displayName}
                    onChange={(e) =>
                      handleTitleCaseInput(e, (val) =>
                        setFormValues((prev) => ({ ...prev, displayName: val })),
                      )
                    }
                    onCompositionEnd={(e) =>
                      handleTitleCaseCompositionEnd(e, (val) =>
                        setFormValues((prev) => ({ ...prev, displayName: val })),
                      )
                    }
                    onBlur={() =>
                      setFormValues((prev) => ({
                        ...prev,
                        displayName: toTitleCase(prev.displayName),
                      }))
                    }
                    placeholder="Contoh: Budi Santoso"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Ditampilkan di sidebar, header, kop laporan, dan log riwayat audit.
                </p>
              </div>

              <div>
                <label
                  htmlFor="profile-email-readonly"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Email Terdaftar
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-email-readonly"
                    type="email"
                    readOnly
                    disabled
                    value={user.email || ''}
                    className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-3 pl-9 font-mono text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Identitas email akun terverifikasi tidak dapat diubah mandiri.
                </p>
              </div>

              <div>
                <label
                  htmlFor="profile-phone"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Nomor Telepon / WhatsApp
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-phone"
                    type="tel"
                    maxLength={FIELD_LIMITS.userPhoneMax}
                    value={formValues.phone}
                    onChange={(e) =>
                      setFormValues((prev) => ({ ...prev, phone: e.target.value }))
                    }
                    placeholder="Contoh: 0812-3456-7890"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-job-title"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Jabatan / Posisi
                </label>
                <div className="relative">
                  <Briefcase className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-job-title"
                    type="text"
                    maxLength={FIELD_LIMITS.userJobTitleMax}
                    value={formValues.jobTitle}
                    onChange={(e) =>
                      handleTitleCaseInput(e, (val) =>
                        setFormValues((prev) => ({ ...prev, jobTitle: val })),
                      )
                    }
                    onCompositionEnd={(e) =>
                      handleTitleCaseCompositionEnd(e, (val) =>
                        setFormValues((prev) => ({ ...prev, jobTitle: val })),
                      )
                    }
                    onBlur={() =>
                      setFormValues((prev) => ({
                        ...prev,
                        jobTitle: toTitleCase(prev.jobTitle),
                      }))
                    }
                    placeholder="Contoh: Staf Sarpras & Inventaris"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-department"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Divisi / Departemen
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-department"
                    type="text"
                    maxLength={FIELD_LIMITS.userDepartmentMax}
                    value={formValues.department}
                    onChange={(e) =>
                      handleTitleCaseInput(e, (val) =>
                        setFormValues((prev) => ({ ...prev, department: val })),
                      )
                    }
                    onCompositionEnd={(e) =>
                      handleTitleCaseCompositionEnd(e, (val) =>
                        setFormValues((prev) => ({ ...prev, department: val })),
                      )
                    }
                    onBlur={() =>
                      setFormValues((prev) => ({
                        ...prev,
                        department: toTitleCase(prev.department),
                      }))
                    }
                    placeholder="Contoh: Operasional & IT"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-location"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Lokasi / Unit Kerja
                </label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-location"
                    type="text"
                    maxLength={FIELD_LIMITS.userLocationMax}
                    value={formValues.location}
                    onChange={(e) =>
                      handleTitleCaseInput(e, (val) =>
                        setFormValues((prev) => ({ ...prev, location: val })),
                      )
                    }
                    onCompositionEnd={(e) =>
                      handleTitleCaseCompositionEnd(e, (val) =>
                        setFormValues((prev) => ({ ...prev, location: val })),
                      )
                    }
                    onBlur={() =>
                      setFormValues((prev) => ({
                        ...prev,
                        location: toTitleCase(prev.location),
                      }))
                    }
                    placeholder="Contoh: Gedung Utama Lt. 2"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400"
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="profile-bio"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Catatan / Keterangan Profil
                </label>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {formValues.bio.length}/{FIELD_LIMITS.userBioMax}
                </span>
              </div>
              <textarea
                id="profile-bio"
                rows={3}
                maxLength={FIELD_LIMITS.userBioMax}
                value={formValues.bio}
                onChange={(e) =>
                  handleTitleCaseInput(e, (val) =>
                    setFormValues((prev) => ({ ...prev, bio: val })),
                  )
                }
                onCompositionEnd={(e) =>
                  handleTitleCaseCompositionEnd(e, (val) =>
                    setFormValues((prev) => ({ ...prev, bio: val })),
                  )
                }
                onBlur={() =>
                  setFormValues((prev) => ({
                    ...prev,
                    bio: toTitleCase(prev.bio),
                  }))
                }
                placeholder="Tambahkan tanggung jawab pengelolaan aset, jadwal piket, atau catatan singkat lainnya..."
                className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400"
              />
            </div>

            <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
              <button
                type="button"
                disabled={!isDirty || saving}
                onClick={handleResetForm}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Batalkan Perubahan</span>
              </button>

              <button
                type="submit"
                disabled={saving || processingPhoto || !formValues.displayName.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Menyimpan Profil...</span>
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5" />
                    <span>Simpan Profil</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        {/* Account Summary & Permissions Card */}
        <section className="flex flex-col gap-6 @[900px]/main:col-span-5">
          <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-4 sm:px-5 dark:border-slate-800">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                  Detail Akun &amp; Otorisasi
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Ringkasan kredensial, status akun, dan hak akses level
                </p>
              </div>
            </div>

            <div className="space-y-4 p-4 text-xs sm:p-5">
              <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 dark:divide-slate-800 dark:border-slate-700/80 dark:bg-slate-800/50">
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">User ID (UID)</dt>
                  <dd className="flex min-w-0 items-center gap-1.5">
                    <span className="max-w-[140px] truncate font-mono text-[11px] font-medium text-slate-800 dark:text-slate-200">
                      {user.uid}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyUid}
                      className="rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer dark:hover:bg-slate-700 dark:hover:text-white"
                      title="Salin UID"
                      aria-label="Salin User ID"
                    >
                      {copiedUid ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Metode Login</dt>
                  <dd className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {loginMethodLabel}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Status Akun</dt>
                  <dd className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <span>{userProfile?.isActive === false ? 'Nonaktif' : 'Aktif'}</span>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Terdaftar Sejak</dt>
                  <dd className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                    {formatTimestampId(userProfile?.createdAt, user.metadata?.creationTime)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Profil Diperbarui</dt>
                  <dd className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                    {formatTimestampId(userProfile?.updatedAt)}
                  </dd>
                </div>
              </dl>

              {/* Active Role Permissions List */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700/80 dark:bg-slate-800/40">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800 dark:text-white">
                    Hak Akses Level {permissions.label}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {resolvedCapabilities.filter((c) => c.allowed).length}/
                    {resolvedCapabilities.length} aktif
                  </span>
                </div>
                <ul className="space-y-1.5">
                  {resolvedCapabilities.map((cap) => (
                    <li
                      key={cap.key}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span
                        className={
                          cap.allowed
                            ? 'text-slate-700 dark:text-slate-200'
                            : 'text-slate-400 line-through dark:text-slate-500'
                        }
                        title={cap.hint || cap.label}
                      >
                        {cap.label}
                      </span>
                      {cap.allowed ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 shrink-0 text-slate-300 dark:text-slate-600" />
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              {canOpenSettings && onOpenSettingsTab && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenSettingsTab('password')}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Kelola Kata Sandi</span>
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onOpenSettingsTab('levels')}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 cursor-pointer dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-900/50"
                    >
                      <Shield className="h-3.5 w-3.5" />
                      <span>Manajemen Level</span>
                    </button>
                  )}
                  {isPrimaryAdmin && !isPreviewActive && onOpenAddPrimaryAdmin && (
                    <button
                      type="button"
                      onClick={onOpenAddPrimaryAdmin}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 cursor-pointer dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-900/60"
                    >
                      <ShieldPlus className="h-3.5 w-3.5" />
                      <span>Tambah Akun Admin Utama</span>
                    </button>
                  )}
                  {isPrimaryAdmin && !isPreviewActive && onOpenSettingsTab && (
                    <button
                      type="button"
                      onClick={() => onOpenSettingsTab('session_security')}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>Pengaturan Auto-Logout</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Live Camera Capture Modal for Avatar */}
      <CameraCaptureModal
        open={cameraModalOpen}
        remainingSlots={1}
        onClose={() => setCameraModalOpen(false)}
        processImage={compressAvatarToDataUrl}
        onPhotoAccepted={(dataUrl) => {
          setFormValues((prev) => ({ ...prev, photoDataUrl: dataUrl }));
          setCameraModalOpen(false);
        }}
        onTriggerNativeCamera={() => {
          setCameraModalOpen(false);
          nativeCameraInputRef.current?.click();
        }}
      />
    </div>
  );
}
