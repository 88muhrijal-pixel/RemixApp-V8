import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Clock,
  Database,
  Download,
  FileJson,
  HardDriveDownload,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  createDatabaseBackup,
  fetchAllInventoryHistory,
  formatInventoryDatabase,
  parseBackupFile,
  recordCompletedDatabaseBackup,
  restoreInventoryDatabase,
  saveBackupScheduleConfig,
} from '../lib/firebase';
import { useCategoryDefinitions } from './CategoryContext';
import { useStatusDefinitions } from './StatusIndicator';
import { generateSqlBackupScript, downloadSqlBackupFile } from '../utils/sqlExport';
import type {
  InventoryBackupPayload,
  InventoryItem,
  RestoreMode,
} from '../types/inventory';
import {
  DEFAULT_APP_MENU_CONTROLS,
  type AppMenuControlsConfig,
} from '../utils/appMenuControls';
import {
  BACKUP_OVERDUE_THRESHOLD_DAYS,
  computeNextBackupAt,
  DAY_OF_WEEK_LABELS,
  describeScheduleSummary,
  downloadBackupJsonFile,
  evaluateBackupOverdue,
  formatBackupDateTimeId,
  FREQUENCY_LABELS,
  loadCachedBackupSchedule,
  normalizeBackupScheduleConfig,
  type BackupFrequency,
  type BackupScheduleConfig,
} from '../utils/backupSchedule';
import { useNotification } from './NotificationProvider';
import { OperationProgressBar } from './OperationProgressBar';
import { PortalSelectMenu } from './TableMenuControls';

interface DatabaseMaintenanceViewProps {
  currentUserId: string;
  items: InventoryItem[];
  appMenuControls?: AppMenuControlsConfig;
  onRefreshDone?: () => void;
  onNavigateToDashboard?: () => void;
  backupSchedule?: BackupScheduleConfig;
  loadingBackupSchedule?: boolean;
  onSaveBackupSchedule?: (next: BackupScheduleConfig) => Promise<void>;
  onRecordBackupComplete?: (meta: {
    fileName: string;
    totalItems: number;
    totalHistory: number;
  }) => Promise<void>;
}

