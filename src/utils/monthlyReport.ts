import {
  requiresStatusDescription,
  type InventoryHistoryEntry,
  type InventoryItem,
  type InventoryStatusRecord,
} from '../types/inventory';
import {
  matchItemToDeviceCategory,
  type DeviceCategoryDefinition,
} from './deviceCatalog';
import {
  buildDynamicPrintStatusColumns,
  normalizeStatusKey,
  type PrintStatusColumn,
} from './statusPrint';

export interface MonthlyCategoryBreakdownRow {
  id: string;
  label: string;
  total: number;
  tersedia: number;
  digunakan: number;
  perbaikan: number;
  rusak: number;
  hilang: number;
  statusCountsByName: Record<string, number>;
  addedThisMonth: number;
  operationalPct: number;
}

export interface MonthlyPicRow {
  holder: string;
  total: number;
  inUse: number;
  available: number;
  attention: number;
}

export interface MonthlyHistoryBreakdown {
  totalLogs: number;
  createdLogs: number;
  statusChangeLogs: number;
  picChangeLogs: number;
  dataEditLogs: number;
  deletedLogs: number;
  recentLogs: InventoryHistoryEntry[];
}

export interface MonthlyInventorySummary {
  monthKey: string;
  monthLabel: string;
  periodRangeLabel: string;
  docNumberDefault: string;
  generatedAtIso: string;
  totalItems: number;
  statusCounts: {
    Tersedia: number;
    Digunakan: number;
    Perbaikan: number;
    Rusak: number;
    Hilang: number;
    Lainnya: number;
  };
  dynamicStatuses: PrintStatusColumn[];
  dynamicStatusCounts: Record<string, number>;
  operationalCount: number;
  attentionCount: number;
  operationalRatePct: number;
  newItemsThisMonth: InventoryItem[];
  attentionItems: InventoryItem[];
  categoryRows: MonthlyCategoryBreakdownRow[];
  picDistribution: MonthlyPicRow[];
  historySummary: MonthlyHistoryBreakdown;
  availableMonthKeys: string[];
}

export interface MonthlyReportScheduleConfig {
  autoDownloadEnabled: boolean;
  triggerDay: number; // 0 = hari terakhir bulan berjalan, 1..28 = tanggal tetap setiap bulan
  includeAllAssetsTable: boolean;
  lastGeneratedMonth: string; // YYYY-MM atau ''
  lastGeneratedAt: string; // ISO string atau ''
  lastFileName: string;
  lastItemCount: number;
}

const MONTHLY_SCHEDULE_STORAGE_PREFIX = 'inventa_monthly_pdf_schedule_v1_';

export const DEFAULT_MONTHLY_REPORT_SCHEDULE: MonthlyReportScheduleConfig = {
  autoDownloadEnabled: false,
  triggerDay: 0, // Akhir bulan berjalan
  includeAllAssetsTable: false,
  lastGeneratedMonth: '',
  lastGeneratedAt: '',
  lastFileName: '',
  lastItemCount: 0,
};

export function getCurrentMonthKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function isValidMonthKey(raw: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(raw.trim());
}

export function formatMonthLabelId(monthKey: string): string {
  if (!isValidMonthKey(monthKey)) return monthKey;
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1, 1);
  return d.toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });
}

export function getMonthDateBounds(monthKey: string): {
  startYmd: string;
  endYmd: string;
  monthLabel: string;
  daysInMonth: number;
  periodRangeLabel: string;
} {
  const safeKey = isValidMonthKey(monthKey) ? monthKey : getCurrentMonthKey();
  const [yStr, mStr] = safeKey.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const start = new Date(year, monthIdx, 1);
  const end = new Date(year, monthIdx + 1, 0);
  const daysInMonth = end.getDate();

  const startYmd = `${yStr}-${mStr}-01`;
  const endYmd = `${yStr}-${mStr}-${String(daysInMonth).padStart(2, '0')}`;
  const monthLabel = start.toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });
  const startLabel = start.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const endLabel = end.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  return {
    startYmd,
    endYmd,
    monthLabel,
    daysInMonth,
    periodRangeLabel: `${startLabel} – ${endLabel}`,
  };
}

function resolveItemMonthKey(item: InventoryItem): string {
  const tanggal = (item.tanggal ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
    return tanggal.slice(0, 7);
  }
  if (item.createdAt && typeof item.createdAt.toDate === 'function') {
    return getCurrentMonthKey(item.createdAt.toDate());
  }
  return '';
}

