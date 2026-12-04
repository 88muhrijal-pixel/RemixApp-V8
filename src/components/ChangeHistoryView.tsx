import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  ChevronRight,
  Download,
  History,
  Layers,
  ListChecks,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  auth,
  fetchAllInventoryHistory,
  subscribeToActivityLogs,
} from '../lib/firebase';
import {
  parseLocalDateTimeMs,
  type HistoryFieldChanged,
  type InventoryHistoryEntry,
  type InventoryItem,
} from '../types/inventory';
import { exportHistoryToCsvWithProgress } from '../utils/csvExport';
import {
  DEFAULT_TABLE_ACTION_ITEMS,
  type TableActionMenuItemConfig,
} from '../utils/tableActionsConfig';
import {
  handleTitleCaseCompositionEnd,
  handleTitleCaseInput,
  toTitleCase,
} from '../utils/textCase';
import { useNotification } from './NotificationProvider';
import { OperationProgressBar } from './OperationProgressBar';
import { PageLoadingScreen } from './PageLoadingScreen';
import { StatusIndicator } from './StatusIndicator';
import {
  getTableActionButtonHoverTone,
  renderTableActionIcon,
} from './TableActionsModal';
import { PortalSelectMenu } from './TableMenuControls';

type ChangeTypeFilter = 'semua' | HistoryFieldChanged;
type HistoryViewMode = 'timeline' | 'by-item';

interface ChangeHistoryViewProps {
  userId?: string;
  isAdmin?: boolean;
  isPrimaryAdmin?: boolean;
  canViewData?: boolean;
  items: InventoryItem[];
  loadingItems: boolean;
  selectedItemId: string;
  onChangeSelectedItemId: (itemId: string) => void;
  onOpenItemDetail: (item: InventoryItem) => void;
  onOpenInventoryTable: () => void;
  tableActions?: TableActionMenuItemConfig[];
  onPreviewImage?: (item: InventoryItem) => void;
}

const CHANGE_TYPE_TABS: Array<{ id: ChangeTypeFilter; label: string }> = [
  { id: 'semua', label: 'Semua' },
  { id: 'dibuat', label: 'Pencatatan Awal' },
  { id: 'statusBarang', label: 'Status' },
  { id: 'pengguna', label: 'Pengguna' },
  { id: 'keduanya', label: 'Pengguna & Status' },
  { id: 'dataBarang', label: 'Data & Stok' },
  { id: 'dihapus', label: 'Penghapusan' },
];

function describeFieldLabel(field: HistoryFieldChanged): string {
  if (field === 'dibuat') return 'Pencatatan Awal';
  if (field === 'dihapus') return 'Penghapusan Barang';
  if (field === 'keduanya') return 'Pengguna & Status';
  if (field === 'pengguna') return 'Perubahan Pengguna';
  if (field === 'dataBarang') return 'Perubahan Data & Stok';
  return 'Perubahan Status';
}