export function DatabaseMaintenanceView({
  currentUserId,
  items,
  appMenuControls,
  onRefreshDone,
  onNavigateToDashboard,
  backupSchedule,
  loadingBackupSchedule = false,
  onSaveBackupSchedule,
  onRecordBackupComplete,
}: DatabaseMaintenanceViewProps) {
  const controls = appMenuControls ?? DEFAULT_APP_MENU_CONTROLS;
  const { notifySuccess, notifyWarning, notifyError } = useNotification();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const { records: categoryRecords } = useCategoryDefinitions();
  const { statuses: statusRecords } = useStatusDefinitions();
  const [downloadingSql, setDownloadingSql] = useState(false);

  async function handleDownloadSqlBackup() {
    setDownloadingSql(true);
    try {
      const historyEntries = await fetchAllInventoryHistory(items, {
        ownerId: currentUserId,
        isAdmin: true,
      }).catch(() => []);
      const sqlScript = generateSqlBackupScript(
        items,
        categoryRecords,
        statusRecords,
        historyEntries,
      );
      const fileName = downloadSqlBackupFile(sqlScript);
      notifySuccess(
        'Backup SQL (.sql) Berhasil!',
        `File dump SQL "${fileName}" (${items.length} barang, ${categoryRecords.length} kategori, ${statusRecords.length} status, ${historyEntries.length} log riwayat) berhasil diunduh.`,
      );
    } catch (err) {
      notifyError(
        'Gagal Membuat Backup SQL',
        err instanceof Error
          ? err.message
          : 'Terjadi kendala saat menghasilkan skrip SQL.',
      );
    } finally {
      setDownloadingSql(false);
    }
  }

  const [localFallbackSchedule, setLocalFallbackSchedule] =
    useState<BackupScheduleConfig>(() => loadCachedBackupSchedule());

  const effectiveSchedule = useMemo(
    () =>
      backupSchedule
        ? normalizeBackupScheduleConfig(backupSchedule)
        : localFallbackSchedule,
    [backupSchedule, localFallbackSchedule],
  );

  const [draftSchedule, setDraftSchedule] =
    useState<BackupScheduleConfig>(effectiveSchedule);
  const [savingSchedule, setSavingSchedule] = useState(false);

  useEffect(() => {
    setDraftSchedule(effectiveSchedule);
  }, [effectiveSchedule]);

  const [backingUp, setBackingUp] = useState(false);

  const [selectedFileName, setSelectedFileName] = useState('');
  const [parsedBackup, setParsedBackup] =
    useState<InventoryBackupPayload | null>(null);
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('merge');
  const [restoreConfirmText, setRestoreConfirmText] = useState('');
  const [restoring, setRestoring] = useState(false);

  const [formatConfirmText, setFormatConfirmText] = useState('');
  const [formatting, setFormatting] = useState(false);

  const overdueInfo = useMemo(
    () => evaluateBackupOverdue(effectiveSchedule.lastBackupAt, items),
    [effectiveSchedule.lastBackupAt, items],
  );

  const hasScheduleChanges = useMemo(() => {
    return (
      draftSchedule.enabled !== effectiveSchedule.enabled ||
      draftSchedule.frequency !== effectiveSchedule.frequency ||
      draftSchedule.dayOfWeek !== effectiveSchedule.dayOfWeek ||
      draftSchedule.dayOfMonth !== effectiveSchedule.dayOfMonth ||
      draftSchedule.timeOfDay !== effectiveSchedule.timeOfDay ||
      draftSchedule.autoDownloadWhenDue !== effectiveSchedule.autoDownloadWhenDue
    );
  }, [draftSchedule, effectiveSchedule]);

  const previewNextBackupAt = useMemo(() => {
    if (!draftSchedule.enabled) return '';
    if (!hasScheduleChanges && effectiveSchedule.nextBackupAt) {
      return effectiveSchedule.nextBackupAt;
    }
    return computeNextBackupAt(draftSchedule);
  }, [draftSchedule, effectiveSchedule.nextBackupAt, hasScheduleChanges]);

  async function handleDownloadBackup() {
    setBackingUp(true);
    try {
      const payload = await createDatabaseBackup(items);
      const fileName = downloadBackupJsonFile(payload);

      try {
        if (onRecordBackupComplete) {
          await onRecordBackupComplete({
            fileName,
            totalItems: payload.stats.totalItems,
            totalHistory: payload.stats.totalHistory,
          });
        } else {
          const updated = await recordCompletedDatabaseBackup({
            currentConfig: effectiveSchedule,
            fileName,
            totalItems: payload.stats.totalItems,
            totalHistory: payload.stats.totalHistory,
          });
          setLocalFallbackSchedule(updated);
        }
      } catch (recordErr) {
        console.warn('Gagal mencatat metadata backup ke Firestore:', recordErr);
      }

      notifySuccess(
        'Backup JSON Berhasil!',
        `File "${fileName}" (${payload.stats.totalItems} barang & ${payload.stats.totalHistory} entri riwayat) berhasil diunduh dan waktu backup terakhir diperbarui.`,
      );
    } catch (err) {
      notifyError(
        'Gagal Membuat Backup',
        err instanceof Error ? err.message : 'Gagal membuat file backup database.',
      );
    } finally {
      setBackingUp(false);
    }
  }

  async function handleSaveSchedule() {
    setSavingSchedule(true);
    try {
      const nextToSave: BackupScheduleConfig = {
        ...effectiveSchedule,
        enabled: draftSchedule.enabled,
        frequency: draftSchedule.frequency,
        dayOfWeek: draftSchedule.dayOfWeek,
        dayOfMonth: draftSchedule.dayOfMonth,
        timeOfDay: draftSchedule.timeOfDay,
        autoDownloadWhenDue: draftSchedule.autoDownloadWhenDue,
        nextBackupAt: draftSchedule.enabled
          ? computeNextBackupAt(draftSchedule)
          : '',
      };

      if (onSaveBackupSchedule) {
        await onSaveBackupSchedule(nextToSave);
      } else {
        const saved = await saveBackupScheduleConfig(nextToSave);
        setLocalFallbackSchedule(saved);
      }

      notifySuccess(
        'Jadwal Backup Disimpan!',
        nextToSave.enabled
          ? `Jadwal aktif: ${describeScheduleSummary(nextToSave)}. Jadwal berikutnya: ${formatBackupDateTimeId(nextToSave.nextBackupAt)}.`
          : 'Penjadwalan otomatis backup JSON telah dinonaktifkan.',
      );
    } catch (err) {
      notifyError(
        'Gagal Menyimpan Jadwal Backup',
        err instanceof Error
          ? err.message
          : 'Terjadi kendala saat menyimpan pengaturan jadwal backup.',
      );
    } finally {
      setSavingSchedule(false);
    }
  }

  async function handleSelectBackupFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseBackupFile(text);
      setSelectedFileName(file.name);
      setParsedBackup(parsed);
      setRestoreConfirmText('');
      notifySuccess(
        'File Backup Siap!',
        `File "${file.name}" terbaca (${parsed.stats.totalItems} barang & ${parsed.stats.totalHistory} log riwayat). Pilih mode pemulihan lalu jalankan Restore.`,
      );
    } catch (err) {
      setSelectedFileName('');
      setParsedBackup(null);
      notifyError(
        'File Backup Tidak Valid',
        err instanceof Error ? err.message : 'Gagal membaca file backup.',
      );
    }
  }

  function handleClearSelectedFile() {
    setSelectedFileName('');
    setParsedBackup(null);
    setRestoreConfirmText('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  async function handleExecuteRestore() {
    if (!parsedBackup) return;
    if (restoreMode === 'replace' && restoreConfirmText.trim().toUpperCase() !== 'RESTORE') {
      notifyWarning(
        'Konfirmasi Diperlukan',
        'Ketik kata RESTORE untuk mengonfirmasi mode Reset & Pulihkan.',
      );
      return;
    }

    setRestoring(true);
    try {
      const result = await restoreInventoryDatabase(
        currentUserId,
        parsedBackup,
        items,
        restoreMode,
      );
      setRestoreConfirmText('');
      onRefreshDone?.();
      const extraDetails = [
        result.skippedDuplicates > 0
          ? `Dilewati (SN sudah ada): ${result.skippedDuplicates}`
          : null,
        result.deletedOldItems > 0
          ? `Data lama dihapus: ${result.deletedOldItems}`
          : null,
      ]
        .filter(Boolean)
        .join(' · ');
      notifySuccess(
        'Pemulihan Selesai!',
        `Berhasil memulihkan ${result.restoredItems} barang dan ${result.restoredHistory} riwayat.${extraDetails ? ` (${extraDetails})` : ''}`,
        { sound: 'update' },
      );
    } catch (err) {
      notifyError(
        'Gagal Memulihkan Data',
        err instanceof Error ? err.message : 'Gagal memulihkan data dari backup.',
      );
    } finally {
      setRestoring(false);
    }
  }

  async function performFormatDatabase() {
    setFormatting(true);
    try {
      const res = await formatInventoryDatabase(items);
      setFormatConfirmText('');
      onRefreshDone?.();
      onNavigateToDashboard?.();
      notifySuccess(
        'Database Berhasil Diformat!',
        `${res.deletedItems} barang, ${res.deletedHistory} entri riwayat, dan ${res.deletedUsers} pengguna telah dihapus (Admin Utama tetap aman). Anda telah diarahkan ke tampilan Dashboard.`,
        { sound: 'delete' },
      );
    } catch (err) {
      notifyError(
        'Gagal Memformat Database',
        err instanceof Error ? err.message : 'Gagal memformat database.',
      );
    } finally {
      setFormatting(false);
    }
  }

  function handleExecuteFormat() {
    if (formatConfirmText.trim().toUpperCase() !== 'FORMAT') {
      notifyWarning(
        'Konfirmasi Diperlukan',
        'Ketik kata FORMAT pada kolom konfirmasi sebelum melanjutkan.',
      );
      return;
    }

    notifyWarning(
      'Peringatan! Format Database Permanen',
      'Seluruh data inventaris, riwayat mutasi, undangan, dan akun pengguna non-Admin Utama akan dihapus secara permanen dan tidak dapat dikembalikan.',
      {
        sound: 'warning',
        detail: (
          <ul className="list-disc space-y-1 pl-4 text-[11.5px] leading-relaxed">
            <li>
              <strong>{items.length} data barang</strong> beserta seluruh riwayat perubahannya akan dikosongkan.
            </li>
            <li>
              Seluruh akun pengguna &amp; undangan selain <strong>Admin Utama</strong> akan dihapus dari database.
            </li>
            <li>
              Pastikan Anda sudah mengunduh <strong>Backup JSON</strong> terlebih dahulu sebelum melanjutkan.
            </li>
          </ul>
        ),
        confirmLabel: 'Batal',
        confirmAction: {
          label: 'Ya, Format Database',
          variant: 'danger',
          onClick: () => {
            void performFormatDatabase();
          },
        },
      },
    );
  }

  const replaceConfirmed =
    restoreMode === 'merge' ||
    restoreConfirmText.trim().toUpperCase() === 'RESTORE';
  const formatConfirmed =
    formatConfirmText.trim().toUpperCase() === 'FORMAT';

  const activeDbOperation = backingUp
    ? {
        label: 'Menyiapkan & menyinkronkan file backup JSON...',
        tone: 'mint' as const,
      }
    : savingSchedule
      ? {
          label: 'Menyimpan jadwal backup otomatis ke server...',
          tone: 'blue' as const,
        }
      : restoring
        ? {
            label: 'Memulihkan & menyinkronkan data ke database...',
            tone: 'blue' as const,
          }
        : formatting
          ? {
              label: 'Memformat & menyinkronkan database inventaris...',
              tone: 'amber' as const,
            }
          : null;

  return (
    <div className="space-y-6">
      <OperationProgressBar
        active={Boolean(activeDbOperation)}
        label={activeDbOperation?.label ?? ''}
        tone={activeDbOperation?.tone ?? 'blue'}
      />

      {/* Modern Header Banner for Backup & Database */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950 p-5 sm:p-6 text-white shadow-lg dark:border-slate-800">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 font-mono text-[11px] font-semibold text-sky-300">
              <Database className="h-3 w-3" />
              <span>Firebase Firestore Live DB ({firebaseConfig.firestoreDatabaseId || firebaseConfig.projectId})</span>
            </div>
            <h1 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
              Pusat Manajemen Cadangan &amp; Pemeliharaan Database
            </h1>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              Kelola pencadangan berkala, pulihkan data dari arsip JSON, dan lakukan pemeliharaan sistem dengan keamanan terenkripsi terpusat.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {controls.dbAllowBackup && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={backingUp}
                  onClick={handleDownloadBackup}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md hover:bg-emerald-500 transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  <span>Backup JSON Cepat</span>
                </button>
                <button
                  type="button"
                  disabled={downloadingSql}
                  onClick={handleDownloadSqlBackup}
                  className="inline-flex items-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/20 px-4 py-2.5 text-xs font-semibold text-sky-200 shadow-md hover:bg-sky-500/30 transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <Database className="h-4 w-4 text-sky-300" />
                  <span>{downloadingSql ? 'Menyusun SQL...' : 'Backup SQL (.sql)'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Overdue > 7 Days Notification Banner */}
      {overdueInfo.isOverdue && (
        <section
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-amber-300/90 bg-gradient-to-r from-amber-50 via-orange-50/80 to-rose-50/70 p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-amber-800/80 dark:from-amber-950/50 dark:via-orange-950/35 dark:to-rose-950/35"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-sm font-bold text-amber-950 dark:text-amber-100">
                  Peringatan Backup Database (&gt; {BACKUP_OVERDUE_THRESHOLD_DAYS} Hari)
                </h3>
                <span className="inline-flex items-center rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:bg-rose-950/70 dark:text-rose-300">
                  {overdueInfo.daysSinceLastBackup !== null
                    ? `${overdueInfo.daysSinceLastBackup} Hari Lalu`
                    : 'Belum Pernah Backup'}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-amber-900/90 dark:text-amber-200/90">
                {overdueInfo.reason === 'last_backup_older_than_7_days'
                  ? `Backup JSON terakhir dilakukan pada ${formatBackupDateTimeId(effectiveSchedule.lastBackupAt)} (${overdueInfo.daysSinceLastBackup} hari yang lalu). Segera unduh cadangan terbaru untuk menjaga keamanan data inventaris.`
                  : `Belum pernah ada backup JSON tercatat, sementara data inventaris tertua sudah berusia ${overdueInfo.daysSinceLastBackup} hari (lebih dari ${BACKUP_OVERDUE_THRESHOLD_DAYS} hari).`}
              </p>
            </div>
          </div>

          {controls.dbAllowBackup && (
            <button
              type="button"
              disabled={backingUp}
              onClick={handleDownloadBackup}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-amber-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {backingUp ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Membuat Backup...</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>Unduh Backup JSON Sekarang</span>
                </>
              )}
            </button>
          )}
        </section>
      )}

      {/* Status Ringkas */}
      <section className="grid grid-cols-1 gap-4 @[620px]/main:grid-cols-3">
        <div className="flex items-start justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all hover:shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="min-w-0 flex-1">
            <span className="inline-flex rounded-lg bg-blue-50 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
              Data Barang Aktif
            </span>
            <p className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white sm:text-3xl">
              {items.length} unit
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Tersimpan di koleksi inventaris utama
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
            <Database className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-start justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all hover:shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="min-w-0 flex-1">
            <span className="inline-flex rounded-lg bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              Format File Backup
            </span>
            <p className="mt-2 font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white sm:text-xl">
              JSON Terstruktur (v1)
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Mencakup seluruh barang &amp; riwayat
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <FileJson className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-start justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all hover:shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="min-w-0 flex-1">
            <span
              className={`inline-flex rounded-lg px-2 py-0.5 text-[10px] font-semibold tracking-wide ${
                overdueInfo.isOverdue
                  ? 'bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                  : effectiveSchedule.lastBackupAt
                    ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              {overdueInfo.isOverdue
                ? 'Backup Terlambat (> 7 Hari)'
                : effectiveSchedule.lastBackupAt
                  ? 'Backup Terakhir Aman'
                  : 'Belum Ada Backup'}
            </span>
            <p className="mt-2 truncate font-display text-base font-bold tracking-tight text-slate-900 dark:text-white sm:text-lg">
              {effectiveSchedule.lastBackupAt
                ? formatBackupDateTimeId(effectiveSchedule.lastBackupAt)
                : 'Belum Pernah Backup'}
            </p>
            <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
              {effectiveSchedule.enabled && effectiveSchedule.nextBackupAt
                ? `Jadwal berikut: ${formatBackupDateTimeId(effectiveSchedule.nextBackupAt)}`
                : overdueInfo.daysSinceLastBackup !== null
                  ? `Usia cadangan: ${overdueInfo.daysSinceLastBackup} hari`
                  : 'Aktifkan jadwal backup otomatis di bawah'}
            </p>
          </div>
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              overdueInfo.isOverdue
                ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                : 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400'
            }`}
          >
            {overdueInfo.isOverdue ? (
              <BellRing className="h-5 w-5" />
            ) : (
              <CalendarClock className="h-5 w-5" />
            )}
          </div>
        </div>
      </section>

      {/* Penjadwalan Backup JSON Otomatis & Pengingat > 7 Hari */}
      {controls.dbAllowBackup && (
        <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition-all hover:shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-[#3C8DBC] dark:bg-sky-950/60 dark:text-sky-400">
                <CalendarClock className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Penjadwalan Backup JSON Otomatis
                  </h2>
                  <span
                    className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold ${
                      draftSchedule.enabled
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {draftSchedule.enabled ? 'Jadwal Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Atur interval backup inventaris ke file .json yang dapat diunduh &amp; pemantauan batas 7 hari
                </p>
              </div>
            </div>

            {loadingBackupSchedule && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                Menyinkronkan jadwal...
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-5 p-5 @[880px]/main:grid-cols-12">
            {/* Left: Form Konfigurasi Jadwal */}
            <div className="space-y-4 @[880px]/main:col-span-7">
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 transition-colors hover:bg-slate-100/70 dark:border-slate-700 dark:bg-slate-800/60 dark:hover:bg-slate-800">
                <div>
                  <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                    Aktifkan Penjadwalan Backup JSON
                  </span>
                  <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
                    Menentukan waktu backup berkala serta menghitung jadwal ekspor JSON berikutnya
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={draftSchedule.enabled}
                  onChange={(e) =>
                    setDraftSchedule((prev) => ({
                      ...prev,
                      enabled: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-[#3C8DBC] focus:ring-[#3C8DBC]"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="backup-frequency-select"
                    className="mb-1.5 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Frekuensi Cadangan
                  </label>
                  <PortalSelectMenu
                    id="backup-frequency-select"
                    ariaLabel="Frekuensi cadangan otomatis"
                    headerLabel="Frekuensi Cadangan"
                    leadingIcon={RefreshCw}
                    fullWidth
                    disabled={!draftSchedule.enabled}
                    value={draftSchedule.frequency}
                    onChange={(val) =>
                      setDraftSchedule((prev) => ({
                        ...prev,
                        frequency: val as BackupFrequency,
                      }))
                    }
                    options={(
                      Object.keys(FREQUENCY_LABELS) as BackupFrequency[]
                    ).map((freq) => ({
                      value: freq,
                      label: FREQUENCY_LABELS[freq],
                    }))}
                  />
                </div>

                {(draftSchedule.frequency === 'weekly' ||
                  draftSchedule.frequency === 'biweekly') && (
                  <div>
                    <label
                      htmlFor="backup-dayofweek-select"
                      className="mb-1.5 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Hari Pelaksanaan
                    </label>
                    <PortalSelectMenu
                      id="backup-dayofweek-select"
                      ariaLabel="Hari pelaksanaan cadangan"
                      headerLabel="Pilih Hari"
                      leadingIcon={CalendarClock}
                      fullWidth
                      disabled={!draftSchedule.enabled}
                      value={String(draftSchedule.dayOfWeek)}
                      onChange={(val) =>
                        setDraftSchedule((prev) => ({
                          ...prev,
                          dayOfWeek: Number(val),
                        }))
                      }
                      options={DAY_OF_WEEK_LABELS.map((day) => ({
                        value: String(day.value),
                        label: day.label,
                      }))}
                    />
                  </div>
                )}

                {draftSchedule.frequency === 'monthly' && (
                  <div>
                    <label
                      htmlFor="backup-dayofmonth-select"
                      className="mb-1.5 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Tanggal (1 – 28)
                    </label>
                    <PortalSelectMenu
                      id="backup-dayofmonth-select"
                      ariaLabel="Tanggal pelaksanaan bulanan"
                      headerLabel="Pilih Tanggal"
                      leadingIcon={CalendarClock}
                      fullWidth
                      disabled={!draftSchedule.enabled}
                      value={String(draftSchedule.dayOfMonth)}
                      onChange={(val) =>
                        setDraftSchedule((prev) => ({
                          ...prev,
                          dayOfMonth: Number(val),
                        }))
                      }
                      options={Array.from({ length: 28 }, (_, i) => i + 1).map(
                        (dom) => ({
                          value: String(dom),
                          label: `Tanggal ${dom}`,
                        }),
                      )}
                    />
                  </div>
                )}

                {draftSchedule.frequency === 'daily' && (
                  <div>
                    <span className="mb-1.5 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Pola Hari
                    </span>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                      Setiap Hari
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="backup-time-input"
                    className="mb-1.5 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Jam Ekspor (WIB/Lokal)
                  </label>
                  <input
                    id="backup-time-input"
                    type="time"
                    value={draftSchedule.timeOfDay}
                    disabled={!draftSchedule.enabled}
                    onChange={(e) =>
                      setDraftSchedule((prev) => ({
                        ...prev,
                        timeOfDay: e.target.value || '09:00',
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-medium text-slate-800 focus:border-[#3C8DBC] focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:disabled:bg-slate-800/50"
                  />
                </div>
              </div>

              <label
                className={`flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs dark:border-slate-700 dark:bg-slate-800/50 ${
                  draftSchedule.enabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                }`}
              >
                <input
                  type="checkbox"
                  checked={draftSchedule.autoDownloadWhenDue}
                  disabled={!draftSchedule.enabled}
                  onChange={(e) =>
                    setDraftSchedule((prev) => ({
                      ...prev,
                      autoDownloadWhenDue: e.target.checked,
                    }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#3C8DBC] focus:ring-[#3C8DBC]"
                />
                <div>
                  <span className="block font-semibold text-slate-900 dark:text-white">
                    Unduh file .json otomatis saat jadwal tiba
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    Saat waktu jadwal terlewati dan admin membuka aplikasi, sistem otomatis menyiapkan &amp; mengunduh file cadangan JSON. Jika tidak dicentang, sistem menampilkan notifikasi pengingat unduhan.
                  </span>
                </div>
              </label>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={savingSchedule || !hasScheduleChanges}
                  onClick={handleSaveSchedule}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#3C8DBC] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#3277a0] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  {savingSchedule ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      <span>Menyimpan Jadwal...</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" />
                      <span>Simpan Jadwal Backup</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={backingUp}
                  onClick={handleDownloadBackup}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-60 cursor-pointer dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Jalankan &amp; Unduh JSON Sekarang</span>
                </button>

                {hasScheduleChanges && (
                  <button
                    type="button"
                    disabled={savingSchedule}
                    onClick={() => setDraftSchedule(effectiveSchedule)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    Batal Ubah
                  </button>
                )}
              </div>
            </div>

            {/* Right: Ringkasan Riwayat Backup & Pemantau > 7 Hari */}
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/50 @[880px]/main:col-span-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5 dark:border-slate-700">
                  <span className="font-display text-xs font-bold text-slate-900 dark:text-white">
                    Ringkasan Status Cadangan
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                      overdueInfo.isOverdue
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                    }`}
                  >
                    {overdueInfo.isOverdue ? (
                      <>
                        <AlertTriangle className="h-3 w-3" />
                        Lewat {BACKUP_OVERDUE_THRESHOLD_DAYS} Hari
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3 w-3" />
                        Terpantau Aman
                      </>
                    )}
                  </span>
                </div>

                <dl className="space-y-2 text-[11px]">
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-slate-500 dark:text-slate-400">Pola Jadwal</dt>
                    <dd className="text-right font-semibold text-slate-800 dark:text-slate-100">
                      {describeScheduleSummary(draftSchedule)}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-slate-500 dark:text-slate-400">Jadwal Berikutnya</dt>
                    <dd className="text-right font-mono font-semibold text-[#3C8DBC] dark:text-sky-400">
                      {draftSchedule.enabled
                        ? formatBackupDateTimeId(previewNextBackupAt)
                        : 'Tidak dijadwalkan'}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-slate-500 dark:text-slate-400">Backup Terakhir</dt>
                    <dd className="text-right font-mono font-semibold text-slate-800 dark:text-slate-100">
                      {effectiveSchedule.lastBackupAt
                        ? formatBackupDateTimeId(effectiveSchedule.lastBackupAt)
                        : 'Belum tercatat'}
                    </dd>
                  </div>
                  {effectiveSchedule.lastBackupFileName && (
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-slate-500 dark:text-slate-400">File Terakhir</dt>
                      <dd className="max-w-[200px] truncate text-right font-mono text-slate-700 dark:text-slate-200">
                        {effectiveSchedule.lastBackupFileName}
                      </dd>
                    </div>
                  )}
                  {effectiveSchedule.lastBackupAt && (
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-slate-500 dark:text-slate-400">Isi &amp; Operator</dt>
                      <dd className="text-right text-slate-700 dark:text-slate-200">
                        {effectiveSchedule.lastBackupItemCount} barang ·{' '}
                        {effectiveSchedule.lastBackupHistoryCount} log (
                        {effectiveSchedule.lastBackupBy || 'Admin'})
                      </dd>
                    </div>
                  )}
                </dl>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-slate-200/90 bg-white p-3 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300">
                <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span>
                  Notifikasi pengingat aktif otomatis di bel header dan popup harian jika backup terakhir berusia lebih dari{' '}
                  <strong>{BACKUP_OVERDUE_THRESHOLD_DAYS} hari</strong>.
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-5 @[880px]/main:grid-cols-12">
        {/* Card 1: Backup Database */}
        {controls.dbAllowBackup && (
          <section className={`flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition-all hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 ${
            controls.dbAllowRestore ? '@[880px]/main:col-span-5' : '@[880px]/main:col-span-12'
          }`}>
            <div>
              <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                  <HardDriveDownload className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    1. Backup Database
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Unduh salinan berkas cadangan inventaris
                  </p>
                </div>
              </div>

              <div className="space-y-3 p-5 text-xs text-slate-600 dark:text-slate-300">
                <p className="leading-relaxed">
                  Unduh salinan lengkap seluruh data inventaris barang beserta log
                  riwayat perubahannya ke dalam satu file <strong className="font-mono text-slate-900 dark:text-white">.json</strong>.
                </p>
                <ul className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-[11px] text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <li className="flex items-start gap-1.5">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">•</span>
                    <span>Mencakup <strong>{items.length} data barang</strong> beserta foto &amp; kode QR</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">•</span>
                    <span>Mencakup seluruh sub-koleksi riwayat mutasi &amp; status</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">•</span>
                    <span>Otomatis memperbarui cap waktu backup terakhir &amp; mereset pengingat 7 hari</span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/40 space-y-2">
              <button
                type="button"
                disabled={backingUp}
                onClick={handleDownloadBackup}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {backingUp ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Menyiapkan File Backup...</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    <span>Unduh Backup Database (.json)</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={downloadingSql}
                onClick={handleDownloadSqlBackup}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sky-300 bg-sky-50 px-4 py-2.5 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100 disabled:opacity-60 cursor-pointer dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300 dark:hover:bg-sky-900/50"
              >
                <Database className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>{downloadingSql ? 'Menyusun SQL Dump...' : 'Unduh Backup Database SQL (.sql)'}</span>
              </button>
            </div>
          </section>
        )}

        {/* Card 2: Restore Database */}
        {controls.dbAllowRestore && (
          <section className={`flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition-all hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 ${
            controls.dbAllowBackup ? '@[880px]/main:col-span-7' : '@[880px]/main:col-span-12'
          }`}>
            <div>
              <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                  <RotateCcw className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    2. Restore Database
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Pulihkan data barang dan riwayat dari file JSON
                  </p>
                </div>
              </div>

              <div className="space-y-4 p-5 text-xs">
                <p className="text-slate-600 dark:text-slate-300">
                  Pilih file backup <span className="font-mono text-slate-900 dark:text-white font-medium">.json</span> hasil
                  unduhan Inventa untuk memulihkan data barang dan riwayatnya.
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleSelectBackupFile}
                    className="hidden"
                    id="backup-file-upload"
                  />
                  <label
                    htmlFor="backup-file-upload"
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Pilih File Backup (.json)</span>
                  </label>

                  {selectedFileName && (
                    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      <FileJson className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                      <span className="max-w-[200px] truncate font-mono">
                        {selectedFileName}
                      </span>
                      <button
                        type="button"
                        onClick={handleClearSelectedFile}
                        className="font-semibold text-slate-500 hover:text-red-600 cursor-pointer dark:text-slate-300 dark:hover:text-red-400"
                      >
                        Hapus
                      </button>
                    </div>
                  )}
                </div>

                {parsedBackup && (
                  <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/60">
                    <div className="grid grid-cols-2 gap-3 text-[11px] sm:grid-cols-3">
                      <div>
                        <span className="block text-slate-500 dark:text-slate-400">Jumlah Barang</span>
                        <strong className="font-mono text-sm text-slate-900 dark:text-white">
                          {parsedBackup.stats.totalItems} unit
                        </strong>
                      </div>
                      <div>
                        <span className="block text-slate-500 dark:text-slate-400">Entri Riwayat</span>
                        <strong className="font-mono text-sm text-slate-900 dark:text-white">
                          {parsedBackup.stats.totalHistory} log
                        </strong>
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <span className="block text-slate-500 dark:text-slate-400">Diekspor Oleh</span>
                        <strong className="block truncate text-slate-900 dark:text-white">
                          {parsedBackup.exportedBy.displayName || '-'}
                        </strong>
                      </div>
                    </div>

                    {parsedBackup.items.length > 0 && (
                      <div className="border-t border-slate-200 pt-3 dark:border-slate-700">
                        <p className="mb-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Pratinjau isi file (maks. 4 barang pertama):
                        </p>
                        <ul className="space-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                          {parsedBackup.items.slice(0, 4).map((item, i) => (
                            <li key={`${item.snBarang}-${i}`} className="truncate">
                              • <strong>{item.namaBarang}</strong> ({item.modelBarang}) —{' '}
                              <span className="font-mono">{item.snBarang}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700">
                      <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Pilih Mode Pemulihan:
                      </p>
                      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800">
                        <input
                          type="radio"
                          name="restore-mode"
                          checked={restoreMode === 'merge'}
                          onChange={() => {
                            setRestoreMode('merge');
                            setRestoreConfirmText('');
                          }}
                          className="mt-0.5"
                        />
                        <div>
                          <span className="block font-semibold text-slate-900 dark:text-white">
                            Gabung Data (Aman)
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Menambahkan data dari backup tanpa menghapus data saat ini. SN yang sudah terdaftar otomatis dilewati.
                          </span>
                        </div>
                      </label>

                      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-200 bg-white p-3 dark:border-amber-900/50 dark:bg-slate-800">
                        <input
                          type="radio"
                          name="restore-mode"
                          checked={restoreMode === 'replace'}
                          onChange={() => setRestoreMode('replace')}
                          className="mt-0.5"
                        />
                        <div>
                          <span className="block font-semibold text-red-600 dark:text-red-400">
                            Reset &amp; Pulihkan (Ganti Semua Data)
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Menghapus seluruh data barang &amp; riwayat lama, lalu memulihkan ulang sesuai isi file backup.
                          </span>
                        </div>
                      </label>
                    </div>

                    {restoreMode === 'replace' && (
                      <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5 dark:border-red-900/60 dark:bg-red-950/40">
                        <label
                          htmlFor="confirm-restore-text"
                          className="block text-[11px] font-semibold text-red-800 dark:text-red-300"
                        >
                          Ketik <span className="font-mono">RESTORE</span> untuk konfirmasi penggantian total:
                        </label>
                        <input
                          id="confirm-restore-text"
                          type="text"
                          value={restoreConfirmText}
                          onChange={(e) => setRestoreConfirmText(e.target.value)}
                          placeholder="RESTORE"
                          className="mt-1.5 w-full rounded-xl border border-red-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-red-500 focus:outline-none dark:border-red-800 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/40">
              <button
                type="button"
                disabled={!parsedBackup || restoring || !replaceConfirmed}
                onClick={handleExecuteRestore}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {restoring ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Memulihkan Data...</span>
                  </>
                ) : (
                  <>
                    <Database className="h-4 w-4" />
                    <span>Jalankan Restore Database</span>
                  </>
                )}
              </button>
            </div>
          </section>
        )}
      </div>

      {/* Card 3: Format Database (Danger Zone) */}
      {controls.dbAllowFormat && (
        <section className="overflow-hidden rounded-2xl border border-red-200/90 bg-white shadow-xs dark:border-red-950/70 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-red-100 px-5 py-4 dark:border-red-950/80">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
                <ShieldAlert className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-red-900 dark:text-red-300">
                  3. Format Database (Reset Data Inventaris)
                </h2>
                <p className="text-[11px] text-red-700/80 dark:text-red-400/80">
                  Pengosongan data inventaris dan riwayat mutasi
                </p>
              </div>
            </div>
            <span className="rounded-lg bg-red-100 px-2.5 py-1 text-[10px] font-bold tracking-wide text-red-800 uppercase dark:bg-red-950/80 dark:text-red-300">
              Zona Berbahaya
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 p-5 @[880px]/main:grid-cols-12 @[880px]/main:items-end">
            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300 @[880px]/main:col-span-7">
              <p className="leading-relaxed">
                Tindakan ini akan menghapus <strong>seluruh {items.length} data barang</strong> beserta{' '}
                <strong>seluruh riwayat perubahan</strong> secara permanen dan mengosongkan tabel inventaris.
              </p>
              <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300 leading-relaxed">
                Catatan Autentikasi: Akun login & kredensial email yang sudah terdaftar di <strong>Firebase Authentication</strong> tetap tersimpan demi keamanan (tidak terhapus otomatis saat format database). Jika email tetap terbaca terdaftar, silakan langsung masuk (login) atau gunakan fitur Lupa Sandi.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  disabled={backingUp}
                  onClick={handleDownloadBackup}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh Backup Sebelum Format</span>
                </button>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-red-200 bg-red-50/60 p-4 dark:border-red-900/50 dark:bg-red-950/30 @[880px]/main:col-span-5">
              <div>
                <label
                  htmlFor="format-confirm-input"
                  className="block text-[11px] font-semibold text-red-900 dark:text-red-300"
                >
                  Ketik <span className="font-mono">FORMAT</span> untuk mengaktifkan penghapusan permanen:
                </label>
                <input
                  id="format-confirm-input"
                  type="text"
                  value={formatConfirmText}
                  onChange={(e) => setFormatConfirmText(e.target.value)}
                  placeholder="FORMAT"
                  disabled={formatting}
                  className="mt-1.5 w-full rounded-xl border border-red-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-red-500 focus:outline-none disabled:bg-slate-100 dark:border-red-800 dark:bg-slate-900 dark:text-white dark:disabled:bg-slate-800"
                />
              </div>

              <button
                type="button"
                disabled={!formatConfirmed || formatting}
                onClick={handleExecuteFormat}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {formatting ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Memformat Database...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    <span>
                      {items.length === 0
                        ? 'Format & Bersihkan Database'
                        : 'Format Database Sekarang'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