function resolveHistoryMonthKey(entry: InventoryHistoryEntry): string {
  const tanggal = (entry.tanggal ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
    return tanggal.slice(0, 7);
  }
  if (entry.createdAt && typeof entry.createdAt.toDate === 'function') {
    return getCurrentMonthKey(entry.createdAt.toDate());
  }
  return '';
}

export function collectAvailableMonthKeys(
  items: InventoryItem[],
  historyEntries: InventoryHistoryEntry[] = [],
  now = new Date(),
): string[] {
  const keys = new Set<string>([getCurrentMonthKey(now)]);
  for (const item of items) {
    const mk = resolveItemMonthKey(item);
    if (isValidMonthKey(mk)) keys.add(mk);
  }
  for (const entry of historyEntries) {
    const mk = resolveHistoryMonthKey(entry);
    if (isValidMonthKey(mk)) keys.add(mk);
  }
  return Array.from(keys).sort((a, b) => b.localeCompare(a));
}

export function buildMonthlyInventorySummary(
  items: InventoryItem[],
  activeCategories: DeviceCategoryDefinition[],
  historyEntries: InventoryHistoryEntry[] = [],
  requestedMonthKey?: string,
  now = new Date(),
  statusRecords: InventoryStatusRecord[] = [],
): MonthlyInventorySummary {
  const monthKey =
    requestedMonthKey && isValidMonthKey(requestedMonthKey)
      ? requestedMonthKey
      : getCurrentMonthKey(now);
  const bounds = getMonthDateBounds(monthKey);
  const availableMonthKeys = collectAvailableMonthKeys(items, historyEntries, now);
  const dynamicStatuses = buildDynamicPrintStatusColumns(items, statusRecords);
  const colLabelByKey = new Map<string, string>(
    dynamicStatuses.map((col) => [col.key, col.label]),
  );

  const statusCounts = {
    Tersedia: 0,
    Digunakan: 0,
    Perbaikan: 0,
    Rusak: 0,
    Hilang: 0,
    Lainnya: 0,
  };
  const dynamicStatusCounts: Record<string, number> = {};
  for (const col of dynamicStatuses) {
    dynamicStatusCounts[col.label] = 0;
  }

  const newItemsThisMonth: InventoryItem[] = [];
  const attentionItems: InventoryItem[] = [];

  const createEmptyStatusMap = (): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const col of dynamicStatuses) out[col.label] = 0;
    return out;
  };

  const categoryMap = new Map<
    string,
    {
      id: string;
      label: string;
      order: number;
      total: number;
      tersedia: number;
      digunakan: number;
      perbaikan: number;
      rusak: number;
      hilang: number;
      statusCountsByName: Record<string, number>;
      addedThisMonth: number;
    }
  >();

  for (const cat of activeCategories) {
    categoryMap.set(cat.id, {
      id: cat.id,
      label: cat.shortTitle,
      order: Number(cat.orderNumber) || 99,
      total: 0,
      tersedia: 0,
      digunakan: 0,
      perbaikan: 0,
      rusak: 0,
      hilang: 0,
      statusCountsByName: createEmptyStatusMap(),
      addedThisMonth: 0,
    });
  }

  const picMap = new Map<string, MonthlyPicRow>();

  for (const item of items) {
    const isAddedInMonth = resolveItemMonthKey(item) === monthKey;
    if (isAddedInMonth) {
      newItemsThisMonth.push(item);
    }

    const stKey = normalizeStatusKey(item.statusBarang);
    const canonicalLabel = colLabelByKey.get(stKey) || item.statusBarang.trim();
    if (canonicalLabel) {
      dynamicStatusCounts[canonicalLabel] =
        (dynamicStatusCounts[canonicalLabel] ?? 0) + 1;
    }

    if (stKey === 'tersedia') statusCounts.Tersedia += 1;
    else if (stKey === 'digunakan') statusCounts.Digunakan += 1;
    else if (stKey === 'perbaikan') {
      statusCounts.Perbaikan += 1;
      attentionItems.push(item);
    } else if (stKey === 'rusak') {
      statusCounts.Rusak += 1;
      attentionItems.push(item);
    } else if (stKey === 'hilang') {
      statusCounts.Hilang += 1;
      attentionItems.push(item);
    } else {
      statusCounts.Lainnya += 1;
      if (requiresStatusDescription(item.statusBarang)) {
        attentionItems.push(item);
      }
    }

    const matchedCatId =
      matchItemToDeviceCategory(item, activeCategories) || '__lainnya__';
    const catBucket = categoryMap.get(matchedCatId) ?? {
      id: matchedCatId,
      label: 'Lainnya',
      order: 999,
      total: 0,
      tersedia: 0,
      digunakan: 0,
      perbaikan: 0,
      rusak: 0,
      hilang: 0,
      statusCountsByName: createEmptyStatusMap(),
      addedThisMonth: 0,
    };
    catBucket.total += 1;
    if (isAddedInMonth) catBucket.addedThisMonth += 1;
    if (canonicalLabel) {
      catBucket.statusCountsByName[canonicalLabel] =
        (catBucket.statusCountsByName[canonicalLabel] ?? 0) + 1;
    }
    if (stKey === 'tersedia') catBucket.tersedia += 1;
    else if (stKey === 'digunakan') catBucket.digunakan += 1;
    else if (stKey === 'perbaikan') catBucket.perbaikan += 1;
    else if (stKey === 'rusak') catBucket.rusak += 1;
    else if (stKey === 'hilang') catBucket.hilang += 1;
    categoryMap.set(matchedCatId, catBucket);

    const holder = item.pengguna?.trim() || 'Belum Ditugaskan';
    const picBucket = picMap.get(holder) ?? {
      holder,
      total: 0,
      inUse: 0,
      available: 0,
      attention: 0,
    };
    picBucket.total += 1;
    if (stKey === 'digunakan') picBucket.inUse += 1;
    else if (stKey === 'tersedia') picBucket.available += 1;
    else if (requiresStatusDescription(item.statusBarang)) {
      picBucket.attention += 1;
    }
    picMap.set(holder, picBucket);
  }

  newItemsThisMonth.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  attentionItems.sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  const categoryRows: MonthlyCategoryBreakdownRow[] = Array.from(
    categoryMap.values(),
  )
    .filter((row) => row.id !== '__lainnya__' || row.total > 0)
    .sort((a, b) => a.order - b.order)
    .map((row) => {
      const operational = row.tersedia + row.digunakan;
      const operationalPct =
        row.total > 0 ? Math.round((operational / row.total) * 1000) / 10 : 0;
      return {
        id: row.id,
        label: row.label,
        total: row.total,
        tersedia: row.tersedia,
        digunakan: row.digunakan,
        perbaikan: row.perbaikan,
        rusak: row.rusak,
        hilang: row.hilang,
        statusCountsByName: row.statusCountsByName,
        addedThisMonth: row.addedThisMonth,
        operationalPct,
      };
    });

  const picDistribution = Array.from(picMap.values())
    .sort((a, b) => b.total - a.total || a.holder.localeCompare(b.holder))
    .slice(0, 12);

  const monthLogs = historyEntries
    .filter((entry) => resolveHistoryMonthKey(entry) === monthKey)
    .sort((a, b) => {
      const msA = a.createdAt?.toMillis?.() ?? 0;
      const msB = b.createdAt?.toMillis?.() ?? 0;
      if (msB !== msA) return msB - msA;
      return b.tanggal.localeCompare(a.tanggal);
    });

  let createdLogs = 0;
  let statusChangeLogs = 0;
  let picChangeLogs = 0;
  let dataEditLogs = 0;
  let deletedLogs = 0;
  for (const log of monthLogs) {
    if (log.fieldChanged === 'dibuat') createdLogs += 1;
    else if (log.fieldChanged === 'statusBarang') statusChangeLogs += 1;
    else if (log.fieldChanged === 'pengguna' || log.fieldChanged === 'keduanya') {
      picChangeLogs += 1;
    } else if (log.fieldChanged === 'dataBarang') dataEditLogs += 1;
    else if (log.fieldChanged === 'dihapus') deletedLogs += 1;
  }

  const operationalCount = statusCounts.Tersedia + statusCounts.Digunakan;
  const attentionCount = attentionItems.length;
  const operationalRatePct =
    items.length > 0
      ? Math.round((operationalCount / items.length) * 1000) / 10
      : 0;

  return {
    monthKey,
    monthLabel: bounds.monthLabel,
    periodRangeLabel: bounds.periodRangeLabel,
    docNumberDefault: `INV/BLN/${monthKey.replace('-', '')}`,
    generatedAtIso: now.toISOString(),
    totalItems: items.length,
    statusCounts,
    dynamicStatuses,
    dynamicStatusCounts,
    operationalCount,
    attentionCount,
    operationalRatePct,
    newItemsThisMonth,
    attentionItems,
    categoryRows,
    picDistribution,
    historySummary: {
      totalLogs: monthLogs.length,
      createdLogs,
      statusChangeLogs,
      picChangeLogs,
      dataEditLogs,
      deletedLogs,
      recentLogs: monthLogs.slice(0, 25),
    },
    availableMonthKeys,
  };
}

