import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Check,
  Edit3,
  ListOrdered,
  Lock,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Tags,
  Trash2,
  X,
} from 'lucide-react';
import {
  createInventoryStatus,
  deleteInventoryStatus,
  resequenceInventoryStatuses,
  seedDefaultInventoryStatuses,
  updateInventoryStatus,
} from '../lib/firebase';
import {
  DEFAULT_STATUS_DEFINITIONS,
  FIELD_LIMITS,
  STATUS_COLOR_KEYS,
  STATUS_COLOR_META,
  STATUS_ICON_KEYS,
  type InventoryItem,
  type InventoryStatusFormInput,
  type InventoryStatusRecord,
  type StatusColorKey,
  type StatusIconKey,
} from '../types/inventory';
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
import { getStatusIconComponent, StatusIndicator } from './StatusIndicator';
import { PortalSelectMenu } from './TableMenuControls';

interface StatusBarangViewProps {
  ownerId: string;
  statuses: InventoryStatusRecord[];
  items: InventoryItem[];
  loadingStatuses: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onFilterItemsByStatus: (statusName: string) => void;
  tableActions?: TableActionMenuItemConfig[];
  onOpenTableActionsEditor?: () => void;
  showActionsCustomizeButton?: boolean;
  showRestoreDefaults?: boolean;
}

type StatusActiveFilter = 'semua' | 'aktif' | 'nonaktif';
type StatusSortField = 'urutan' | 'nama-asc' | 'nama-desc' | 'count-desc';

const ICON_LABELS: Record<StatusIconKey, string> = {
  CheckCircle2: 'Centang',
  UserCheck: 'Pengguna',
  Wrench: 'Perbaikan',
  AlertTriangle: 'Peringatan',
  CircleSlash: 'Terhenti',
  ArrowRightLeft: 'Pindah',
  Clock: 'Menunggu',
  ShieldCheck: 'Terverifikasi',
  PackageCheck: 'Siap Stok',
  Archive: 'Arsip',
  Tag: 'Label',
};

function generateSuggestedCode(name: string): string {
  const words = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '';
  if (words.length === 1) return words[0].slice(0, 3);
  return words
    .map((w) => w[0])
    .join('')
    .slice(0, 6);
}

