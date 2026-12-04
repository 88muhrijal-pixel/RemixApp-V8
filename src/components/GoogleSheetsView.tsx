import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  FolderSearch,
  Link2,
  PauseCircle,
  RefreshCw,
  Repeat,
  Search,
  Sheet,
  Unplug,
  X,
} from 'lucide-react';
import {
  clearWorkspaceAccessToken,
  connectGoogleWorkspace,
  createInventoryItem,
  subscribeWorkspaceAccessToken,
  updateInventoryItem,
} from '../lib/firebase';
import {
  appendInventoryToSheet,
  autoDetectColumnMapping,
  createEmptySheetColumnMapping,
  createInventorySpreadsheet,
  extractSpreadsheetId,
  getLocalDateYmd,
  getSpreadsheetMetadata,
  listDriveSpreadsheets,
  overwriteSheetWithInventory,
  parseSheetRowsToImportCandidates,
  readSheetValues,
  WorkspaceAuthError,
  type DriveSpreadsheetFile,
  type GoogleSheetsAutoSyncConfig,
  type ImportColumnMapping,
  type ImportFieldKey,
  type SpreadsheetMetadata,
} from '../lib/googleSheets';
import type { InventoryItem } from '../types/inventory';
import {
  DEFAULT_APP_MENU_CONTROLS,
  type AppMenuControlsConfig,
} from '../utils/appMenuControls';
import { getEffectiveCategorySchema } from '../utils/categorySchemaConfig';
import { matchItemToDeviceCategory } from '../utils/deviceCatalog';
import {
  handleTitleCaseCompositionEnd,
  handleTitleCaseInput,
  toTitleCase,
} from '../utils/textCase';
import { useCategoryDefinitions } from './CategoryContext';
import { GoogleSignInButton } from './GoogleSignInButton';
import { useNotification } from './NotificationProvider';
import { OperationProgressBar } from './OperationProgressBar';
import { PortalSelectMenu } from './TableMenuControls';

export type AutoSyncStatus = 'idle' | 'syncing' | 'synced' | 'needs-auth' | 'error';

interface GoogleSheetsViewProps {
  user: User;
  items: InventoryItem[];
  filteredItems: InventoryItem[];
  selectedItems: InventoryItem[];
  canCreate: boolean;
  canEdit: boolean;
  appMenuControls?: AppMenuControlsConfig;
  autoSyncConfig: GoogleSheetsAutoSyncConfig | null;
  autoSyncStatus: AutoSyncStatus;
  autoSyncError: string | null;
  onEnableAutoSync: (target: {
    spreadsheetId: string;
    spreadsheetTitle: string;
    sheetId: number;
    sheetTitle: string;
    spreadsheetUrl: string;
    alreadySyncedCurrentItems?: boolean;
  }) => Promise<boolean>;
  onDisableAutoSync: () => void;
  onTriggerManualAutoSync: () => Promise<void>;
  onRecordExternalSheetSync: (
    spreadsheetId: string,
    sheetTitle: string,
    rowsWritten: number,
  ) => void;
}

type ExportDatasetChoice = 'all' | 'filtered' | 'selected';
type SyncPanelTab = 'preview' | 'export' | 'import';
type DuplicateStrategy = 'skip' | 'update';

type PendingMutation =
  | {
      kind: 'create-sheet';
      title: string;
      datasetLabel: string;
      targetItems: InventoryItem[];
      enableAutoSync: boolean;
      isFullInventoryDataset: boolean;
    }
  | {
      kind: 'overwrite-tab';
      spreadsheetId: string;
      spreadsheetTitle: string;
      sheetId: number;
      sheetTitle: string;
      datasetLabel: string;
      targetItems: InventoryItem[];
    }
  | {
      kind: 'append-tab';
      spreadsheetId: string;
      spreadsheetTitle: string;
      sheetTitle: string;
      datasetLabel: string;
      targetItems: InventoryItem[];
    }
  | {
      kind: 'enable-autosync';
      spreadsheetId: string;
      spreadsheetTitle: string;
      spreadsheetUrl: string;
      sheetId: number;
      sheetTitle: string;
      totalItems: number;
    }
  | {
      kind: 'import-firestore';
      spreadsheetTitle: string;
      sheetTitle: string;
      toCreateCount: number;
      toUpdateCount: number;
      skippedCount: number;
    };

const IMPORT_FIELD_LABELS: Array<{
  key: ImportFieldKey;
  label: string;
  required?: boolean;
}> = [
  { key: 'namaBarang', label: 'Nama Barang', required: true },
  { key: 'modelBarang', label: 'Model Barang', required: true },
  { key: 'snBarang', label: 'SN Barang', required: true },
  { key: 'idRadio', label: 'ID Radio (Wajib HT/RIG)' },
  { key: 'kodeBarang', label: 'Kode Barang' },
  { key: 'ipAddress', label: 'IP Address' },
  { key: 'noSimCard', label: 'Nomor SIM Card' },
  { key: 'pengguna', label: 'Pengguna' },
  { key: 'lokasiBarang', label: 'Lokasi Barang' },
  { key: 'qrcode', label: 'QR Code' },
  { key: 'tanggal', label: 'Tanggal (YYYY-MM-DD)' },
  { key: 'statusBarang', label: 'Status Barang' },
  { key: 'jumlahBarang', label: 'Jumlah Unit' },
  { key: 'minStok', label: 'Min Stok' },
  { key: 'keterangan', label: 'Keterangan' },
];

function formatModifiedDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getColumnLetter(index: number): string {
  let result = '';
  let n = index;
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

export function GoogleSheetsView({
  user,
  items,
  filteredItems,
  selectedItems,
  canCreate,
  canEdit,
  appMenuControls,
  autoSyncConfig,
  autoSyncStatus,
  autoSyncError,
  onEnableAutoSync,
  onDisableAutoSync,
  onTriggerManualAutoSync,
  onRecordExternalSheetSync,
}: GoogleSheetsViewProps) {
  const { notifySuccess, notifyWarning, notifyError } = useNotification();
  const {
    activeCategories,
    records: categoryRecords,
    categorySchemas,
  } = useCategoryDefinitions();
  const controls = appMenuControls ?? DEFAULT_APP_MENU_CONTROLS;

  const allowedTabs = useMemo<SyncPanelTab[]>(() => {
    const next: SyncPanelTab[] = [];
    if (controls.sheetsShowPreviewTab) next.push('preview');
    if (controls.sheetsShowExportTab) next.push('export');
    if (controls.sheetsShowImportTab) next.push('import');
    return next;
  }, [
    controls.sheetsShowExportTab,
    controls.sheetsShowImportTab,
    controls.sheetsShowPreviewTab,
  ]);

  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  const [driveFiles, setDriveFiles] = useState<DriveSpreadsheetFile[]>([]);
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [driveSearch, setDriveSearch] = useState('');
  const [urlOrIdInput, setUrlOrIdInput] = useState('');

  const [spreadsheetMeta, setSpreadsheetMeta] =
    useState<SpreadsheetMetadata | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [selectedSheetTitle, setSelectedSheetTitle] = useState<string>('');
  const [sheetRows, setSheetRows] = useState<string[][]>([]);
  const [loadingRows, setLoadingRows] = useState(false);
  const [previewSearch, setPreviewSearch] = useState('');

  const [activeTab, setActiveTab] = useState<SyncPanelTab>(
    () => allowedTabs[0] ?? 'preview',
  );
  const [exportDataset, setExportDataset] = useState<ExportDatasetChoice>(() =>
    selectedItems.length > 0 ? 'selected' : 'all',
  );
  const [newSheetTitle, setNewSheetTitle] = useState(() => {
    return `Inventaris Inventa - ${getLocalDateYmd()}`;
  });
  const [enableAutoSyncOnCreate, setEnableAutoSyncOnCreate] = useState(true);

  const [hasHeaderRow, setHasHeaderRow] = useState(true);
  const [columnMapping, setColumnMapping] = useState<ImportColumnMapping>(() =>
    createEmptySheetColumnMapping(),
  );
  const [duplicateStrategy, setDuplicateStrategy] =
    useState<DuplicateStrategy>('skip');

  const [pendingMutation, setPendingMutation] =
    useState<PendingMutation | null>(null);
  const [executingMutation, setExecutingMutation] = useState(false);
  const [progressState, setProgressState] = useState<{
    active: boolean;
    progress: number | null;
    label: string;
  }>({ active: false, progress: null, label: '' });

  useEffect(() => {
    if (allowedTabs.length > 0 && !allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0]);
    }
  }, [activeTab, allowedTabs]);

  useEffect(() => {
    return subscribeWorkspaceAccessToken((token: string | null) => {
      setAccessToken(token);
    });
  }, []);

  useEffect(() => {
    if (exportDataset === 'selected' && selectedItems.length === 0) {
      setExportDataset('all');
    }
  }, [exportDataset, selectedItems.length]);

  const handleWorkspaceError = useCallback(
    (err: unknown, fallbackTitle: string) => {
      if (err instanceof WorkspaceAuthError) {
        clearWorkspaceAccessToken();
        notifyWarning('Otorisasi Google Diperlukan', err.message);
        return;
      }
      notifyError(
        fallbackTitle,
        err instanceof Error ? err.message : 'Terjadi kesalahan saat berkomunikasi dengan Google.',
      );
    },
    [notifyError, notifyWarning],
  );

  const loadDriveFiles = useCallback(
    async (token: string, search = '') => {
      setLoadingDrive(true);
      try {
        const files = await listDriveSpreadsheets(token, search);
        setDriveFiles(files);
      } catch (err) {
        handleWorkspaceError(err, 'Gagal Memuat Google Drive');
      } finally {
        setLoadingDrive(false);
      }
    },
    [handleWorkspaceError],
  );

  useEffect(() => {
    if (!accessToken) {
      setDriveFiles([]);
      return;
    }
    void loadDriveFiles(accessToken, '');
  }, [accessToken, loadDriveFiles]);

  const loadSheetData = useCallback(
    async (token: string, spreadsheetId: string, sheetTitle: string) => {
      setLoadingRows(true);
      try {
        const rows = await readSheetValues(
          token,
          spreadsheetId,
          sheetTitle,
          'A1:Z500',
        );
        setSheetRows(rows);
        setColumnMapping(
          rows.length > 0
            ? autoDetectColumnMapping(rows[0])
            : createEmptySheetColumnMapping(),
        );
      } catch (err) {
        handleWorkspaceError(err, 'Gagal Membaca Isi Sheet');
      } finally {
        setLoadingRows(false);
      }
    },
    [handleWorkspaceError],
  );

  const handleOpenSpreadsheet = useCallback(
    async (spreadsheetId: string, preferredSheetTitle?: string) => {
      if (!accessToken) return;
      setLoadingMeta(true);
      try {
        const meta = await getSpreadsheetMetadata(accessToken, spreadsheetId);
        setSpreadsheetMeta(meta);
        const firstTab =
          (preferredSheetTitle &&
            meta.sheets.find((s) => s.title === preferredSheetTitle)?.title) ||
          meta.sheets[0]?.title ||
          '';
        setSelectedSheetTitle(firstTab);
        if (firstTab) {
          await loadSheetData(accessToken, meta.spreadsheetId, firstTab);
        } else {
          setSheetRows([]);
        }
      } catch (err) {
        handleWorkspaceError(err, 'Gagal Membuka Spreadsheet');
      } finally {
        setLoadingMeta(false);
      }
    },
    [accessToken, handleWorkspaceError, loadSheetData],
  );

  // Keep open tab preview up to date whenever Auto-Sync writes to that exact tab
  useEffect(() => {
    if (
      !accessToken ||
      !autoSyncConfig?.enabled ||
      !autoSyncConfig.lastSyncedAt ||
      !spreadsheetMeta ||
      spreadsheetMeta.spreadsheetId !== autoSyncConfig.spreadsheetId ||
      selectedSheetTitle !== autoSyncConfig.sheetTitle
    ) {
      return;
    }
    void loadSheetData(
      accessToken,
      autoSyncConfig.spreadsheetId,
      autoSyncConfig.sheetTitle,
    );
  }, [
    accessToken,
    autoSyncConfig?.enabled,
    autoSyncConfig?.lastSyncedAt,
    autoSyncConfig?.spreadsheetId,
    autoSyncConfig?.sheetTitle,
    loadSheetData,
    selectedSheetTitle,
    spreadsheetMeta,
  ]);

  const handleConnectGoogle = async () => {
    setConnecting(true);
    try {
      const { accessToken: newToken } = await connectGoogleWorkspace();
      notifySuccess(
        'Google Terhubung',
        'Akses Google Sheets dan Google Drive aktif untuk sesi ini.',
      );
      await loadDriveFiles(newToken, driveSearch);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes('403') ||
        msg.includes('access_denied') ||
        msg.includes('verification')
      ) {
        notifyError(
          'Akses Google OAuth Dibatasi (Error 403)',
          'Project Google OAuth masih dalam mode Testing. Pastikan akun email Anda sudah ditambahkan ke daftar "Test Users" di Google Cloud Console, atau Anda dapat mengekspor data menggunakan fitur CSV / JSON secara langsung.',
          {
            secondaryAction: {
              label: 'Buka OAuth Console',
              href: 'https://console.cloud.google.com/apis/credentials/consent',
            },
          },
        );
      } else {
        notifyError(
          'Gagal Menghubungkan Google',
          err instanceof Error
            ? err.message
            : 'Pastikan popup tidak diblokir dan izin disetujui.',
        );
      }
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnectToken = () => {
    clearWorkspaceAccessToken();
    setDriveFiles([]);
    setSpreadsheetMeta(null);
    setSelectedSheetTitle('');
    setSheetRows([]);
    notifySuccess(
      'Sesi Token Diputus',
      'Token akses Google Sheets telah dihapus dari memori browser.',
    );
  };

  const handleOpenFromUrl = async () => {
    const id = extractSpreadsheetId(urlOrIdInput);
    if (!id) {
      notifyWarning(
        'ID atau URL Tidak Valid',
        'Tempel URL lengkap Google Sheets (https://docs.google.com/spreadsheets/d/...) atau ID spreadsheet yang valid.',
      );
      return;
    }
    await handleOpenSpreadsheet(id);
  };

  const activeSheetMeta = useMemo(
    () =>
      spreadsheetMeta?.sheets.find((s) => s.title === selectedSheetTitle) ??
      null,
    [spreadsheetMeta, selectedSheetTitle],
  );

  const exportTargetItems = useMemo(() => {
    if (exportDataset === 'selected' && selectedItems.length > 0) {
      return selectedItems;
    }
    if (exportDataset === 'filtered') {
      return filteredItems;
    }
    return items;
  }, [exportDataset, filteredItems, items, selectedItems]);

  const exportDatasetLabel = useMemo(() => {
    if (exportDataset === 'selected') {
      return `Item Terpilih (${exportTargetItems.length} barang)`;
    }
    if (exportDataset === 'filtered') {
      return `Hasil Filter Saat Ini (${exportTargetItems.length} barang)`;
    }
    return `Semua Data Inventaris (${exportTargetItems.length} barang)`;
  }, [exportDataset, exportTargetItems.length]);

  const maxColumns = useMemo(() => {
    const rawMax = sheetRows.reduce((max, r) => Math.max(max, r.length), 0);
    return Math.max(rawMax, 1);
  }, [sheetRows]);

  const headerLabels = useMemo(() => {
    if (hasHeaderRow && sheetRows.length > 0) {
      return Array.from({ length: maxColumns }, (_, idx) => {
        const val = sheetRows[0]?.[idx]?.trim();
        return val || `Kolom ${getColumnLetter(idx)}`;
      });
    }
    return Array.from(
      { length: maxColumns },
      (_, idx) => `Kolom ${getColumnLetter(idx)}`,
    );
  }, [hasHeaderRow, maxColumns, sheetRows]);

  const previewDataRows = useMemo(() => {
    const rows = hasHeaderRow ? sheetRows.slice(1) : sheetRows;
    const term = previewSearch.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((row) =>
      row.some((cell) => cell.toLowerCase().includes(term)),
    );
  }, [hasHeaderRow, previewSearch, sheetRows]);

  const importCandidates = useMemo(
    () =>
      parseSheetRowsToImportCandidates(
        sheetRows,
        columnMapping,
        items,
        hasHeaderRow,
        activeCategories,
      ),
    [activeCategories, columnMapping, hasHeaderRow, items, sheetRows],
  );

  const importSummary = useMemo(() => {
    let validNew = 0;
    let validDuplicate = 0;
    let invalid = 0;
    for (const c of importCandidates) {
      if (!c.valid) {
        invalid += 1;
      } else if (c.existingMatch) {
        validDuplicate += 1;
      } else {
        validNew += 1;
      }
    }
    const toCreateCount = validNew;
    const toUpdateCount =
      duplicateStrategy === 'update' && canEdit ? validDuplicate : 0;
    const skippedCount =
      invalid +
      (duplicateStrategy === 'skip' || !canEdit ? validDuplicate : 0);
    return {
      total: importCandidates.length,
      validNew,
      validDuplicate,
      invalid,
      toCreateCount,
      toUpdateCount,
      skippedCount,
    };
  }, [canEdit, duplicateStrategy, importCandidates]);

  const executeConfirmedMutation = async () => {
    if (!pendingMutation) return;
    const mutation = pendingMutation;
    setExecutingMutation(true);

    try {
      if (mutation.kind === 'create-sheet') {
        if (!accessToken) throw new WorkspaceAuthError();
        setProgressState({
          active: true,
          progress: 35,
          label: `Membuat spreadsheet "${mutation.title}" di Google Drive...`,
        });
        const itemsToWrite = mutation.enableAutoSync ? items : mutation.targetItems;
        const created = await createInventorySpreadsheet(
          accessToken,
          mutation.title,
          itemsToWrite,
        );
        setProgressState({ active: true, progress: 85, label: 'Memuat spreadsheet baru...' });
        await loadDriveFiles(accessToken, driveSearch);
        await handleOpenSpreadsheet(created.spreadsheetId, created.sheetTitle);
        setPendingMutation(null);
        notifySuccess(
          'Spreadsheet Baru Dibuat',
          `"${created.title}" berhasil dibuat dengan ${created.rowsWritten} baris data inventaris.`,
        );
        if (mutation.enableAutoSync) {
          await onEnableAutoSync({
            spreadsheetId: created.spreadsheetId,
            spreadsheetTitle: created.title,
            sheetId: created.sheetId,
            sheetTitle: created.sheetTitle,
            spreadsheetUrl: created.spreadsheetUrl,
            alreadySyncedCurrentItems: true,
          });
        }
      } else if (mutation.kind === 'overwrite-tab') {
        if (!accessToken) throw new WorkspaceAuthError();
        setProgressState({
          active: true,
          progress: 40,
          label: `Menyinkronkan ${mutation.targetItems.length} barang ke tab "${mutation.sheetTitle}"...`,
        });
        const res = await overwriteSheetWithInventory(
          accessToken,
          mutation.spreadsheetId,
          mutation.sheetTitle,
          mutation.sheetId,
          mutation.targetItems,
        );
        onRecordExternalSheetSync(
          mutation.spreadsheetId,
          mutation.sheetTitle,
          res.rowsWritten,
        );
        await loadSheetData(
          accessToken,
          mutation.spreadsheetId,
          mutation.sheetTitle,
        );
        setPendingMutation(null);
        notifySuccess(
          'Google Sheet Diperbarui',
          `Tab "${mutation.sheetTitle}" pada "${mutation.spreadsheetTitle}" berhasil ditulis ulang (${res.rowsWritten} barang).`,
        );
      } else if (mutation.kind === 'enable-autosync') {
        if (!accessToken) throw new WorkspaceAuthError();
        setProgressState({
          active: true,
          progress: 50,
          label: `Menyinkronkan data awal & mengaktifkan Auto-Sync ke "${mutation.sheetTitle}"...`,
        });
        await onEnableAutoSync({
          spreadsheetId: mutation.spreadsheetId,
          spreadsheetTitle: mutation.spreadsheetTitle,
          sheetId: mutation.sheetId,
          sheetTitle: mutation.sheetTitle,
          spreadsheetUrl: mutation.spreadsheetUrl,
        });
        if (
          spreadsheetMeta?.spreadsheetId === mutation.spreadsheetId &&
          selectedSheetTitle === mutation.sheetTitle
        ) {
          await loadSheetData(
            accessToken,
            mutation.spreadsheetId,
            mutation.sheetTitle,
          );
        }
        setPendingMutation(null);
      } else if (mutation.kind === 'append-tab') {
        if (!accessToken) throw new WorkspaceAuthError();
        setProgressState({
          active: true,
          progress: 45,
          label: `Menambahkan ${mutation.targetItems.length} baris ke tab "${mutation.sheetTitle}"...`,
        });
        const res = await appendInventoryToSheet(
          accessToken,
          mutation.spreadsheetId,
          mutation.sheetTitle,
          mutation.targetItems,
          true,
        );
        await loadSheetData(
          accessToken,
          mutation.spreadsheetId,
          mutation.sheetTitle,
        );
        setPendingMutation(null);
        notifySuccess(
          'Baris Ditambahkan',
          `${res.rowsAppended} baris inventaris berhasil ditambahkan ke tab "${mutation.sheetTitle}".`,
        );
      } else if (mutation.kind === 'import-firestore') {
        const actionable = importCandidates.filter((c) => {
          if (!c.valid) return false;
          if (!c.existingMatch) return canCreate;
          return duplicateStrategy === 'update' && canEdit;
        });

        let createdCount = 0;
        let updatedCount = 0;
        let failedCount = 0;
        const rowErrors: string[] = [];

        for (let idx = 0; idx < actionable.length; idx++) {
          const candidate = actionable[idx];
          const pct = Math.round(((idx + 1) / Math.max(actionable.length, 1)) * 100);
          setProgressState({
            active: true,
            progress: pct,
            label: `Mengimpor baris ${idx + 1} dari ${actionable.length} ke database Inventa...`,
          });
          try {
            const rowCatId = matchItemToDeviceCategory(
              candidate.input,
              activeCategories,
            );
            const rowCatRecord = rowCatId
              ? categoryRecords.find(
                  (c) => c.slug.toLowerCase() === rowCatId.toLowerCase(),
                ) ?? null
              : null;
            const rowCategorySchema =
              rowCatId &&
              (categorySchemas[rowCatId.toLowerCase()] ||
                rowCatRecord?.customSchema)
                ? getEffectiveCategorySchema(
                    rowCatId,
                    categorySchemas,
                    rowCatRecord,
                  )
                : null;
            if (candidate.existingMatch) {
              await updateInventoryItem(candidate.existingMatch, candidate.input, {
                categories: activeCategories,
                categorySchema: rowCategorySchema,
              });
              updatedCount += 1;
            } else {
              await createInventoryItem(user.uid, candidate.input, {
                categories: activeCategories,
                categorySchema: rowCategorySchema,
              });
              createdCount += 1;
            }
          } catch (rowErr) {
            failedCount += 1;
            const reason =
              rowErr instanceof Error && rowErr.message
                ? rowErr.message
                : 'Gagal menyimpan data baris ke database.';
            if (rowErrors.length < 3) {
              rowErrors.push(`Baris ${candidate.rowIndex}: ${reason}`);
            }
          }
        }

        setPendingMutation(null);
        if (failedCount > 0) {
          const detailSuffix =
            rowErrors.length > 0 ? ` Penyebab: ${rowErrors.join(' | ')}` : '';
          if (createdCount === 0 && updatedCount === 0) {
            notifyError(
              'Impor Google Sheets Gagal',
              `${failedCount} baris gagal disimpan.${detailSuffix}`,
            );
          } else {
            notifyWarning(
              'Impor Selesai Sebagian',
              `${createdCount} barang ditambahkan, ${updatedCount} diperbarui, dan ${failedCount} baris gagal disimpan.${detailSuffix}`,
            );
          }
        } else {
          notifySuccess(
            'Impor Google Sheets Berhasil',
            `${createdCount} barang baru ditambahkan dan ${updatedCount} barang diperbarui ke inventaris.`,
          );
        }
      }
    } catch (err) {
      setPendingMutation(null);
      handleWorkspaceError(err, 'Operasi Google Sheets Gagal');
    } finally {
      setExecutingMutation(false);
      setProgressState({ active: false, progress: null, label: '' });
    }
  };

  return (
    <div className="space-y-5">
      <OperationProgressBar
        active={progressState.active}
        progress={progressState.progress}
        label={progressState.label}
        tone="mint"
      />

      {/* Google Workspace Connection Panel */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-400">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Integrasi Google Sheets &amp; Drive
              </h2>
              {accessToken ? (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Terhubung ke Google Workspace
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{user.email || user.displayName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Token sesi aktif di memori
                  </span>
                </div>
              ) : (
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Masuk dengan akun Google Anda untuk mengakses daftar spreadsheet di Google Drive, membaca tab secara langsung, mengekspor data inventaris, atau mengimpor baris barang ke Inventa.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {accessToken ? (
              <>
                <button
                  type="button"
                  onClick={handleConnectGoogle}
                  disabled={connecting}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${connecting ? 'animate-spin' : ''}`} />
                  <span>{connecting ? 'Memperbarui...' : 'Perbarui Izin Google'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDisconnectToken}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-red-950/40 dark:hover:text-red-300 cursor-pointer"
                >
                  <Unplug className="h-3.5 w-3.5" />
                  <span>Putuskan Sesi</span>
                </button>
              </>
            ) : (
              <GoogleSignInButton
                label="Sign in with Google"
                loading={connecting}
                loadingLabel="Menghubungkan Google..."
                onClick={handleConnectGoogle}
              />
            )}
          </div>
        </div>
      </section>

      {!accessToken ? (
        <section className="rounded-2xl border border-slate-200/90 bg-white px-6 py-12 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Sheet className="h-6 w-6" />
          </div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Otorisasi Google Sheets Diperlukan
          </h3>
          <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Demi keamanan, token akses Google Workspace hanya disimpan di memori sesi browser dan tidak pernah ditulis ke penyimpanan permanen. Klik tombol di bawah untuk menghubungkan Google Sheets dan Google Drive Anda.
          </p>

          {controls.sheetsAllowAutoSync && autoSyncConfig?.enabled && (
            <div className="mx-auto mt-4 max-w-lg rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-left text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <p className="font-semibold">
                Sinkronisasi Otomatis Menunggu Otorisasi Sesi
              </p>
              <p className="mt-1 leading-relaxed">
                Target aktif: <strong>{autoSyncConfig.spreadsheetTitle}</strong> · Tab{' '}
                <strong>{autoSyncConfig.sheetTitle}</strong>. Hubungkan kembali akun Google Anda untuk melanjutkan sinkronisasi otomatis, atau matikan fitur ini.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onDisableAutoSync}
                  className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-200 cursor-pointer"
                >
                  Nonaktifkan Auto-Sync
                </button>
              </div>
            </div>
          )}

          <div className="mt-5 flex justify-center">
            <GoogleSignInButton
              label="Sign in with Google"
              loading={connecting}
              loadingLabel="Menghubungkan Google..."
              onClick={handleConnectGoogle}
            />
          </div>
        </section>
      ) : (
        <div className="space-y-5">
          {/* App-Wide Automatic Google Sheets Sync Panel */}
          {controls.sheetsAllowAutoSync && (
            <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-3.5">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                    autoSyncConfig?.enabled
                      ? autoSyncStatus === 'error'
                        ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-400'
                      : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  <Repeat
                    className={`h-4 w-4 ${
                      autoSyncStatus === 'syncing' ? 'animate-spin' : ''
                    }`}
                  />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Sinkronisasi Otomatis ke Google Sheets
                    </h3>
                    <span
                      className={`text-xs font-semibold ${
                        autoSyncConfig?.enabled
                          ? autoSyncStatus === 'error'
                            ? 'text-red-700 dark:text-red-400'
                            : autoSyncStatus === 'syncing'
                              ? 'text-blue-700 dark:text-sky-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {autoSyncConfig?.enabled
                        ? autoSyncStatus === 'syncing'
                          ? '· Menyinkronkan perubahan...'
                          : autoSyncStatus === 'error'
                            ? '· Gagal menyinkronkan'
                            : '· Aktif'
                        : '· Nonaktif'}
                    </span>
                  </div>

                  {autoSyncConfig?.enabled ? (
                    <div className="mt-1 space-y-0.5 text-xs text-slate-600 dark:text-slate-300">
                      <p>
                        Target:{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {autoSyncConfig.spreadsheetTitle}
                        </strong>{' '}
                        · Tab{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {autoSyncConfig.sheetTitle}
                        </strong>
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {autoSyncConfig.lastSyncedAt
                          ? `Terakhir disinkronkan ${formatModifiedDate(autoSyncConfig.lastSyncedAt)} (${autoSyncConfig.lastSyncedCount ?? items.length} barang)`
                          : 'Siap menyinkronkan setiap penambahan, perubahan, atau penghapusan data di Inventa.'}
                      </p>
                      {autoSyncStatus === 'error' && autoSyncError && (
                        <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                          {autoSyncError}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Setiap perubahan data inventaris (tambah, ubah, status, hapus, impor) dapat langsung dikirim otomatis ke tab Google Sheets pilihan Anda.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {autoSyncConfig?.enabled ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        void handleOpenSpreadsheet(
                          autoSyncConfig.spreadsheetId,
                          autoSyncConfig.sheetTitle,
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      <span>Buka Target</span>
                    </button>
                    <button
                      type="button"
                      disabled={autoSyncStatus === 'syncing'}
                      onClick={() => void onTriggerManualAutoSync()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          autoSyncStatus === 'syncing' ? 'animate-spin' : ''
                        }`}
                      />
                      <span>Sinkronkan Sekarang</span>
                    </button>
                    <button
                      type="button"
                      onClick={onDisableAutoSync}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-red-950/40 dark:hover:text-red-300 cursor-pointer"
                    >
                      <PauseCircle className="h-3.5 w-3.5" />
                      <span>Matikan</span>
                    </button>
                  </>
                ) : activeSheetMeta && spreadsheetMeta ? (
                  <button
                    type="button"
                    onClick={() =>
                      setPendingMutation({
                        kind: 'enable-autosync',
                        spreadsheetId: spreadsheetMeta.spreadsheetId,
                        spreadsheetTitle: spreadsheetMeta.title,
                        spreadsheetUrl: spreadsheetMeta.spreadsheetUrl,
                        sheetId: activeSheetMeta.sheetId,
                        sheetTitle: activeSheetMeta.title,
                        totalItems: items.length,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <Repeat className="h-3.5 w-3.5" />
                    <span>Aktifkan ke Tab &ldquo;{activeSheetMeta.title}&rdquo;</span>
                  </button>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Pilih spreadsheet atau buat file baru di bawah
                  </span>
                )}
              </div>
            </div>
          </section>
          )}

        <div className="grid grid-cols-1 gap-5 @[900px]/main:grid-cols-12">
          {/* Left Column: Drive Browser, Direct Link & Create New Sheet */}
          <div className="space-y-5 @[900px]/main:col-span-5 @[1120px]/main:col-span-4">
            {/* Direct URL / ID Loader */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Buka via URL atau ID Spreadsheet
                </h3>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Tempel tautan Google Sheets atau Spreadsheet ID secara langsung.
              </p>
              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={urlOrIdInput}
                  onChange={(e) => setUrlOrIdInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleOpenFromUrl();
                  }}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400"
                />
                <button
                  type="button"
                  onClick={() => void handleOpenFromUrl()}
                  disabled={loadingMeta || !urlOrIdInput.trim()}
                  className="shrink-0 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  Buka
                </button>
              </div>
            </section>

            {/* Create New Spreadsheet Card */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <FilePlus2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Buat Spreadsheet Baru
                </h3>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Buat file Google Sheets baru di Google Drive Anda berisi data inventaris Inventa.
              </p>
              <div className="mt-3 space-y-3">
                <div>
                  <label
                    htmlFor="new-sheet-title"
                    className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    Judul Spreadsheet
                  </label>
                  <input
                    id="new-sheet-title"
                    type="text"
                    value={newSheetTitle}
                    onChange={(e) => handleTitleCaseInput(e, setNewSheetTitle)}
                    onCompositionEnd={(e) =>
                      handleTitleCaseCompositionEnd(e, setNewSheetTitle)
                    }
                    onBlur={() => setNewSheetTitle((prev) => toTitleCase(prev))}
                    placeholder="Inventaris Inventa"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="create-dataset-select"
                    className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    Data Awal yang Dimuat
                  </label>
                  <PortalSelectMenu
                    id="create-dataset-select"
                    ariaLabel="Data awal yang dimuat ke spreadsheet baru"
                    headerLabel="Dataset Awal"
                    leadingIcon={FileSpreadsheet}
                    fullWidth
                    value={exportDataset}
                    onChange={(val) =>
                      setExportDataset(val as ExportDatasetChoice)
                    }
                    options={[
                      {
                        value: 'all',
                        label: `Semua Barang (${items.length})`,
                        badge: `${items.length} unit`,
                      },
                      {
                        value: 'filtered',
                        label: `Hasil Filter Tabel (${filteredItems.length})`,
                        badge: `${filteredItems.length} unit`,
                      },
                      ...(selectedItems.length > 0
                        ? [
                            {
                              value: 'selected',
                              label: `Item Terpilih (${selectedItems.length})`,
                              badge: `${selectedItems.length} unit`,
                            },
                          ]
                        : []),
                    ]}
                  />
                </div>
                {controls.sheetsAllowAutoSync && (
                  <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={enableAutoSyncOnCreate}
                      onChange={(e) => setEnableAutoSyncOnCreate(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600/20"
                    />
                    <span>
                      Aktifkan sinkronisasi otomatis ke spreadsheet baru ini setiap ada perubahan data ({items.length} barang)
                    </span>
                  </label>
                )}
                <button
                  type="button"
                  disabled={executingMutation}
                  onClick={() => {
                    const shouldAutoSync =
                      controls.sheetsAllowAutoSync && enableAutoSyncOnCreate;
                    setPendingMutation({
                      kind: 'create-sheet',
                      title: toTitleCase(newSheetTitle).trim() || 'Inventaris Inventa',
                      datasetLabel: shouldAutoSync
                        ? `Semua Data Inventaris (${items.length} barang)`
                        : exportDatasetLabel,
                      targetItems: shouldAutoSync ? items : exportTargetItems,
                      enableAutoSync: shouldAutoSync,
                      isFullInventoryDataset: shouldAutoSync || exportDataset === 'all',
                    });
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  <FilePlus2 className="h-4 w-4" />
                  <span>Buat &amp; Isi Spreadsheet</span>
                </button>
              </div>
            </section>

            {/* Google Drive Spreadsheets List */}
            <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-100 p-4 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FolderSearch className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      Google Drive Anda
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      accessToken && void loadDriveFiles(accessToken, driveSearch)
                    }
                    disabled={loadingDrive}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${loadingDrive ? 'animate-spin' : ''}`}
                    />
                    <span>Muat Ulang</span>
                  </button>
                </div>

                <div className="mt-3 flex gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={driveSearch}
                      onChange={(e) => handleTitleCaseInput(e, setDriveSearch)}
                      onCompositionEnd={(e) =>
                        handleTitleCaseCompositionEnd(e, setDriveSearch)
                      }
                      onBlur={() => setDriveSearch((prev) => toTitleCase(prev))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && accessToken) {
                          void loadDriveFiles(accessToken, driveSearch);
                        }
                      }}
                      placeholder="Cari file spreadsheet..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      accessToken && void loadDriveFiles(accessToken, driveSearch)
                    }
                    disabled={loadingDrive}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    Cari
                  </button>
                </div>
              </div>

              <div className="max-h-[380px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                {loadingDrive ? (
                  <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    Memuat daftar spreadsheet dari Google Drive...
                  </div>
                ) : driveFiles.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    Tidak ada file Google Sheets ditemukan. Buat spreadsheet baru atau tempel URL spreadsheet di atas.
                  </div>
                ) : (
                  driveFiles.map((file) => {
                    const isSelected =
                      spreadsheetMeta?.spreadsheetId === file.id;
                    return (
                      <div
                        key={file.id}
                        className={`flex items-center justify-between gap-2 px-4 py-3 transition-colors ${
                          isSelected
                            ? 'bg-blue-50/70 dark:bg-blue-950/30'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => void handleOpenSpreadsheet(file.id)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <p
                            className={`truncate text-xs font-semibold ${
                              isSelected
                                ? 'text-blue-700 dark:text-sky-300'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {file.name}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                            Diubah {formatModifiedDate(file.modifiedTime)}
                          </p>
                        </button>
                        {file.webViewLink && (
                          <a
                            href={file.webViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Buka di Google Sheets"
                            className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>

          {/* Right Column: Active Spreadsheet Workspace */}
          <div className="space-y-5 @[900px]/main:col-span-7 @[1120px]/main:col-span-8">
            {!spreadsheetMeta ? (
              <section className="flex min-h-[420px] flex-col items-center justify-center rounded-2xl border border-slate-200/90 bg-white px-6 py-14 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                  <FileSpreadsheet className="h-6 w-6" />
                </div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Pilih atau Buat Google Spreadsheet
                </h3>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Pilih salah satu spreadsheet dari daftar Google Drive di sebelah kiri, tempel URL spreadsheet, atau buat file baru untuk mengekspor dan mengimpor data inventaris.
                </p>
              </section>
            ) : (
              <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                {/* Spreadsheet Header & Dynamic Sheet Tab Selector */}
                <div className="border-b border-slate-200/80 p-5 dark:border-slate-800">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-base font-bold text-slate-900 dark:text-white">
                        {spreadsheetMeta.title}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{spreadsheetMeta.spreadsheetId}</span>
                        <span aria-hidden="true">·</span>
                        <span>{spreadsheetMeta.sheets.length} tab</span>
                        {activeSheetMeta && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {sheetRows.length} baris terbaca
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={loadingMeta || loadingRows}
                        onClick={() =>
                          void handleOpenSpreadsheet(
                            spreadsheetMeta.spreadsheetId,
                            selectedSheetTitle,
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${
                            loadingMeta || loadingRows ? 'animate-spin' : ''
                          }`}
                        />
                        <span>Segarkan</span>
                      </button>

                      <a
                        href={spreadsheetMeta.spreadsheetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Buka di Google Sheets</span>
                      </a>
                    </div>
                  </div>

                  {/* Sheet Tabs (Fetched Dynamically from Spreadsheet Metadata) */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 shadow-2xs dark:border-slate-700/80 dark:bg-slate-800/90">
                      {spreadsheetMeta.sheets.map((tab) => {
                        const active = tab.title === selectedSheetTitle;
                        return (
                          <button
                            key={tab.sheetId}
                            type="button"
                            onClick={() => {
                              setSelectedSheetTitle(tab.title);
                              if (accessToken) {
                                void loadSheetData(
                                  accessToken,
                                  spreadsheetMeta.spreadsheetId,
                                  tab.title,
                                );
                              }
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                              active
                                ? 'bg-white text-emerald-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-emerald-300 dark:ring-slate-700'
                                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                            }`}
                          >
                            <Sheet className="h-3.5 w-3.5 opacity-75" />
                            <span>{tab.title}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Action Mode Tabs */}
                    {allowedTabs.length > 0 && (
                      <div
                        role="tablist"
                        aria-label="Mode Google Sheets"
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 shadow-2xs dark:border-slate-700/80 dark:bg-slate-800/90"
                      >
                        {controls.sheetsShowPreviewTab && (
                          <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'preview'}
                            onClick={() => setActiveTab('preview')}
                            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                              activeTab === 'preview'
                                ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                            }`}
                          >
                            Pratinjau Data
                          </button>
                        )}
                        {controls.sheetsShowExportTab && (
                          <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'export'}
                            onClick={() => setActiveTab('export')}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                              activeTab === 'export'
                                ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                            }`}
                          >
                            <ArrowUpFromLine className="h-3.5 w-3.5" />
                            <span>Ekspor ke Sheet</span>
                          </button>
                        )}
                        {controls.sheetsShowImportTab && (
                          <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'import'}
                            onClick={() => setActiveTab('import')}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                              activeTab === 'import'
                                ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                            }`}
                          >
                            <ArrowDownToLine className="h-3.5 w-3.5" />
                            <span>Impor ke Inventa</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Tab Content */}
                {allowedTabs.length === 0 ? (
                  <div className="px-6 py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                    Semua tab aksi Google Sheets (Pratinjau, Ekspor, dan Impor) sedang dinonaktifkan oleh Admin Utama pada Pengaturan Menu Aplikasi.
                  </div>
                ) : activeTab === 'preview' && controls.sheetsShowPreviewTab ? (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/40">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={hasHeaderRow}
                          onChange={(e) => setHasHeaderRow(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600/20"
                        />
                        <span>Gunakan baris 1 sebagai header kolom</span>
                      </label>

                      <div className="relative w-full sm:w-64">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="search"
                          value={previewSearch}
                          onChange={(e) => handleTitleCaseInput(e, setPreviewSearch)}
                          onCompositionEnd={(e) =>
                            handleTitleCaseCompositionEnd(e, setPreviewSearch)
                          }
                          onBlur={() => setPreviewSearch((prev) => toTitleCase(prev))}
                          placeholder="Saring isi tabel sheet..."
                          className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-400"
                        />
                      </div>
                    </div>

                    {loadingRows ? (
                      <div className="px-6 py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                        Membaca sel dari tab &ldquo;{selectedSheetTitle}&rdquo;...
                      </div>
                    ) : sheetRows.length === 0 ? (
                      <div className="px-6 py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                        Tab &ldquo;{selectedSheetTitle}&rdquo; masih kosong. Anda dapat mengekspor data Inventa ke tab ini melalui tab <strong>Ekspor ke Sheet</strong>.
                      </div>
                    ) : (
                      <div className="max-h-[460px] overflow-auto">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            <tr className="border-b border-slate-200 dark:border-slate-700">
                              <th className="w-12 px-3 py-2.5 font-mono text-[11px] font-semibold text-slate-400 dark:text-slate-400">
                                #
                              </th>
                              {headerLabels.map((header, idx) => (
                                <th
                                  key={`h-${idx}`}
                                  className="px-3 py-2.5 font-semibold whitespace-nowrap"
                                >
                                  {header}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {previewDataRows.slice(0, 150).map((row, rowIdx) => (
                              <tr
                                key={`r-${rowIdx}`}
                                className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                              >
                                <td className="px-3 py-2 font-mono text-[11px] text-slate-400 dark:text-slate-400 tabular-nums">
                                  {rowIdx + (hasHeaderRow ? 2 : 1)}
                                </td>
                                {headerLabels.map((_, colIdx) => (
                                  <td
                                    key={`c-${rowIdx}-${colIdx}`}
                                    className="max-w-[240px] truncate px-3 py-2 text-slate-800 dark:text-slate-200"
                                    title={row[colIdx] ?? ''}
                                  >
                                    {row[colIdx] || '—'}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ) : activeTab === 'export' && controls.sheetsShowExportTab ? (
                  <div className="space-y-5 p-5">
                    <div>
                      <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                        Kirim Data Inventaris ke Tab &ldquo;{selectedSheetTitle}&rdquo;
                      </h4>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Pilih cakupan aset Inventa yang akan ditulis ke Google Sheets. Setiap penulisan atau penimpaan data akan meminta konfirmasi terlebih dahulu.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 @[560px]/main:grid-cols-3">
                      <button
                        type="button"
                        onClick={() => setExportDataset('all')}
                        className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                          exportDataset === 'all'
                            ? 'border-blue-600 bg-blue-50/60 dark:border-sky-500 dark:bg-blue-950/30'
                            : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          Semua Barang
                        </p>
                        <p className="mt-1 font-mono text-lg font-bold text-blue-700 tabular-nums dark:text-sky-400">
                          {items.length}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Seluruh data aktif
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setExportDataset('filtered')}
                        className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                          exportDataset === 'filtered'
                            ? 'border-blue-600 bg-blue-50/60 dark:border-sky-500 dark:bg-blue-950/30'
                            : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          Hasil Filter Tabel
                        </p>
                        <p className="mt-1 font-mono text-lg font-bold text-blue-700 tabular-nums dark:text-sky-400">
                          {filteredItems.length}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Sesuai filter &amp; pencarian
                        </p>
                      </button>

                      <button
                        type="button"
                        disabled={selectedItems.length === 0}
                        onClick={() => setExportDataset('selected')}
                        className={`rounded-xl border p-3.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${
                          exportDataset === 'selected'
                            ? 'border-blue-600 bg-blue-50/60 dark:border-sky-500 dark:bg-blue-950/30'
                            : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          Item Terpilih
                        </p>
                        <p className="mt-1 font-mono text-lg font-bold text-blue-700 tabular-nums dark:text-sky-400">
                          {selectedItems.length}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Dicentang di Data Barang
                        </p>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="flex flex-col justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                        <div>
                          <h5 className="text-xs font-semibold text-slate-900 dark:text-white">
                            Timpa &amp; Sinkronkan Tab
                          </h5>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                            Mengosongkan isi tab <strong>{selectedSheetTitle}</strong> lalu menulis header lengkap dan {exportTargetItems.length} baris inventaris dengan format tabel rapi.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={
                            executingMutation ||
                            !activeSheetMeta ||
                            exportTargetItems.length === 0
                          }
                          onClick={() => {
                            if (!activeSheetMeta) return;
                            setPendingMutation({
                              kind: 'overwrite-tab',
                              spreadsheetId: spreadsheetMeta.spreadsheetId,
                              spreadsheetTitle: spreadsheetMeta.title,
                              sheetId: activeSheetMeta.sheetId,
                              sheetTitle: activeSheetMeta.title,
                              datasetLabel: exportDatasetLabel,
                              targetItems: exportTargetItems,
                            });
                          }}
                          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                        >
                          <ArrowUpFromLine className="h-4 w-4" />
                          <span>Timpa Tab ({exportTargetItems.length} baris)</span>
                        </button>
                      </div>

                      <div className="flex flex-col justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                        <div>
                          <h5 className="text-xs font-semibold text-slate-900 dark:text-white">
                            Tambahkan di Bawah (Append)
                          </h5>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                            Mempertahankan data yang sudah ada di tab <strong>{selectedSheetTitle}</strong> dan menyisipkan {exportTargetItems.length} baris inventaris di bagian paling bawah.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={
                            executingMutation ||
                            !activeSheetMeta ||
                            exportTargetItems.length === 0
                          }
                          onClick={() => {
                            if (!activeSheetMeta) return;
                            setPendingMutation({
                              kind: 'append-tab',
                              spreadsheetId: spreadsheetMeta.spreadsheetId,
                              spreadsheetTitle: spreadsheetMeta.title,
                              sheetTitle: activeSheetMeta.title,
                              datasetLabel: exportDatasetLabel,
                              targetItems: exportTargetItems,
                            });
                          }}
                          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          <ArrowUpFromLine className="h-4 w-4" />
                          <span>Tambahkan ({exportTargetItems.length} baris)</span>
                        </button>
                      </div>
                    </div>

                    {/* Auto-Sync Binding Card for Active Tab */}
                    {controls.sheetsAllowAutoSync && (
                      <div className="flex flex-col gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-emerald-900/50 dark:bg-emerald-950/20">
                        <div>
                          <h5 className="text-xs font-semibold text-slate-900 dark:text-white">
                            Sinkronisasi Otomatis Berkelanjutan ke Tab &ldquo;{selectedSheetTitle}&rdquo;
                          </h5>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                            {autoSyncConfig?.enabled &&
                            autoSyncConfig.spreadsheetId === spreadsheetMeta.spreadsheetId &&
                            autoSyncConfig.sheetTitle === selectedSheetTitle
                              ? 'Tab ini aktif menerima pembaruan otomatis setiap kali barang ditambah, diubah, dihapus, atau diimpor di Inventa.'
                              : 'Ikat tab ini sebagai target sinkronisasi otomatis agar seluruh data inventaris selalu mutakhir secara real-time di Google Sheets.'}
                          </p>
                        </div>

                        {autoSyncConfig?.enabled &&
                        autoSyncConfig.spreadsheetId === spreadsheetMeta.spreadsheetId &&
                        autoSyncConfig.sheetTitle === selectedSheetTitle ? (
                          <button
                            type="button"
                            onClick={onDisableAutoSync}
                            className="shrink-0 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                          >
                            Matikan Auto-Sync
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={executingMutation || !activeSheetMeta}
                            onClick={() => {
                              if (!activeSheetMeta) return;
                              setPendingMutation({
                                kind: 'enable-autosync',
                                spreadsheetId: spreadsheetMeta.spreadsheetId,
                                spreadsheetTitle: spreadsheetMeta.title,
                                spreadsheetUrl: spreadsheetMeta.spreadsheetUrl,
                                sheetId: activeSheetMeta.sheetId,
                                sheetTitle: activeSheetMeta.title,
                                totalItems: items.length,
                              });
                            }}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                          >
                            <Repeat className="h-3.5 w-3.5" />
                            <span>Aktifkan Auto-Sync Tab Ini</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : controls.sheetsShowImportTab ? (
                  /* Import Tab */
                  <div className="space-y-5 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                          Pemetaan Kolom &amp; Impor dari &ldquo;{selectedSheetTitle}&rdquo;
                        </h4>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Cocokkan kolom Google Sheets dengan kolom Inventa. Kolom bertanda * wajib tersedia.
                        </p>
                      </div>
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={hasHeaderRow}
                          onChange={(e) => setHasHeaderRow(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600/20"
                        />
                        <span>Baris 1 adalah header</span>
                      </label>
                    </div>

                    {!canCreate && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                        Akun Anda berada pada level <strong>Viewer</strong> (baca saja). Hanya <strong>Operator</strong> atau <strong>Admin</strong> yang dapat mengimpor data ke database inventaris.
                      </div>
                    )}

                    {/* Column Mapping Grid */}
                    <div className="grid grid-cols-1 gap-3 @[540px]/main:grid-cols-2 @[880px]/main:grid-cols-3">
                      {IMPORT_FIELD_LABELS.map((field) => (
                        <div key={field.key}>
                          <label
                            htmlFor={`map-${field.key}`}
                            className="mb-1 block text-[11px] font-medium text-slate-700 dark:text-slate-300"
                          >
                            {field.label}
                            {field.required && (
                              <span className="ml-0.5 text-red-600">*</span>
                            )}
                          </label>
                          <PortalSelectMenu
                            id={`map-${field.key}`}
                            ariaLabel={`Pemetaan kolom ${field.label}`}
                            headerLabel={`Kolom untuk ${field.label}`}
                            leadingIcon={Sheet}
                            fullWidth
                            minMenuWidth={240}
                            value={
                              columnMapping[field.key] === null
                                ? ''
                                : String(columnMapping[field.key])
                            }
                            onChange={(v) => {
                              setColumnMapping((prev) => ({
                                ...prev,
                                [field.key]: v === '' ? null : Number(v),
                              }));
                            }}
                            options={[
                              {
                                value: '',
                                label: '— Tidak Dipetakan —',
                                hint: 'Lewati kolom ini saat impor',
                              },
                              ...headerLabels.map((label, colIdx) => ({
                                value: String(colIdx),
                                label: `${getColumnLetter(colIdx)} · ${label}`,
                                badge: `Kolom ${getColumnLetter(colIdx)}`,
                              })),
                            ]}
                          />
                        </div>
                      ))}
                    </div>

                    {/* Duplicate Strategy & Summary */}
                    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/40">
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Penanganan Nomor Seri (SN) Duplikat
                        </p>
                        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                          <label className="inline-flex cursor-pointer items-center gap-1.5">
                            <input
                              type="radio"
                              name="dup-strategy"
                              checked={duplicateStrategy === 'skip'}
                              onChange={() => setDuplicateStrategy('skip')}
                            />
                            <span>Lewati SN yang sudah ada</span>
                          </label>
                          <label
                            className={`inline-flex items-center gap-1.5 ${
                              canEdit
                                ? 'cursor-pointer'
                                : 'cursor-not-allowed opacity-50'
                            }`}
                          >
                            <input
                              type="radio"
                              name="dup-strategy"
                              disabled={!canEdit}
                              checked={duplicateStrategy === 'update'}
                              onChange={() => setDuplicateStrategy('update')}
                            />
                            <span>Perbarui barang dengan SN sama</span>
                          </label>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                        <span className="text-emerald-700 dark:text-emerald-400">
                          Baru: <strong>{importSummary.toCreateCount}</strong>
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-blue-700 dark:text-sky-400">
                          Perbarui: <strong>{importSummary.toUpdateCount}</strong>
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          Dilewati: <strong>{importSummary.skippedCount}</strong>
                        </span>
                      </div>
                    </div>

                    {/* Validation Preview Table */}
                    {importCandidates.length > 0 && (
                      <div className="max-h-64 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead className="sticky top-0 bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            <tr className="border-b border-slate-200 dark:border-slate-700">
                              <th className="px-3 py-2 font-mono">Baris</th>
                              <th className="px-3 py-2">Validasi</th>
                              <th className="px-3 py-2">Nama Barang</th>
                              <th className="px-3 py-2">Model</th>
                              <th className="px-3 py-2">ID Radio</th>
                              <th className="px-3 py-2">SN Barang</th>
                              <th className="px-3 py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {importCandidates.slice(0, 60).map((cand) => (
                              <tr key={`cand-${cand.rowIndex}`}>
                                <td className="px-3 py-2 font-mono text-slate-400 dark:text-slate-400 tabular-nums">
                                  {cand.rowIndex}
                                </td>
                                <td className="px-3 py-2">
                                  {!cand.valid ? (
                                    <span className="font-medium text-red-600 dark:text-red-400">
                                      {cand.errors.join(', ')}
                                    </span>
                                  ) : cand.existingMatch ? (
                                    <span className="font-medium text-amber-700 dark:text-amber-400">
                                      {duplicateStrategy === 'update' && canEdit
                                        ? 'Akan Diperbarui'
                                        : 'Duplikat SN (Dilewati)'}
                                    </span>
                                  ) : (
                                    <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                      Siap Ditambah
                                    </span>
                                  )}
                                </td>
                                <td className="max-w-[160px] truncate px-3 py-2 text-slate-900 dark:text-white">
                                  {cand.input.namaBarang || '—'}
                                </td>
                                <td className="max-w-[140px] truncate px-3 py-2 text-slate-600 dark:text-slate-300">
                                  {cand.input.modelBarang || '—'}
                                </td>
                                <td className="px-3 py-2 font-mono text-slate-800 dark:text-slate-200">
                                  {cand.input.idRadio || '—'}
                                </td>
                                <td className="px-3 py-2 font-mono text-slate-800 dark:text-slate-200">
                                  {cand.input.snBarang || '—'}
                                </td>
                                <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                                  {cand.input.statusBarang}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={
                          !canCreate ||
                          executingMutation ||
                          importSummary.toCreateCount +
                            importSummary.toUpdateCount ===
                            0
                        }
                        onClick={() =>
                          setPendingMutation({
                            kind: 'import-firestore',
                            spreadsheetTitle: spreadsheetMeta.title,
                            sheetTitle: selectedSheetTitle,
                            toCreateCount: importSummary.toCreateCount,
                            toUpdateCount: importSummary.toUpdateCount,
                            skippedCount: importSummary.skippedCount,
                          })
                        }
                        className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                      >
                        <ArrowDownToLine className="h-4 w-4" />
                        <span>
                          Impor ke Inventa (
                          {importSummary.toCreateCount +
                            importSummary.toUpdateCount}{' '}
                          barang)
                        </span>
                      </button>
                    </div>
                  </div>
                ) : null}
              </section>
            )}
          </div>
        </div>
        </div>
      )}

      {/* Mandatory Confirmation Modal for All Mutating Workspace / Import Operations */}
      {pendingMutation && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sheets-confirm-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <h3
                  id="sheets-confirm-title"
                  className="font-display text-base font-bold text-slate-900 dark:text-white"
                >
                  {pendingMutation.kind === 'create-sheet'
                    ? 'Buat Spreadsheet Baru di Google Drive?'
                    : pendingMutation.kind === 'overwrite-tab'
                      ? 'Timpa Isi Tab Google Sheets?'
                      : pendingMutation.kind === 'append-tab'
                        ? 'Tambahkan Baris ke Google Sheets?'
                        : pendingMutation.kind === 'enable-autosync'
                          ? 'Aktifkan Sinkronisasi Otomatis ke Tab Ini?'
                          : 'Impor Data ke Database Inventa?'}
                </h3>
              </div>
              <button
                type="button"
                disabled={executingMutation}
                onClick={() => setPendingMutation(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup konfirmasi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {pendingMutation.kind === 'create-sheet' && (
                <>
                  <p>
                    Tindakan ini akan membuat file Google Sheets baru bernama{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {pendingMutation.title}
                    </strong>{' '}
                    di Google Drive Anda.
                  </p>
                  <p>
                    Data yang akan ditulis:{' '}
                    <strong>{pendingMutation.datasetLabel}</strong>.
                  </p>
                  {pendingMutation.enableAutoSync && (
                    <p className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                      Sinkronisasi otomatis akan langsung diaktifkan ke spreadsheet baru ini setiap kali ada perubahan data di aplikasi.
                    </p>
                  )}
                </>
              )}

              {pendingMutation.kind === 'enable-autosync' && (
                <>
                  <p>
                    Seluruh isi tab{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {pendingMutation.sheetTitle}
                    </strong>{' '}
                    pada spreadsheet{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {pendingMutation.spreadsheetTitle}
                    </strong>{' '}
                    akan langsung disinkronkan dengan{' '}
                    <strong>{pendingMutation.totalItems} barang</strong> saat ini.
                  </p>
                  <p>
                    Selama fitur ini aktif, setiap penambahan, pengubahan, perubahan status, penghapusan, maupun impor data di Inventa akan otomatis menulis ulang tab ini agar selalu sesuai dengan database aplikasi.
                  </p>
                </>
              )}

              {pendingMutation.kind === 'overwrite-tab' && (
                <>
                  <p>
                    Seluruh sel yang saat ini ada pada tab{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {pendingMutation.sheetTitle}
                    </strong>{' '}
                    di spreadsheet{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {pendingMutation.spreadsheetTitle}
                    </strong>{' '}
                    akan dihapus dan diganti dengan data baru.
                  </p>
                  <p>
                    Data yang akan ditulis:{' '}
                    <strong>{pendingMutation.datasetLabel}</strong>.
                  </p>
                </>
              )}

              {pendingMutation.kind === 'append-tab' && (
                <>
                  <p>
                    Sebanyak{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {pendingMutation.targetItems.length} baris
                    </strong>{' '}
                    dari {pendingMutation.datasetLabel} akan disisipkan di bawah baris terakhir pada tab{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {pendingMutation.sheetTitle}
                    </strong>{' '}
                    ({pendingMutation.spreadsheetTitle}).
                  </p>
                </>
              )}

              {pendingMutation.kind === 'import-firestore' && (
                <>
                  <p>
                    Data dari tab{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {pendingMutation.sheetTitle}
                    </strong>{' '}
                    ({pendingMutation.spreadsheetTitle}) akan ditulis ke database Inventa:
                  </p>
                  <ul className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
                    <li>
                      Barang baru ditambahkan:{' '}
                      <strong>{pendingMutation.toCreateCount}</strong>
                    </li>
                    <li>
                      Barang eksisting diperbarui:{' '}
                      <strong>{pendingMutation.toUpdateCount}</strong>
                    </li>
                    <li>
                      Baris dilewati (duplikat / tidak lengkap):{' '}
                      <strong>{pendingMutation.skippedCount}</strong>
                    </li>
                  </ul>
                </>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={executingMutation}
                onClick={() => setPendingMutation(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={executingMutation}
                onClick={() => void executeConfirmedMutation()}
                className={`rounded-xl px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-60 cursor-pointer ${
                  pendingMutation.kind === 'overwrite-tab'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {executingMutation ? 'Memproses...' : 'Konfirmasi & Lanjutkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