export function normalizeMonthlyReportSchedule(
  raw: unknown,
): MonthlyReportScheduleConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_MONTHLY_REPORT_SCHEDULE };
  }
  const r = raw as Record<string, unknown>;
  const rawDay =
    typeof r.triggerDay === 'number' && Number.isInteger(r.triggerDay)
      ? r.triggerDay
      : 0;
  const triggerDay = rawDay <= 0 ? 0 : Math.min(28, Math.max(1, rawDay));

  const rawMonth =
    typeof r.lastGeneratedMonth === 'string' ? r.lastGeneratedMonth.trim() : '';

  return {
    autoDownloadEnabled:
      typeof r.autoDownloadEnabled === 'boolean' ? r.autoDownloadEnabled : false,
    triggerDay,
    includeAllAssetsTable:
      typeof r.includeAllAssetsTable === 'boolean'
        ? r.includeAllAssetsTable
        : false,
    lastGeneratedMonth: isValidMonthKey(rawMonth) ? rawMonth : '',
    lastGeneratedAt:
      typeof r.lastGeneratedAt === 'string' && !Number.isNaN(Date.parse(r.lastGeneratedAt))
        ? r.lastGeneratedAt
        : '',
    lastFileName:
      typeof r.lastFileName === 'string'
        ? r.lastFileName.trim().slice(0, 120)
        : '',
    lastItemCount:
      typeof r.lastItemCount === 'number' && Number.isFinite(r.lastItemCount)
        ? Math.max(0, Math.round(r.lastItemCount))
        : 0,
  };
}

