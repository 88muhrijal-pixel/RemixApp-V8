import {
  parseLocalDateTimeMs,
  type InventoryBackupPayload,
  type InventoryItem,
} from '../types/inventory';

export type BackupFrequency = 'daily' | 'weekly' | 'biweekly' | 'monthly';

export interface BackupScheduleConfig {
  enabled: boolean;
  frequency: BackupFrequency;
  dayOfWeek: number; // 0 (Minggu) .. 6 (Sabtu)
  dayOfMonth: number; // 1 .. 28
  timeOfDay: string; // HH:mm (24h)
  autoDownloadWhenDue: boolean;
  lastBackupAt: string; // ISO string or ''
  lastBackupBy: string;
  lastBackupByEmail: string;
  lastBackupFileName: string;
  lastBackupItemCount: number;
  lastBackupHistoryCount: number;
  nextBackupAt: string; // ISO string or ''
}

export interface BackupOverdueInfo {
  isOverdue: boolean;
  neverBackedUp: boolean;
  daysSinceLastBackup: number | null;
  referenceDateIso: string | null;
  reason:
    | 'last_backup_older_than_7_days'
    | 'no_backup_and_data_older_than_7_days'
    | 'no_backup_yet'
    | 'ok';
}

export const BACKUP_OVERDUE_THRESHOLD_DAYS = 7;
export const BACKUP_OVERDUE_THRESHOLD_MS =
  BACKUP_OVERDUE_THRESHOLD_DAYS * 24 * 60 * 60 * 1000;

export const BACKUP_SCHEDULE_STORAGE_KEY = 'inventa_backup_schedule_v1';
const OVERDUE_NOTIFIED_DAY_PREFIX = 'inventa_backup_overdue_notified_day_v1_';

export const DAY_OF_WEEK_LABELS: Array<{ value: number; label: string }> = [
  { value: 1, label: 'Senin' },
  { value: 2, label: 'Selasa' },
  { value: 3, label: 'Rabu' },
  { value: 4, label: 'Kamis' },
  { value: 5, label: 'Jumat' },
  { value: 6, label: 'Sabtu' },
  { value: 0, label: 'Minggu' },
];

export const FREQUENCY_LABELS: Record<BackupFrequency, string> = {
  daily: 'Harian (Setiap Hari)',
  weekly: 'Mingguan (Setiap 7 Hari)',
  biweekly: '2 Mingguan (Setiap 14 Hari)',
  monthly: 'Bulanan (Setiap Bulan)',
};

export const DEFAULT_BACKUP_SCHEDULE: BackupScheduleConfig = {
  enabled: false,
  frequency: 'weekly',
  dayOfWeek: 1,
  dayOfMonth: 1,
  timeOfDay: '09:00',
  autoDownloadWhenDue: true,
  lastBackupAt: '',
  lastBackupBy: '',
  lastBackupByEmail: '',
  lastBackupFileName: '',
  lastBackupItemCount: 0,
  lastBackupHistoryCount: 0,
  nextBackupAt: '',
};

function sanitizeTimeOfDay(raw: unknown): string {
  if (typeof raw !== 'string') return '09:00';
  const trimmed = raw.trim();
  if (/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(trimmed)) {
    return trimmed;
  }
  return '09:00';
}

function sanitizeIsoString(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 40);
  if (!trimmed) return '';
  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? '' : trimmed;
}

