import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowUpRight,
  BarChart2,
  History,
  Info,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import {
  auth,
  fetchAllInventoryHistory,
  toTimestampMillis,
} from '../lib/firebase';
import type {
  InventoryHistoryEntry,
  InventoryItem,
  InventoryStatus,
} from '../types/inventory';
import { normalizeStatusKey } from '../utils/statusPrint';

type ChartPerspective = 'trend' | 'movement';
type MetricUnitMode = 'unit' | 'item';
type TimeGranularity = 'daily' | 'monthly' | 'chronological';

interface InventoryTrendChartProps {
  items: InventoryItem[];
  loadingItems: boolean;
  isAdmin?: boolean;
  onOpenHistory?: () => void;
  className?: string;
}

interface TrendPoint {
  key: string;
  label: string;
  fullDateLabel: string;
  totalUnit: number;
  tersediaUnit: number;
  digunakanUnit: number;
  perhatianUnit: number;
  totalItem: number;
  tersediaItem: number;
  digunakanItem: number;
  perhatianItem: number;
  addedUnit: number;
  addedItem: number;
  statusChanges: number;
  userTransfers: number;
  totalEvents: number;
  eventHighlights: string[];
}

const SERIES_CONFIG = {
  total: { label: 'Total Barang', color: '#3C8DBC' },
  tersedia: { label: 'Tersedia', color: '#10B981' },
  digunakan: { label: 'Sedang Digunakan', color: '#6366F1' },
  perhatian: { label: 'Perlu Perhatian', color: '#EF4444' },
} as const;

type TrendSeriesKey = keyof typeof SERIES_CONFIG;

const MOVEMENT_SERIES = {
  added: { label: 'Barang Baru', color: '#10B981' },
  status: { label: 'Perubahan Status', color: '#F59E0B' },
  user: { label: 'Mutasi Pengguna', color: '#3C8DBC' },
  cumulative: { label: 'Total Kumulatif', color: '#6366F1' },
} as const;

const MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function formatShortDate(ymd: string): string {
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  const year = parts[0].slice(-2);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const monthLabel = MONTHS_ID[monthIdx] ?? parts[1];
  return `${day} ${monthLabel} '${year}`;
}

function formatFullDate(ymd: string): string {
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const monthLabel = MONTHS_ID[monthIdx] ?? parts[1];
  return `${day} ${monthLabel} ${year}`;
}

function formatMonthLabel(ym: string): string {
  const parts = ym.split('-');
  if (parts.length !== 2) return ym;
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const monthLabel = MONTHS_ID[monthIdx] ?? parts[1];
  return `${monthLabel} ${year}`;
}