function formatEntryTime(entry: InventoryHistoryEntry): string {
  if (!entry.createdAt || typeof entry.createdAt.toDate !== 'function') {
    return '';
  }
  return entry.createdAt.toDate().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getActorKey(changedBy: string, changedByEmail: string): string {
  const email = changedByEmail.trim().toLowerCase();
  if (email) return `email:${email}`;
  return `name:${changedBy.trim().toLowerCase()}`;
}

export function ChangeHistoryView({
  userId,
  isAdmin = false,
  canViewData = true,
  items,
  loadingItems,
  selectedItemId,
  onChangeSelectedItemId,
  onOpenItemDetail,
  onOpenInventoryTable,
  tableActions,
  onPreviewImage,
}: ChangeHistoryViewProps) {
  const { notifySuccess, notifyError } = useNotification();
  const effectiveActions = (tableActions ?? DEFAULT_TABLE_ACTION_ITEMS).filter(
    (act) => {
      if (!act.visible) return false;
      if (act.id === 'edit' || act.id === 'delete') return false;
      if (act.id === 'photo' && !onPreviewImage) return false;
      return true;
    },
  );
  const [legacyEntries, setLegacyEntries] = useState<InventoryHistoryEntry[]>([]);
  const [realTimeEntries, setRealTimeEntries] = useState<InventoryHistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);

  const [viewMode, setViewMode] = useState<HistoryViewMode>('timeline');
  const [searchTerm, setSearchTerm] = useState('');
  const [changeType, setChangeType] = useState<ChangeTypeFilter>('semua');
  const [selectedActor, setSelectedActor] = useState<string>('');
  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);

  const itemsById = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const item of items) {
      map.set(item.id, item);
    }
    return map;
  }, [items]);

  // Real-time activity logs listener (persists deleted item logs & live updates)
  useEffect(() => {
    if (!userId || !auth.currentUser || !canViewData) {
      setRealTimeEntries([]);
      setLoadingHistory(false);
      return;
    }
    const unsubscribe = subscribeToActivityLogs(
      userId,
      isAdmin,
      (incoming) => {
        setRealTimeEntries(incoming);
        setLoadingHistory(false);
      },
      () => {
        // fallback handled by fetchAllInventoryHistory
      },
    );
    return () => unsubscribe();
  }, [userId, isAdmin, canViewData]);

  const loadHistory = useCallback(async () => {
    if (loadingItems || !userId || !auth.currentUser || !canViewData) return;

    setLoadingHistory(true);
    try {
      const loaded = await fetchAllInventoryHistory(items, {
        ownerId: userId,
        isAdmin,
      });
      setLegacyEntries(loaded);
    } catch (err) {
      notifyError(
        'Gagal Memuat Riwayat',
        err instanceof Error
          ? err.message
          : 'Gagal memuat riwayat perubahan inventaris.',
      );
    } finally {
      setLoadingHistory(false);
    }
  }, [items, loadingItems, userId, isAdmin, canViewData, notifyError]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory, refreshTick]);

  const entries = useMemo(() => {
    const merged = new Map<string, InventoryHistoryEntry>();
    for (const entry of legacyEntries) {
      merged.set(entry.id, entry);
    }
    for (const entry of realTimeEntries) {
      const existing = merged.get(entry.id);
      merged.set(
        entry.id,
        existing
          ? {
              ...existing,
              ...entry,
              createdAt: entry.createdAt ?? existing.createdAt,
            }
          : entry,
      );
    }
    return Array.from(merged.values()).sort((a, b) => {
      const msA = a.createdAt?.toMillis?.() ?? 0;
      const msB = b.createdAt?.toMillis?.() ?? 0;
      if (msB !== msA) return msB - msA;
      return parseLocalDateTimeMs(b.tanggal) - parseLocalDateTimeMs(a.tanggal);
    });
  }, [legacyEntries, realTimeEntries]);

  const enrichedEntries = useMemo(() => {
    return entries.map((entry) => {
      const item = itemsById.get(entry.itemId);
      const actorKey = getActorKey(entry.changedBy, entry.changedByEmail);
      const isDeleted =
        Boolean(entry.isDeletedItem) ||
        entry.fieldChanged === 'dihapus' ||
        !item;
      return {
        ...entry,
        item,
        isDeleted,
        actorKey,
        namaBarang: item?.namaBarang ?? entry.itemName ?? 'Aset Inventaris',
        modelBarang: item?.modelBarang ?? entry.itemModel ?? '',
        snBarang: item?.snBarang ?? entry.itemSn ?? entry.itemId,
      };
    });
  }, [entries, itemsById]);

  const actorOptions = useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; email: string; count: number }
    >();
    for (const entry of enrichedEntries) {
      if (!entry.changedBy && !entry.changedByEmail) continue;
      const existing = map.get(entry.actorKey);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(entry.actorKey, {
          key: entry.actorKey,
          label: entry.changedBy || entry.changedByEmail || 'Sistem',
          email: entry.changedByEmail,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [enrichedEntries]);

  const stats = useMemo(() => {
    const total = enrichedEntries.length;
    const penggunaCount = enrichedEntries.filter(
      (e) => e.fieldChanged === 'pengguna' || e.fieldChanged === 'keduanya',
    ).length;
    const statusCount = enrichedEntries.filter(
      (e) => e.fieldChanged === 'statusBarang' || e.fieldChanged === 'keduanya',
    ).length;
    const deletedCount = enrichedEntries.filter(
      (e) => e.fieldChanged === 'dihapus',
    ).length;
    const uniqueActors = actorOptions.length;
    return { total, penggunaCount, statusCount, deletedCount, uniqueActors };
  }, [enrichedEntries, actorOptions]);

  const filteredEntries = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return enrichedEntries.filter((entry) => {
      if (selectedItemId && entry.itemId !== selectedItemId) return false;
      if (selectedActor && entry.actorKey !== selectedActor) return false;
      if (changeType !== 'semua' && entry.fieldChanged !== changeType) {
        return false;
      }
      if (!term) return true;

      const haystack = [
        entry.namaBarang,
        entry.modelBarang,
        entry.snBarang,
        entry.previousPengguna,
        entry.newPengguna,
        entry.previousStatus,
        entry.newStatus,
        entry.changedBy,
        entry.changedByEmail,
        entry.changedByUid ?? '',
        entry.changeSummary ?? '',
        entry.tanggal,
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(term);
    });
  }, [enrichedEntries, selectedItemId, selectedActor, changeType, searchTerm]);

  const itemAuditRows = useMemo(() => {
    const entriesByItem = new Map<string, typeof enrichedEntries>();
    for (const entry of enrichedEntries) {
      const list = entriesByItem.get(entry.itemId) ?? [];
      list.push(entry);
      entriesByItem.set(entry.itemId, list);
    }

    const term = searchTerm.trim().toLowerCase();

    return items
      .map((item) => {
        const itemEntries = entriesByItem.get(item.id) ?? [];
        const latestEntry = itemEntries[0];
        const latestStatusEntry = itemEntries.find(
          (e) =>
            e.fieldChanged === 'statusBarang' ||
            e.fieldChanged === 'keduanya' ||
            e.fieldChanged === 'dibuat',
        );

        const lastStatusChangedBy =
          item.lastStatusChangedBy || latestStatusEntry?.changedBy || 'Belum tercatat';
        const lastStatusChangedByEmail =
          item.lastStatusChangedByEmail || latestStatusEntry?.changedByEmail || '';
        const lastStatusAt =
          item.lastStatusChangedAt ||
          (latestStatusEntry
            ? `${latestStatusEntry.tanggal}${
                formatEntryTime(latestStatusEntry)
                  ? ` ${formatEntryTime(latestStatusEntry)}`
                  : ''
              }`
            : item.tanggal);
        const lastStatusTransition =
          latestStatusEntry && latestStatusEntry.previousStatus
            ? `${latestStatusEntry.previousStatus} → ${latestStatusEntry.newStatus}`
            : `Status awal: ${item.statusBarang}`;

        const lastActionBy =
          item.lastActionBy || latestEntry?.changedBy || lastStatusChangedBy;
        const lastActionByEmail =
          item.lastActionByEmail || latestEntry?.changedByEmail || lastStatusChangedByEmail;
        const lastActionLabel =
          item.lastActionLabel ||
          (latestEntry
            ? latestEntry.changeSummary || describeFieldLabel(latestEntry.fieldChanged)
            : 'Pencatatan Awal');
        const lastActionAt = latestEntry
          ? `${latestEntry.tanggal}${
              formatEntryTime(latestEntry) ? ` ${formatEntryTime(latestEntry)}` : ''
            }`
          : item.tanggal;

        const statusActorKey = getActorKey(
          lastStatusChangedBy,
          lastStatusChangedByEmail,
        );
        const actionActorKey = getActorKey(lastActionBy, lastActionByEmail);

        return {
          item,
          lastStatusChangedBy,
          lastStatusChangedByEmail,
          lastStatusAt,
          lastStatusTransition,
          lastActionBy,
          lastActionByEmail,
          lastActionLabel,
          lastActionAt,
          statusActorKey,
          actionActorKey,
          totalActions: itemEntries.length,
        };
      })
      .filter((row) => {
        if (selectedItemId && row.item.id !== selectedItemId) return false;
        if (
          selectedActor &&
          row.statusActorKey !== selectedActor &&
          row.actionActorKey !== selectedActor
        ) {
          return false;
        }
        if (!term) return true;
        const haystack = [
          row.item.namaBarang,
          row.item.modelBarang,
          row.item.snBarang,
          row.item.statusBarang,
          row.lastStatusChangedBy,
          row.lastStatusChangedByEmail,
          row.lastActionBy,
          row.lastActionByEmail,
          row.lastActionLabel,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(term);
      });
  }, [items, enrichedEntries, selectedItemId, selectedActor, searchTerm]);

  const selectedItem = selectedItemId ? itemsById.get(selectedItemId) : undefined;
  const selectedItemAudit = useMemo(() => {
    if (!selectedItem) return null;
    return itemAuditRows.find((r) => r.item.id === selectedItem.id) ?? null;
  }, [selectedItem, itemAuditRows]);

  const hasActiveFilters =
    searchTerm.trim().length > 0 ||
    changeType !== 'semua' ||
    selectedItemId !== '' ||
    selectedActor !== '';

  const handleResetFilters = () => {
    setSearchTerm('');
    setChangeType('semua');
    setSelectedActor('');
    onChangeSelectedItemId('');
  };

  const isBusy = loadingItems || loadingHistory;

  const handleExportHistoryCsv = async () => {
    if (exportingCsv || filteredEntries.length === 0) return;
    setExportingCsv(true);
    setExportProgress(10);
    try {
      await exportHistoryToCsvWithProgress(filteredEntries, (pct) => {
        setExportProgress(pct);
      });
      notifySuccess(
        'Ekspor CSV Selesai!',
        `Log riwayat perubahan (${filteredEntries.length} catatan) berhasil diunduh ke format CSV.`,
      );
    } catch (err) {
      notifyError(
        'Gagal Ekspor Riwayat',
        err instanceof Error
          ? err.message
          : 'Gagal mengekspor riwayat perubahan ke CSV.',
      );
    } finally {
      setExportingCsv(false);
      setExportProgress(0);
    }
  };

  const renderSyncedItemActions = (
    item: InventoryItem,
    keyPrefix: string,
    mode: 'by-item' | 'timeline',
    totalActions?: number,
  ) => (
    <div className="inline-flex items-center gap-0.5">
      {effectiveActions.map((act) => {
        const isHistoryFiltered = mode === 'timeline' && selectedItemId === item.id;
        const handleClick = () => {
          if (act.id === 'photo') {
            onPreviewImage?.(item);
          } else if (act.id === 'qr') {
            onOpenItemDetail(item);
          } else if (act.id === 'history') {
            if (mode === 'by-item') {
              onChangeSelectedItemId(item.id);
              setViewMode('timeline');
            } else {
              onChangeSelectedItemId(isHistoryFiltered ? '' : item.id);
            }
          }
        };
        const titleText =
          act.id === 'history'
            ? mode === 'by-item'
              ? `Lihat Log (${totalActions ?? 0})`
              : isHistoryFiltered
                ? 'Tampilkan semua aset'
                : 'Filter log aset ini'
            : act.label;
        return (
          <button
            key={`${keyPrefix}-${item.id}-${act.id}`}
            type="button"
            onClick={handleClick}
            title={titleText}
            aria-label={`${titleText} ${item.namaBarang}`}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors cursor-pointer ${
              act.id === 'history' && isHistoryFiltered
                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                : `text-slate-500 dark:text-slate-400 ${getTableActionButtonHoverTone(act.id)}`
            }`}
          >
            {renderTableActionIcon(act.id, 'h-4 w-4')}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Audit Summary Cards */}
      <section
        aria-label="Ringkasan riwayat perubahan"
        className="grid grid-cols-1 gap-3.5 @[480px]/main:grid-cols-2 @[840px]/main:grid-cols-3 @[1180px]/main:grid-cols-5"
      >
        <div className="flex items-start justify-between rounded-2xl border border-slate-200/90 bg-white p-4.5 shadow-xs transition-all hover:shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="min-w-0 flex-1">
            <span className="inline-flex rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Total Catatan
            </span>
            <p className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white sm:text-3xl">
              {stats.total}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Seluruh log audit inventaris
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <Layers className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-start justify-between rounded-2xl border border-amber-200/80 bg-white p-4.5 shadow-xs transition-all hover:shadow-sm dark:border-amber-900/40 dark:bg-slate-900">
          <div className="min-w-0 flex-1">
            <span className="inline-flex rounded-lg bg-amber-50 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              Perubahan Status
            </span>
            <p className="mt-2 font-display text-2xl font-bold tracking-tight text-amber-600 tabular-nums dark:text-amber-400 sm:text-3xl">
              {stats.statusCount}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Pembaruan kondisi fisik aset
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <Activity className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-start justify-between rounded-2xl border border-blue-200/80 bg-white p-4.5 shadow-xs transition-all hover:shadow-sm dark:border-blue-900/40 dark:bg-slate-900">
          <div className="min-w-0 flex-1">
            <span className="inline-flex rounded-lg bg-blue-50 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
              Mutasi Pengguna
            </span>
            <p className="mt-2 font-display text-2xl font-bold tracking-tight text-blue-600 tabular-nums dark:text-blue-400 sm:text-3xl">
              {stats.penggunaCount}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Serah terima / alih penugasan
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
            <Users className="h-5 w-5" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setViewMode('timeline');
            setChangeType((prev) => (prev === 'dihapus' ? 'semua' : 'dihapus'));
          }}
          className="flex items-start justify-between rounded-2xl border border-rose-200/80 bg-white p-4.5 text-left shadow-xs transition-all hover:shadow-sm cursor-pointer dark:border-rose-900/40 dark:bg-slate-900"
        >
          <div className="min-w-0 flex-1">
            <span className="inline-flex rounded-lg bg-rose-50 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
              Riwayat Penghapusan
            </span>
            <p className="mt-2 font-display text-2xl font-bold tracking-tight text-rose-600 tabular-nums dark:text-rose-400 sm:text-3xl">
              {stats.deletedCount}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Audit pelaku penghapusan data
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
            <Trash2 className="h-5 w-5" />
          </div>
        </button>

        <div className="flex items-start justify-between rounded-2xl border border-emerald-200/80 bg-white p-4.5 shadow-xs transition-all hover:shadow-sm dark:border-emerald-900/40 dark:bg-slate-900">
          <div className="min-w-0 flex-1">
            <span className="inline-flex rounded-lg bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              Pelaku Aksi Tercatat
            </span>
            <p className="mt-2 font-display text-2xl font-bold tracking-tight text-emerald-600 tabular-nums dark:text-emerald-400 sm:text-3xl">
              {stats.uniqueActors}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Petugas aktif di log audit
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
        </div>
      </section>

      {/* Main Audit Panel */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:px-5 @[900px]/main:flex-row @[900px]/main:items-center @[900px]/main:justify-between dark:border-slate-800">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Log Riwayat &amp; Pelacakan Aksi Pengguna
              </h2>
              <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                · {viewMode === 'timeline' ? `${filteredEntries.length} catatan` : `${itemAuditRows.length} barang`}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Melacak siapa petugas yang mendaftarkan, mengubah status terakhir, memindahkan pengguna, memperbarui data, hingga menghapus barang.
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            {/* View Mode Toggle */}
            <div
              role="tablist"
              aria-label="Mode tampilan audit"
              className="flex items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 shadow-2xs dark:border-slate-700/80 dark:bg-slate-800/90"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'timeline'}
                onClick={() => setViewMode('timeline')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'timeline'
                    ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                <span>Log Kronologis</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'by-item'}
                onClick={() => setViewMode('by-item')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'by-item'
                    ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                }`}
              >
                <ListChecks className="h-3.5 w-3.5" />
                <span>Pengubah Status per Barang</span>
              </button>
            </div>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => setRefreshTick((t) => t + 1)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
            <button
              type="button"
              disabled={filteredEntries.length === 0 || exportingCsv}
              onClick={handleExportHistoryCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {exportingCsv
                  ? `Mengekspor (${exportProgress}%)...`
                  : 'Ekspor CSV'}
              </span>
            </button>
          </div>
        </div>

        <OperationProgressBar
          active={exportingCsv || isBusy}
          variant="inline"
          tone={exportingCsv ? 'mint' : 'blue'}
          progress={exportingCsv ? exportProgress : null}
          label={
            exportingCsv
              ? `Mengekspor ${filteredEntries.length} catatan riwayat ke CSV...`
              : 'Menyinkronkan riwayat perubahan & pelacakan pengguna...'
          }
        />

        {/* Filter Bar */}
        <div className="no-print space-y-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3.5 sm:px-5 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex flex-col gap-3 @[1080px]/main:flex-row @[1080px]/main:items-center @[1080px]/main:justify-between">
            <div className="flex min-w-0 flex-1 flex-col gap-2.5 @[560px]/main:flex-row @[560px]/main:flex-wrap @[560px]/main:items-center">
              <div className="relative w-full flex-1 @[1080px]/main:min-w-[190px] @[1080px]/main:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => handleTitleCaseInput(e, setSearchTerm)}
                  onCompositionEnd={(e) =>
                    handleTitleCaseCompositionEnd(e, setSearchTerm)
                  }
                  onBlur={() => setSearchTerm((prev) => toTitleCase(prev))}
                  placeholder="Cari barang, SN, petugas, email, aksi..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400"
                />
              </div>

              <div className="w-full @[560px]/main:w-56">
                <PortalSelectMenu
                  id="history-item-filter"
                  ariaLabel="Filter berdasarkan barang"
                  headerLabel="Filter Unit Barang"
                  leadingIcon={Layers}
                  fullWidth
                  minMenuWidth={280}
                  value={selectedItemId}
                  onChange={onChangeSelectedItemId}
                  options={[
                    {
                      value: '',
                      label: `Semua Barang (${items.length})`,
                      shortLabel: `Semua Barang (${items.length})`,
                      hint: 'Tampilkan riwayat seluruh perangkat',
                      Icon: Layers,
                    },
                    ...items.map((item) => ({
                      value: item.id,
                      label: item.namaBarang,
                      shortLabel: `${item.namaBarang} (${item.snBarang})`,
                      hint: `SN: ${item.snBarang} · ${item.statusBarang}`,
                      badge: item.statusBarang,
                    })),
                  ]}
                />
              </div>

              <div className="w-full @[560px]/main:w-56">
                <PortalSelectMenu
                  id="history-actor-filter"
                  ariaLabel="Filter berdasarkan pelaku aksi"
                  headerLabel="Filter Petugas"
                  leadingIcon={Users}
                  fullWidth
                  minMenuWidth={260}
                  value={selectedActor}
                  onChange={setSelectedActor}
                  options={[
                    {
                      value: '',
                      label: `Semua Petugas (${actorOptions.length})`,
                      shortLabel: `Semua Petugas (${actorOptions.length})`,
                      hint: 'Tampilkan aksi seluruh pengguna',
                      Icon: Users,
                    },
                    ...actorOptions.map((actor) => ({
                      value: actor.key,
                      label: actor.label,
                      badge: `${actor.count} aksi`,
                      Icon: UserCheck,
                    })),
                  ]}
                />
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 sm:w-auto whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Filter</span>
                </button>
              )}
            </div>

            {viewMode === 'timeline' && (
              <div
                role="tablist"
                aria-label="Filter jenis perubahan"
                className="flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 shadow-2xs dark:border-slate-700/80 dark:bg-slate-800/90"
              >
                {CHANGE_TYPE_TABS.map((tabItem) => {
                  const selected = changeType === tabItem.id;
                  return (
                    <button
                      key={tabItem.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setChangeType(tabItem.id)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                        selected
                          ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                          : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                      }`}
                    >
                      {tabItem.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {selectedItem && (
            <div className="flex flex-col gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-950 sm:flex-row sm:items-center sm:justify-between dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-200">
              <div className="space-y-0.5">
                <p>
                  Menampilkan audit khusus untuk{' '}
                  <strong className="font-semibold">{selectedItem.namaBarang}</strong>{' '}
                  <span className="font-mono text-[11px] text-blue-800 dark:text-blue-300">
                    ({selectedItem.snBarang})
                  </span>
                </p>
                {selectedItemAudit && (
                  <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-blue-900 dark:text-blue-300">
                    <UserCheck className="h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
                    <span>Pengubah status terakhir:</span>
                    <strong>{selectedItemAudit.lastStatusChangedBy}</strong>
                    {selectedItemAudit.lastStatusChangedByEmail && (
                      <span className="font-mono text-blue-800 dark:text-blue-300">
                        ({selectedItemAudit.lastStatusChangedByEmail})
                      </span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {selectedItemAudit.lastStatusAt}
                    </span>
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenItemDetail(selectedItem)}
                  className="font-medium text-blue-800 hover:underline whitespace-nowrap cursor-pointer dark:text-blue-300"
                >
                  Buka Detail &amp; QR
                </button>
                <span className="text-blue-300 dark:text-blue-700" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => onChangeSelectedItemId('')}
                  className="font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap cursor-pointer dark:text-slate-300 dark:hover:text-white"
                >
                  Tampilkan Semua
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Loading / Empty / Content States */}
        {isBusy ? (
          <div className="p-4">
            <PageLoadingScreen
              inline
              variant="segments"
              message="Memuat riwayat perubahan..."
              submessage="Mengumpulkan catatan audit aset dan pelacakan petugas"
            />
          </div>
        ) : items.length === 0 && enrichedEntries.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <History className="h-5 w-5" />
            </div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Belum Ada Data Riwayat Perubahan
            </h3>
            <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
              Tambahkan barang inventaris terlebih dahulu agar setiap pendaftaran, perubahan status, pengalihan pengguna, dan pembaruan data tercatat di sini.
            </p>
            <button
              type="button"
              onClick={onOpenInventoryTable}
              className="mt-4 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Buka Daftar Inventaris
            </button>
          </div>
        ) : viewMode === 'by-item' ? (
          itemAuditRows.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Tidak ada data barang yang cocok dengan filter pelacakan saat ini.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-2.5 text-xs font-medium text-blue-700 hover:underline cursor-pointer dark:text-blue-400"
                >
                  Reset semua filter riwayat
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile By-Item Audit Cards */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800 @[740px]/main:hidden print:hidden">
                {itemAuditRows.map((row) => (
                  <article key={`audit-m-${row.item.id}`} className="space-y-3 p-4 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate dark:text-white">
                          {row.item.namaBarang}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {row.item.snBarang}
                        </p>
                      </div>
                      <StatusIndicator status={row.item.statusBarang} />
                    </div>

                    <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/60">
                      <div>
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Pengubah Status Terakhir
                        </p>
                        <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                          {row.lastStatusChangedBy}
                        </p>
                        <p className="font-mono text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                          {row.lastStatusChangedByEmail ? `${row.lastStatusChangedByEmail} · ` : ''}
                          {row.lastStatusAt}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                          {row.lastStatusTransition}
                        </p>
                      </div>
                      <div className="border-t border-slate-200/70 pt-2 dark:border-slate-800">
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Aksi Terakhir Tercatat
                        </p>
                        <p className="mt-0.5 text-slate-800 dark:text-slate-200">{row.lastActionLabel}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Oleh <strong>{row.lastActionBy}</strong> ·{' '}
                          <span className="font-mono tabular-nums">{row.lastActionAt}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        {row.totalActions} catatan riwayat
                      </span>
                      {effectiveActions.length > 0 &&
                        renderSyncedItemActions(
                          row.item,
                          'audit-m-act',
                          'by-item',
                          row.totalActions,
                        )}
                    </div>
                  </article>
                ))}
              </div>

              {/* Desktop By-Item Audit Table */}
              <div className="hidden overflow-x-auto @[740px]/main:block print:block">
                <table className="w-full border-separate border-spacing-0 text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 font-semibold text-slate-600 [&>th]:border-b [&>th]:border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:[&>th]:border-slate-800">
                      <th className="px-4 py-3 whitespace-nowrap @[920px]/main:px-5">Barang &amp; SN</th>
                      <th className="px-4 py-3 whitespace-nowrap">Status Saat Ini</th>
                      <th className="px-4 py-3">Pengubah Status Terakhir</th>
                      <th className="px-4 py-3">Aksi Terakhir &amp; Pelaku</th>
                      {effectiveActions.length > 0 && (
                        <th className="no-print px-4 py-3 text-right whitespace-nowrap @[920px]/main:px-5">
                          <span>Aksi</span>
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="[&>tr:not(:last-child)>td]:border-b [&>tr:not(:last-child)>td]:border-slate-100 dark:[&>tr:not(:last-child)>td]:border-slate-800">
                    {itemAuditRows.map((row) => (
                      <tr
                        key={`audit-d-${row.item.id}`}
                        className="relative transition-[transform,box-shadow,background-color] duration-200 ease-out hover:z-[5] hover:-translate-y-0.5 hover:bg-white hover:shadow-[0_6px_18px_-4px_rgba(15,23,42,0.12),0_2px_6px_-2px_rgba(15,23,42,0.06)] dark:hover:bg-slate-800/90 dark:hover:shadow-[0_8px_20px_-4px_rgba(0,0,0,0.45)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                      >
                        <td className="px-4 py-3.5 align-top @[920px]/main:px-5">
                          <button
                            type="button"
                            onClick={() => onOpenItemDetail(row.item)}
                            className="group text-left cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-900 group-hover:text-blue-700 dark:text-white dark:group-hover:text-blue-400">
                              <span>{row.item.namaBarang}</span>
                              <ChevronRight className="no-print h-3.5 w-3.5 text-slate-300 opacity-0 transition-opacity group-hover:opacity-100 dark:text-slate-400" />
                            </span>
                            <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {row.item.snBarang} · {row.item.modelBarang}
                            </p>
                          </button>
                        </td>

                        <td className="px-4 py-3.5 align-top whitespace-nowrap">
                          <StatusIndicator status={row.item.statusBarang} />
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <div className="flex items-start gap-2">
                            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                            <div>
                              <button
                                type="button"
                                onClick={() => setSelectedActor(row.statusActorKey)}
                                className="font-semibold text-slate-900 hover:text-blue-700 hover:underline cursor-pointer dark:text-white dark:hover:text-blue-400"
                                title="Filter riwayat oleh petugas ini"
                              >
                                {row.lastStatusChangedBy}
                              </button>
                              {row.lastStatusChangedByEmail && (
                                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                  {row.lastStatusChangedByEmail}
                                </p>
                              )}
                              <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                                {row.lastStatusTransition} ·{' '}
                                <span className="font-mono text-slate-500 tabular-nums dark:text-slate-400">
                                  {row.lastStatusAt}
                                </span>
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5 align-top text-slate-600 dark:text-slate-300">
                          <p className="font-medium text-slate-800 dark:text-slate-200">{row.lastActionLabel}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            Oleh{' '}
                            <button
                              type="button"
                              onClick={() => setSelectedActor(row.actionActorKey)}
                              className="font-medium text-slate-700 hover:text-blue-700 hover:underline cursor-pointer dark:text-slate-300 dark:hover:text-blue-400"
                            >
                              {row.lastActionBy}
                            </button>{' '}
                            · <span className="font-mono tabular-nums">{row.lastActionAt}</span>
                          </p>
                        </td>

                        {effectiveActions.length > 0 && (
                          <td className="no-print px-4 py-3.5 align-top text-right whitespace-nowrap @[920px]/main:px-5">
                            {renderSyncedItemActions(
                              row.item,
                              'audit-d-act',
                              'by-item',
                              row.totalActions,
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )
        ) : filteredEntries.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              Tidak ada catatan riwayat yang cocok dengan filter saat ini.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-2.5 text-xs font-medium text-blue-700 hover:underline cursor-pointer dark:text-blue-400"
              >
                Reset semua filter riwayat
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Compact Timeline Cards (narrow viewports & split-screen panes) */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800 @[740px]/main:hidden print:hidden">
              {filteredEntries.map((entry) => {
                const timeStr = formatEntryTime(entry);
                const showPenggunaChange =
                  entry.fieldChanged === 'pengguna' ||
                  entry.fieldChanged === 'keduanya';
                const showStatusChange =
                  entry.fieldChanged === 'statusBarang' ||
                  entry.fieldChanged === 'keduanya';

                return (
                  <article
                    key={`mobile-${entry.itemId}-${entry.id}`}
                    className={`space-y-2.5 p-4 text-xs ${
                      entry.fieldChanged === 'dihapus'
                        ? 'bg-rose-50/35 dark:bg-rose-950/15'
                        : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold ${
                          entry.fieldChanged === 'dibuat'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : entry.fieldChanged === 'dihapus'
                              ? 'text-rose-700 dark:text-rose-400'
                              : entry.fieldChanged === 'keduanya'
                                ? 'text-blue-700 dark:text-blue-400'
                                : entry.fieldChanged === 'pengguna'
                                  ? 'text-slate-900 dark:text-white'
                                  : entry.fieldChanged === 'dataBarang'
                                    ? 'text-indigo-700 dark:text-indigo-400'
                                    : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {entry.fieldChanged === 'dihapus' && (
                          <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        {describeFieldLabel(entry.fieldChanged)}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        {entry.tanggal}
                        {timeStr ? ` · ${timeStr}` : ''}
                      </span>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {entry.namaBarang}
                        </p>
                        {entry.isDeleted && (
                          <span className="inline-flex rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                            Dihapus Permanen
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {entry.snBarang}
                        {entry.modelBarang ? ` · ${entry.modelBarang}` : ''}
                      </p>
                    </div>

                    <div
                      className={`rounded-xl border p-2.5 ${
                        entry.fieldChanged === 'dihapus'
                          ? 'border-rose-200/80 bg-rose-50/70 text-rose-950 dark:border-rose-900/50 dark:bg-rose-950/35 dark:text-rose-100'
                          : 'border-slate-100 bg-slate-50/70 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300'
                      }`}
                    >
                      {entry.fieldChanged === 'dibuat' ? (
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-slate-500 dark:text-slate-400">Status awal:</span>
                            <StatusIndicator status={entry.newStatus} />
                          </div>
                          <p>
                            <span className="text-slate-500 dark:text-slate-400">Pengguna: </span>
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {entry.newPengguna || 'Belum ditugaskan'}
                            </span>
                          </p>
                        </div>
                      ) : entry.fieldChanged === 'dihapus' ? (
                        <div className="space-y-1">
                          <p className="font-medium">
                            {entry.changeSummary || 'Barang dihapus dari inventaris'}
                          </p>
                          {(entry.previousStatus || entry.previousPengguna) && (
                            <p className="text-[11px] text-rose-800/80 dark:text-rose-200/80">
                              {entry.previousStatus ? `Status terakhir: ${entry.previousStatus}` : ''}
                              {entry.previousStatus && entry.previousPengguna ? ' · ' : ''}
                              {entry.previousPengguna ? `Pengguna terakhir: ${entry.previousPengguna}` : ''}
                            </p>
                          )}
                        </div>
                      ) : entry.fieldChanged === 'dataBarang' ? (
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          {entry.changeSummary || 'Pembaruan rincian data atau stok barang'}
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {showPenggunaChange && (
                            <p className="flex flex-wrap items-center gap-1.5">
                              <span className="text-slate-500 dark:text-slate-400">Pengguna:</span>
                              <span className="text-slate-600 dark:text-slate-300">
                                {entry.previousPengguna || 'Belum ditugaskan'}
                              </span>
                              <ArrowRight
                                className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-400"
                                aria-hidden="true"
                              />
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {entry.newPengguna || 'Belum ditugaskan'}
                              </span>
                            </p>
                          )}
                          {showStatusChange && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-slate-500 dark:text-slate-400">Status:</span>
                              <span className="text-slate-600 dark:text-slate-300">{entry.previousStatus || '—'}</span>
                              <ArrowRight
                                className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-400"
                                aria-hidden="true"
                              />
                              <StatusIndicator status={entry.newStatus} />
                            </div>
                          )}
                          {entry.changeSummary && !showPenggunaChange && !showStatusChange && (
                            <p className="text-[11px] text-slate-600 dark:text-slate-400">{entry.changeSummary}</p>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setSelectedActor(entry.actorKey)}
                        className="text-left text-[11px] text-slate-500 hover:text-blue-700 cursor-pointer dark:text-slate-400 dark:hover:text-blue-400"
                      >
                        {entry.fieldChanged === 'dihapus' ? 'Dihapus oleh: ' : 'Pelaku aksi: '}
                        <strong className="font-semibold text-slate-800 dark:text-slate-100">
                          {entry.changedBy || 'Sistem'}
                        </strong>
                        {entry.changedByEmail && entry.changedByEmail !== entry.changedBy
                          ? ` (${entry.changedByEmail})`
                          : ''}
                      </button>
                      {entry.item && effectiveActions.length > 0 && (
                        renderSyncedItemActions(
                          entry.item,
                          `tl-m-act-${entry.id}`,
                          'timeline',
                        )
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Tablet & Desktop Table (@[740px]/main+) */}
            <div className="hidden overflow-x-auto @[740px]/main:block print:block">
              <table className="w-full border-separate border-spacing-0 text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/80 font-semibold text-slate-600 [&>th]:border-b [&>th]:border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:[&>th]:border-slate-800">
                    <th className="px-4 py-3 whitespace-nowrap @[920px]/main:px-5">Waktu</th>
                    <th className="px-4 py-3 whitespace-nowrap">Barang &amp; SN</th>
                    <th className="px-4 py-3 whitespace-nowrap">Jenis Perubahan</th>
                    <th className="px-4 py-3">Rincian Perubahan</th>
                    <th className="hidden px-4 py-3 whitespace-nowrap @[920px]/main:table-cell print:table-cell">
                      Pelaku Aksi
                    </th>
                    {effectiveActions.length > 0 && (
                      <th className="no-print px-4 py-3 text-right whitespace-nowrap @[920px]/main:px-5">
                        <span>Aksi</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="[&>tr:not(:last-child)>td]:border-b [&>tr:not(:last-child)>td]:border-slate-100 dark:[&>tr:not(:last-child)>td]:border-slate-800">
                  {filteredEntries.map((entry) => {
                    const timeStr = formatEntryTime(entry);
                    const showPenggunaChange =
                      entry.fieldChanged === 'pengguna' ||
                      entry.fieldChanged === 'keduanya';
                    const showStatusChange =
                      entry.fieldChanged === 'statusBarang' ||
                      entry.fieldChanged === 'keduanya';

                    return (
                      <tr
                        key={`${entry.itemId}-${entry.id}`}
                        className={`relative transition-[transform,box-shadow,background-color] duration-200 ease-out hover:z-[5] hover:-translate-y-0.5 hover:bg-white hover:shadow-[0_6px_18px_-4px_rgba(15,23,42,0.12),0_2px_6px_-2px_rgba(15,23,42,0.06)] dark:hover:bg-slate-800/90 dark:hover:shadow-[0_8px_20px_-4px_rgba(0,0,0,0.45)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${
                          entry.fieldChanged === 'dihapus'
                            ? 'bg-rose-50/30 dark:bg-rose-950/10'
                            : ''
                        }`}
                      >
                        <td className="px-4 py-3.5 align-top font-mono text-slate-600 whitespace-nowrap tabular-nums @[920px]/main:px-5 dark:text-slate-400">
                          <p className="font-medium text-slate-800 dark:text-slate-200">{entry.tanggal}</p>
                          {timeStr && (
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {timeStr}
                            </p>
                          )}
                          <p className="mt-1 font-sans text-[11px] text-slate-500 @[920px]/main:hidden dark:text-slate-400">
                            {entry.changedBy || 'Sistem'}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          {entry.item ? (
                            <button
                              type="button"
                              onClick={() => onOpenItemDetail(entry.item!)}
                              className="group text-left cursor-pointer"
                            >
                              <span className="inline-flex items-center gap-1 font-semibold text-slate-900 group-hover:text-blue-700 dark:text-white dark:group-hover:text-blue-400">
                                <span>{entry.namaBarang}</span>
                                <ChevronRight className="h-3.5 w-3.5 text-slate-300 opacity-0 transition-opacity group-hover:opacity-100 dark:text-slate-400" />
                              </span>
                              <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                {entry.snBarang}
                                {entry.modelBarang ? ` · ${entry.modelBarang}` : ''}
                              </p>
                            </button>
                          ) : (
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="font-semibold text-slate-900 dark:text-white">
                                  {entry.namaBarang}
                                </p>
                                {entry.isDeleted && (
                                  <span className="inline-flex rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                                    Dihapus
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                {entry.snBarang}
                                {entry.modelBarang ? ` · ${entry.modelBarang}` : ''}
                              </p>
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${
                              entry.fieldChanged === 'dibuat'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : entry.fieldChanged === 'dihapus'
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : entry.fieldChanged === 'keduanya'
                                    ? 'text-blue-700 dark:text-blue-400'
                                    : entry.fieldChanged === 'pengguna'
                                      ? 'text-slate-900 dark:text-white'
                                      : entry.fieldChanged === 'dataBarang'
                                        ? 'text-indigo-700 dark:text-indigo-400'
                                        : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {entry.fieldChanged === 'dihapus' && (
                              <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            )}
                            {describeFieldLabel(entry.fieldChanged)}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 align-top text-slate-600 dark:text-slate-300">
                          {entry.fieldChanged === 'dibuat' ? (
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-slate-500 dark:text-slate-400">Status awal:</span>
                                <StatusIndicator status={entry.newStatus} />
                              </div>
                              <p>
                                <span className="text-slate-500 dark:text-slate-400">Pengguna: </span>
                                <span className="font-medium text-slate-800 dark:text-slate-200">
                                  {entry.newPengguna || 'Belum ditugaskan'}
                                </span>
                              </p>
                              {entry.changeSummary && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {entry.changeSummary}
                                </p>
                              )}
                            </div>
                          ) : entry.fieldChanged === 'dihapus' ? (
                            <div className="space-y-1">
                              <p className="font-medium text-rose-800 dark:text-rose-300">
                                {entry.changeSummary || 'Barang dihapus permanen dari inventaris'}
                              </p>
                              {(entry.previousStatus || entry.previousPengguna) && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {entry.previousStatus ? `Status terakhir: ${entry.previousStatus}` : ''}
                                  {entry.previousStatus && entry.previousPengguna ? ' · ' : ''}
                                  {entry.previousPengguna ? `Pengguna terakhir: ${entry.previousPengguna}` : ''}
                                </p>
                              )}
                            </div>
                          ) : entry.fieldChanged === 'dataBarang' ? (
                            <p className="font-medium text-slate-800 dark:text-slate-200">
                              {entry.changeSummary || 'Pembaruan rincian data atau stok barang'}
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              {showPenggunaChange && (
                                <p className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-slate-500 dark:text-slate-400">Pengguna:</span>
                                  <span className="text-slate-600 dark:text-slate-300">
                                    {entry.previousPengguna || 'Belum ditugaskan'}
                                  </span>
                                  <ArrowRight
                                    className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-400"
                                    aria-hidden="true"
                                  />
                                  <span className="font-semibold text-slate-900 dark:text-white">
                                    {entry.newPengguna || 'Belum ditugaskan'}
                                  </span>
                                </p>
                              )}
                              {showStatusChange && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-slate-500 dark:text-slate-400">Status:</span>
                                  <span className="text-slate-600 dark:text-slate-300">
                                    {entry.previousStatus || '—'}
                                  </span>
                                  <ArrowRight
                                    className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-400"
                                    aria-hidden="true"
                                  />
                                  <StatusIndicator status={entry.newStatus} />
                                </div>
                              )}
                              {entry.changeSummary && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {entry.changeSummary}
                                </p>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="hidden px-4 py-3.5 align-top @[920px]/main:table-cell print:table-cell">
                          <button
                            type="button"
                            onClick={() => setSelectedActor(entry.actorKey)}
                            className="text-left group cursor-pointer"
                            title="Saring riwayat oleh petugas ini"
                          >
                            <p
                              className={`font-medium group-hover:text-blue-700 group-hover:underline dark:group-hover:text-blue-400 ${
                                entry.fieldChanged === 'dihapus'
                                  ? 'text-rose-800 dark:text-rose-300'
                                  : 'text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {entry.changedBy || 'Sistem'}
                            </p>
                            {entry.changedByEmail &&
                              entry.changedByEmail !== entry.changedBy && (
                                <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                  {entry.changedByEmail}
                                </p>
                              )}
                          </button>
                        </td>

                        {effectiveActions.length > 0 && (
                          <td className="no-print px-4 py-3.5 align-top text-right whitespace-nowrap @[920px]/main:px-5">
                            {entry.item ? (
                              renderSyncedItemActions(
                                entry.item,
                                `tl-d-act-${entry.id}`,
                                'timeline',
                              )
                            ) : (
                              <span className="inline-flex rounded-md bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                Arsip Dihapus
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