export function StatusBarangView({
  ownerId,
  statuses,
  items,
  loadingStatuses,
  canCreate,
  canEdit,
  canDelete,
  onFilterItemsByStatus,
  tableActions,
  onOpenTableActionsEditor,
  showActionsCustomizeButton = true,
  showRestoreDefaults = true,
}: StatusBarangViewProps) {
  const { notifySuccess, notifyWarning, notifyError } = useNotification();

  const statusActionOrder = (tableActions ?? DEFAULT_TABLE_ACTION_ITEMS).filter(
    (act) => {
      if (!act.visible) return false;
      if (act.id === 'edit') return canEdit;
      if (act.id === 'delete') return canDelete;
      return false;
    },
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<StatusActiveFilter>('semua');
  const [sortBy, setSortBy] = useState<StatusSortField>('urutan');

  const [formOpen, setFormOpen] = useState(false);
  const [editingStatus, setEditingStatus] =
    useState<InventoryStatusRecord | null>(null);
  const [namaStatus, setNamaStatus] = useState('');
  const [kodeStatus, setKodeStatus] = useState('');
  const [kodeManuallyEdited, setKodeManuallyEdited] = useState(false);
  const [warna, setWarna] = useState<StatusColorKey>('emerald');
  const [ikon, setIkon] = useState<StatusIconKey>('Tag');
  const [keterangan, setKeterangan] = useState('');
  const [urutan, setUrutan] = useState<number>(1);
  const [aktif, setAktif] = useState(true);
  const [syncItemsOnRename, setSyncItemsOnRename] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] =
    useState<InventoryStatusRecord | null>(null);
  const [reassignTargetStatus, setReassignTargetStatus] = useState<string>('');
  const [deleting, setDeleting] = useState(false);
  const [restoringDefaults, setRestoringDefaults] = useState(false);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);

  const itemCountByStatus = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      const key = item.statusBarang.trim().toLowerCase();
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [items]);

  const getItemCount = (statusName: string) =>
    itemCountByStatus.get(statusName.trim().toLowerCase()) ?? 0;

  const missingDefaultsCount = useMemo(() => {
    const existingNames = new Set(
      statuses.map((s) => s.namaStatus.trim().toLowerCase()),
    );
    return DEFAULT_STATUS_DEFINITIONS.filter(
      (def) => !existingNames.has(def.namaStatus.toLowerCase()),
    ).length;
  }, [statuses]);

  const sortedAndFilteredStatuses = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    const filtered = statuses.filter((st) => {
      if (activeFilter === 'aktif' && !st.aktif) return false;
      if (activeFilter === 'nonaktif' && st.aktif) return false;
      if (!term) return true;
      return (
        st.namaStatus.toLowerCase().includes(term) ||
        st.kodeStatus.toLowerCase().includes(term) ||
        st.keterangan.toLowerCase().includes(term)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'nama-asc') {
        return a.namaStatus.localeCompare(b.namaStatus, 'id');
      }
      if (sortBy === 'nama-desc') {
        return b.namaStatus.localeCompare(a.namaStatus, 'id');
      }
      if (sortBy === 'count-desc') {
        const diff = getItemCount(b.namaStatus) - getItemCount(a.namaStatus);
        if (diff !== 0) return diff;
      }
      if (a.urutan !== b.urutan) return a.urutan - b.urutan;
      return a.namaStatus.localeCompare(b.namaStatus, 'id');
    });
  }, [statuses, searchQuery, activeFilter, sortBy, itemCountByStatus]);

  const summaryStats = useMemo(() => {
    const total = statuses.length;
    const activeCount = statuses.filter((s) => s.aktif).length;
    const inactiveCount = total - activeCount;
    const linkedItems = statuses.reduce(
      (acc, st) => acc + getItemCount(st.namaStatus),
      0,
    );
    return {
      total,
      activeCount,
      inactiveCount,
      linkedItems,
    };
  }, [statuses, itemCountByStatus]);

  useEffect(() => {
    if (!formOpen && !deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (deleteTarget && !deleting) {
        setDeleteTarget(null);
      } else if (formOpen && !submitting) {
        setFormOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [formOpen, deleteTarget, submitting, deleting]);

  const openCreateModal = () => {
    const nextOrder = statuses.length + 1;
    setEditingStatus(null);
    setNamaStatus('');
    setKodeStatus('');
    setKodeManuallyEdited(false);
    setWarna('blue');
    setIkon('Tag');
    setKeterangan('');
    setUrutan(nextOrder);
    setAktif(true);
    setSyncItemsOnRename(true);
    setFormOpen(true);
  };

  const openEditModal = (record: InventoryStatusRecord) => {
    setEditingStatus(record);
    setNamaStatus(record.namaStatus);
    setKodeStatus(record.kodeStatus);
    setKodeManuallyEdited(true);
    setWarna(record.warna);
    setIkon(record.ikon);
    setKeterangan(record.keterangan);
    setUrutan(record.urutan);
    setAktif(record.aktif);
    setSyncItemsOnRename(true);
    setFormOpen(true);
  };

  const handleNamaChange = (nextName: string) => {
    setNamaStatus(nextName);
    if (!editingStatus && !kodeManuallyEdited) {
      setKodeStatus(generateSuggestedCode(nextName));
    }
  };

  const handleSubmitForm = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = toTitleCase(namaStatus).trim();
    const cleanCode = kodeStatus.trim().toUpperCase();

    if (!cleanName) {
      notifyWarning(
        'Nama Status Wajib Diisi',
        'Masukkan nama status barang terlebih dahulu.',
      );
      return;
    }
    if (!cleanCode) {
      notifyWarning(
        'Kode Status Wajib Diisi',
        'Masukkan kode singkat status barang (mis. TRS, DGN, MNT).',
      );
      return;
    }

    const autoOrder = editingStatus
      ? Math.min(1000, Math.max(1, Number(editingStatus.urutan) || 1))
      : Math.min(1000, statuses.length + 1);

    const payload: InventoryStatusFormInput = {
      namaStatus: cleanName,
      kodeStatus: cleanCode,
      warna,
      ikon,
      keterangan: toTitleCase(keterangan).trim(),
      urutan: autoOrder,
      aktif,
    };

    setSubmitting(true);
    try {
      if (editingStatus) {
        const oldKey = editingStatus.namaStatus.trim().toLowerCase();
        const matchingItems = items.filter(
          (it) => it.statusBarang.trim().toLowerCase() === oldKey,
        );
        const res = await updateInventoryStatus(editingStatus, payload, {
          syncItems: syncItemsOnRename,
          matchingItems,
        });
        setFormOpen(false);
        const syncedNote =
          res.updatedItemsCount > 0
            ? ` ${res.updatedItemsCount} data barang ikut diperbarui.`
            : '';
        notifySuccess(
          'Status Diperbarui!',
          `Data status "${payload.namaStatus}" (${payload.kodeStatus}) berhasil disimpan.${syncedNote}`,
          { sound: 'update' },
        );
      } else {
        if (canEdit && statuses.some((s, idx) => s.urutan !== idx + 1)) {
          await resequenceInventoryStatuses(statuses).catch(() => {});
        }
        await createInventoryStatus(ownerId, payload);
        setFormOpen(false);
        notifySuccess(
          'Status Ditambahkan!',
          `Status barang baru "${payload.namaStatus}" (${payload.kodeStatus}) berhasil ditambahkan pada urutan #${payload.urutan}.`,
          { sound: 'create' },
        );
      }
    } catch (err) {
      notifyError(
        editingStatus ? 'Gagal Mengubah Status' : 'Gagal Menambah Status',
        err instanceof Error
          ? err.message
          : 'Terjadi kendala saat menyimpan data status barang.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (record: InventoryStatusRecord) => {
    if (!canEdit || busyRowId) return;
    setBusyRowId(record.id);
    try {
      await updateInventoryStatus(record, {
        namaStatus: record.namaStatus,
        kodeStatus: record.kodeStatus,
        warna: record.warna,
        ikon: record.ikon,
        keterangan: record.keterangan,
        urutan: record.urutan,
        aktif: !record.aktif,
      });
      notifySuccess(
        !record.aktif ? 'Status Diaktifkan!' : 'Status Dinonaktifkan!',
        `Status "${record.namaStatus}" kini ${!record.aktif ? 'aktif' : 'nonaktif'}.`,
        { sound: 'update' },
      );
    } catch (err) {
      notifyError(
        'Gagal Memperbarui Status',
        err instanceof Error
          ? err.message
          : 'Gagal mengubah keaktifan status barang.',
      );
    } finally {
      setBusyRowId(null);
    }
  };

  const handleMoveOrder = async (
    record: InventoryStatusRecord,
    direction: -1 | 1,
  ) => {
    if (!canEdit || busyRowId) return;
    const ordered = [...statuses].sort((a, b) =>
      a.urutan !== b.urutan
        ? a.urutan - b.urutan
        : a.namaStatus.localeCompare(b.namaStatus, 'id'),
    );
    const idx = ordered.findIndex((s) => s.id === record.id);
    const swapIdx = idx + direction;
    if (idx === -1 || swapIdx < 0 || swapIdx >= ordered.length) return;

    [ordered[idx], ordered[swapIdx]] = [ordered[swapIdx], ordered[idx]];

    setBusyRowId(record.id);
    try {
      await resequenceInventoryStatuses(ordered);
      notifySuccess(
        'Urutan Diperbarui!',
        `Posisi status "${record.namaStatus}" berhasil dipindahkan ke urutan #${swapIdx + 1}.`,
        { sound: 'update' },
      );
    } catch (err) {
      notifyError(
        'Gagal Mengubah Urutan',
        err instanceof Error ? err.message : 'Gagal mengubah urutan status.',
      );
    } finally {
      setBusyRowId(null);
    }
  };

  const openDeleteModal = (record: InventoryStatusRecord) => {
    const alternatives = statuses.filter(
      (s) => s.id !== record.id && s.aktif,
    );
    setReassignTargetStatus(alternatives[0]?.namaStatus ?? '');
    setDeleteTarget(record);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !canDelete) return;
    const targetName = deleteTarget.namaStatus;
    const targetKey = targetName.trim().toLowerCase();
    const matchingItems = items.filter(
      (it) => it.statusBarang.trim().toLowerCase() === targetKey,
    );

    setDeleting(true);
    try {
      const deletedId = deleteTarget.id;
      const res = await deleteInventoryStatus(deleteTarget, {
        reassignTo: reassignTargetStatus || undefined,
        matchingItems,
      });
      if (canEdit) {
        const remainingOrdered = statuses
          .filter((s) => s.id !== deletedId)
          .sort((a, b) =>
            a.urutan !== b.urutan
              ? a.urutan - b.urutan
              : a.namaStatus.localeCompare(b.namaStatus, 'id'),
          );
        await resequenceInventoryStatuses(remainingOrdered).catch(() => {});
      }
      setDeleteTarget(null);
      const reassignedNote =
        res.reassignedItemsCount > 0
          ? ` ${res.reassignedItemsCount} barang dipindahkan ke status "${reassignTargetStatus}".`
          : '';
      notifySuccess(
        'Status Terhapus!',
        `Status "${targetName}" berhasil dihapus.${reassignedNote}`,
        { sound: 'delete' },
      );
    } catch (err) {
      notifyError(
        'Gagal Menghapus Status',
        err instanceof Error
          ? err.message
          : 'Gagal menghapus data status barang.',
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleRestoreDefaults = async () => {
    if (!canCreate || restoringDefaults) return;
    setRestoringDefaults(true);
    try {
      const added = await seedDefaultInventoryStatuses(ownerId, statuses);
      if (added === 0) {
        notifySuccess(
          'Sudah Lengkap',
          'Seluruh status barang standar sudah tersedia di tabel.',
        );
      } else {
        notifySuccess(
          'Status Default Dipulihkan!',
          `${added} status barang standar berhasil ditambahkan kembali.`,
          { sound: 'create' },
        );
      }
    } catch (err) {
      notifyError(
        'Gagal Memulihkan Status',
        err instanceof Error
          ? err.message
          : 'Gagal memulihkan status barang default.',
      );
    } finally {
      setRestoringDefaults(false);
    }
  };

  const editingMatchingItemsCount = useMemo(() => {
    if (!editingStatus) return 0;
    const key = editingStatus.namaStatus.trim().toLowerCase();
    return items.filter((it) => it.statusBarang.trim().toLowerCase() === key)
      .length;
  }, [editingStatus, items]);

  const deleteMatchingItemsCount = useMemo(() => {
    if (!deleteTarget) return 0;
    const key = deleteTarget.namaStatus.trim().toLowerCase();
    return items.filter((it) => it.statusBarang.trim().toLowerCase() === key)
      .length;
  }, [deleteTarget, items]);

  const alternativeStatusesForDelete = useMemo(() => {
    if (!deleteTarget) return [];
    return statuses.filter((s) => s.id !== deleteTarget.id);
  }, [statuses, deleteTarget]);

  return (
    <div className="space-y-5">
      {/* Summary Metric Strip */}
      <div className="grid grid-cols-1 gap-3 @[380px]/main:grid-cols-2 @[760px]/main:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Status
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
            {summaryStats.total}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Status Aktif
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
            {summaryStats.activeCount}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Status Nonaktif
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-700 tabular-nums dark:text-slate-300">
            {summaryStats.inactiveCount}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Aset Terhubung
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-blue-600 tabular-nums dark:text-sky-400">
            {summaryStats.linkedItems}
          </p>
        </div>
      </div>

      {/* Main Master Table Container */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900">
        {/* Toolbar Header */}
        <div className="flex flex-col gap-3 border-b border-slate-200/80 px-4 py-4 sm:px-5 dark:border-slate-800">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Tabel Data Status Barang
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Kelola daftar status yang digunakan pada form barang, dropdown cepat, filter tabel, dan grafik dashboard.
              </p>
            </div>

            {statuses.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {showActionsCustomizeButton && onOpenTableActionsEditor && (
                  <button
                    type="button"
                    onClick={onOpenTableActionsEditor}
                    title="Atur tombol menu yang tampil di kolom Aksi"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                    <span>Menu Aksi</span>
                  </button>
                )}

                {showRestoreDefaults && canCreate && missingDefaultsCount > 0 && (
                  <button
                    type="button"
                    disabled={restoringDefaults}
                    onClick={handleRestoreDefaults}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>
                      {restoringDefaults
                        ? 'Memulihkan...'
                        : `Pulihkan Default (${missingDefaultsCount})`}
                    </span>
                  </button>
                )}

                {canCreate && (
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tambah Status</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Search, Active Filter Tabs & Sort */}
          <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full flex-1 md:max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => handleTitleCaseInput(e, setSearchQuery)}
                onCompositionEnd={(e) =>
                  handleTitleCaseCompositionEnd(e, setSearchQuery)
                }
                onBlur={() => setSearchQuery((prev) => toTitleCase(prev))}
                placeholder="Cari nama status, kode, atau keterangan..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:placeholder:text-slate-400 dark:focus:bg-slate-800"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Filter keaktifan status"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 text-xs shadow-2xs dark:border-slate-700/80 dark:bg-slate-800/90"
              >
                {(
                  [
                    { id: 'semua', label: 'Semua', count: summaryStats.total },
                    {
                      id: 'aktif',
                      label: 'Aktif',
                      count: summaryStats.activeCount,
                    },
                    {
                      id: 'nonaktif',
                      label: 'Nonaktif',
                      count: summaryStats.inactiveCount,
                    },
                  ] as const
                ).map((tab) => {
                  const selected = activeFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveFilter(tab.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                        selected
                          ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                          : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                          selected
                            ? 'bg-blue-50 text-blue-700 dark:bg-sky-950/70 dark:text-sky-300'
                            : 'bg-slate-200/70 text-slate-600 dark:bg-slate-700/80 dark:text-slate-300'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <PortalSelectMenu
                ariaLabel="Urutkan status barang"
                headerLabel="Urutkan Status"
                leadingIcon={ArrowUpDown}
                leadingPrefix="Urut:"
                value={sortBy}
                onChange={(val) => setSortBy(val as StatusSortField)}
                minMenuWidth={220}
                options={[
                  {
                    value: 'urutan',
                    label: 'Urutan Tampil',
                    hint: 'Sesuai nomor urut di form & dashboard',
                    Icon: ListOrdered,
                  },
                  {
                    value: 'nama-asc',
                    label: 'Nama (A–Z)',
                    hint: 'Urut alfabetis naik',
                    Icon: ArrowUp,
                  },
                  {
                    value: 'nama-desc',
                    label: 'Nama (Z–A)',
                    hint: 'Urut alfabetis turun',
                    Icon: ArrowDown,
                  },
                  {
                    value: 'count-desc',
                    label: 'Jumlah Aset Terbanyak',
                    hint: 'Status dengan aset terbanyak di atas',
                    Icon: Tags,
                  },
                ]}
              />
            </div>
          </div>
        </div>

        {/* Loading / Empty / Table */}
        {loadingStatuses ? (
          <div className="divide-y divide-slate-100 p-4 dark:divide-slate-800">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-4 py-3 animate-pulse"
              >
                <div className="flex items-center gap-3">
                  <div className="h-5 w-8 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-5 w-28 rounded bg-slate-200 dark:bg-slate-800" />
                </div>
                <div className="h-5 w-40 rounded bg-slate-100 dark:bg-slate-800/70" />
              </div>
            ))}
          </div>
        ) : sortedAndFilteredStatuses.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <Tags className="h-6 w-6" />
            </div>
            <h3 className="mt-3 font-display text-sm font-semibold text-slate-900 dark:text-white">
              {statuses.length === 0
                ? 'Belum ada data status barang'
                : 'Tidak ada status yang cocok'}
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
              {statuses.length === 0
                ? `Tambahkan status baru atau pulihkan ${DEFAULT_STATUS_DEFINITIONS.length} status standar untuk mulai mengelompokkan aset inventaris.`
                : 'Coba ubah kata kunci pencarian atau pilih filter keaktifan lain.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {statuses.length === 0 && canCreate && (
                <>
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tambah Status Baru</span>
                  </button>
                  {showRestoreDefaults && (
                    <button
                      type="button"
                      onClick={handleRestoreDefaults}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Pulihkan Status Default</span>
                    </button>
                  )}
                </>
              )}
              {statuses.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveFilter('semua');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <span>Reset Filter</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Card List (< md only) */}
            <div className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
              {sortedAndFilteredStatuses.map((row) => {
                const count = getItemCount(row.namaStatus);
                const isBusy = busyRowId === row.id;
                return (
                  <div
                    key={row.id}
                    className={`p-4 space-y-3 ${
                      !row.aktif ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-semibold tabular-nums">
                            #{row.urutan}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                            {row.kodeStatus}
                          </span>
                        </div>
                        <div>
                          <StatusIndicator
                            status={row.namaStatus}
                            colorKey={row.warna}
                            iconKey={row.ikon}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onFilterItemsByStatus(row.namaStatus)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 tabular-nums hover:border-blue-300 hover:text-blue-700 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        title="Lihat barang dengan status ini"
                      >
                        <span>{count} unit</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    </div>

                    {row.keterangan && (
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {row.keterangan}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                      <button
                        type="button"
                        disabled={!canEdit || isBusy}
                        onClick={() => handleToggleActive(row)}
                        className={`text-xs font-medium ${
                          row.aktif
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        } ${canEdit ? 'cursor-pointer hover:underline' : 'cursor-default'}`}
                      >
                        {row.aktif ? 'Aktif di Form' : 'Nonaktif'}
                      </button>

                      {statusActionOrder.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          {statusActionOrder.map((act) =>
                            act.id === 'edit' ? (
                              <button
                                key={`st-m-${row.id}-edit`}
                                type="button"
                                onClick={() => openEditModal(row)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                <span>Edit</span>
                              </button>
                            ) : (
                              <button
                                key={`st-m-${row.id}-delete`}
                                type="button"
                                onClick={() => openDeleteModal(row)}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50/70 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 cursor-pointer dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Hapus</span>
                              </button>
                            ),
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Data Table (md+ only) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <th className="w-28 px-4 py-3">No. Urutan</th>
                    <th className="w-28 px-4 py-3">Kode</th>
                    <th className="px-4 py-3">Status Barang</th>
                    <th className="px-4 py-3">Keterangan</th>
                    <th className="w-32 px-4 py-3 text-right">Jumlah Barang</th>
                    <th className="w-28 px-4 py-3">Keaktifan</th>
                    {statusActionOrder.length > 0 && (
                      <th className="w-40 px-4 py-3 text-right">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {sortedAndFilteredStatuses.map((row, idx) => {
                    const count = getItemCount(row.namaStatus);
                    const isBusy = busyRowId === row.id;
                    const colorMeta =
                      STATUS_COLOR_META[row.warna] ?? STATUS_COLOR_META.slate;

                    return (
                      <tr
                        key={row.id}
                        className={`transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/40 ${
                          !row.aktif ? 'opacity-65' : ''
                        }`}
                      >
                        <td className="px-4 py-3 font-mono text-slate-500 tabular-nums dark:text-slate-400">
                          <div className="flex items-center gap-1.5">
                            <span className="w-6 font-semibold text-slate-700 dark:text-slate-300">
                              {row.urutan}
                            </span>
                            {canEdit &&
                              sortBy === 'urutan' &&
                              !searchQuery.trim() &&
                              activeFilter === 'semua' && (
                              <div className="flex items-center gap-0.5">
                                <button
                                  type="button"
                                  disabled={idx === 0 || isBusy}
                                  onClick={() => handleMoveOrder(row, -1)}
                                  className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-25 cursor-pointer dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                                  title="Naikkan urutan"
                                  aria-label={`Naikkan urutan ${row.namaStatus}`}
                                >
                                  <ArrowUp className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    idx === sortedAndFilteredStatuses.length - 1 ||
                                    isBusy
                                  }
                                  onClick={() => handleMoveOrder(row, 1)}
                                  className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-25 cursor-pointer dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                                  title="Turunkan urutan"
                                  aria-label={`Turunkan urutan ${row.namaStatus}`}
                                >
                                  <ArrowDown className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3 font-mono font-semibold text-slate-700 dark:text-slate-200">
                          {row.kodeStatus}
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <StatusIndicator
                              status={row.namaStatus}
                              colorKey={row.warna}
                              iconKey={row.ikon}
                            />
                            <span
                              className={`h-2 w-2 rounded-full shrink-0 ${colorMeta.swatchClass}`}
                              title={colorMeta.label}
                              aria-hidden="true"
                            />
                          </div>
                        </td>

                        <td className="max-w-md px-4 py-3 text-slate-600 dark:text-slate-400">
                          <span className="line-clamp-2">
                            {row.keterangan || '—'}
                          </span>
                        </td>

                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onFilterItemsByStatus(row.namaStatus)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono font-semibold text-slate-800 tabular-nums transition-colors hover:bg-blue-50 hover:text-blue-700 cursor-pointer dark:text-slate-200 dark:hover:bg-blue-950/60 dark:hover:text-sky-300"
                            title={`Tampilkan ${count} barang dengan status ${row.namaStatus}`}
                          >
                            <span>{count}</span>
                            <ArrowUpRight className="h-3 w-3 opacity-60" />
                          </button>
                        </td>

                        <td className="px-4 py-3">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={row.aktif}
                            disabled={!canEdit || isBusy}
                            onClick={() => handleToggleActive(row)}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                              row.aktif
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            } ${
                              canEdit
                                ? 'cursor-pointer hover:opacity-85'
                                : 'cursor-default'
                            }`}
                            title={
                              canEdit
                                ? 'Klik untuk ubah keaktifan status'
                                : undefined
                            }
                          >
                            <span>{row.aktif ? 'Aktif' : 'Nonaktif'}</span>
                          </button>
                        </td>

                        {statusActionOrder.length > 0 && (
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {statusActionOrder.map((act) =>
                                act.id === 'edit' ? (
                                  <button
                                    key={`st-d-${row.id}-edit`}
                                    type="button"
                                    onClick={() => openEditModal(row)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-700 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-700 dark:hover:bg-blue-950/40 dark:hover:text-sky-300"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                    <span>Edit</span>
                                  </button>
                                ) : (
                                  <button
                                    key={`st-d-${row.id}-delete`}
                                    type="button"
                                    onClick={() => openDeleteModal(row)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-red-600 transition-colors hover:border-red-300 hover:bg-red-50 cursor-pointer dark:border-red-900/60 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/40"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    <span>Hapus</span>
                                  </button>
                                ),
                              )}
                            </div>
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

      {/* Add / Edit Status Modal */}
      {formOpen &&
        (() => {
          const modalNode = (
            <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="status-form-title"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h2
                  id="status-form-title"
                  className="font-display text-base font-semibold text-slate-900 dark:text-white"
                >
                  {editingStatus ? 'Edit Status Barang' : 'Tambah Status Barang'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {editingStatus
                    ? 'Perbarui nama, kode, warna, ikon, atau keterangan status barang.'
                    : 'Buat kategori status barang baru untuk pengelompokan inventaris.'}
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Tutup form status barang"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-4 p-6">
              {/* Live Preview Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Pratinjau di Tabel:
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {kodeStatus.trim().toUpperCase() || 'KODE'}
                  </span>
                  <div
                    className={`inline-flex items-center rounded-lg border px-2.5 py-1 ${
                      STATUS_COLOR_META[warna].surfaceClass
                    }`}
                  >
                    <StatusIndicator
                      status={namaStatus.trim() || 'Nama Status'}
                      colorKey={warna}
                      iconKey={ikon}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <label
                    htmlFor="status-nama"
                    className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Nama Status <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="status-nama"
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.statusNamaMax}
                    value={namaStatus}
                    onChange={(e) => handleTitleCaseInput(e, handleNamaChange)}
                    onCompositionEnd={(e) =>
                      handleTitleCaseCompositionEnd(e, handleNamaChange)
                    }
                    onBlur={() => handleNamaChange(toTitleCase(namaStatus))}
                    placeholder="Contoh: Dipinjam / Kalibrasi"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor="status-kode"
                    className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Kode <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="status-kode"
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.statusKodeMax}
                    value={kodeStatus}
                    onChange={(e) => {
                      setKodeManuallyEdited(true);
                      setKodeStatus(e.target.value.toUpperCase());
                    }}
                    placeholder="DPJ"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs uppercase text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-3">
                  <div className="mb-1.5 flex items-center justify-between gap-1">
                    <label
                      htmlFor="status-urutan"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      No. Urutan
                    </label>
                    <span className="text-[10px] font-semibold text-blue-600 dark:text-sky-400">
                      Otomatis
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      id="status-urutan"
                      type="number"
                      readOnly
                      aria-readonly="true"
                      value={editingStatus ? urutan : statuses.length + 1}
                      title="Nomor urutan dibuat otomatis berurutan (1, 2, 3, ...) dan dapat dipindah lewat tombol ▲ ▼ di tabel"
                      className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 py-2 pl-3 pr-8 font-mono text-xs font-semibold tabular-nums text-slate-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300"
                    />
                    <Lock
                      className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </div>

              {/* Color Swatch Picker */}
              <div>
                <span className="mb-2 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Warna Indikator
                </span>
                <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
                  {STATUS_COLOR_KEYS.map((key) => {
                    const meta = STATUS_COLOR_META[key];
                    const selected = warna === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setWarna(key)}
                        title={meta.label}
                        aria-label={meta.label}
                        aria-pressed={selected}
                        className={`flex h-9 items-center justify-center rounded-xl border transition-all cursor-pointer ${
                          selected
                            ? 'border-slate-900 ring-2 ring-slate-900/20 dark:border-white dark:ring-white/25'
                            : 'border-slate-200 hover:border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full ${meta.swatchClass}`}
                        >
                          {selected && (
                            <Check className="h-3 w-3 text-white" strokeWidth={3} />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Icon Picker */}
              <div>
                <span className="mb-2 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Ikon Status
                </span>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                  {STATUS_ICON_KEYS.map((key) => {
                    const IconComp = getStatusIconComponent(key);
                    const selected = ikon === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setIkon(key)}
                        aria-pressed={selected}
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-[10px] font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-sky-500 dark:bg-blue-950/60 dark:text-sky-300'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                        }`}
                      >
                        <IconComp className="h-4 w-4" />
                        <span className="truncate max-w-full">
                          {ICON_LABELS[key]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="status-keterangan"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Keterangan
                </label>
                <textarea
                  id="status-keterangan"
                  rows={2}
                  maxLength={FIELD_LIMITS.statusKeteranganMax}
                  value={keterangan}
                  onChange={(e) => handleTitleCaseInput(e, setKeterangan)}
                  onCompositionEnd={(e) =>
                    handleTitleCaseCompositionEnd(e, setKeterangan)
                  }
                  onBlur={() => setKeterangan((prev) => toTitleCase(prev))}
                  placeholder="Jelaskan arti dan penggunaan status ini..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs cursor-pointer dark:border-slate-800 dark:bg-slate-800/50">
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Status Aktif di Pilihan Form
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Status aktif muncul pada pilihan tambah/edit barang dan ubah status cepat.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={aktif}
                  onChange={(e) => setAktif(e.target.checked)}
                  className="h-4 w-4 accent-blue-600 rounded"
                />
              </label>

              {editingStatus &&
                editingMatchingItemsCount > 0 &&
                namaStatus.trim() !== editingStatus.namaStatus.trim() && (
                  <label className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950 cursor-pointer dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                    <input
                      type="checkbox"
                      checked={syncItemsOnRename}
                      onChange={(e) => setSyncItemsOnRename(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-amber-600 rounded"
                    />
                    <span>
                      Perbarui otomatis status pada{' '}
                      <strong className="font-mono tabular-nums">
                        {editingMatchingItemsCount}
                      </strong>{' '}
                      barang yang saat ini memakai status{' '}
                      <strong>&ldquo;{editingStatus.namaStatus}&rdquo;</strong>.
                    </span>
                  </label>
                )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setFormOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {submitting
                    ? 'Menyimpan...'
                    : editingStatus
                      ? 'Simpan Perubahan'
                      : 'Tambah Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
          );
          return typeof document !== 'undefined'
            ? createPortal(modalNode, document.body)
            : modalNode;
        })()}

      {/* Delete Confirmation Modal */}
      {deleteTarget &&
        (() => {
          const modalNode = (
            <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-status-title"
          onClick={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2
                  id="delete-status-title"
                  className="font-display text-base font-semibold text-slate-900 dark:text-white"
                >
                  Hapus Status Barang?
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Anda akan menghapus status{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {deleteTarget.namaStatus}
                  </strong>{' '}
                  (<span className="font-mono">{deleteTarget.kodeStatus}</span>).
                </p>
              </div>
            </div>

            {deleteMatchingItemsCount > 0 && (
              <div className="mt-4 space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-200">
                <p>
                  Terdapat{' '}
                  <strong className="font-mono tabular-nums">
                    {deleteMatchingItemsCount}
                  </strong>{' '}
                  barang yang sedang menggunakan status ini.
                </p>
                {alternativeStatusesForDelete.length > 0 && (
                  <div>
                    <label
                      htmlFor="reassign-status-select"
                      className="mb-1 block text-[11px] font-semibold"
                    >
                      Pindahkan barang tersebut ke status:
                    </label>
                    <PortalSelectMenu
                      id="reassign-status-select"
                      ariaLabel="Pindahkan barang ke status lain"
                      headerLabel="Status Pengganti"
                      leadingIcon={Tags}
                      triggerVariant="amber"
                      fullWidth
                      value={reassignTargetStatus}
                      onChange={setReassignTargetStatus}
                      options={[
                        {
                          value: '',
                          label: `Biarkan tetap tercatat "${deleteTarget.namaStatus}"`,
                          hint: 'Riwayat status lama tidak diubah',
                        },
                        ...alternativeStatusesForDelete.map((alt) => ({
                          value: alt.namaStatus,
                          label: `${alt.namaStatus} (${alt.kodeStatus})`,
                          hint: alt.keterangan || 'Status tujuan pemindahan barang',
                          swatchClass:
                            STATUS_COLOR_META[alt.warna]?.swatchClass ?? 'bg-slate-400',
                        })),
                      ]}
                    />
                  </div>
                )}
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus Status'}
              </button>
            </div>
          </div>
        </div>
          );
          return typeof document !== 'undefined'
            ? createPortal(modalNode, document.body)
            : modalNode;
        })()}
    </div>
  );
}