function formatTimeFromEntry(entry: InventoryHistoryEntry): string {
  if (entry.createdAt && typeof entry.createdAt.toDate === 'function') {
    return entry.createdAt.toDate().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return '';
}

function isAttentionStatus(status: InventoryStatus): boolean {
  const k = normalizeStatusKey(status);
  return k === 'perbaikan' || k === 'rusak' || k === 'hilang';
}

function buildTrendSeries(
  historyEntries: InventoryHistoryEntry[],
  itemsById: Map<string, InventoryItem>,
  granularity: TimeGranularity,
): TrendPoint[] {
  if (historyEntries.length === 0) return [];

  const sorted = [...historyEntries].sort((a, b) => {
    const dateCmp = a.tanggal.localeCompare(b.tanggal);
    if (dateCmp !== 0) return dateCmp;
    const msA = toTimestampMillis(a.createdAt);
    const msB = toTimestampMillis(b.createdAt);
    if (msA !== msB) return msA - msB;
    return a.id.localeCompare(b.id);
  });

  const trackedState = new Map<
    string,
    { status: InventoryStatus; qty: number }
  >();

  interface BucketAccumulator {
    key: string;
    label: string;
    fullDateLabel: string;
    addedUnit: number;
    addedItem: number;
    statusChanges: number;
    userTransfers: number;
    totalEvents: number;
    eventHighlights: string[];
  }

  const points: TrendPoint[] = [];
  let currentBucket: BucketAccumulator | null = null;

  const commitBucket = (bucket: BucketAccumulator) => {
    let totalUnit = 0;
    let tersediaUnit = 0;
    let digunakanUnit = 0;
    let perhatianUnit = 0;
    let totalItem = 0;
    let tersediaItem = 0;
    let digunakanItem = 0;
    let perhatianItem = 0;

    for (const state of trackedState.values()) {
      totalUnit += state.qty;
      totalItem += 1;
      const stKey = normalizeStatusKey(state.status);
      if (stKey === 'tersedia') {
        tersediaUnit += state.qty;
        tersediaItem += 1;
      } else if (stKey === 'digunakan') {
        digunakanUnit += state.qty;
        digunakanItem += 1;
      } else if (isAttentionStatus(state.status)) {
        perhatianUnit += state.qty;
        perhatianItem += 1;
      }
    }

    points.push({
      key: bucket.key,
      label: bucket.label,
      fullDateLabel: bucket.fullDateLabel,
      totalUnit,
      tersediaUnit,
      digunakanUnit,
      perhatianUnit,
      totalItem,
      tersediaItem,
      digunakanItem,
      perhatianItem,
      addedUnit: bucket.addedUnit,
      addedItem: bucket.addedItem,
      statusChanges: bucket.statusChanges,
      userTransfers: bucket.userTransfers,
      totalEvents: bucket.totalEvents,
      eventHighlights: bucket.eventHighlights,
    });
  };

  sorted.forEach((entry, index) => {
    const item = itemsById.get(entry.itemId);
    const qty =
      typeof item?.jumlahBarang === 'number' && item.jumlahBarang >= 0
        ? item.jumlahBarang
        : 1;
    const itemName = item?.namaBarang ?? 'Aset Inventaris';

    let bucketKey: string;
    let bucketLabel: string;
    let fullDateLabel: string;

    if (granularity === 'monthly') {
      const ym = entry.tanggal.slice(0, 7) || entry.tanggal;
      bucketKey = ym;
      bucketLabel = formatMonthLabel(ym);
      fullDateLabel = formatMonthLabel(ym);
    } else if (granularity === 'chronological') {
      const timeStr = formatTimeFromEntry(entry);
      bucketKey = `${entry.tanggal}_${index}`;
      bucketLabel = timeStr
        ? `#${index + 1} (${timeStr})`
        : `#${index + 1}`;
      fullDateLabel = `${formatFullDate(entry.tanggal)}${timeStr ? ` · ${timeStr}` : ''} (Aktivitas #${index + 1})`;
    } else {
      bucketKey = entry.tanggal;
      bucketLabel = formatShortDate(entry.tanggal);
      fullDateLabel = formatFullDate(entry.tanggal);
    }

    if (!currentBucket || currentBucket.key !== bucketKey) {
      if (currentBucket) {
        commitBucket(currentBucket);
      }
      currentBucket = {
        key: bucketKey,
        label: bucketLabel,
        fullDateLabel,
        addedUnit: 0,
        addedItem: 0,
        statusChanges: 0,
        userTransfers: 0,
        totalEvents: 0,
        eventHighlights: [],
      };
    }

    const alreadyTracked = trackedState.has(entry.itemId);
    trackedState.set(entry.itemId, {
      status: entry.newStatus,
      qty,
    });

    if (!alreadyTracked || entry.fieldChanged === 'dibuat') {
      if (!alreadyTracked) {
        currentBucket.addedUnit += qty;
        currentBucket.addedItem += 1;
      }
      if (currentBucket.eventHighlights.length < 3) {
        currentBucket.eventHighlights.push(
          `+ ${itemName} (${qty} unit, ${entry.newStatus})`,
        );
      }
    } else if (entry.fieldChanged === 'statusBarang') {
      currentBucket.statusChanges += 1;
      if (currentBucket.eventHighlights.length < 3) {
        currentBucket.eventHighlights.push(
          `${itemName}: ${entry.previousStatus || '—'} → ${entry.newStatus}`,
        );
      }
    } else if (entry.fieldChanged === 'pengguna') {
      currentBucket.userTransfers += 1;
      if (currentBucket.eventHighlights.length < 3) {
        currentBucket.eventHighlights.push(
          `${itemName}: alih pengguna → ${entry.newPengguna || 'Belum ditugaskan'}`,
        );
      }
    } else if (entry.fieldChanged === 'keduanya') {
      currentBucket.statusChanges += 1;
      currentBucket.userTransfers += 1;
      if (currentBucket.eventHighlights.length < 3) {
        currentBucket.eventHighlights.push(
          `${itemName}: ${entry.previousStatus || '—'} → ${entry.newStatus} (${entry.newPengguna || '—'})`,
        );
      }
    } else if (entry.fieldChanged === 'dataBarang') {
      if (currentBucket.eventHighlights.length < 3) {
        currentBucket.eventHighlights.push(
          `${itemName}: ${entry.changeSummary || 'pembaruan data/stok'}`,
        );
      }
    }

    currentBucket.totalEvents += 1;
  });

  if (currentBucket) {
    commitBucket(currentBucket);
  }

  return points;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: TrendPoint;
  }>;
  perspective: ChartPerspective;
  unitMode: MetricUnitMode;
}

