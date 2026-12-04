import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Columns2,
  Download,
  Eye,
  EyeOff,
  FileText,
  GripVertical,
  History,
  Laptop,
  LayoutGrid,
  Maximize2,
  PackagePlus,
  Pencil,
  Plus,
  Radio,
  RadioTower,
  RefreshCw,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  auth,
  fetchAllInventoryHistory,
  subscribeToActivityLogs,
  toTimestampMillis,
} from '../lib/firebase';
import {
  getDisplayKodeBarang,
  parseLocalDateTimeMs,
  STATUS_COLOR_META,
  type HistoryFieldChanged,
  type InventoryCategoryRecord,
  type InventoryHistoryEntry,
  type InventoryItem,
  type InventoryStatus,
} from '../types/inventory';
import {
  buildCategoryDashboardWidgetId,
  CATEGORY_WIDGET_PREFIX,
  DASHBOARD_KPI_META,
  DEFAULT_DASHBOARD_LAYOUT,
  getDashboardPresets,
  getDashboardWidgetMeta,
  getNewlyDiscoveredDashboardWidgetIds,
  isDeprecatedDashboardWidget,
  normalizeDashboardLayoutConfig,
  registerDashboardWidgets,
  subscribeDashboardWidgetRegistry,
  subscribePersistedDashboardWidgetIds,
  type DashboardKpiId,
  type DashboardLayoutConfig,
  type DashboardWidgetCategory,
  type DashboardWidgetConfig,
  type DashboardWidgetId,
  type DashboardWidgetSpan,
} from '../utils/dashboardLayout';
import { normalizeStatusKey } from '../utils/statusPrint';
import {
  isBuiltinDeviceCategorySlug,
  matchItemToDeviceCategory,
  type DeviceCategoryId,
} from '../utils/deviceCatalog';
import {
  buildMonthlyInventorySummary,
  getCurrentMonthKey,
} from '../utils/monthlyReport';
import { AssetImage } from './AssetImage';
import { useCategoryDefinitions } from './CategoryContext';
import { DashboardClockWidget } from './DashboardClockWidget';
import { InventoryTrendChart } from './InventoryTrendChart';
import { PageLoadingScreen } from './PageLoadingScreen';
import { getStatusIconComponent, StatusIndicator } from './StatusIndicator';
import { StatusPieChart } from './StatusPieChart';

export interface DashboardCustomPanel {
  id: DashboardWidgetId;
  title: string;
  description: string;
  defaultSpan?: DashboardWidgetSpan;
  defaultVisible?: boolean;
  category?: DashboardWidgetCategory;
  insertAfter?: DashboardWidgetId;
  render: (context: { span: DashboardWidgetSpan }) => ReactNode;
}

interface DashboardProps {
  userId?: string;
  isAdmin?: boolean;
  isPrimaryAdmin?: boolean;
  canViewData?: boolean;
  layoutConfig?: DashboardLayoutConfig;
  savingLayout?: boolean;
  onChangeLayout?: (next: DashboardLayoutConfig) => Promise<void> | void;
  onOpenLayoutSettings?: () => void;
  extraPanels?: DashboardCustomPanel[];
  items: InventoryItem[];
  loading: boolean;
  seeding?: boolean;
  canCreate?: boolean;
  onSeedSamples?: () => void;
  onSelectStatus: (status: InventoryStatus) => void;
  onOpenTable: () => void;
  onOpenItem: (item: InventoryItem) => void;
  onOpenHistory?: () => void;
  onOpenHistoryItem?: (itemId: string) => void;
  onOpenInputBarang?: (categoryId?: DeviceCategoryId) => void;
  onQuickTambahKategori?: (categoryId: DeviceCategoryId) => void;
  onOpenCategoryTable?: (categoryId: DeviceCategoryId) => void;
  canExport?: boolean;
  monthlyPdfBusy?: boolean;
  monthlyPdfProgress?: number;
  onDownloadMonthlyPdf?: () => void;
  onOpenMonthlyReport?: () => void;
}

type LogFilterType = 'semua' | HistoryFieldChanged;

const LOG_FILTER_TABS: Array<{ id: LogFilterType; label: string }> = [
  { id: 'semua', label: 'Semua' },
  { id: 'dibuat', label: 'Baru' },
  { id: 'statusBarang', label: 'Status' },
  { id: 'pengguna', label: 'Pengguna' },
  { id: 'keduanya', label: 'Status & Pengguna' },
  { id: 'dataBarang', label: 'Data & Stok' },
  { id: 'dihapus', label: 'Dihapus' },
];

function describeLogAction(field: HistoryFieldChanged): string {
  if (field === 'dibuat') return 'Pencatatan Awal';
  if (field === 'dihapus') return 'Penghapusan';
  if (field === 'keduanya') return 'Pengguna & Status';
  if (field === 'pengguna') return 'Mutasi Pengguna';
  if (field === 'dataBarang') return 'Data & Stok';
  return 'Perubahan Status';
}

function getLogActionTone(field: HistoryFieldChanged): string {
  if (field === 'dibuat') return 'text-emerald-700 dark:text-emerald-400';
  if (field === 'dihapus') return 'text-rose-600 dark:text-rose-400';
  if (field === 'statusBarang') return 'text-amber-700 dark:text-amber-400';
  if (field === 'pengguna') return 'text-blue-700 dark:text-sky-400';
  if (field === 'keduanya') return 'text-indigo-700 dark:text-indigo-400';
  return 'text-cyan-700 dark:text-cyan-400';
}