export function normalizeBackupScheduleConfig(
  raw: unknown,
): BackupScheduleConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_BACKUP_SCHEDULE };
  }
  const r = raw as Record<string, unknown>;
  const frequency: BackupFrequency =
    r.frequency === 'daily' ||
    r.frequency === 'weekly' ||
    r.frequency === 'biweekly' ||
    r.frequency === 'monthly'
      ? r.frequency
      : 'weekly';

  const dayOfWeekNum =
    typeof r.dayOfWeek === 'number' && Number.isInteger(r.dayOfWeek)
      ? Math.min(6, Math.max(0, r.dayOfWeek))
      : 1;
  const dayOfMonthNum =
    typeof r.dayOfMonth === 'number' && Number.isInteger(r.dayOfMonth)
      ? Math.min(28, Math.max(1, r.dayOfMonth))
      : 1;

  const itemCount =
    typeof r.lastBackupItemCount === 'number' &&
    Number.isFinite(r.lastBackupItemCount)
      ? Math.min(1_000_000, Math.max(0, Math.round(r.lastBackupItemCount)))
      : 0;
  const historyCount =
    typeof r.lastBackupHistoryCount === 'number' &&
    Number.isFinite(r.lastBackupHistoryCount)
      ? Math.min(5_000_000, Math.max(0, Math.round(r.lastBackupHistoryCount)))
      : 0;

  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : false,
    frequency,
    dayOfWeek: dayOfWeekNum,
    dayOfMonth: dayOfMonthNum,
    timeOfDay: sanitizeTimeOfDay(r.timeOfDay),
    autoDownloadWhenDue:
      typeof r.autoDownloadWhenDue === 'boolean' ? r.autoDownloadWhenDue : true,
    lastBackupAt: sanitizeIsoString(r.lastBackupAt),
    lastBackupBy:
      typeof r.lastBackupBy === 'string' ? r.lastBackupBy.trim().slice(0, 160) : '',
    lastBackupByEmail:
      typeof r.lastBackupByEmail === 'string'
        ? r.lastBackupByEmail.trim().slice(0, 160)
        : '',
    lastBackupFileName:
      typeof r.lastBackupFileName === 'string'
        ? r.lastBackupFileName.trim().slice(0, 120)
        : '',
    lastBackupItemCount: itemCount,
    lastBackupHistoryCount: historyCount,
    nextBackupAt: sanitizeIsoString(r.nextBackupAt),
  };
}

export function computeNextBackupAt(
  config: Pick<
    BackupScheduleConfig,
    'enabled' | 'frequency' | 'dayOfWeek' | 'dayOfMonth' | 'timeOfDay'
  >,
  options?: { fromDate?: Date; afterCompletedBackup?: boolean },
): string {
  if (!config.enabled) return '';

  const now = options?.fromDate ? new Date(options.fromDate) : new Date();
  const afterCompleted = Boolean(options?.afterCompletedBackup);
  const [hhStr, mmStr] = sanitizeTimeOfDay(config.timeOfDay).split(':');
  const hh = Number(hhStr);
  const mm = Number(mmStr);

  const candidate = new Date(now);
  candidate.setSeconds(0, 0);
  candidate.setHours(hh, mm, 0, 0);

  if (config.frequency === 'daily') {
    if (afterCompleted || candidate.getTime() <= now.getTime()) {
      candidate.setDate(candidate.getDate() + 1);
    }
    return candidate.toISOString();
  }

  if (config.frequency === 'weekly' || config.frequency === 'biweekly') {
    const targetDay = config.dayOfWeek;
    const currentDay = candidate.getDay();
    let deltaDays = (targetDay - currentDay + 7) % 7;

    if (deltaDays === 0 && (afterCompleted || candidate.getTime() <= now.getTime())) {
      deltaDays = config.frequency === 'biweekly' ? 14 : 7;
    } else if (afterCompleted && config.frequency === 'biweekly') {
      deltaDays += 7;
    }

    candidate.setDate(candidate.getDate() + deltaDays);
    return candidate.toISOString();
  }

  // monthly
  const targetDom = Math.min(28, Math.max(1, config.dayOfMonth));
  candidate.setDate(targetDom);
  if (afterCompleted || candidate.getTime() <= now.getTime()) {
    candidate.setMonth(candidate.getMonth() + 1, targetDom);
  }
  return candidate.toISOString();
}