function TrendTooltip({
  active,
  payload,
  perspective,
  unitMode,
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const isUnit = unitMode === 'unit';
  const suffix = isUnit ? 'unit' : 'aset';
  const totalVal = isUnit ? point.totalUnit : point.totalItem;
  const tersediaVal = isUnit ? point.tersediaUnit : point.tersediaItem;
  const digunakanVal = isUnit ? point.digunakanUnit : point.digunakanItem;
  const perhatianVal = isUnit ? point.perhatianUnit : point.perhatianItem;
  const addedVal = isUnit ? point.addedUnit : point.addedItem;

  return (
    <div className="max-w-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3.5 py-2.5 shadow-xl backdrop-blur-xs text-xs text-slate-800 dark:text-slate-100">
      <div className="mb-2 border-b border-slate-100 dark:border-slate-800 pb-1.5">
        <p className="font-semibold text-slate-900 dark:text-white">
          {point.fullDateLabel}
        </p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          {point.totalEvents} catatan riwayat
        </p>
      </div>

      {perspective === 'trend' ? (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span
                className="h-2 w-2 rounded-xs"
                style={{ backgroundColor: SERIES_CONFIG.total.color }}
              />
              Total Barang
            </span>
            <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              {totalVal} {suffix}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span
                className="h-2 w-2 rounded-xs"
                style={{ backgroundColor: SERIES_CONFIG.tersedia.color }}
              />
              Tersedia
            </span>
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {tersediaVal} {suffix}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span
                className="h-2 w-2 rounded-xs"
                style={{ backgroundColor: SERIES_CONFIG.digunakan.color }}
              />
              Sedang Digunakan
            </span>
            <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-400 tabular-nums">
              {digunakanVal} {suffix}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span
                className="h-2 w-2 rounded-xs"
                style={{ backgroundColor: SERIES_CONFIG.perhatian.color }}
              />
              Perlu Perhatian
            </span>
            <span className="font-mono font-semibold text-red-700 dark:text-red-400 tabular-nums">
              {perhatianVal} {suffix}
            </span>
          </div>
        </div>
      ) : (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span
                className="h-2 w-2 rounded-xs"
                style={{ backgroundColor: MOVEMENT_SERIES.added.color }}
              />
              Barang Baru Masuk
            </span>
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              +{addedVal} {suffix}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span
                className="h-2 w-2 rounded-xs"
                style={{ backgroundColor: MOVEMENT_SERIES.status.color }}
              />
              Perubahan Status
            </span>
            <span className="font-mono font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
              {point.statusChanges} kali
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span
                className="h-2 w-2 rounded-xs"
                style={{ backgroundColor: MOVEMENT_SERIES.user.color }}
              />
              Mutasi Pengguna
            </span>
            <span className="font-mono font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
              {point.userTransfers} kali
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-4 border-t border-slate-100 dark:border-slate-800 pt-1">
            <span className="text-slate-500 dark:text-slate-400">
              Total Kumulatif
            </span>
            <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              {totalVal} {suffix}
            </span>
          </div>
        </div>
      )}

      {point.eventHighlights.length > 0 && (
        <div className="mt-2 border-t border-slate-100 dark:border-slate-800 pt-1.5 space-y-0.5 text-[10px] text-slate-500 dark:text-slate-400">
          {point.eventHighlights.map((highlight, idx) => (
            <p key={idx} className="truncate">
              {highlight}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export function InventoryTrendChart({
  items,
  loadingItems,
  isAdmin = false,
  onOpenHistory,
  className = '',
}: InventoryTrendChartProps) {
  const [historyEntries, setHistoryEntries] = useState<InventoryHistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [perspective, setPerspective] = useState<ChartPerspective>('trend');
  const [unitMode, setUnitMode] = useState<MetricUnitMode>('unit');
  const [granularityOverride, setGranularityOverride] =
    useState<TimeGranularity | null>(null);
  const [visibleSeries, setVisibleSeries] = useState<Record<TrendSeriesKey, boolean>>({
    total: true,
    tersedia: true,
    digunakan: true,
    perhatian: true,
  });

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

  const loadHistory = useCallback(async () => {
    const currentItems = itemsRef.current;
    if (loadingItems || !auth.currentUser) return;
    if (currentItems.length === 0) {
      setHistoryEntries([]);
      setHistoryError(null);
      setLoadingHistory(false);
      return;
    }

    setLoadingHistory(true);
    setHistoryError(null);
    try {
      const loaded = await fetchAllInventoryHistory(currentItems, {
        ownerId: auth.currentUser.uid,
        isAdmin,
      });
      setHistoryEntries(loaded);
    } catch (err) {
      setHistoryError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data riwayat perubahan.',
      );
    } finally {
      setLoadingHistory(false);
    }
  }, [loadingItems, itemsMutationKey, isAdmin]);

  useEffect(() => {
    if (!auth.currentUser) return;
    let active = true;
    const run = async () => {
      if (!active) return;
      await loadHistory();
    };
    void run();
    return () => {
      active = false;
    };
  }, [loadHistory, refreshTick]);

  const itemsById = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const item of items) {
      map.set(item.id, item);
    }
    return map;
  }, [items]);

  const distinctDateCount = useMemo(() => {
    const dates = new Set<string>();
    for (const entry of historyEntries) {
      if (entry.tanggal) dates.add(entry.tanggal);
    }
    return dates.size;
  }, [historyEntries]);

  const activeGranularity: TimeGranularity = useMemo(() => {
    if (granularityOverride) return granularityOverride;
    if (distinctDateCount <= 1 && historyEntries.length > 1) {
      return 'chronological';
    }
    return 'daily';
  }, [granularityOverride, distinctDateCount, historyEntries.length]);

  const trendData = useMemo(
    () => buildTrendSeries(historyEntries, itemsById, activeGranularity),
    [historyEntries, itemsById, activeGranularity],
  );

  const summary = useMemo(() => {
    const isUnit = unitMode === 'unit';
    const currentTotal = items.reduce(
      (sum, item) =>
        sum + (isUnit ? (typeof item.jumlahBarang === 'number' ? item.jumlahBarang : 1) : 1),
      0,
    );

    const firstPoint = trendData[0];
    const lastPoint = trendData[trendData.length - 1];

    const latestTotal = lastPoint
      ? isUnit
        ? lastPoint.totalUnit
        : lastPoint.totalItem
      : currentTotal;
    const firstTotal = firstPoint
      ? isUnit
        ? firstPoint.totalUnit
        : firstPoint.totalItem
      : latestTotal;
    const netDelta = latestTotal - firstTotal;

    const totalMutations = historyEntries.filter(
      (e) => e.fieldChanged !== 'dibuat',
    ).length;

    const latestDate = lastPoint?.fullDateLabel ?? '—';

    return {
      latestTotal,
      netDelta,
      totalRecords: historyEntries.length,
      totalMutations,
      latestDate,
    };
  }, [items, trendData, historyEntries, unitMode]);

  const toggleSeries = (key: TrendSeriesKey) => {
    setVisibleSeries((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!Object.values(next).some(Boolean)) {
        return prev;
      }
      return next;
    });
  };

  const isBusy = loadingItems || loadingHistory;
  const suffixLabel = unitMode === 'unit' ? 'unit' : 'aset';

  return (
    <div
      className={`flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 ${className}`}
    >
      {/* Header & Controls */}
      <div className="flex flex-col gap-3 border-b border-slate-100 dark:border-slate-800/80 px-5 py-4 @[920px]/main:flex-row @[920px]/main:items-center @[920px]/main:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <TrendingUp className="h-4 w-4 shrink-0 text-blue-600 dark:text-sky-400" aria-hidden="true" />
            <h3 className="font-display text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white">
              Tren &amp; Pergerakan Jumlah Barang
            </h3>
            {historyEntries.length > 0 && (
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                · {historyEntries.length} catatan
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Pergerakan stok, pendaftaran barang, dan mutasi status dari waktu ke waktu
          </p>
        </div>

        {/* Interactive Chart Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Chart Perspective Toggle */}
          <div
            role="group"
            aria-label="Mode visualisasi tren"
            className="flex items-center gap-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 text-xs"
          >
            <button
              type="button"
              onClick={() => setPerspective('trend')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                perspective === 'trend'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              <span>Tren Jumlah</span>
            </button>
            <button
              type="button"
              onClick={() => setPerspective('movement')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                perspective === 'movement'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BarChart2 className="h-3.5 w-3.5" />
              <span>Pergerakan</span>
            </button>
          </div>

          {/* Unit vs Asset Record Toggle */}
          <div
            role="group"
            aria-label="Satuan hitungan grafik"
            className="flex items-center gap-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 text-xs"
          >
            <button
              type="button"
              onClick={() => setUnitMode('unit')}
              className={`rounded-md px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                unitMode === 'unit'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Unit Stok
            </button>
            <button
              type="button"
              onClick={() => setUnitMode('item')}
              className={`rounded-md px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                unitMode === 'item'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Item Aset
            </button>
          </div>

          {/* Time Granularity Toggle */}
          <div
            role="group"
            aria-label="Rentang agregasi waktu"
            className="flex items-center gap-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 text-xs"
          >
            <button
              type="button"
              onClick={() => setGranularityOverride('daily')}
              className={`rounded-md px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeGranularity === 'daily'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Harian
            </button>
            <button
              type="button"
              onClick={() => setGranularityOverride('monthly')}
              className={`rounded-md px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeGranularity === 'monthly'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Bulanan
            </button>
            <button
              type="button"
              onClick={() => setGranularityOverride('chronological')}
              className={`rounded-md px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeGranularity === 'chronological'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Kronologis
            </button>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => setRefreshTick((t) => t + 1)}
            title="Muat ulang data riwayat"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Muat Ulang</span>
          </button>
        </div>
      </div>

      {/* Inline Hairline Summary Strip */}
      {!isBusy && !historyError && trendData.length > 0 && (
        <div className="grid grid-cols-2 divide-y sm:divide-y-0 sm:grid-cols-4 sm:divide-x divide-slate-100 dark:divide-slate-800 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="px-4 py-3 sm:px-5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Total Terakhir
            </p>
            <p className="mt-0.5 font-display text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {summary.latestTotal}{' '}
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {suffixLabel}
              </span>
            </p>
          </div>
          <div className="px-4 py-3 sm:px-5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Perubahan Periode
            </p>
            <p
              className={`mt-0.5 font-display text-lg font-bold tabular-nums ${
                summary.netDelta >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {summary.netDelta >= 0 ? `+${summary.netDelta}` : summary.netDelta}{' '}
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {suffixLabel}
              </span>
            </p>
          </div>
          <div className="px-4 py-3 sm:px-5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Aktivitas Mutasi
            </p>
            <p className="mt-0.5 font-display text-lg font-bold text-blue-700 dark:text-blue-400 tabular-nums">
              {summary.totalMutations}{' '}
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                perubahan
              </span>
            </p>
          </div>
          <div className="px-4 py-3 sm:px-5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Aktivitas Terakhir
            </p>
            <p className="mt-0.5 truncate font-mono text-sm font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
              {summary.latestDate}
            </p>
          </div>
        </div>
      )}

      {/* Body: Loading / Error / Empty / Chart */}
      <div className="p-4 sm:p-5">
        {isBusy ? (
          <div className="space-y-3 py-4">
            <div className="h-4 w-48 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-[260px] w-full animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70" />
          </div>
        ) : historyError ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <p className="text-sm font-medium text-red-700 dark:text-red-400">
              Gagal memuat riwayat untuk grafik tren
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
              {historyError}
            </p>
            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Coba Lagi</span>
            </button>
          </div>
        ) : trendData.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-300">
              <Info className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Belum ada riwayat perubahan untuk ditampilkan
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
              Tambahkan barang baru atau ubah status/pengguna aset agar tren pergerakan jumlah barang terekam dari waktu ke waktu.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Interactive Chart Area */}
            <div className="h-[290px] sm:h-[320px] w-full min-w-0 [&_.recharts-cartesian-axis-tick_text]:fill-slate-500 dark:[&_.recharts-cartesian-axis-tick_text]:fill-slate-400 [&_.recharts-cartesian-axis-tick_text]:text-[11px] [&_.recharts-cartesian-axis-tick_text]:font-mono">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                {perspective === 'trend' ? (
                  <AreaChart
                    data={trendData}
                    margin={{ top: 10, right: 12, left: -12, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id="trendGradTotal" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={SERIES_CONFIG.total.color} stopOpacity={0.28} />
                        <stop offset="95%" stopColor={SERIES_CONFIG.total.color} stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="trendGradTersedia" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={SERIES_CONFIG.tersedia.color} stopOpacity={0.22} />
                        <stop offset="95%" stopColor={SERIES_CONFIG.tersedia.color} stopOpacity={0.01} />
                      </linearGradient>
                      <linearGradient id="trendGradDigunakan" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={SERIES_CONFIG.digunakan.color} stopOpacity={0.2} />
                        <stop offset="95%" stopColor={SERIES_CONFIG.digunakan.color} stopOpacity={0.01} />
                      </linearGradient>
                      <linearGradient id="trendGradPerhatian" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={SERIES_CONFIG.perhatian.color} stopOpacity={0.2} />
                        <stop offset="95%" stopColor={SERIES_CONFIG.perhatian.color} stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="rgba(148, 163, 184, 0.25)"
                    />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tickMargin={8}
                      minTickGap={20}
                    />
                    <YAxis
                      allowDecimals={false}
                      axisLine={false}
                      tickLine={false}
                      tickMargin={8}
                    />
                    <Tooltip
                      content={
                        <TrendTooltip
                          perspective={perspective}
                          unitMode={unitMode}
                        />
                      }
                    />

                    {visibleSeries.total && (
                      <Area
                        type="monotone"
                        dataKey={unitMode === 'unit' ? 'totalUnit' : 'totalItem'}
                        name={SERIES_CONFIG.total.label}
                        stroke={SERIES_CONFIG.total.color}
                        strokeWidth={2.5}
                        fill="url(#trendGradTotal)"
                        dot={trendData.length <= 18 ? { r: 3.5, strokeWidth: 2, fill: '#fff' } : false}
                        activeDot={{ r: 5.5 }}
                        animationDuration={700}
                      />
                    )}
                    {visibleSeries.tersedia && (
                      <Area
                        type="monotone"
                        dataKey={unitMode === 'unit' ? 'tersediaUnit' : 'tersediaItem'}
                        name={SERIES_CONFIG.tersedia.label}
                        stroke={SERIES_CONFIG.tersedia.color}
                        strokeWidth={2}
                        fill="url(#trendGradTersedia)"
                        dot={trendData.length <= 18 ? { r: 3, strokeWidth: 1.5, fill: '#fff' } : false}
                        activeDot={{ r: 5 }}
                        animationDuration={700}
                      />
                    )}
                    {visibleSeries.digunakan && (
                      <Area
                        type="monotone"
                        dataKey={unitMode === 'unit' ? 'digunakanUnit' : 'digunakanItem'}
                        name={SERIES_CONFIG.digunakan.label}
                        stroke={SERIES_CONFIG.digunakan.color}
                        strokeWidth={2}
                        fill="url(#trendGradDigunakan)"
                        dot={trendData.length <= 18 ? { r: 3, strokeWidth: 1.5, fill: '#fff' } : false}
                        activeDot={{ r: 5 }}
                        animationDuration={700}
                      />
                    )}
                    {visibleSeries.perhatian && (
                      <Area
                        type="monotone"
                        dataKey={unitMode === 'unit' ? 'perhatianUnit' : 'perhatianItem'}
                        name={SERIES_CONFIG.perhatian.label}
                        stroke={SERIES_CONFIG.perhatian.color}
                        strokeWidth={2}
                        fill="url(#trendGradPerhatian)"
                        dot={trendData.length <= 18 ? { r: 3, strokeWidth: 1.5, fill: '#fff' } : false}
                        activeDot={{ r: 5 }}
                        animationDuration={700}
                      />
                    )}
                  </AreaChart>
                ) : (
                  <ComposedChart
                    data={trendData}
                    margin={{ top: 10, right: 8, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="rgba(148, 163, 184, 0.25)"
                    />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tickMargin={8}
                      minTickGap={20}
                    />
                    <YAxis
                      yAxisId="left"
                      allowDecimals={false}
                      axisLine={false}
                      tickLine={false}
                      tickMargin={8}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      allowDecimals={false}
                      axisLine={false}
                      tickLine={false}
                      tickMargin={8}
                    />
                    <Tooltip
                      content={
                        <TrendTooltip
                          perspective={perspective}
                          unitMode={unitMode}
                        />
                      }
                    />
                    <Bar
                      yAxisId="left"
                      dataKey={unitMode === 'unit' ? 'addedUnit' : 'addedItem'}
                      name={MOVEMENT_SERIES.added.label}
                      fill={MOVEMENT_SERIES.added.color}
                      radius={[3, 3, 0, 0]}
                      maxBarSize={28}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="statusChanges"
                      name={MOVEMENT_SERIES.status.label}
                      fill={MOVEMENT_SERIES.status.color}
                      radius={[3, 3, 0, 0]}
                      maxBarSize={28}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="userTransfers"
                      name={MOVEMENT_SERIES.user.label}
                      fill={MOVEMENT_SERIES.user.color}
                      radius={[3, 3, 0, 0]}
                      maxBarSize={28}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey={unitMode === 'unit' ? 'totalUnit' : 'totalItem'}
                      name={MOVEMENT_SERIES.cumulative.label}
                      stroke={MOVEMENT_SERIES.cumulative.color}
                      strokeWidth={2.5}
                      dot={{ r: 3.5, strokeWidth: 2, fill: '#fff' }}
                      activeDot={{ r: 5.5 }}
                    />
                  </ComposedChart>
                )}
              </ResponsiveContainer>
            </div>

            {/* Interactive Series Legend & Footer Link */}
            <div className="flex flex-col gap-3 border-t border-slate-100 dark:border-slate-800/80 pt-3 sm:flex-row sm:items-center sm:justify-between">
              {perspective === 'trend' ? (
                <div className="flex flex-wrap items-center gap-2">
                  {(Object.keys(SERIES_CONFIG) as TrendSeriesKey[]).map((key) => {
                    const item = SERIES_CONFIG[key];
                    const active = visibleSeries[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggleSeries(key)}
                        aria-pressed={active}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                            : 'border-slate-100 dark:border-slate-800 bg-transparent text-slate-500 dark:text-slate-400 opacity-75'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                  {Object.values(MOVEMENT_SERIES).map((series) => (
                    <span key={series.label} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <span
                        className="h-2.5 w-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: series.color }}
                      />
                      <span>{series.label}</span>
                    </span>
                  ))}
                </div>
              )}

              {onOpenHistory && (
                <button
                  type="button"
                  onClick={onOpenHistory}
                  className="inline-flex items-center gap-1.5 self-start sm:self-auto text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <History className="h-3.5 w-3.5" />
                  <span>Buka Log Riwayat Perubahan</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