function formatLogTime(entry: InventoryHistoryEntry): string {
  if (!entry.createdAt || typeof entry.createdAt.toDate !== 'function') {
    return '';
  }
  return entry.createdAt.toDate().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatLogSummary(entry: InventoryHistoryEntry): string {
  if (entry.changeSummary && entry.changeSummary.trim().length > 0) {
    return entry.changeSummary;
  }
  if (entry.fieldChanged === 'dibuat') {
    const holder = entry.newPengguna?.trim() || 'Gudang / Belum Ditentukan';
    return `Barang didaftarkan dengan status ${entry.newStatus} · Pengguna: ${holder}`;
  }
  if (entry.fieldChanged === 'dihapus') {
    const details = [
      entry.previousStatus ? `Status terakhir: ${entry.previousStatus}` : '',
      entry.previousPengguna ? `Pengguna terakhir: ${entry.previousPengguna}` : '',
    ].filter(Boolean);
    return details.length > 0
      ? `Barang dihapus (${details.join(' · ')})`
      : 'Barang dihapus secara permanen dari inventaris';
  }
  const parts: string[] = [];
  if (entry.previousStatus && entry.previousStatus !== entry.newStatus) {
    parts.push(`Status: ${entry.previousStatus} → ${entry.newStatus}`);
  }
  if (entry.previousPengguna !== entry.newPengguna) {
    parts.push(
      `Pengguna: ${entry.previousPengguna || 'Kosong'} → ${entry.newPengguna || 'Kosong'}`,
    );
  }
  return parts.length > 0
    ? parts.join(' · ')
    : `Pembaruan data inventaris (${entry.newStatus})`;
}

export function Dashboard({
  userId,
  isAdmin = false,
  isPrimaryAdmin = false,
  canViewData = true,
  layoutConfig,
  savingLayout = false,
  onChangeLayout,
  onOpenLayoutSettings,
  extraPanels = [],
  items,
  loading,
  seeding = false,
  canCreate = true,
  onSeedSamples,
  onSelectStatus,
  onOpenTable,
  onOpenItem,
  onOpenHistory,
  onOpenHistoryItem,
  onQuickTambahKategori,
  onOpenCategoryTable,
  canExport = false,
  monthlyPdfBusy = false,
  monthlyPdfProgress = 0,
  onDownloadMonthlyPdf,
  onOpenMonthlyReport,
}: DashboardProps) {
  const { activeCategories, records: categoryRecords } = useCategoryDefinitions();
  const canConfigureLayout = Boolean(isPrimaryAdmin);
  const [legacyHistoryEntries, setLegacyHistoryEntries] = useState<InventoryHistoryEntry[]>([]);
  const [realTimeHistoryEntries, setRealTimeHistoryEntries] = useState<InventoryHistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState<LogFilterType>('semua');
  const [historyRefreshTick, setHistoryRefreshTick] = useState(0);

  // Dashboard layout customization state (authoritatively driven by Primary Admin via Firestore)
  const [registryTick, setRegistryTick] = useState(0);
  const [newlyDiscoveredIds, setNewlyDiscoveredIds] = useState<Set<DashboardWidgetId>>(
    () => getNewlyDiscoveredDashboardWidgetIds(),
  );
  const [layout, setLayout] = useState<DashboardLayoutConfig>(() =>
    normalizeDashboardLayoutConfig(layoutConfig ?? DEFAULT_DASHBOARD_LAYOUT),
  );
  const [editMode, setEditMode] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [draggedWidgetId, setDraggedWidgetId] =
    useState<DashboardWidgetId | null>(null);
  const [dragOverWidgetId, setDragOverWidgetId] =
    useState<DashboardWidgetId | null>(null);

  useEffect(() => {
    if (!extraPanels || extraPanels.length === 0) return;
    registerDashboardWidgets(
      extraPanels.map((p) => ({
        id: p.id,
        title: p.title,
        description: p.description,
        defaultSpan: p.defaultSpan ?? 'full',
        defaultVisible: p.defaultVisible ?? true,
        category: p.category ?? 'lainnya',
        insertAfter: p.insertAfter,
      })),
    );
  }, [extraPanels]);

  useEffect(() => {
    const unsubRegistry = subscribeDashboardWidgetRegistry(() => {
      setRegistryTick((t) => t + 1);
      setNewlyDiscoveredIds(getNewlyDiscoveredDashboardWidgetIds());
    });
    const unsubPersisted = subscribePersistedDashboardWidgetIds(() => {
      setNewlyDiscoveredIds(getNewlyDiscoveredDashboardWidgetIds());
    });
    return () => {
      unsubRegistry();
      unsubPersisted();
    };
  }, []);

  useEffect(() => {
    setLayout(normalizeDashboardLayoutConfig(layoutConfig ?? DEFAULT_DASHBOARD_LAYOUT));
  }, [layoutConfig, registryTick]);

  useEffect(() => {
    if (!canConfigureLayout) {
      setEditMode(false);
      setPickerOpen(false);
      setDraggedWidgetId(null);
      setDragOverWidgetId(null);
    }
  }, [canConfigureLayout]);

  const updateLayout = useCallback(
    (
      updater:
        | DashboardLayoutConfig
        | ((prev: DashboardLayoutConfig) => DashboardLayoutConfig),
    ) => {
      if (!canConfigureLayout) return;
      setLayout((prev) => {
        const next =
          typeof updater === 'function' ? updater(prev) : updater;
        const normalized = normalizeDashboardLayoutConfig(next);
        if (onChangeLayout) {
          void Promise.resolve(onChangeLayout(normalized)).catch(() => {});
        }
        return normalized;
      });
    },
    [canConfigureLayout, onChangeLayout],
  );

  const handleToggleWidgetVisible = useCallback(
    (widgetId: DashboardWidgetId) => {
      updateLayout((prev) => ({
        ...prev,
        widgets: prev.widgets.map((w) =>
          w.id === widgetId ? { ...w, visible: !w.visible } : w,
        ),
      }));
    },
    [updateLayout],
  );

  const handleToggleWidgetSpan = useCallback(
    (widgetId: DashboardWidgetId) => {
      updateLayout((prev) => ({
        ...prev,
        widgets: prev.widgets.map((w) =>
          w.id === widgetId
            ? { ...w, span: w.span === 'full' ? 'half' : 'full' }
            : w,
        ),
      }));
    },
    [updateLayout],
  );

  const handleMoveConfigurableWidget = useCallback(
    (widgetId: DashboardWidgetId, direction: -1 | 1) => {
      updateLayout((prev) => {
        const configurableIndices = prev.widgets
          .map((w, idx) => (!isDeprecatedDashboardWidget(w.id) ? idx : -1))
          .filter((idx) => idx !== -1);
        const currentRawIdx = prev.widgets.findIndex((w) => w.id === widgetId);
        const pos = configurableIndices.indexOf(currentRawIdx);
        const targetPos = pos + direction;
        if (pos === -1 || targetPos < 0 || targetPos >= configurableIndices.length) {
          return prev;
        }
        const targetRawIdx = configurableIndices[targetPos];
        const nextWidgets = [...prev.widgets];
        const temp = nextWidgets[currentRawIdx];
        nextWidgets[currentRawIdx] = nextWidgets[targetRawIdx];
        nextWidgets[targetRawIdx] = temp;
        return { ...prev, widgets: nextWidgets };
      });
    },
    [updateLayout],
  );

  const handleMoveVisibleWidget = useCallback(
    (widgetId: DashboardWidgetId, direction: -1 | 1) => {
      updateLayout((prev) => {
        const visibleIndices = prev.widgets
          .map((w, idx) =>
            w.visible &&
            !isDeprecatedDashboardWidget(w.id) &&
            (w.id !== 'monthly-report' || Boolean(canExport && onDownloadMonthlyPdf))
              ? idx
              : -1,
          )
          .filter((idx) => idx !== -1);
        const currentRawIdx = prev.widgets.findIndex((w) => w.id === widgetId);
        const visiblePos = visibleIndices.indexOf(currentRawIdx);
        const targetVisiblePos = visiblePos + direction;
        if (
          visiblePos === -1 ||
          targetVisiblePos < 0 ||
          targetVisiblePos >= visibleIndices.length
        ) {
          return prev;
        }
        const targetRawIdx = visibleIndices[targetVisiblePos];
        const nextWidgets = [...prev.widgets];
        const temp = nextWidgets[currentRawIdx];
        nextWidgets[currentRawIdx] = nextWidgets[targetRawIdx];
        nextWidgets[targetRawIdx] = temp;
        return { ...prev, widgets: nextWidgets };
      });
    },
    [updateLayout, canExport, onDownloadMonthlyPdf],
  );

  const handleReorderByDrop = useCallback(
    (sourceId: DashboardWidgetId, targetId: DashboardWidgetId) => {
      if (sourceId === targetId) return;
      updateLayout((prev) => {
        const sourceIdx = prev.widgets.findIndex((w) => w.id === sourceId);
        const targetIdx = prev.widgets.findIndex((w) => w.id === targetId);
        if (sourceIdx === -1 || targetIdx === -1) return prev;
        const nextWidgets = [...prev.widgets];
        const [moved] = nextWidgets.splice(sourceIdx, 1);
        nextWidgets.splice(targetIdx, 0, moved);
        return { ...prev, widgets: nextWidgets };
      });
    },
    [updateLayout],
  );

  const handleToggleKpi = useCallback(
    (kpiId: DashboardKpiId) => {
      updateLayout((prev) => {
        const exists = prev.visibleKpis.includes(kpiId);
        const nextKpis = exists
          ? prev.visibleKpis.filter((k) => k !== kpiId)
          : [...prev.visibleKpis, kpiId];
        return {
          ...prev,
          visibleKpis: nextKpis,
        };
      });
    },
    [updateLayout],
  );

  const handleResetLayout = useCallback(() => {
    updateLayout(DEFAULT_DASHBOARD_LAYOUT);
  }, [updateLayout]);

  const isDefaultLayout = useMemo(() => {
    return (
      JSON.stringify(layout) === JSON.stringify(DEFAULT_DASHBOARD_LAYOUT)
    );
  }, [layout]);

  const configurableWidgets = useMemo(
    () => layout.widgets.filter((w) => !isDeprecatedDashboardWidget(w.id)),
    [layout.widgets],
  );

  const visibleWidgets = useMemo(
    () =>
      configurableWidgets.filter(
        (w) =>
          w.visible &&
          (w.id !== 'monthly-report' || Boolean(canExport && onDownloadMonthlyPdf)),
      ),
    [configurableWidgets, canExport, onDownloadMonthlyPdf],
  );

  const dashboardPresets = useMemo(() => {
    void registryTick;
    return getDashboardPresets();
  }, [registryTick]);

  const extraPanelsById = useMemo(
    () => new Map(extraPanels.map((p) => [p.id, p])),
    [extraPanels],
  );

  const itemsRef = useRef(items);
  itemsRef.current = items;

  const itemsMutationKey = useMemo(() => {
    let maxUpdatedMs = 0;
    for (const item of items) {
      const ms = toTimestampMillis(item.updatedAt);
      if (ms > maxUpdatedMs) maxUpdatedMs = ms;
    }
    return `${items.length}:${maxUpdatedMs}`;
  }, [items]);

  const itemsById = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const item of items) {
      map.set(item.id, item);
    }
    return map;
  }, [items]);

  useEffect(() => {
    if (!userId || !auth.currentUser || !canViewData) {
      setRealTimeHistoryEntries([]);
      return;
    }
    const unsubscribe = subscribeToActivityLogs(
      userId,
      isAdmin,
      (incoming) => {
        setRealTimeHistoryEntries(incoming);
        setHistoryError(null);
      },
      () => {
        // fallback handled by fetchAllInventoryHistory
      },
    );
    return () => unsubscribe();
  }, [userId, isAdmin, canViewData]);

  const loadRecentHistory = useCallback(async () => {
    if (loading || !userId || !auth.currentUser || !canViewData) return;

    setLoadingHistory(true);
    setHistoryError(null);
    try {
      const loaded = await fetchAllInventoryHistory(itemsRef.current, {
        ownerId: userId,
        isAdmin,
      });
      setLegacyHistoryEntries(loaded);
    } catch (err) {
      setHistoryError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat riwayat log inventaris.',
      );
    } finally {
      setLoadingHistory(false);
    }
  }, [loading, userId, isAdmin, canViewData]);

  useEffect(() => {
    if (loading) return;
    let active = true;
    const timer = window.setTimeout(() => {
      if (!active) return;
      void loadRecentHistory();
    }, 150);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [loading, itemsMutationKey, historyRefreshTick, loadRecentHistory]);

  const historyEntries = useMemo(() => {
    const merged = new Map<string, InventoryHistoryEntry>();
    for (const entry of legacyHistoryEntries) {
      merged.set(entry.id, entry);
    }
    for (const entry of realTimeHistoryEntries) {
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
  }, [legacyHistoryEntries, realTimeHistoryEntries]);

  const filteredLogEntries = useMemo(() => {
    if (logFilter === 'semua') return historyEntries;
    return historyEntries.filter((entry) => entry.fieldChanged === logFilter);
  }, [historyEntries, logFilter]);

  const visibleLogEntries = useMemo(
    () => filteredLogEntries.slice(0, 6),
    [filteredLogEntries],
  );

  const tileCounts = useMemo(() => {
    const total = items.length;
    const tersedia = items.filter(
      (i) => normalizeStatusKey(i.statusBarang) === 'tersedia',
    ).length;
    const digunakan = items.filter(
      (i) => normalizeStatusKey(i.statusBarang) === 'digunakan',
    ).length;
    const perhatian = items.filter((i) => {
      const k = normalizeStatusKey(i.statusBarang);
      return k === 'perbaikan' || k === 'rusak' || k === 'hilang';
    }).length;

    return {
      total,
      tersedia,
      digunakan,
      perhatian,
    };
  }, [items]);

  const currentMonthSummary = useMemo(
    () =>
      buildMonthlyInventorySummary(
        items,
        activeCategories,
        historyEntries,
        getCurrentMonthKey(),
      ),
    [items, activeCategories, historyEntries],
  );

  const categoryRecordBySlug = useMemo(() => {
    const map = new Map<string, InventoryCategoryRecord>();
    for (const rec of categoryRecords) {
      map.set(rec.slug.trim().toLowerCase(), rec);
    }
    return map;
  }, [categoryRecords]);

  const deviceCategoryStats = useMemo(() => {
    const builtinVisuals: Record<
      string,
      {
        Icon: typeof Radio;
        iconTone: string;
        barClass: string;
        shortCodeFallback: string;
      }
    > = {
      ht: {
        Icon: Radio,
        iconTone: 'text-sky-600 dark:text-sky-400',
        barClass: 'bg-sky-600 dark:bg-sky-400',
        shortCodeFallback: 'HT',
      },
      rig: {
        Icon: RadioTower,
        iconTone: 'text-blue-600 dark:text-blue-400',
        barClass: 'bg-blue-600 dark:bg-blue-400',
        shortCodeFallback: 'RIG',
      },
      hht: {
        Icon: Smartphone,
        iconTone: 'text-indigo-600 dark:text-indigo-400',
        barClass: 'bg-indigo-600 dark:bg-indigo-400',
        shortCodeFallback: 'Handheld Terminal',
      },
      pager: {
        Icon: BellRing,
        iconTone: 'text-amber-600 dark:text-amber-400',
        barClass: 'bg-amber-600 dark:bg-amber-400',
        shortCodeFallback: 'Pager Receiver',
      },
      vmt: {
        Icon: Truck,
        iconTone: 'text-emerald-600 dark:text-emerald-400',
        barClass: 'bg-emerald-600 dark:bg-emerald-400',
        shortCodeFallback: 'Vehicle Mount',
      },
    };

    const counters = new Map<
      string,
      {
        total: number;
        tersedia: number;
        digunakan: number;
        perhatian: number;
        items: InventoryItem[];
      }
    >();
    for (const cat of activeCategories) {
      counters.set(cat.id, {
        total: 0,
        tersedia: 0,
        digunakan: 0,
        perhatian: 0,
        items: [],
      });
    }

    for (const item of items) {
      const matched = matchItemToDeviceCategory(item, activeCategories);
      if (!matched) continue;
      const bucket = counters.get(matched);
      if (!bucket) continue;
      bucket.total += 1;
      bucket.items.push(item);
      const stKey = normalizeStatusKey(item.statusBarang);
      if (stKey === 'tersedia') bucket.tersedia += 1;
      else if (stKey === 'digunakan') bucket.digunakan += 1;
      else if (stKey === 'perbaikan' || stKey === 'rusak' || stKey === 'hilang') {
        bucket.perhatian += 1;
      }
    }

    return activeCategories.map((cat) => {
      const slugLower = cat.id.trim().toLowerCase();
      const rec = categoryRecordBySlug.get(slugLower);
      const builtin = builtinVisuals[slugLower];
      const colorStyle = rec
        ? (STATUS_COLOR_META[rec.warna] ?? STATUS_COLOR_META.blue)
        : STATUS_COLOR_META.blue;
      const counts = counters.get(cat.id) ?? {
        total: 0,
        tersedia: 0,
        digunakan: 0,
        perhatian: 0,
        items: [],
      };

      return {
        id: cat.id as DeviceCategoryId,
        label: cat.shortTitle,
        shortCode: builtin?.shortCodeFallback ?? cat.qrPrefix,
        qrPrefix: cat.qrPrefix,
        isCustom: !isBuiltinDeviceCategorySlug(slugLower),
        record: rec,
        colorStyle,
        Icon: builtin ? builtin.Icon : getStatusIconComponent(rec?.ikon),
        iconTone: builtin ? builtin.iconTone : colorStyle.iconClass,
        barClass: builtin ? builtin.barClass : colorStyle.swatchClass,
        ...counts,
      };
    });
  }, [items, activeCategories, categoryRecordBySlug]);

  const customCategoryWidgetLookup = useMemo(() => {
    const map = new Map<
      string,
      (typeof deviceCategoryStats)[number] & { record: InventoryCategoryRecord }
    >();
    for (const stat of deviceCategoryStats) {
      if (!stat.isCustom || !stat.record) continue;
      const widgetId = buildCategoryDashboardWidgetId(stat.record.slug);
      if (!map.has(widgetId)) {
        map.set(widgetId, { ...stat, record: stat.record });
      }
    }
    return map;
  }, [deviceCategoryStats]);

  const recentItems = useMemo(() => {
    return [...items]
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
      .slice(0, 6);
  }, [items]);

  const attentionItems = useMemo(() => {
    return items
      .filter((i) => {
        const k = normalizeStatusKey(i.statusBarang);
        return k === 'perbaikan' || k === 'rusak' || k === 'hilang';
      })
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
      .slice(0, 6);
  }, [items]);

  const holderStats = useMemo(() => {
    const grouped = new Map<
      string,
      { holder: string; total: number; inUse: number; available: number }
    >();
    for (const item of items) {
      const holder = item.pengguna.trim() || 'Belum Ditugaskan';
      const existing = grouped.get(holder) ?? {
        holder,
        total: 0,
        inUse: 0,
        available: 0,
      };
      const stKey = normalizeStatusKey(item.statusBarang);
      existing.total += 1;
      if (stKey === 'digunakan') existing.inUse += 1;
      if (stKey === 'tersedia') existing.available += 1;
      grouped.set(holder, existing);
    }
    return [...grouped.values()]
      .sort((a, b) => b.total - a.total || a.holder.localeCompare(b.holder))
      .slice(0, 6);
  }, [items]);

  const metricTiles = useMemo(
    () => [
      {
        id: 'total' as DashboardKpiId,
        value: tileCounts.total,
        label: 'Total Barang',
        sublabel: 'Seluruh aset terdaftar',
        iconBox:
          'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400',
        sublabelTone: 'text-slate-500 dark:text-slate-400',
        Icon: BarChart3,
        onClick: onOpenTable,
      },
      {
        id: 'tersedia' as DashboardKpiId,
        value: tileCounts.tersedia,
        label: 'Barang Tersedia',
        sublabel: `${tileCounts.total > 0 ? Math.round((tileCounts.tersedia / tileCounts.total) * 100) : 0}% siap digunakan`,
        iconBox:
          'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-sky-400',
        sublabelTone: 'text-blue-700 dark:text-sky-400',
        Icon: CheckCircle2,
        onClick: () => onSelectStatus('Tersedia'),
      },
      {
        id: 'digunakan' as DashboardKpiId,
        value: tileCounts.digunakan,
        label: 'Sedang Digunakan',
        sublabel: `${tileCounts.total > 0 ? Math.round((tileCounts.digunakan / tileCounts.total) * 100) : 0}% sedang beroperasi`,
        iconBox:
          'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400',
        sublabelTone: 'text-indigo-700 dark:text-indigo-400',
        Icon: Laptop,
        onClick: () => onSelectStatus('Digunakan'),
      },
      {
        id: 'perhatian' as DashboardKpiId,
        value: tileCounts.perhatian,
        label: 'Perlu Perhatian',
        sublabel:
          tileCounts.perhatian > 0
            ? 'Perlu pengecekan / servis'
            : 'Semua unit dalam kondisi baik',
        iconBox:
          tileCounts.perhatian > 0
            ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400'
            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
        sublabelTone:
          tileCounts.perhatian > 0
            ? 'text-rose-700 dark:text-rose-400'
            : 'text-emerald-700 dark:text-emerald-400',
        Icon: AlertTriangle,
        onClick: () => onSelectStatus('Perbaikan'),
      },
    ],
    [tileCounts, onOpenTable, onSelectStatus],
  );

  const activeMetricTiles = useMemo(() => {
    const byId = new Map(metricTiles.map((tile) => [tile.id, tile]));
    return layout.visibleKpis
      .map((id) => byId.get(id))
      .filter((tile): tile is (typeof metricTiles)[number] => Boolean(tile));
  }, [metricTiles, layout.visibleKpis]);

  if (loading) {
    return (
      <PageLoadingScreen
        inline
        message="Memuat ringkasan dashboard..."
        submessage="Menghitung statistik inventaris"
      />
    );
  }

  const renderWidgetContent = (widget: DashboardWidgetConfig) => {
    const customPanel = extraPanelsById.get(widget.id);
    if (customPanel) {
      return customPanel.render({ span: widget.span });
    }

    if (widget.id.startsWith(CATEGORY_WIDGET_PREFIX)) {
      const customCategory = customCategoryWidgetLookup.get(widget.id);
      if (!customCategory) return null;

      const CatIcon = customCategory.Icon;
      const colorStyle = customCategory.colorStyle;
      const categoryItems = [...customCategory.items]
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
        .slice(0, 4);
      const operationalCount = customCategory.tersedia + customCategory.digunakan;
      const operationalPct =
        customCategory.total > 0
          ? Math.round((operationalCount / customCategory.total) * 100)
          : 0;

      return (
        <section
          aria-label={`Ringkasan kategori ${customCategory.label}`}
          className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/85 bg-white dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800/80">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <span
                className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${colorStyle.surfaceClass}`}
              >
                <CatIcon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate font-display text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white">
                    {customCategory.label}
                  </h2>
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {customCategory.qrPrefix}
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                  {customCategory.record.keterangan ||
                    `Tampilan kategori otomatis · ${customCategory.total} unit terdaftar`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {canCreate && onQuickTambahKategori && (
                <button
                  type="button"
                  onClick={() => onQuickTambahKategori(customCategory.id)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-600 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (onOpenCategoryTable) {
                    onOpenCategoryTable(customCategory.id);
                  } else {
                    onOpenTable();
                  }
                }}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
              >
                <span>Buka Tabel</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-4 divide-x divide-slate-100 border-b border-slate-100 bg-slate-50/50 dark:divide-slate-800/80 dark:border-slate-800/80 dark:bg-slate-950/30">
            <div className="px-3 py-2.5 text-center">
              <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                Total
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                {customCategory.total}
              </p>
            </div>
            <div className="px-3 py-2.5 text-center">
              <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                Tersedia
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                {customCategory.tersedia}
              </p>
            </div>
            <div className="px-3 py-2.5 text-center">
              <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                Dipakai
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-blue-700 tabular-nums dark:text-sky-400">
                {customCategory.digunakan}
              </p>
            </div>
            <div className="px-3 py-2.5 text-center">
              <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                Perhatian
              </p>
              <p
                className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${
                  customCategory.perhatian > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {customCategory.perhatian}
              </p>
            </div>
          </div>

          <div className="px-5 py-2.5 border-b border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Kesiapan operasional kategori</span>
              <span className="font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                {operationalPct}% ({operationalCount}/{customCategory.total})
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-500 ${customCategory.barClass}`}
                style={{ width: `${customCategory.total > 0 ? Math.max(6, operationalPct) : 0}%` }}
              />
            </div>
          </div>

          {categoryItems.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-5 py-7 text-center">
              <CatIcon
                className={`mb-2 h-6 w-6 opacity-70 ${customCategory.iconTone}`}
                aria-hidden="true"
              />
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Belum ada unit {customCategory.label} yang terdaftar.
              </p>
              {canCreate && onQuickTambahKategori && (
                <button
                  type="button"
                  onClick={() => onQuickTambahKategori(customCategory.id)}
                  className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <PackagePlus className="h-3.5 w-3.5" />
                  <span>Daftarkan Unit Pertama</span>
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {categoryItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenItem(item)}
                  className="flex w-full items-center justify-between gap-3 px-5 py-2.5 text-left transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50 cursor-pointer"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <AssetImage
                      src={item.gambar}
                      alt={item.namaBarang}
                      className="h-9 w-9 shrink-0 rounded-xl border border-slate-200/80 dark:border-slate-700/80"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {item.modelBarang || item.namaBarang}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {getDisplayKodeBarang(item) ? `${getDisplayKodeBarang(item)} · ` : ''}
                        <span className="font-mono tabular-nums">{item.snBarang}</span>
                        {item.pengguna ? ` · ${item.pengguna}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <StatusIndicator status={item.statusBarang} />
                    <span className="hidden font-mono text-[11px] text-slate-400 tabular-nums sm:inline">
                      {item.tanggal}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      );
    }

    switch (widget.id) {
      case 'clock-date':
        return <DashboardClockWidget compact={widget.span === 'half'} />;

      case 'device-categories': {
        const matchedDeviceTotal = deviceCategoryStats.reduce(
          (sum, c) => sum + c.total,
          0,
        );
        const isHalf = widget.span === 'half';
        const subtitlePreview =
          deviceCategoryStats.length <= 6
            ? deviceCategoryStats.map((c) => c.label).join(' · ')
            : `${deviceCategoryStats
                .slice(0, 5)
                .map((c) => c.label)
                .join(' · ')} · +${deviceCategoryStats.length - 5} lainnya`;

        const categoryGridCols = isHalf
          ? 'grid-cols-1 @[420px]/main:grid-cols-2 @[640px]/main:grid-cols-3'
          : deviceCategoryStats.length <= 1
            ? 'grid-cols-1'
            : deviceCategoryStats.length === 2
              ? 'grid-cols-1 @[480px]/main:grid-cols-2'
              : deviceCategoryStats.length === 3
                ? 'grid-cols-1 @[480px]/main:grid-cols-3'
                : deviceCategoryStats.length === 4
                  ? 'grid-cols-2 @[820px]/main:grid-cols-4'
                  : deviceCategoryStats.length === 6
                    ? 'grid-cols-2 @[640px]/main:grid-cols-3'
                    : deviceCategoryStats.length === 7 ||
                        deviceCategoryStats.length === 8
                      ? 'grid-cols-2 @[560px]/main:grid-cols-3 @[960px]/main:grid-cols-4'
                      : 'grid-cols-2 @[520px]/main:grid-cols-3 @[900px]/main:grid-cols-5';

        return (
          <section
            aria-label="Jumlah barang per kategori perangkat"
            className={`flex flex-col overflow-hidden rounded-2xl border border-slate-200/85 bg-white dark:border-slate-800 dark:bg-slate-900 ${
              isHalf ? 'h-full justify-between' : ''
            }`}
          >
            <div
              className={`flex flex-wrap justify-between gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800/80 ${
                isHalf ? 'flex-col items-start' : 'items-center'
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <Radio
                    className="h-4 w-4 shrink-0 text-blue-600 dark:text-sky-400"
                    aria-hidden="true"
                  />
                  <h2 className="font-display text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white">
                    Jumlah Barang per Kategori
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {subtitlePreview || 'Belum ada kategori aktif'}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                  {matchedDeviceTotal} / {items.length} unit · {deviceCategoryStats.length} kategori
                </span>
                {!isHalf && (
                  <>
                    <span
                      className="hidden sm:inline text-slate-300 dark:text-slate-700"
                      aria-hidden="true"
                    >
                      ·
                    </span>
                    <span className="hidden sm:inline">
                      Klik kategori untuk buka tabel
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className={`grid gap-3 p-4 ${categoryGridCols}`}>
              {deviceCategoryStats.map((cat) => {
                const CatIcon = cat.Icon;
                const sharePct =
                  items.length > 0
                    ? Math.round((cat.total / items.length) * 100)
                    : 0;
                const barWidth = cat.total > 0 ? Math.max(8, sharePct) : 0;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      if (onOpenCategoryTable) {
                        onOpenCategoryTable(cat.id);
                      } else {
                        onOpenTable();
                      }
                    }}
                    className="group flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/45 p-3.5 sm:p-4 text-left transition-all hover:border-blue-400/70 hover:bg-white dark:border-slate-800 dark:bg-slate-950/35 dark:hover:border-sky-500/40 dark:hover:bg-slate-800/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 cursor-pointer"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        <CatIcon
                          className={`h-3.5 w-3.5 shrink-0 ${cat.iconTone}`}
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                        <span className="truncate">{cat.label}</span>
                      </span>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-600 dark:text-slate-600 dark:group-hover:text-sky-400"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="mt-2.5 flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-display text-2xl sm:text-[28px] font-bold tracking-tight leading-none text-slate-900 tabular-nums dark:text-white">
                          {cat.total}
                        </span>
                        <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                          unit
                        </span>
                      </div>
                      <span className="font-mono text-[11px] font-medium text-slate-400 dark:text-slate-500 tabular-nums">
                        {sharePct}%
                      </span>
                    </div>

                    <div className="mt-3 space-y-1.5">
                      <div className="h-1 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${cat.barClass}`}
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {cat.total === 0
                          ? `${cat.shortCode} · Kosong`
                          : cat.perhatian > 0
                            ? `${cat.tersedia} tersedia · ${cat.digunakan} dipakai · ${cat.perhatian} perhatian`
                            : `${cat.tersedia} tersedia · ${cat.digunakan} dipakai`}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      }

      case 'monthly-report': {
        if (!canExport || !onDownloadMonthlyPdf) return null;
        const isHalf = widget.span === 'half';
        return (
          <section
            aria-label="Ringkasan dan ekspor laporan bulanan PDF"
            className={`no-print flex flex-col gap-3 rounded-2xl border border-slate-200/85 bg-white px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900 ${
              isHalf
                ? 'h-full justify-between'
                : '@[760px]/main:flex-row @[760px]/main:items-center @[760px]/main:justify-between'
            }`}
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <FileText
                  className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400"
                  aria-hidden="true"
                />
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Laporan Bulanan · {currentMonthSummary.monthLabel}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {currentMonthSummary.totalItems} total unit ·{' '}
                +{currentMonthSummary.newItemsThisMonth.length} unit baru bulan ini ·{' '}
                {currentMonthSummary.operationalRatePct.toFixed(1).replace('.', ',')}% siap operasional ·{' '}
                {currentMonthSummary.historySummary.totalLogs} aktivitas bulan ini
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onOpenMonthlyReport && (
                <button
                  type="button"
                  onClick={onOpenMonthlyReport}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Pratinjau &amp; Jadwal</span>
                </button>
              )}
              <button
                type="button"
                disabled={monthlyPdfBusy}
                onClick={onDownloadMonthlyPdf}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {monthlyPdfBusy
                    ? `Menyusun PDF (${monthlyPdfProgress}%)`
                    : 'Unduh PDF Bulan Ini'}
                </span>
              </button>
            </div>
          </section>
        );
      }

      case 'device-input':
        return null;

      case 'kpi-summary': {
        if (activeMetricTiles.length === 0) {
          return (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 py-8 text-center">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {canConfigureLayout
                  ? 'Belum ada kartu KPI yang dipilih untuk ditampilkan.'
                  : 'Admin Utama saat ini tidak menampilkan ringkasan KPI.'}
              </p>
              {canConfigureLayout && (
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Pilih Kartu KPI</span>
                </button>
              )}
            </div>
          );
        }

        const gridColsClass =
          widget.span === 'half'
            ? activeMetricTiles.length === 1
              ? 'grid-cols-1'
              : 'grid-cols-1 @[420px]/main:grid-cols-2'
            : activeMetricTiles.length === 1
              ? 'grid-cols-1'
              : activeMetricTiles.length === 2
                ? 'grid-cols-1 @[420px]/main:grid-cols-2'
                : activeMetricTiles.length === 3
                  ? 'grid-cols-1 @[520px]/main:grid-cols-3'
                  : 'grid-cols-1 @[460px]/main:grid-cols-2 @[880px]/main:grid-cols-4';

        return (
          <section
            aria-label="Ringkasan statistik inventaris"
            className={`grid gap-3.5 sm:gap-4 ${gridColsClass}`}
          >
            {activeMetricTiles.map((tile, index) => {
              const TileIcon = tile.Icon;
              const pctShare =
                tile.id === 'total'
                  ? 100
                  : tileCounts.total > 0
                    ? Math.round((tile.value / tileCounts.total) * 100)
                    : 0;
              const barColorClass =
                tile.id === 'tersedia'
                  ? 'bg-blue-600 dark:bg-sky-400'
                  : tile.id === 'digunakan'
                    ? 'bg-indigo-600 dark:bg-indigo-400'
                    : tile.id === 'perhatian'
                      ? tileCounts.perhatian > 0
                        ? 'bg-rose-600 dark:bg-rose-400'
                        : 'bg-emerald-600 dark:bg-emerald-400'
                      : 'bg-emerald-600 dark:bg-emerald-400';
              const iconToneClass =
                tile.id === 'tersedia'
                  ? 'text-blue-600 dark:text-sky-400'
                  : tile.id === 'digunakan'
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : tile.id === 'perhatian'
                      ? tileCounts.perhatian > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                      : 'text-emerald-600 dark:text-emerald-400';

              return (
                <motion.button
                  key={tile.id}
                  type="button"
                  onClick={tile.onClick}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.18,
                    delay: index * 0.025,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-200/85 bg-white p-5 text-left transition-colors hover:border-blue-400/70 hover:bg-slate-50/40 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-500/40 dark:hover:bg-slate-800/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 cursor-pointer"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                      <TileIcon className={`h-3.5 w-3.5 shrink-0 ${iconToneClass}`} strokeWidth={2} aria-hidden="true" />
                      <span className="truncate">{tile.label}</span>
                    </span>
                    <ArrowUpRight
                      className="h-3.5 w-3.5 shrink-0 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-600 dark:text-slate-600 dark:group-hover:text-sky-400"
                      aria-hidden="true"
                    />
                  </div>

                  <div className="mt-3 flex items-baseline justify-between gap-3">
                    <span className="font-display text-3xl sm:text-[34px] font-bold tracking-tight leading-none text-slate-900 tabular-nums dark:text-white">
                      {tile.value}
                    </span>
                    {tile.id !== 'total' && tileCounts.total > 0 && (
                      <span className="font-mono text-xs font-medium text-slate-400 dark:text-slate-500 tabular-nums">
                        {pctShare}%
                      </span>
                    )}
                  </div>

                  <div className="mt-3.5 space-y-1.5">
                    <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${barColorClass}`}
                        style={{ width: `${Math.max(tile.value > 0 ? 6 : 0, pctShare)}%` }}
                      />
                    </div>
                    <p className={`truncate text-[11px] font-medium ${tile.sublabelTone}`}>
                      {tile.sublabel}
                    </p>
                  </div>
                </motion.button>
              );
            })}
          </section>
        );
      }

      case 'status-pie':
        return (
          <section aria-label="Komposisi status barang inventaris">
            <StatusPieChart items={items} onSelectStatus={onSelectStatus} />
          </section>
        );

      case 'trend-chart':
        return (
          <section aria-label="Tren dan pergerakan jumlah barang dari waktu ke waktu">
            <InventoryTrendChart
              items={items}
              loadingItems={loading}
              isAdmin={isAdmin}
              onOpenHistory={onOpenHistory}
            />
          </section>
        );

      case 'recent-items':
        return (
          <section
            aria-label="Barang terbaru"
            className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 px-5 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <PackagePlus className="h-4 w-4 shrink-0 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                  <h2 className="font-display text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                    Barang Terbaru
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                  Inventaris yang paling terakhir didaftarkan
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenTable}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Lihat Semua</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            {recentItems.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center">
                <PackagePlus className="mb-2 h-6 w-6 text-slate-300 dark:text-slate-500" />
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Belum ada barang inventaris yang tercatat.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {recentItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenItem(item)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50 cursor-pointer"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <AssetImage
                        src={item.gambar}
                        alt={item.namaBarang}
                        className="h-10 w-10 shrink-0 rounded-xl border border-slate-200/80 dark:border-slate-700/80"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                          {item.namaBarang}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {item.modelBarang || '—'} ·{' '}
                          <span className="font-mono tabular-nums">{item.snBarang}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
                      <StatusIndicator status={item.statusBarang} />
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {item.tanggal}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        );

      case 'recent-logs':
        return (
          <section
            aria-label="Riwayat log aktivitas inventaris"
            className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 px-5 py-3.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <History className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  <h2 className="font-display text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                    Riwayat Log Terbaru
                  </h2>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    · {historyEntries.length} catatan
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                  Audit mutasi status, pemegang, dan data aset
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setHistoryRefreshTick((prev) => prev + 1)}
                  disabled={loadingHistory}
                  title="Muat ulang riwayat log"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loadingHistory ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">Muat Ulang</span>
                </button>
                {onOpenHistory && (
                  <button
                    type="button"
                    onClick={onOpenHistory}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Semua Log</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-800/30 px-5 py-2">
              {LOG_FILTER_TABS.map((tab) => {
                const isActive = logFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLogFilter(tab.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 text-white dark:bg-blue-600'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-700/60'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 divide-y divide-slate-100 dark:divide-slate-800">
              {loadingHistory && historyEntries.length === 0 ? (
                <div className="space-y-3 px-4 py-5 sm:px-5">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="flex animate-pulse items-start justify-between gap-3"
                    >
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 w-48 rounded bg-slate-200 dark:bg-slate-700" />
                        <div className="h-3 w-3/4 rounded bg-slate-100 dark:bg-slate-800" />
                      </div>
                      <div className="h-3 w-20 rounded bg-slate-100 dark:bg-slate-800" />
                    </div>
                  ))}
                </div>
              ) : historyError ? (
                <div className="flex flex-col items-center justify-center px-5 py-10 text-center">
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">
                    {historyError}
                  </p>
                  <button
                    type="button"
                    onClick={() => setHistoryRefreshTick((prev) => prev + 1)}
                    className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Coba Lagi</span>
                  </button>
                </div>
              ) : visibleLogEntries.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-5 py-10 text-center">
                  <History className="mb-2 h-6 w-6 text-slate-300 dark:text-slate-500" />
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {historyEntries.length === 0
                      ? 'Belum ada catatan riwayat log yang tercatat.'
                      : 'Tidak ada log untuk kategori filter ini.'}
                  </p>
                  {logFilter !== 'semua' && (
                    <button
                      type="button"
                      onClick={() => setLogFilter('semua')}
                      className="mt-2.5 text-xs font-medium text-blue-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      Tampilkan semua kategori log
                    </button>
                  )}
                </div>
              ) : (
                visibleLogEntries.map((entry) => {
                  const linkedItem = itemsById.get(entry.itemId);
                  const isDeleted =
                    Boolean(entry.isDeletedItem) ||
                    entry.fieldChanged === 'dihapus' ||
                    !linkedItem;
                  const itemName =
                    linkedItem?.namaBarang ?? entry.itemName ?? 'Aset Inventaris';
                  const itemSn =
                    linkedItem?.snBarang ?? entry.itemSn ?? entry.itemId;
                  const timeLabel = formatLogTime(entry);
                  const actorName =
                    entry.changedBy || entry.changedByEmail || 'Sistem';
                  const summaryText = formatLogSummary(entry);
                  const handleClickLog = () => {
                    if (isDeleted) {
                      onOpenHistory?.();
                    } else if (onOpenHistoryItem) {
                      onOpenHistoryItem(entry.itemId);
                    } else if (onOpenHistory) {
                      onOpenHistory();
                    } else if (linkedItem) {
                      onOpenItem(linkedItem);
                    }
                  };

                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={handleClickLog}
                      className={`group flex w-full items-start justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/60 cursor-pointer ${
                        entry.fieldChanged === 'dihapus'
                          ? 'bg-rose-50/35 dark:bg-rose-950/10'
                          : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
                          <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[220px] sm:max-w-[280px]">
                            {itemName}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {itemSn}
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${getLogActionTone(entry.fieldChanged)}`}
                          >
                            · {describeLogAction(entry.fieldChanged)}
                          </span>
                        </div>

                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                          {summaryText}
                        </p>

                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <UserCheck
                              className="h-3 w-3 text-slate-400 dark:text-slate-500"
                              aria-hidden="true"
                            />
                            <span>
                              {entry.fieldChanged === 'dihapus'
                                ? `Dihapus oleh ${actorName}`
                                : `Oleh ${actorName}`}
                            </span>
                          </span>
                          {entry.changedByEmail &&
                            entry.changedBy &&
                            entry.changedByEmail !== entry.changedBy && (
                              <span className="hidden text-slate-400 dark:text-slate-500 sm:inline">
                                ({entry.changedByEmail})
                              </span>
                            )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1 pt-0.5">
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          <Clock
                            className="h-3 w-3 text-slate-400 dark:text-slate-500"
                            aria-hidden="true"
                          />
                          <span>
                            {entry.tanggal}
                            {timeLabel ? ` · ${timeLabel}` : ''}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-blue-600 dark:text-sky-400 opacity-0 transition-opacity group-hover:opacity-100">
                          <span>Buka log</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>
        );

      case 'attention-assets':
        return (
          <section
            aria-label="Aset perlu perhatian"
            className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 px-5 py-3.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <AlertTriangle
                    className={`h-4 w-4 shrink-0 ${
                      tileCounts.perhatian > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                    aria-hidden="true"
                  />
                  <h2 className="truncate font-display text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white">
                    Aset Perlu Perhatian
                  </h2>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      tileCounts.perhatian > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    · {tileCounts.perhatian} unit
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                  Status dalam Perbaikan, Rusak, atau Hilang
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectStatus('Perbaikan')}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Filter Tabel</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            {attentionItems.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center">
                <CheckCircle2 className="mb-2 h-6 w-6 text-emerald-500" />
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Tidak ada aset bermasalah saat ini.
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Seluruh barang berada dalam status Tersedia atau Digunakan.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {attentionItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenItem(item)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50 cursor-pointer"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <AssetImage
                        src={item.gambar}
                        alt={item.namaBarang}
                        className="h-9 w-9 shrink-0 rounded-xl border border-slate-200/80 dark:border-slate-700/80"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                          {item.namaBarang}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono tabular-nums">{item.snBarang}</span>
                          {' · '}
                          {item.pengguna || 'Belum Ditugaskan'}
                        </p>
                      </div>
                    </div>
                    <StatusIndicator status={item.statusBarang} />
                  </button>
                ))}
              </div>
            )}
          </section>
        );

      case 'asset-holders':
        return (
          <section
            aria-label="Distribusi pemegang aset"
            className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 px-5 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <h2 className="truncate font-display text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white">
                    Distribusi Pemegang Aset
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                  Sebaran unit inventaris per penanggung jawab
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenTable}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Buka Tabel</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            {holderStats.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center">
                <Users className="mb-2 h-6 w-6 text-slate-300 dark:text-slate-500" />
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Belum ada data distribusi pemegang aset.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 px-5 py-1">
                {holderStats.map((entry) => {
                  const pct =
                    items.length > 0
                      ? Math.round((entry.total / items.length) * 100)
                      : 0;
                  const inUseRatio = entry.total > 0 ? (entry.inUse / entry.total) * 100 : 0;
                  return (
                    <div key={entry.holder} className="py-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-slate-800 dark:text-slate-200">
                          {entry.holder}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                          {entry.total} unit · {pct}%
                        </span>
                      </div>
                      <div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full bg-blue-600 transition-all duration-300 dark:bg-sky-400"
                          style={{ width: `${Math.max(4, pct * (inUseRatio / 100))}%` }}
                        />
                        <div
                          className="h-full bg-emerald-500/80 transition-all duration-300 dark:bg-emerald-400/80"
                          style={{ width: `${Math.max(0, pct * ((100 - inUseRatio) / 100))}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {entry.inUse} digunakan · {entry.available} tersedia
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Contextual Layout Command Strip (Shown only to Primary Admin so regular views remain clean) */}
      {canConfigureLayout && (
        <div className="no-print flex flex-col gap-2.5 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3 @[760px]/main:flex-row @[760px]/main:items-center @[760px]/main:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-sky-400" aria-hidden="true" />
              <span className="font-display font-semibold text-slate-900 dark:text-slate-100 text-[13px]">
                Tata Letak Dashboard
              </span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums">
                {visibleWidgets.length}/{configurableWidgets.length} panel aktif
              </span>
              {newlyDiscoveredIds.size > 0 && (
                <>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-semibold text-blue-600 dark:text-sky-400">
                    {newlyDiscoveredIds.size} tampilan baru terdeteksi
                  </span>
                </>
              )}
              {savingLayout && (
                <>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-medium text-blue-600 dark:text-sky-400">
                    Menyimpan...
                  </span>
                </>
              )}
            </div>
            {editMode && (
              <p className="mt-1 text-xs text-blue-700 dark:text-sky-400">
                Mode Edit aktif: Seret panel atau gunakan tombol panah untuk mengatur posisi keseluruhan card, ubah lebar (Penuh / 1/2), atau sembunyikan panel.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPickerOpen((prev) => !prev)}
              aria-expanded={pickerOpen}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                pickerOpen
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-sky-300 dark:border-sky-500'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Pilih Panel</span>
            </button>

            <button
              type="button"
              onClick={() => setEditMode((prev) => !prev)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                editMode
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              {editMode ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Selesai Edit</span>
                </>
              ) : (
                <>
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit Tata Letak</span>
                </>
              )}
            </button>

            {onOpenLayoutSettings && (
              <button
                type="button"
                onClick={onOpenLayoutSettings}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
                title="Buka kontrol lengkap Dashboard di Menu Pengaturan"
              >
                <Shield className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                <span>Pengaturan</span>
              </button>
            )}

            {!isDefaultLayout && (
              <button
                type="button"
                onClick={handleResetLayout}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
                title="Kembalikan tata letak dashboard ke pengaturan standar"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Panel Checklist & Pengaturan Urutan Dashboard (Khusus Admin Utama) */}
      {canConfigureLayout && pickerOpen && (
        <section
          aria-label="Pengaturan pilihan panel dashboard"
          className="no-print overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Pilih &amp; Susun Seluruh Panel Dashboard ({configurableWidgets.length} Panel)
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Seret panel menggunakan ikon pegangan (Grip) atau gunakan tombol panah untuk mengatur prioritas urutan ringkasan kategori dan panel dashboard.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {dashboardPresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => updateLayout(preset.config)}
                  title={preset.description}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors hover:border-blue-500 hover:bg-blue-50/50 hover:text-blue-700 dark:hover:text-sky-300 whitespace-nowrap cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {configurableWidgets.map((widget, idx) => {
              const meta = getDashboardWidgetMeta(widget.id);
              const isNewPanel = newlyDiscoveredIds.has(widget.id);
              const isPickerDragged = draggedWidgetId === widget.id;
              const isPickerDragTarget = dragOverWidgetId === widget.id && draggedWidgetId !== widget.id;
              return (
                <div
                  key={widget.id}
                  draggable={canConfigureLayout}
                  onDragStart={(e) => {
                    if (!canConfigureLayout) return;
                    setDraggedWidgetId(widget.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', widget.id);
                  }}
                  onDragOver={(e) => {
                    if (!canConfigureLayout || !draggedWidgetId) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverWidgetId !== widget.id) {
                      setDragOverWidgetId(widget.id);
                    }
                  }}
                  onDrop={(e) => {
                    if (!canConfigureLayout) return;
                    e.preventDefault();
                    const sourceId = draggedWidgetId || (e.dataTransfer.getData('text/plain') as DashboardWidgetId);
                    if (sourceId) {
                      handleReorderByDrop(sourceId, widget.id);
                    }
                    setDraggedWidgetId(null);
                    setDragOverWidgetId(null);
                  }}
                  onDragEnd={() => {
                    setDraggedWidgetId(null);
                    setDragOverWidgetId(null);
                  }}
                  className={`flex flex-col gap-2.5 px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between sm:px-5 ${
                    isPickerDragTarget
                      ? 'bg-blue-50/80 dark:bg-sky-950/40 border-y-2 border-blue-500'
                      : isPickerDragged
                        ? 'opacity-50 bg-slate-100 dark:bg-slate-800'
                        : widget.visible
                          ? 'bg-white dark:bg-slate-900'
                          : 'bg-slate-50/70 dark:bg-slate-950/40 opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="cursor-grab active:cursor-grabbing text-slate-400 dark:text-slate-500 shrink-0" title="Seret untuk mengatur ulang posisi">
                      <GripVertical className="h-4 w-4" />
                    </span>
                    <input
                      type="checkbox"
                      checked={widget.visible}
                      onChange={() => handleToggleWidgetVisible(widget.id)}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-[#3C8DBC] focus:ring-[#3C8DBC]/25"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          #{idx + 1}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {meta.title}
                        </span>
                        {isNewPanel && (
                          <span className="text-[11px] font-semibold text-blue-600 dark:text-sky-400">
                            · Tampilan Baru
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {meta.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleWidgetSpan(widget.id)}
                      disabled={!widget.visible}
                      title="Ubah lebar tampilan di layar desktop"
                      className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                    >
                      {widget.span === 'full' ? (
                        <>
                          <Maximize2 className="h-3 w-3" />
                          <span>Penuh</span>
                        </>
                      ) : (
                        <>
                          <Columns2 className="h-3 w-3" />
                          <span>1/2 Kolom</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleWidgetVisible(widget.id)}
                      className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        widget.visible
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {widget.visible ? (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          <span>Tampil</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          <span>Tersembunyi</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveConfigurableWidget(widget.id, -1)}
                      aria-label={`Pindahkan ${meta.title} ke atas`}
                      className="rounded border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === configurableWidgets.length - 1}
                      onClick={() => handleMoveConfigurableWidget(widget.id, 1)}
                      aria-label={`Pindahkan ${meta.title} ke bawah`}
                      className="rounded border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sub-pilihan Kartu KPI */}
          <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Kartu KPI yang Ditampilkan:
              </span>
              <div className="flex flex-wrap items-center gap-3">
                {DASHBOARD_KPI_META.map((kpi) => {
                  const checked = layout.visibleKpis.includes(kpi.id);
                  return (
                    <label
                      key={kpi.id}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleKpi(kpi.id)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-[#3C8DBC] focus:ring-[#3C8DBC]/25"
                      />
                      <span>{kpi.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Empty Database Onboarding Banner */}
      {items.length === 0 && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-12 text-center shadow-xs"
        >
          <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 shadow-xs">
            <BarChart3 className="h-6 w-6" />
          </div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white sm:text-lg">
            Belum Ada Data Inventaris Barang
          </h2>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {canCreate
              ? 'Buka menu Data Barang untuk mendaftarkan inventaris pertama Anda atau muat data contoh di bawah ini.'
              : 'Belum ada data barang inventaris yang tersedia untuk akun ini (level Viewer bersifat baca saja).'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {canCreate && onSeedSamples && (
              <button
                type="button"
                disabled={seeding}
                onClick={onSeedSamples}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>
                  {seeding ? 'Memuat Contoh...' : 'Muat 4 Data Contoh'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenTable}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
            >
              <PackagePlus className="h-3.5 w-3.5" />
              <span>Buka Data Barang</span>
            </button>
          </div>
        </motion.div>
      )}

      {/* Customizable 12-Column Dashboard Grid */}
      <div className="grid grid-cols-1 gap-4 sm:gap-5 @[860px]/main:grid-cols-12">
        {visibleWidgets.map((widget, visibleIdx) => {
          const meta = getDashboardWidgetMeta(widget.id);
          const spanClass =
            widget.span === 'half'
              ? 'col-span-1 @[860px]/main:col-span-6'
              : 'col-span-1 @[860px]/main:col-span-12';
              const isDragged = draggedWidgetId === widget.id;
              const isDragTarget =
                dragOverWidgetId === widget.id && draggedWidgetId !== widget.id;

              const handleDragStart = (e: DragEvent<HTMLDivElement>) => {
                if (!canConfigureLayout || !editMode) return;
                setDraggedWidgetId(widget.id);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', widget.id);
              };

              const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
                if (!canConfigureLayout || !editMode || !draggedWidgetId) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverWidgetId !== widget.id) {
                  setDragOverWidgetId(widget.id);
                }
              };

              const handleDrop = (e: DragEvent<HTMLDivElement>) => {
                if (!canConfigureLayout || !editMode) return;
                e.preventDefault();
                const sourceId =
                  draggedWidgetId ||
                  (e.dataTransfer.getData('text/plain') as DashboardWidgetId);
                if (sourceId) {
                  handleReorderByDrop(sourceId, widget.id);
                }
                setDraggedWidgetId(null);
                setDragOverWidgetId(null);
              };

              const handleDragEnd = () => {
                setDraggedWidgetId(null);
                setDragOverWidgetId(null);
              };

              const isEditingWidget = canConfigureLayout && editMode;

              return (
                <div key={widget.id} className="contents">
                  <div
                    draggable={isEditingWidget}
                    onDragStart={handleDragStart}
                    onDragOver={handleDragOver}
                    onDrop={handleDrop}
                    onDragEnd={handleDragEnd}
                    className={`print-avoid-break ${spanClass} transition-all duration-150 ${
                      isEditingWidget
                        ? `rounded-2xl border-2 border-dashed p-3 ${
                            isDragTarget
                              ? 'border-blue-500 bg-sky-50/70 dark:bg-sky-950/35 ring-2 ring-blue-500/25'
                              : isDragged
                                ? 'border-slate-300 dark:border-slate-700 opacity-50'
                                : 'border-slate-300/90 dark:border-slate-700 bg-slate-100/40 dark:bg-slate-900/40'
                          }`
                        : ''
                    }`}
                  >
                    {isEditingWidget && (
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 shadow-xs">
                        <div className="flex items-center gap-2 min-w-0 cursor-grab active:cursor-grabbing">
                          <GripVertical
                            className="h-4 w-4 shrink-0 text-slate-400"
                            aria-hidden="true"
                          />
                          <span className="font-mono text-[11px] font-bold text-[#3C8DBC] tabular-nums">
                            #{visibleIdx + 1}
                          </span>
                          <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                            {meta.title}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleWidgetSpan(widget.id)}
                            title="Ubah lebar kolom (Penuh / 1/2 Kolom)"
                            className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                          >
                            {widget.span === 'full' ? (
                              <>
                                <Maximize2 className="h-3 w-3" />
                                <span className="hidden sm:inline">Penuh</span>
                              </>
                            ) : (
                              <>
                                <Columns2 className="h-3 w-3" />
                                <span className="hidden sm:inline">1/2 Kolom</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={visibleIdx === 0}
                            onClick={() => handleMoveVisibleWidget(widget.id, -1)}
                            aria-label={`Pindahkan ${meta.title} lebih awal`}
                            title="Pindah ke posisi sebelumnya"
                            className="rounded border border-slate-200 dark:border-slate-600 p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            disabled={visibleIdx === visibleWidgets.length - 1}
                            onClick={() => handleMoveVisibleWidget(widget.id, 1)}
                            aria-label={`Pindahkan ${meta.title} lebih akhir`}
                            title="Pindah ke posisi berikutnya"
                            className="rounded border border-slate-200 dark:border-slate-600 p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleWidgetVisible(widget.id)}
                            aria-label={`Sembunyikan ${meta.title}`}
                            title="Sembunyikan panel ini"
                            className="inline-flex items-center gap-1 rounded border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/40 px-2 py-1 text-[11px] font-medium text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/70 whitespace-nowrap cursor-pointer"
                          >
                            <EyeOff className="h-3 w-3" />
                            <span className="hidden sm:inline">Sembunyikan</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {renderWidgetContent(widget)}
                  </div>
                </div>
              );
            })}
            {visibleWidgets.length === 0 && (
              <div className="col-span-1 @[860px]/main:col-span-12 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 py-10 text-center shadow-xs">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-300">
                  <EyeOff className="h-5 w-5" />
                </div>
                <h2 className="font-display text-base font-semibold text-slate-800 dark:text-slate-100">
                  Panel Tambahan Dashboard Sedang Disembunyikan
                </h2>
                <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                  {canConfigureLayout
                    ? 'Pilih kembali panel yang ingin Anda tampilkan atau kembalikan ke tata letak standar.'
                    : 'Admin Utama saat ini menyembunyikan panel tambahan Dashboard.'}
                </p>
                {canConfigureLayout && (
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPickerOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 whitespace-nowrap cursor-pointer"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>Pilih Panel</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResetLayout}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Kembalikan Default</span>
                    </button>
                  </div>
                )}
              </div>
            )}
      </div>
    </div>
  );
}