export function loadMonthlyReportSchedule(
  userId: string,
): MonthlyReportScheduleConfig {
  if (typeof window === 'undefined' || !userId) {
    return { ...DEFAULT_MONTHLY_REPORT_SCHEDULE };
  }
  try {
    const raw = localStorage.getItem(`${MONTHLY_SCHEDULE_STORAGE_PREFIX}${userId}`);
    if (!raw) return { ...DEFAULT_MONTHLY_REPORT_SCHEDULE };
    return normalizeMonthlyReportSchedule(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_MONTHLY_REPORT_SCHEDULE };
  }
}

export function saveMonthlyReportSchedule(
  userId: string,
  config: MonthlyReportScheduleConfig,
): MonthlyReportScheduleConfig {
  const normalized = normalizeMonthlyReportSchedule(config);
  if (typeof window !== 'undefined' && userId) {
    try {
      localStorage.setItem(
        `${MONTHLY_SCHEDULE_STORAGE_PREFIX}${userId}`,
        JSON.stringify(normalized),
      );
    } catch {
      // ignore storage quota errors
    }
  }
  return normalized;
}

export function shouldAutoGenerateMonthlyPdf(
  config: MonthlyReportScheduleConfig,
  now = new Date(),
): { due: boolean; targetMonthKey: string } {
  const currentMonthKey = getCurrentMonthKey(now);
  if (!config.autoDownloadEnabled) {
    return { due: false, targetMonthKey: currentMonthKey };
  }
  if (config.lastGeneratedMonth === currentMonthKey) {
    return { due: false, targetMonthKey: currentMonthKey };
  }

  const daysInMonth = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    0,
  ).getDate();
  const effectiveTriggerDay =
    config.triggerDay === 0
      ? daysInMonth
      : Math.min(daysInMonth, Math.max(1, config.triggerDay));

  if (now.getDate() >= effectiveTriggerDay) {
    return { due: true, targetMonthKey: currentMonthKey };
  }
  return { due: false, targetMonthKey: currentMonthKey };
}

export function describeMonthlyTriggerDay(triggerDay: number): string {
  if (triggerDay === 0) {
    return 'Akhir bulan (hari terakhir bulan berjalan)';
  }
  if (triggerDay === 1) {
    return 'Tanggal 1 setiap bulan';
  }
  return `Tanggal ${triggerDay} setiap bulan`;
}