export function evaluateBackupOverdue(
  lastBackupAt: string,
  items: InventoryItem[],
  nowMs = Date.now(),
): BackupOverdueInfo {
  if (lastBackupAt) {
    const lastMs = Date.parse(lastBackupAt);
    if (!Number.isNaN(lastMs)) {
      const elapsedMs = Math.max(0, nowMs - lastMs);
      const days = Math.floor(elapsedMs / 86_400_000);
      const isOverdue = elapsedMs > BACKUP_OVERDUE_THRESHOLD_MS;
      return {
        isOverdue,
        neverBackedUp: false,
        daysSinceLastBackup: days,
        referenceDateIso: lastBackupAt,
        reason: isOverdue ? 'last_backup_older_than_7_days' : 'ok',
      };
    }
  }

  let oldestItemMs: number | null = null;
  for (const item of items) {
    let tsMs = Number.NaN;
    const rawCreatedAt = item.createdAt as unknown;
    if (rawCreatedAt && typeof rawCreatedAt === 'object') {
      const tsObj = rawCreatedAt as { toMillis?: unknown; seconds?: unknown };
      if (typeof tsObj.toMillis === 'function') {
        tsMs = (tsObj.toMillis as () => number)();
      } else if (typeof tsObj.seconds === 'number' && Number.isFinite(tsObj.seconds)) {
        tsMs = tsObj.seconds * 1000;
      }
    }
    if ((Number.isNaN(tsMs) || tsMs <= 0) && item.tanggal) {
      tsMs = parseLocalDateTimeMs(item.tanggal);
    }
    if (!Number.isNaN(tsMs) && tsMs > 0) {
      if (oldestItemMs === null || tsMs < oldestItemMs) {
        oldestItemMs = tsMs;
      }
    }
  }

  if (oldestItemMs !== null && nowMs - oldestItemMs > BACKUP_OVERDUE_THRESHOLD_MS) {
    const days = Math.floor((nowMs - oldestItemMs) / 86_400_000);
    return {
      isOverdue: true,
      neverBackedUp: true,
      daysSinceLastBackup: days,
      referenceDateIso: new Date(oldestItemMs).toISOString(),
      reason: 'no_backup_and_data_older_than_7_days',
    };
  }

  return {
    isOverdue: false,
    neverBackedUp: true,
    daysSinceLastBackup: null,
    referenceDateIso: null,
    reason: 'no_backup_yet',
  };
}

export function downloadBackupJsonFile(
  data: InventoryBackupPayload,
  prefix = 'inventa-backup',
): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const fileName = `${prefix}-${y}-${m}-${d}-${hh}${mm}.json`;

  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);

  return fileName;
}

export function formatBackupDateTimeId(isoString: string): string {
  if (!isoString) return 'Belum tercatat';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return 'Belum tercatat';
  return parsed.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function describeScheduleSummary(config: BackupScheduleConfig): string {
  if (!config.enabled) return 'Jadwal otomatis nonaktif';
  if (config.frequency === 'daily') {
    return `Setiap hari pukul ${config.timeOfDay}`;
  }
  if (config.frequency === 'weekly') {
    const day =
      DAY_OF_WEEK_LABELS.find((d) => d.value === config.dayOfWeek)?.label ??
      'Senin';
    return `Setiap hari ${day} pukul ${config.timeOfDay}`;
  }
  if (config.frequency === 'biweekly') {
    const day =
      DAY_OF_WEEK_LABELS.find((d) => d.value === config.dayOfWeek)?.label ??
      'Senin';
    return `Setiap 2 minggu (${day}) pukul ${config.timeOfDay}`;
  }
  return `Setiap tanggal ${config.dayOfMonth} pukul ${config.timeOfDay}`;
}

export function loadCachedBackupSchedule(): BackupScheduleConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_BACKUP_SCHEDULE };
  try {
    const raw = localStorage.getItem(BACKUP_SCHEDULE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BACKUP_SCHEDULE };
    return normalizeBackupScheduleConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_BACKUP_SCHEDULE };
  }
}

export function saveCachedBackupSchedule(config: BackupScheduleConfig): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(BACKUP_SCHEDULE_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

export function getTodayLocalYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getOverdueAutoNotifiedDay(userId: string): string {
  if (typeof window === 'undefined' || !userId) return '';
  try {
    return localStorage.getItem(`${OVERDUE_NOTIFIED_DAY_PREFIX}${userId}`) ?? '';
  } catch {
    return '';
  }
}

export function setOverdueAutoNotifiedDay(userId: string, ymd: string): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    if (!ymd) {
      localStorage.removeItem(`${OVERDUE_NOTIFIED_DAY_PREFIX}${userId}`);
    } else {
      localStorage.setItem(`${OVERDUE_NOTIFIED_DAY_PREFIX}${userId}`, ymd);
    }
  } catch {
    // ignore
  }
}
