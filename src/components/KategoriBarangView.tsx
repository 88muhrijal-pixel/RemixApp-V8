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
  FileSpreadsheet,
  FolderKanban,
  ListOrdered,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  createInventoryCategory,
  deleteInventoryCategory,
  seedDefaultInventoryCategories,
  updateInventoryCategory,
} from '../lib/firebase';
import {
  DEFAULT_CATEGORY_DEFINITIONS,
  FIELD_LIMITS,
  STATUS_COLOR_KEYS,
  STATUS_COLOR_META,
  STATUS_ICON_KEYS,
  type CategorySchemaConfig,
  type InventoryCategoryFormInput,
  type InventoryCategoryRecord,
  type InventoryItem,
  type StatusColorKey,
  type StatusIconKey,
} from '../types/inventory';
import { buildActiveDeviceCategories, matchItemToDeviceCategory } from '../utils/deviceCatalog';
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
import { getStatusIconComponent } from './StatusIndicator';
import { PortalSelectMenu } from './TableMenuControls';

interface KategoriBarangViewProps {
  ownerId: string;
  categories: InventoryCategoryRecord[];
  loadingCategories: boolean;
  items: InventoryItem[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onFilterItemsByCategory: (categorySlug: string) => void;
  onQuickAddByCategory?: (categorySlug: string) => void;
  onOpenExcelImport?: (categorySlug?: string) => void;
  onManageCategoryPermissions?: (categorySlug: string) => void;
  tableActions?: TableActionMenuItemConfig[];
  onOpenTableActionsEditor?: () => void;
  showActionsCustomizeButton?: boolean;
  showRestoreDefaults?: boolean;
  showQuickAdd?: boolean;
  categorySchemas?: Record<string, CategorySchemaConfig>;
  isPrimaryAdmin?: boolean;
  onOpenSchemaEditor?: (categorySlug: string) => void;
}

type ActiveFilterTab = 'semua' | 'aktif' | 'nonaktif';
type CategorySortField = 'urutan' | 'nama-asc' | 'nama-desc' | 'count-desc';

const ICON_LABELS: Record<StatusIconKey, string> = {
  CheckCircle2: 'Centang',
  UserCheck: 'Pengguna',
  Wrench: 'Servis',
  AlertTriangle: 'Peringatan',
  CircleSlash: 'Hilang',
  ArrowRightLeft: 'Pindah',
  Clock: 'Waktu',
  ShieldCheck: 'Aman',
  PackageCheck: 'Paket',
  Archive: 'Arsip',
  Tag: 'Label',
};

function suggestCategoryCode(name: string): string {
  const words = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'KAT';
  if (words.length === 1) return words[0].slice(0, 4);
  return words
    .map((w) => w[0])
    .join('')
    .slice(0, 5);
}

function suggestCategorySlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function KategoriBarangView({
  ownerId,
  categories,
  loadingCategories,
  items,
  canCreate,
  canEdit,
  canDelete,
  onFilterItemsByCategory,
  onOpenExcelImport,
  tableActions,
  onOpenTableActionsEditor,
  showActionsCustomizeButton = true,
  showRestoreDefaults = true,
  isPrimaryAdmin,
  onOpenSchemaEditor,
}: KategoriBarangViewProps) {
  const { notifySuccess, notifyError } = useNotification();

  const categoryActionOrder = (tableActions ?? DEFAULT_TABLE_ACTION_ITEMS).filter(
    (act) => {
      if (!act.visible) return false;
      if (act.id === 'edit') return canEdit;
      if (act.id === 'delete') return canDelete;
      return false;
    },
  );
  const canShowSchemaBtn = Boolean(onOpenSchemaEditor) && (Boolean(isPrimaryAdmin) || canEdit);
  const showActionsColumn = categoryActionOrder.length > 0;

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<ActiveFilterTab>('semua');
  const [sortBy, setSortBy] = useState<CategorySortField>('urutan');

  const [formOpen, setFormOpen] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<InventoryCategoryRecord | null>(null);
  const [namaKategori, setNamaKategori] = useState('');
  const [kodeKategori, setKodeKategori] = useState('');
  const [kodeManuallyEdited, setKodeManuallyEdited] = useState(false);
  const [slug, setSlug] = useState('');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [warna, setWarna] = useState<StatusColorKey>('blue');
  const [ikon, setIkon] = useState<StatusIconKey>('PackageCheck');
  const [keterangan, setKeterangan] = useState('');
  const [modelSaran, setModelSaran] = useState<string[]>([]);
  const [newModelInput, setNewModelInput] = useState('');
  const [kataKunci, setKataKunci] = useState<string[]>([]);
  const [newKeywordInput, setNewKeywordInput] = useState('');
  const [urutan, setUrutan] = useState<number>(1);
  const [aktif, setAktif] = useState(true);
  const [syncItemsOnRename, setSyncItemsOnRename] = useState(true);
  const [openSchemaAfterCreate, setOpenSchemaAfterCreate] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] =
    useState<InventoryCategoryRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [restoringDefaults, setRestoringDefaults] = useState(false);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);

  useEffect(() => {
    if (!formOpen && !deleteTarget) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (deleteTarget && !deleting) {
        setDeleteTarget(null);
      } else if (formOpen && !submitting) {
        setFormOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [formOpen, deleteTarget, submitting, deleting]);

  const activeCatalog = useMemo(
    () =>
      buildActiveDeviceCategories(
        categories.map((c) => ({ ...c, aktif: true })),
      ),
    [categories],
  );

  const itemCountByCategorySlug = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const matched = matchItemToDeviceCategory(item, activeCatalog);
      if (matched) {
        counts.set(matched, (counts.get(matched) ?? 0) + 1);
      } else {
        const nameKey = item.namaBarang.trim().toLowerCase();
        counts.set(`raw:${nameKey}`, (counts.get(`raw:${nameKey}`) ?? 0) + 1);
      }
    }
    return counts;
  }, [items, activeCatalog]);

  const getItemCount = (cat: InventoryCategoryRecord): number => {
    const bySlug = itemCountByCategorySlug.get(cat.slug) ?? 0;
    if (bySlug > 0) return bySlug;
    return (
      itemCountByCategorySlug.get(`raw:${cat.namaKategori.trim().toLowerCase()}`) ??
      0
    );
  };

  const summaryStats = useMemo(() => {
    const activeCount = categories.filter((c) => c.aktif).length;
    const inactiveCount = categories.length - activeCount;
    const totalLinked = categories.reduce(
      (sum, c) => sum + getItemCount(c),
      0,
    );
    return {
      total: categories.length,
      activeCount,
      inactiveCount,
      totalLinked,
    };
  }, [categories, itemCountByCategorySlug]);

  const missingDefaultsCount = useMemo(() => {
    const existingSlugs = new Set(
      categories.map((c) => c.slug.trim().toLowerCase()),
    );
    const existingNames = new Set(
      categories.map((c) => c.namaKategori.trim().toLowerCase()),
    );
    return DEFAULT_CATEGORY_DEFINITIONS.filter(
      (def) =>
        !existingSlugs.has(def.slug.toLowerCase()) &&
        !existingNames.has(def.namaKategori.toLowerCase()),
    ).length;
  }, [categories]);

  const sortedAndFilteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = categories.filter((c) => {
      if (activeFilter === 'aktif' && !c.aktif) return false;
      if (activeFilter === 'nonaktif' && c.aktif) return false;
      if (!q) return true;
      return (
        c.namaKategori.toLowerCase().includes(q) ||
        c.kodeKategori.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        c.keterangan.toLowerCase().includes(q) ||
        c.modelSaran.some((m) => m.toLowerCase().includes(q)) ||
        c.kataKunci.some((k) => k.toLowerCase().includes(q))
      );
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'nama-asc':
          return a.namaKategori.localeCompare(b.namaKategori, 'id');
        case 'nama-desc':
          return b.namaKategori.localeCompare(a.namaKategori, 'id');
        case 'count-desc': {
          const diff = getItemCount(b) - getItemCount(a);
          return diff !== 0 ? diff : a.urutan - b.urutan;
        }
        case 'urutan':
        default: {
          if (a.urutan !== b.urutan) return a.urutan - b.urutan;
          return a.namaKategori.localeCompare(b.namaKategori, 'id');
        }
      }
    });
  }, [categories, searchQuery, activeFilter, sortBy, itemCountByCategorySlug]);

  const openCreateModal = () => {
    const nextOrder =
      categories.reduce((max, c) => Math.max(max, c.urutan), 0) + 1;
    setEditingCategory(null);
    setNamaKategori('');
    setKodeKategori('');
    setKodeManuallyEdited(false);
    setSlug('');
    setSlugManuallyEdited(false);
    setWarna('blue');
    setIkon('PackageCheck');
    setKeterangan('');
    setModelSaran([]);
    setNewModelInput('');
    setKataKunci([]);
    setNewKeywordInput('');
    setUrutan(Math.min(1000, nextOrder));
    setAktif(true);
    setSyncItemsOnRename(true);
    setOpenSchemaAfterCreate(true);
    setFormOpen(true);
  };

  const openEditModal = (record: InventoryCategoryRecord) => {
    setEditingCategory(record);
    setNamaKategori(record.namaKategori);
    setKodeKategori(record.kodeKategori);
    setKodeManuallyEdited(true);
    setSlug(record.slug);
    setSlugManuallyEdited(true);
    setWarna(record.warna);
    setIkon(record.ikon);
    setKeterangan(record.keterangan);
    setModelSaran(record.modelSaran ?? []);
    setNewModelInput('');
    setKataKunci(record.kataKunci ?? []);
    setNewKeywordInput('');
    setUrutan(record.urutan);
    setAktif(record.aktif);
    setSyncItemsOnRename(true);
    setFormOpen(true);
  };

  const handleNamaChange = (value: string) => {
    setNamaKategori(value);
    if (!kodeManuallyEdited && !editingCategory) {
      setKodeKategori(suggestCategoryCode(value));
    }
    if (!slugManuallyEdited && !editingCategory) {
      setSlug(suggestCategorySlug(value));
    }
  };

  const handleAddModelChip = () => {
    const clean = toTitleCase(newModelInput)
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, FIELD_LIMITS.categoryModelMax);
    if (!clean) return;
    if (
      modelSaran.some((m) => m.toLowerCase() === clean.toLowerCase()) ||
      modelSaran.length >= 15
    ) {
      setNewModelInput('');
      return;
    }
    setModelSaran((prev) => [...prev, clean]);
    setNewModelInput('');
  };

  const handleAddKeywordChip = () => {
    const clean = newKeywordInput
      .trim()
      .toLowerCase()
      .slice(0, FIELD_LIMITS.categoryKeywordMax);
    if (!clean) return;
    if (
      kataKunci.some((k) => k.toLowerCase() === clean) ||
      kataKunci.length >= 20
    ) {
      setNewKeywordInput('');
      return;
    }
    setKataKunci((prev) => [...prev, clean]);
    setNewKeywordInput('');
  };

  const handleSubmitForm = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = toTitleCase(namaKategori).trim().replace(/\s+/g, ' ');
    const cleanCode = (kodeKategori.trim() || suggestCategoryCode(cleanName))
      .toUpperCase()
      .slice(0, FIELD_LIMITS.categoryKodeMax);

    if (!cleanName) {
      notifyError('Validasi Gagal', 'Nama kategori barang wajib diisi.');
      return;
    }

    const finalModels = modelSaran.map((m) => toTitleCase(m).trim()).filter(Boolean);
    if (newModelInput.trim() && finalModels.length < 15) {
      const m = toTitleCase(newModelInput)
        .trim()
        .slice(0, FIELD_LIMITS.categoryModelMax);
      if (m && !finalModels.some((x) => x.toLowerCase() === m.toLowerCase())) {
        finalModels.push(m);
      }
    }

    const finalKeywords = [...kataKunci];
    if (newKeywordInput.trim() && finalKeywords.length < 20) {
      const kw = newKeywordInput
        .trim()
        .toLowerCase()
        .slice(0, FIELD_LIMITS.categoryKeywordMax);
      if (!finalKeywords.includes(kw)) {
        finalKeywords.push(kw);
      }
    }
    if (finalKeywords.length === 0) {
      finalKeywords.push(cleanName.toLowerCase().slice(0, FIELD_LIMITS.categoryKeywordMax));
    }

    const payload: InventoryCategoryFormInput = {
      slug: (slug.trim() || suggestCategorySlug(cleanName)).slice(0, 40),
      namaKategori: cleanName,
      kodeKategori: cleanCode,
      warna,
      ikon,
      keterangan: toTitleCase(keterangan).trim(),
      modelSaran: finalModels,
      kataKunci: finalKeywords,
      urutan: Math.min(1000, Math.max(0, Math.round(Number(urutan) || 0))),
      aktif,
    };

    setSubmitting(true);
    try {
      if (editingCategory) {
        const matchingItems = items.filter((it) => {
          const matched = matchItemToDeviceCategory(it, activeCatalog);
          return (
            matched === editingCategory.slug ||
            it.namaBarang.trim().toLowerCase() ===
              editingCategory.namaKategori.trim().toLowerCase()
          );
        });
        const res = await updateInventoryCategory(editingCategory, payload, {
          syncItems: syncItemsOnRename,
          matchingItems,
        });
        setFormOpen(false);
        const syncedNote =
          res.updatedItemsCount > 0
            ? ` ${res.updatedItemsCount} unit barang ikut disinkronkan.`
            : '';
        notifySuccess(
          'Kategori Diperbarui!',
          `Kategori "${payload.namaKategori}" (${payload.kodeKategori}) berhasil disimpan.${syncedNote}`,
          { sound: 'update' },
        );
      } else {
        await createInventoryCategory(ownerId, payload);
        setFormOpen(false);
        notifySuccess(
          'Kategori Ditambahkan!',
          payload.aktif
            ? `Kategori barang "${payload.namaKategori}" (${payload.kodeKategori}) ditambahkan dan tampilannya otomatis dibuat di Dashboard.`
            : `Kategori barang "${payload.namaKategori}" (${payload.kodeKategori}) berhasil ditambahkan.`,
          { sound: 'create' },
        );
        if (openSchemaAfterCreate && onOpenSchemaEditor) {
          onOpenSchemaEditor(payload.slug || suggestCategorySlug(payload.namaKategori));
        }
      }
    } catch (err) {
      notifyError(
        editingCategory ? 'Gagal Mengubah Kategori' : 'Gagal Menambah Kategori',
        err instanceof Error
          ? err.message
          : 'Terjadi kendala saat menyimpan data kategori barang.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (record: InventoryCategoryRecord) => {
    if (!canEdit || busyRowId) return;
    setBusyRowId(record.id);
    try {
      await updateInventoryCategory(record, {
        slug: record.slug,
        namaKategori: record.namaKategori,
        kodeKategori: record.kodeKategori,
        warna: record.warna,
        ikon: record.ikon,
        keterangan: record.keterangan,
        modelSaran: record.modelSaran,
        kataKunci: record.kataKunci,
        urutan: record.urutan,
        aktif: !record.aktif,
        ...(record.customSchema !== undefined ? { customSchema: record.customSchema } : {}),
      });
      notifySuccess(
        !record.aktif ? 'Kategori Diaktifkan!' : 'Kategori Dinonaktifkan!',
        `Kategori "${record.namaKategori}" kini ${!record.aktif ? 'aktif di Dashboard, form input & filter' : 'nonaktif'}.`,
        { sound: 'update' },
      );
    } catch (err) {
      notifyError(
        'Gagal Memperbarui Kategori',
        err instanceof Error
          ? err.message
          : 'Gagal mengubah keaktifan kategori barang.',
      );
    } finally {
      setBusyRowId(null);
    }
  };

  const handleMoveOrder = async (
    record: InventoryCategoryRecord,
    direction: -1 | 1,
  ) => {
    if (!canEdit || busyRowId) return;
    const ordered = [...categories].sort((a, b) =>
      a.urutan !== b.urutan
        ? a.urutan - b.urutan
        : a.namaKategori.localeCompare(b.namaKategori, 'id'),
    );
    const idx = ordered.findIndex((c) => c.id === record.id);
    const swapIdx = idx + direction;
    if (idx === -1 || swapIdx < 0 || swapIdx >= ordered.length) return;

    const neighbor = ordered[swapIdx];
    const currentOrder = record.urutan;
    const neighborOrder =
      neighbor.urutan === currentOrder
        ? currentOrder + direction
        : neighbor.urutan;

    setBusyRowId(record.id);
    try {
      await Promise.all([
        updateInventoryCategory(record, {
          slug: record.slug,
          namaKategori: record.namaKategori,
          kodeKategori: record.kodeKategori,
          warna: record.warna,
          ikon: record.ikon,
          keterangan: record.keterangan,
          modelSaran: record.modelSaran,
          kataKunci: record.kataKunci,
          urutan: neighborOrder,
          aktif: record.aktif,
          ...(record.customSchema !== undefined ? { customSchema: record.customSchema } : {}),
        }),
        updateInventoryCategory(neighbor, {
          slug: neighbor.slug,
          namaKategori: neighbor.namaKategori,
          kodeKategori: neighbor.kodeKategori,
          warna: neighbor.warna,
          ikon: neighbor.ikon,
          keterangan: neighbor.keterangan,
          modelSaran: neighbor.modelSaran,
          kataKunci: neighbor.kataKunci,
          urutan: currentOrder,
          aktif: neighbor.aktif,
          ...(neighbor.customSchema !== undefined ? { customSchema: neighbor.customSchema } : {}),
        }),
      ]);
      notifySuccess(
        'Urutan Diperbarui!',
        `Posisi kategori "${record.namaKategori}" berhasil dipindahkan.`,
        { sound: 'update' },
      );
    } catch (err) {
      notifyError(
        'Gagal Mengubah Urutan',
        err instanceof Error ? err.message : 'Gagal mengubah urutan kategori.',
      );
    } finally {
      setBusyRowId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !canDelete) return;
    const name = deleteTarget.namaKategori;
    setDeleting(true);
    try {
      await deleteInventoryCategory(deleteTarget);
      setDeleteTarget(null);
      notifySuccess(
        'Kategori Terhapus!',
        `Kategori "${name}" berhasil dihapus dari master kategori.`,
        { sound: 'delete' },
      );
    } catch (err) {
      notifyError(
        'Gagal Menghapus Kategori',
        err instanceof Error
          ? err.message
          : 'Gagal menghapus data kategori barang.',
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleRestoreDefaults = async () => {
    if (!canCreate || restoringDefaults) return;
    setRestoringDefaults(true);
    try {
      const added = await seedDefaultInventoryCategories(ownerId, categories);
      if (added === 0) {
        notifySuccess(
          'Sudah Lengkap',
          'Seluruh 5 kategori perangkat utama (HT, RIG, HHT, Pager, VMT) sudah tersedia.',
        );
      } else {
        notifySuccess(
          'Kategori Bawaan Dipulihkan!',
          `${added} kategori perangkat bawaan berhasil ditambahkan.`,
          { sound: 'create' },
        );
      }
    } catch (err) {
      notifyError(
        'Gagal Memulihkan Kategori',
        err instanceof Error
          ? err.message
          : 'Gagal memulihkan kategori barang bawaan.',
      );
    } finally {
      setRestoringDefaults(false);
    }
  };

  const editingMatchingItemsCount = useMemo(() => {
    if (!editingCategory) return 0;
    return getItemCount(editingCategory);
  }, [editingCategory, itemCountByCategorySlug]);

  const deleteMatchingItemsCount = useMemo(() => {
    if (!deleteTarget) return 0;
    return getItemCount(deleteTarget);
  }, [deleteTarget, itemCountByCategorySlug]);

  return (
    <div className="space-y-5">
      {/* Summary Metric Strip */}
      <div className="grid grid-cols-1 gap-3 @[380px]/main:grid-cols-2 @[760px]/main:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Kategori
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
            {summaryStats.total}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Kategori Aktif
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
            {summaryStats.activeCount}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Kategori Nonaktif
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-700 tabular-nums dark:text-slate-300">
            {summaryStats.inactiveCount}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Unit Terkategori
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-blue-600 tabular-nums dark:text-sky-400">
            {summaryStats.totalLinked}
          </p>
        </div>
      </div>

      {/* Main CRUD Table Card */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-200/80 px-4 py-4 sm:px-5 dark:border-slate-800">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Master Kategori Barang (CRUD)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Kelola jenis kategori barang beserta kode QR, saran model perangkat, dan kata kunci pengelompokan otomatis di Input Barang &amp; Data Barang.
              </p>
            </div>

            {categories.length > 0 && (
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
                        : `Pulihkan Bawaan (${missingDefaultsCount})`}
                    </span>
                  </button>
                )}

                {canCreate && onOpenExcelImport && (
                  <button
                    type="button"
                    onClick={() => onOpenExcelImport()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-2 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950/80"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>Impor Excel</span>
                  </button>
                )}

                {canCreate && (
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tambah Kategori</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Search, Active Tabs & Sort */}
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
                onCompositionEnd={(e) => handleTitleCaseCompositionEnd(e, setSearchQuery)}
                onBlur={() => setSearchQuery((prev) => toTitleCase(prev))}
                placeholder="Cari kategori, kode QR, model saran, atau kata kunci..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:placeholder:text-slate-400 dark:focus:bg-slate-800"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Filter keaktifan kategori"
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
                ariaLabel="Urutkan kategori barang"
                headerLabel="Urutkan Kategori"
                leadingIcon={ArrowUpDown}
                leadingPrefix="Urut:"
                value={sortBy}
                onChange={(val) => setSortBy(val as CategorySortField)}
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
                    label: 'Jumlah Unit Terbanyak',
                    hint: 'Kategori dengan aset terbanyak di atas',
                    Icon: FolderKanban,
                  },
                ]}
              />
            </div>
          </div>
        </div>

        {/* Loading / Empty / List */}
        {loadingCategories ? (
          <div className="divide-y divide-slate-100 p-4 dark:divide-slate-800">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-4 py-3 animate-pulse"
              >
                <div className="flex items-center gap-3">
                  <div className="h-5 w-8 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-5 w-36 rounded bg-slate-200 dark:bg-slate-800" />
                </div>
                <div className="h-5 w-44 rounded bg-slate-100 dark:bg-slate-800/70" />
              </div>
            ))}
          </div>
        ) : sortedAndFilteredCategories.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <FolderKanban className="h-6 w-6" />
            </div>
            <h3 className="mt-3 font-display text-sm font-semibold text-slate-900 dark:text-white">
              {categories.length === 0
                ? 'Belum ada data kategori barang'
                : 'Tidak ada kategori yang cocok'}
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
              {categories.length === 0
                ? 'Tambahkan kategori baru atau pulihkan 5 kategori standar (HT, RIG, HHT, Pager, VMT).'
                : 'Coba ubah kata kunci pencarian atau pilih filter keaktifan lain.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {categories.length === 0 && canCreate && (
                <>
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tambah Kategori Baru</span>
                  </button>
                  {showRestoreDefaults && (
                    <button
                      type="button"
                      onClick={handleRestoreDefaults}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Pulihkan Kategori Bawaan</span>
                    </button>
                  )}
                </>
              )}
              {categories.length > 0 && (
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
            {/* Mobile Card List (< md) */}
            <div className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
              {sortedAndFilteredCategories.map((row) => {
                const count = getItemCount(row);
                const isBusy = busyRowId === row.id;
                const colorMeta =
                  STATUS_COLOR_META[row.warna] ?? STATUS_COLOR_META.blue;
                const IconComp = getStatusIconComponent(row.ikon);

                return (
                  <div
                    key={row.id}
                    className={`p-4 space-y-3 ${!row.aktif ? 'opacity-65' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-semibold tabular-nums">
                            #{row.urutan}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            {row.kodeKategori}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${colorMeta.surfaceClass}`}
                          >
                            <IconComp className="h-3.5 w-3.5" />
                          </span>
                          <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {row.namaKategori}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onFilterItemsByCategory(row.slug)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 tabular-nums hover:border-blue-300 hover:text-blue-700 cursor-pointer shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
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

                    {row.modelSaran.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {row.modelSaran.slice(0, 4).map((m) => (
                          <span
                            key={m}
                            className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          >
                            {m}
                          </span>
                        ))}
                        {row.modelSaran.length > 4 && (
                          <span className="text-[10px] text-slate-400">
                            +{row.modelSaran.length - 4} lainnya
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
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

                      <div className="flex flex-wrap items-center gap-1.5">
                        {categoryActionOrder.map((act) =>
                          act.id === 'edit' ? (
                            <button
                              key={`cat-m-${row.id}-edit`}
                              type="button"
                              onClick={() => openEditModal(row)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </button>
                          ) : (
                            <button
                              key={`cat-m-${row.id}-delete`}
                              type="button"
                              onClick={() => setDeleteTarget(row)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50/70 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 cursor-pointer dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Hapus</span>
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Data Table (md+) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <th className="w-24 px-4 py-3">Urutan</th>
                    <th className="w-28 px-4 py-3">Kode QR</th>
                    <th className="px-4 py-3">Nama Kategori</th>
                    <th className="px-4 py-3">Saran Model &amp; Keterangan</th>
                    <th className="w-28 px-4 py-3 text-right">Total Unit</th>
                    <th className="w-24 px-4 py-3">Status</th>
                    {showActionsColumn && (
                      <th className="w-28 px-4 py-3 text-right">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {sortedAndFilteredCategories.map((row, idx) => {
                    const count = getItemCount(row);
                    const isBusy = busyRowId === row.id;
                    const colorMeta =
                      STATUS_COLOR_META[row.warna] ?? STATUS_COLOR_META.blue;
                    const IconComp = getStatusIconComponent(row.ikon);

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
                              !searchQuery.trim() && (
                                <div className="flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    disabled={idx === 0 || isBusy}
                                    onClick={() => handleMoveOrder(row, -1)}
                                    className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-25 cursor-pointer dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                                    title="Naikkan urutan"
                                    aria-label={`Naikkan urutan ${row.namaKategori}`}
                                  >
                                    <ArrowUp className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={
                                      idx ===
                                        sortedAndFilteredCategories.length - 1 ||
                                      isBusy
                                    }
                                    onClick={() => handleMoveOrder(row, 1)}
                                    className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-25 cursor-pointer dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                                    title="Turunkan urutan"
                                    aria-label={`Turunkan urutan ${row.namaKategori}`}
                                  >
                                    <ArrowDown className="h-3 w-3" />
                                  </button>
                                </div>
                              )}
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            {row.kodeKategori}
                          </span>
                          <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                            {row.slug}
                          </p>
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${colorMeta.surfaceClass}`}
                            >
                              <IconComp className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {row.namaKategori}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="max-w-md px-4 py-3 text-slate-600 dark:text-slate-400">
                          {row.keterangan && (
                            <p className="line-clamp-1 text-[11px]">
                              {row.keterangan}
                            </p>
                          )}
                          {row.modelSaran.length > 0 ? (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {row.modelSaran.slice(0, 3).map((m) => (
                                <span
                                  key={m}
                                  className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                >
                                  {m}
                                </span>
                              ))}
                              {row.modelSaran.length > 3 && (
                                <span className="text-[10px] text-slate-400">
                                  +{row.modelSaran.length - 3}
                                </span>
                              )}
                            </div>
                          ) : (
                            !row.keterangan && <span>—</span>
                          )}
                        </td>

                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onFilterItemsByCategory(row.slug)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono font-semibold text-slate-800 tabular-nums transition-colors hover:bg-blue-50 hover:text-blue-700 cursor-pointer dark:text-slate-200 dark:hover:bg-blue-950/60 dark:hover:text-sky-300"
                            title={`Tampilkan ${count} unit kategori ${row.namaKategori}`}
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
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              row.aktif
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            } ${
                              canEdit
                                ? 'cursor-pointer hover:opacity-85'
                                : 'cursor-default'
                            }`}
                          >
                            <span>{row.aktif ? 'Aktif' : 'Nonaktif'}</span>
                          </button>
                        </td>

                        {showActionsColumn && (
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {categoryActionOrder.map((act) =>
                                act.id === 'edit' ? (
                                  <button
                                    key={`cat-d-${row.id}-edit`}
                                    type="button"
                                    onClick={() => openEditModal(row)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-700 cursor-pointer whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-700 dark:hover:bg-blue-950/40 dark:hover:text-sky-300"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                    <span>Edit</span>
                                  </button>
                                ) : (
                                  <button
                                    key={`cat-d-${row.id}-delete`}
                                    type="button"
                                    onClick={() => setDeleteTarget(row)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-red-600 transition-colors hover:border-red-300 hover:bg-red-50 cursor-pointer whitespace-nowrap dark:border-red-900/60 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/40"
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

      {/* Add / Edit Category Modal */}
      {formOpen &&
        (() => {
          const modalNode = (
            <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="category-form-title"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h2
                  id="category-form-title"
                  className="font-display text-base font-semibold text-slate-900 dark:text-white"
                >
                  {editingCategory
                    ? 'Edit Kategori Barang'
                    : 'Tambah Kategori Barang Baru'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {editingCategory
                    ? 'Perbarui identitas kategori, kode QR, model saran, atau kata kunci pengelompokan.'
                    : 'Buat kategori barang baru agar muncul di menu Input Barang, form modal, dan filter tabel.'}
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Tutup form kategori"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-4 p-6">
              {/* Live Preview */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border ${STATUS_COLOR_META[warna].surfaceClass}`}
                  >
                    {(() => {
                      const Ico = getStatusIconComponent(ikon);
                      return <Ico className="h-4 w-4" />;
                    })()}
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {namaKategori.trim() || 'Nama Kategori Barang'}
                    </p>
                    <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      Awalan QR: {(kodeKategori || 'KAT').toUpperCase()}-...
                    </p>
                  </div>
                </div>
                <span className="rounded-md bg-white px-2 py-1 font-mono text-[10px] font-semibold text-slate-600 shadow-2xs dark:bg-slate-800 dark:text-slate-300">
                  slug: {slug || suggestCategorySlug(namaKategori) || 'kategori'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <label
                    htmlFor="cat-nama"
                    className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Nama Kategori <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="cat-nama"
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.categoryNamaMax}
                    value={namaKategori}
                    onChange={(e) => handleTitleCaseInput(e, handleNamaChange)}
                    onCompositionEnd={(e) =>
                      handleTitleCaseCompositionEnd(e, handleNamaChange)
                    }
                    onBlur={() => handleNamaChange(toTitleCase(namaKategori))}
                    placeholder="Contoh: Router / Repeater Radio"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-3">
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="cat-kode"
                      className="text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Kode QR <span className="text-red-600">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setKodeKategori(suggestCategoryCode(namaKategori))}
                      className="text-[10px] font-medium text-blue-600 hover:underline cursor-pointer dark:text-sky-400"
                      title="Saran kode otomatis dari nama kategori"
                    >
                      Auto
                    </button>
                  </div>
                  <input
                    id="cat-kode"
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.categoryKodeMax}
                    value={kodeKategori}
                    onChange={(e) => {
                      setKodeManuallyEdited(true);
                      setKodeKategori(e.target.value.toUpperCase());
                    }}
                    placeholder="RPT"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs uppercase text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="cat-slug"
                      className="text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Slug ID
                    </label>
                    <button
                      type="button"
                      onClick={() => setSlug(suggestCategorySlug(namaKategori))}
                      className="text-[10px] font-medium text-blue-600 hover:underline cursor-pointer dark:text-sky-400"
                      title="Saran slug otomatis dari nama kategori"
                    >
                      Auto
                    </button>
                  </div>
                  <input
                    id="cat-slug"
                    type="text"
                    maxLength={40}
                    value={slug}
                    onChange={(e) => {
                      setSlugManuallyEdited(true);
                      setSlug(
                        e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''),
                      );
                    }}
                    placeholder="repeater"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="cat-urutan"
                    className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Urutan
                  </label>
                  <input
                    id="cat-urutan"
                    type="number"
                    min={0}
                    max={1000}
                    value={urutan}
                    onChange={(e) => setUrutan(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {/* Color Picker */}
              <div>
                <span className="mb-2 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Warna Kategori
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
                  Ikon Kategori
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

              {/* Suggested Models Editor */}
              <div>
                <label
                  htmlFor="cat-model-input"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Daftar Saran Model Perangkat (Opsional, maks. 15)
                </label>
                <div className="flex gap-2">
                  <input
                    id="cat-model-input"
                    type="text"
                    maxLength={FIELD_LIMITS.categoryModelMax}
                    value={newModelInput}
                    onChange={(e) => handleTitleCaseInput(e, setNewModelInput)}
                    onCompositionEnd={(e) =>
                      handleTitleCaseCompositionEnd(e, setNewModelInput)
                    }
                    onBlur={() => setNewModelInput((prev) => toTitleCase(prev))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddModelChip();
                      }
                    }}
                    placeholder="Ketik tipe/model (misal: Motorola SLR5300) lalu klik Tambah..."
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddModelChip}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    + Tambah
                  </button>
                </div>
                {modelSaran.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {modelSaran.map((model) => (
                      <span
                        key={model}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-[11px] font-medium text-blue-800 dark:border-blue-800/60 dark:bg-blue-950/40 dark:text-sky-200"
                      >
                        <span>{model}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setModelSaran((prev) =>
                              prev.filter((item) => item !== model),
                            )
                          }
                          className="text-blue-600 hover:text-red-600 cursor-pointer dark:text-sky-300"
                          aria-label={`Hapus saran model ${model}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Matching Keywords Editor */}
              <div>
                <label
                  htmlFor="cat-keyword-input"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Kata Kunci Pencocokan Otomatis (Opsional, maks. 20)
                </label>
                <div className="flex gap-2">
                  <input
                    id="cat-keyword-input"
                    type="text"
                    maxLength={FIELD_LIMITS.categoryKeywordMax}
                    value={newKeywordInput}
                    onChange={(e) => setNewKeywordInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddKeywordChip();
                      }
                    }}
                    placeholder="Contoh: repeater, slr5300 (untuk deteksi kategori di Data Barang)"
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddKeywordChip}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    + Tambah
                  </button>
                </div>
                {kataKunci.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {kataKunci.map((kw) => (
                      <span
                        key={kw}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        <span>{kw}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setKataKunci((prev) => prev.filter((item) => item !== kw))
                          }
                          className="text-slate-500 hover:text-red-600 cursor-pointer"
                          aria-label={`Hapus kata kunci ${kw}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="cat-keterangan"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Keterangan
                </label>
                <textarea
                  id="cat-keterangan"
                  rows={2}
                  maxLength={FIELD_LIMITS.categoryKeteranganMax}
                  value={keterangan}
                  onChange={(e) => handleTitleCaseInput(e, setKeterangan)}
                  onCompositionEnd={(e) =>
                    handleTitleCaseCompositionEnd(e, setKeterangan)
                  }
                  onBlur={() => setKeterangan((prev) => toTitleCase(prev))}
                  placeholder="Jelaskan fungsi atau kelompok perangkat pada kategori ini..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs cursor-pointer dark:border-slate-800 dark:bg-slate-800/50">
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Kategori Aktif di Menu Input &amp; Filter
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Kategori aktif tampil sebagai pilihan cepat di menu Input Barang, form modal, dan filter Data Barang.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={aktif}
                  onChange={(e) => setAktif(e.target.checked)}
                  className="h-4 w-4 accent-blue-600 rounded"
                />
              </label>

              {!editingCategory && canShowSchemaBtn && (
                <label className="flex items-center justify-between gap-3 rounded-xl border border-blue-200/80 bg-blue-50/60 px-3.5 py-2.5 text-xs cursor-pointer dark:border-blue-900/60 dark:bg-blue-950/30">
                  <div>
                    <span className="font-semibold text-blue-900 dark:text-sky-200">
                      Atur Kolom Tabel &amp; Input Form Setelah Disimpan
                    </span>
                    <p className="text-[11px] text-blue-700/80 dark:text-sky-300/80">
                      Buka editor skema langsung setelah kategori dibuat untuk menambahkan field kustom atau mengatur kolom tabel.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={openSchemaAfterCreate}
                    onChange={(e) => setOpenSchemaAfterCreate(e.target.checked)}
                    className="h-4 w-4 accent-blue-600 rounded"
                  />
                </label>
              )}

              {editingCategory &&
                editingMatchingItemsCount > 0 &&
                namaKategori.trim() !== editingCategory.namaKategori.trim() && (
                  <label className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950 cursor-pointer dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                    <input
                      type="checkbox"
                      checked={syncItemsOnRename}
                      onChange={(e) => setSyncItemsOnRename(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-amber-600 rounded"
                    />
                    <span>
                      Perbarui otomatis nama barang pada{' '}
                      <strong className="font-mono tabular-nums">
                        {editingMatchingItemsCount}
                      </strong>{' '}
                      unit yang terhubung dengan kategori{' '}
                      <strong>&ldquo;{editingCategory.namaKategori}&rdquo;</strong>.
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
                    : editingCategory
                      ? 'Simpan Perubahan'
                      : 'Tambah Kategori'}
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
          aria-labelledby="delete-category-title"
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
                  id="delete-category-title"
                  className="font-display text-base font-semibold text-slate-900 dark:text-white"
                >
                  Hapus Kategori Barang?
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Anda akan menghapus kategori{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {deleteTarget.namaKategori}
                  </strong>{' '}
                  (<span className="font-mono">{deleteTarget.kodeKategori}</span>).
                </p>
              </div>
            </div>

            {deleteMatchingItemsCount > 0 && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-200">
                <p>
                  Terdapat{' '}
                  <strong className="font-mono tabular-nums">
                    {deleteMatchingItemsCount}
                  </strong>{' '}
                  unit barang di inventaris yang terkait kategori ini. Data unit barang tetap aman dan tidak ikut terhapus.
                </p>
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
                {deleting ? 'Menghapus...' : 'Ya, Hapus Kategori'}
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
