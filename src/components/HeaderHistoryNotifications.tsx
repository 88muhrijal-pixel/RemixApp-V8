import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCheck,
  Clock,
  Database,
  History,
  PackagePlus,
  Pencil,
  RefreshCw,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  auth,
  fetchAllInventoryHistory,
  subscribeToActivityLogs,
  toTimestampMillis,
} from '../lib/firebase';
import {
  parseLocalDateTimeMs,
  type HistoryFieldChanged,
  type InventoryHistoryEntry,
  type InventoryItem,
} from '../types/inventory';
import { playNotificationSound, type NotificationSoundKind } from '../utils/notificationSound';
import {
  BACKUP_OVERDUE_THRESHOLD_DAYS,
  formatBackupDateTimeId,
  type BackupOverdueInfo,
} from '../utils/backupSchedule';
import { useNotification } from './NotificationProvider';

interface HeaderHistoryNotificationsProps {
  userId: string;
  isAdmin?: boolean;
  canViewData?: boolean;
  items: InventoryItem[];
  loadingItems: boolean;
  onOpenHistoryForItem: (itemId: string) => void;
  onOpenAllHistory: () => void;
  backupOverdueInfo?: BackupOverdueInfo;
  lastBackupAt?: string;
  canOpenDatabase?: boolean;
  onOpenDatabaseBackup?: () => void;
}

type NotifCategoryFilter = 'semua' | 'status' | 'dibuat' | 'dihapus';

interface LiveActivityToast {
  id: string;
  entry: InventoryHistoryEntry;
  itemName: string;
  itemSn: string;
  isDeleted: boolean;
}

const MAX_DROPDOWN_ENTRIES = 25;
const MAX_TOASTS = 3;

const CATEGORY_TABS: Array<{ id: NotifCategoryFilter; label: string }> = [
  { id: 'semua', label: 'Semua' },
  { id: 'status', label: 'Status' },
  { id: 'dibuat', label: 'Tambah Baru' },
  { id: 'dihapus', label: 'Dihapus' },
];

function getEntryTimestampMs(entry: InventoryHistoryEntry): number {
  const tsMs = toTimestampMillis(entry.createdAt);
  if (tsMs > 0) {
    return tsMs;
  }
  if (entry.tanggal) {
    return parseLocalDateTimeMs(entry.tanggal);
  }
  return 0;
}

function formatEntryTime(entry: InventoryHistoryEntry): string {
  const ms = toTimestampMillis(entry.createdAt);
  if (ms <= 0) {
    return '';
  }
  return new Date(ms).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function describeEntry(entry: InventoryHistoryEntry): string {
  if (entry.changeSummary) return entry.changeSummary;
  if (entry.fieldChanged === 'dibuat') {
    return `Barang ditambahkan dengan status ${entry.newStatus}`;
  }
  if (entry.fieldChanged === 'dihapus') {
    const parts = [
      entry.previousStatus ? `Status terakhir: ${entry.previousStatus}` : '',
      entry.previousPengguna ? `Pengguna terakhir: ${entry.previousPengguna}` : '',
    ].filter(Boolean);
    return parts.length > 0
      ? `Barang dihapus dari inventaris (${parts.join(' · ')})`
      : 'Barang dihapus secara permanen dari inventaris';
  }
  if (entry.fieldChanged === 'statusBarang') {
    return `Status: ${entry.previousStatus || '—'} → ${entry.newStatus}`;
  }
  if (entry.fieldChanged === 'pengguna') {
    return `Pengguna: ${entry.previousPengguna || 'Kosong'} → ${entry.newPengguna || 'Kosong'}`;
  }
  if (entry.fieldChanged === 'keduanya') {
    return `Status: ${entry.previousStatus || '—'} → ${entry.newStatus} · Pengguna: ${entry.newPengguna || 'Kosong'}`;
  }
  return 'Data & stok barang diperbarui';
}

function getActionBadge(field: HistoryFieldChanged): {
  label: string;
  badgeClass: string;
  toastAccentClass: string;
} {
  switch (field) {
    case 'dibuat':
      return {
        label: 'Baru',
        badgeClass:
          'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70',
        toastAccentClass: 'border-l-emerald-500',
      };
    case 'dihapus':
      return {
        label: 'Dihapus',
        badgeClass:
          'bg-rose-50 text-rose-700 ring-1 ring-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800/70',
        toastAccentClass: 'border-l-rose-500',
      };
    case 'statusBarang':
    case 'keduanya':
      return {
        label: 'Status',
        badgeClass:
          'bg-amber-50 text-amber-700 ring-1 ring-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/70',
        toastAccentClass: 'border-l-amber-500',
      };
    case 'pengguna':
      return {
        label: 'Pengguna',
        badgeClass:
          'bg-sky-50 text-sky-700 ring-1 ring-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-800/70',
        toastAccentClass: 'border-l-sky-500',
      };
    case 'dataBarang':
    default:
      return {
        label: 'Data',
        badgeClass:
          'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-800/70',
        toastAccentClass: 'border-l-indigo-500',
      };
  }
}

function renderActionIcon(field: HistoryFieldChanged) {
  switch (field) {
    case 'dibuat':
      return <PackagePlus className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />;
    case 'dihapus':
      return <Trash2 className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />;
    case 'statusBarang':
    case 'keduanya':
      return <Activity className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />;
    case 'pengguna':
      return <UserCheck className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />;
    case 'dataBarang':
    default:
      return <Pencil className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />;
  }
}

export function HeaderHistoryNotifications({
  userId,
  isAdmin = false,
  canViewData = true,
  items,
  loadingItems,
  onOpenHistoryForItem,
  onOpenAllHistory,
  backupOverdueInfo,
  lastBackupAt = '',
  canOpenDatabase = false,
  onOpenDatabaseBackup,
}: HeaderHistoryNotificationsProps) {
  const { soundEnabled, soundVolume } = useNotification();
  const [open, setOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] =
    useState<NotifCategoryFilter>('semua');
  const [realTimeEntries, setRealTimeEntries] = useState<InventoryHistoryEntry[]>([]);
  const [legacyEntries, setLegacyEntries] = useState<InventoryHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [liveToasts, setLiveToasts] = useState<LiveActivityToast[]>([]);

  const containerRef = useRef<HTMLDivElement>(null);
  const hasHydratedRef = useRef(false);
  const seenRealTimeIdsRef = useRef<Set<string>>(new Set());
  const toastTimersRef = useRef<Map<string, number>>(new Map());
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const soundVolumeRef = useRef(soundVolume);
  soundVolumeRef.current = soundVolume;

  const seenStorageKey = `inventa_history_notif_seen_v1_${userId}`;
  const readIdsStorageKey = `inventa_history_notif_read_ids_v1_${userId}`;

  const [lastSeenMs, setLastSeenMs] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    try {
      const raw = localStorage.getItem(seenStorageKey);
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) ? parsed : 0;
    } catch {
      return 0;
    }
  });

  const [readIds, setReadIds] = useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set();
    try {
      const raw = localStorage.getItem(readIdsStorageKey);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? new Set(parsed.filter((v): v is string => typeof v === 'string'))
        : new Set();
    } catch {
      return new Set();
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const rawSeen = localStorage.getItem(seenStorageKey);
      const parsedSeen = rawSeen ? Number(rawSeen) : 0;
      setLastSeenMs(Number.isFinite(parsedSeen) ? parsedSeen : 0);

      const rawIds = localStorage.getItem(readIdsStorageKey);
      const parsedIds = rawIds ? JSON.parse(rawIds) : [];
      setReadIds(
        Array.isArray(parsedIds)
          ? new Set(parsedIds.filter((v): v is string => typeof v === 'string'))
          : new Set(),
      );
    } catch {
      setLastSeenMs(0);
      setReadIds(new Set());
    }
  }, [seenStorageKey, readIdsStorageKey]);

  const persistSeenMs = useCallback(
    (ms: number) => {
      setLastSeenMs(ms);
      setReadIds(new Set());
      try {
        localStorage.setItem(seenStorageKey, String(ms));
        localStorage.removeItem(readIdsStorageKey);
      } catch {
        // ignore storage failures
      }
    },
    [seenStorageKey, readIdsStorageKey],
  );

  const markSingleRead = useCallback(
    (entryId: string) => {
      setReadIds((prev) => {
        if (prev.has(entryId)) return prev;
        const next = new Set(prev);
        next.add(entryId);
        try {
          localStorage.setItem(
            readIdsStorageKey,
            JSON.stringify(Array.from(next).slice(-80)),
          );
        } catch {
          // ignore
        }
        return next;
      });
    },
    [readIdsStorageKey],
  );

  const dismissToast = useCallback((toastId: string) => {
    const existingTimer = toastTimersRef.current.get(toastId);
    if (existingTimer) {
      window.clearTimeout(existingTimer);
      toastTimersRef.current.delete(toastId);
    }
    setLiveToasts((prev) => prev.filter((t) => t.id !== toastId));
  }, []);

  useEffect(() => {
    const timersMap = toastTimersRef.current;
    return () => {
      timersMap.forEach((timerId) => window.clearTimeout(timerId));
      timersMap.clear();
    };
  }, []);

  const itemsById = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const item of items) {
      map.set(item.id, item);
    }
    return map;
  }, [items]);

  const itemsByIdRef = useRef(itemsById);
  itemsByIdRef.current = itemsById;

  // Real-time Firestore listener on inventory_activity_logs
  useEffect(() => {
    if (!userId || !auth.currentUser || !canViewData) {
      setLiveConnected(false);
      setRealTimeEntries([]);
      return;
    }
    hasHydratedRef.current = false;
    seenRealTimeIdsRef.current = new Set();

    const unsubscribe = subscribeToActivityLogs(
      userId,
      isAdmin,
      (incomingEntries) => {
        setLiveConnected(true);
        setRealTimeEntries(incomingEntries);

        if (!hasHydratedRef.current) {
          hasHydratedRef.current = true;
          incomingEntries.forEach((entry) => {
            seenRealTimeIdsRef.current.add(entry.id);
          });
          return;
        }

        const newlyArrived = incomingEntries.filter(
          (entry) => !seenRealTimeIdsRef.current.has(entry.id),
        );

        if (newlyArrived.length === 0) return;

        newlyArrived.forEach((entry) => {
          seenRealTimeIdsRef.current.add(entry.id);
        });

        // Show live non-blocking toast alerts for events from other users/sessions
        const externalEvents = newlyArrived.filter(
          (entry) => (entry.changedByUid ?? '').trim() !== userId,
        );

        if (externalEvents.length > 0) {
          const newest = externalEvents[0];
          if (soundEnabledRef.current) {
            const soundKind: NotificationSoundKind =
              newest.fieldChanged === 'dibuat'
                ? 'create'
                : newest.fieldChanged === 'dihapus'
                  ? 'delete'
                  : 'info';
            void playNotificationSound(soundKind, {
              volume: soundVolumeRef.current,
            });
          }

          setLiveToasts((prev) => {
            const nextToasts = [...prev];
            for (const entry of externalEvents.slice(0, MAX_TOASTS).reverse()) {
              if (nextToasts.some((t) => t.id === entry.id)) continue;
              const linked = itemsByIdRef.current.get(entry.itemId);
              const isDeleted =
                Boolean(entry.isDeletedItem) ||
                entry.fieldChanged === 'dihapus' ||
                !linked;
              const itemName =
                linked?.namaBarang ?? entry.itemName ?? 'Aset Inventaris';
              const itemSn = linked?.snBarang ?? entry.itemSn ?? entry.itemId;

              nextToasts.unshift({
                id: entry.id,
                entry,
                itemName,
                itemSn,
                isDeleted,
              });

              const timerId = window.setTimeout(() => {
                dismissToast(entry.id);
              }, 6500);
              toastTimersRef.current.set(entry.id, timerId);
            }
            return nextToasts.slice(0, MAX_TOASTS);
          });
        }
      },
      () => {
        setLiveConnected(false);
      },
    );

    return () => {
      unsubscribe();
      setLiveConnected(false);
    };
  }, [userId, isAdmin, canViewData, dismissToast]);

  // Also load legacy subcollection logs for older items so nothing is missing
  const itemsMutationKey = useMemo(() => {
    let latestMs = 0;
    for (const item of items) {
      const ms = item.updatedAt?.toMillis?.() ?? 0;
      if (ms > latestMs) latestMs = ms;
    }
    return `${items.length}:${latestMs}`;
  }, [items]);

  const itemsRef = useRef(items);
  itemsRef.current = items;

  const loadLegacyHistory = useCallback(async () => {
    if (loadingItems || !userId || !auth.currentUser || !canViewData) return;
    setLoading(true);
    try {
      const loaded = await fetchAllInventoryHistory(itemsRef.current, {
        ownerId: userId,
        isAdmin,
      });
      setLegacyEntries(loaded.slice(0, 60));
    } catch {
      // keep existing entries silently if background refresh fails
    } finally {
      setLoading(false);
    }
  }, [loadingItems, userId, isAdmin, canViewData]);

  useEffect(() => {
    if (loadingItems || !canViewData) return;
    const timer = window.setTimeout(() => {
      void loadLegacyHistory();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [itemsMutationKey, loadingItems, canViewData, refreshTick, loadLegacyHistory]);

  // Merge real-time activity logs with legacy subcollection logs
  const entries = useMemo(() => {
    const merged = new Map<string, InventoryHistoryEntry>();
    for (const e of legacyEntries) {
      merged.set(e.id, e);
    }
    for (const e of realTimeEntries) {
      const existing = merged.get(e.id);
      merged.set(
        e.id,
        existing
          ? { ...existing, ...e, createdAt: e.createdAt ?? existing.createdAt }
          : e,
      );
    }
    return Array.from(merged.values()).sort((a, b) => {
      const msA = getEntryTimestampMs(a);
      const msB = getEntryTimestampMs(b);
      if (msB !== msA) return msB - msA;
      return b.tanggal.localeCompare(a.tanggal);
    });
  }, [legacyEntries, realTimeEntries]);

  useEffect(() => {
    if (!open) return;

    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const isEntryUnread = useCallback(
    (entry: InventoryHistoryEntry) => {
      if (readIds.has(entry.id)) return false;
      const ms = getEntryTimestampMs(entry);
      return ms > lastSeenMs;
    },
    [lastSeenMs, readIds],
  );

  const unreadCount = useMemo(
    () => entries.filter((entry) => isEntryUnread(entry)).length,
    [entries, isEntryUnread],
  );

  const showBackupAlert = Boolean(
    canOpenDatabase && backupOverdueInfo?.isOverdue,
  );
  const totalBadgeCount = unreadCount + (showBackupAlert ? 1 : 0);

  const filteredByCategory = useMemo(() => {
    if (categoryFilter === 'semua') return entries;
    if (categoryFilter === 'status') {
      return entries.filter(
        (e) => e.fieldChanged === 'statusBarang' || e.fieldChanged === 'keduanya',
      );
    }
    return entries.filter((e) => e.fieldChanged === categoryFilter);
  }, [entries, categoryFilter]);

  const latestTimestampMs = useMemo(() => {
    let maxMs = lastSeenMs;
    for (const entry of entries) {
      const ms = getEntryTimestampMs(entry);
      if (ms > maxMs) maxMs = ms;
    }
    return maxMs;
  }, [entries, lastSeenMs]);

  const handleMarkAllRead = () => {
    persistSeenMs(Math.max(latestTimestampMs, Date.now()));
  };

  const handleEntryNavigate = (entry: InventoryHistoryEntry, item?: InventoryItem) => {
    markSingleRead(entry.id);
    setOpen(false);
    const isDeleted =
      Boolean(entry.isDeletedItem) || entry.fieldChanged === 'dihapus' || !item;
    if (isDeleted) {
      onOpenAllHistory();
    } else {
      onOpenHistoryForItem(entry.itemId);
    }
  };

  const visibleEntries = filteredByCategory.slice(0, MAX_DROPDOWN_ENTRIES);

  return (
    <>
      <div ref={containerRef} className="relative">
        <button
          type="button"
          onClick={() => {
            setOpen((prev) => {
              const next = !prev;
              if (next) {
                setRefreshTick((t) => t + 1);
              }
              return next;
            });
          }}
          aria-label="Notifikasi aktivitas real-time"
          aria-expanded={open}
          aria-haspopup="dialog"
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-white shadow-xs transition-all hover:bg-white/20 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          {totalBadgeCount > 0 && (
            <span
              aria-label={`${totalBadgeCount} pemberitahuan belum dibaca`}
              className={`absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 font-mono text-[10px] leading-none font-bold tabular-nums shadow-xs ring-2 ring-slate-900 ${
                showBackupAlert
                  ? 'bg-rose-500 text-white'
                  : 'bg-amber-400 text-slate-950'
              }`}
            >
              {totalBadgeCount > 99 ? '99+' : totalBadgeCount}
            </span>
          )}
        </button>

        <AnimatePresence>
          {open && (
            <motion.div
              role="dialog"
              aria-label="Notifikasi aktivitas real-time"
              initial={{ opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="fixed inset-x-3 top-15 z-50 flex max-h-[calc(100dvh-4.5rem)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xl sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:max-h-[520px] sm:w-[410px] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                      Log Aktivitas Real-Time
                    </h2>
                    {liveConnected && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                        Live
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                    {unreadCount > 0
                      ? `${unreadCount} aktivitas baru belum dibaca`
                      : 'Semua log aktivitas sudah dibaca'}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#3C8DBC] transition-colors hover:bg-slate-100 whitespace-nowrap cursor-pointer dark:text-sky-400 dark:hover:bg-slate-800"
                    >
                      <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tandai dibaca</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setRefreshTick((t) => t + 1)}
                    disabled={loading}
                    aria-label="Muat ulang notifikasi aktivitas"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50 cursor-pointer dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>

              {showBackupAlert && backupOverdueInfo && (
                <div className="border-b border-amber-200 bg-amber-50/90 px-4 py-3 dark:border-amber-900/60 dark:bg-amber-950/40">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-xs font-bold text-amber-950 dark:text-amber-100">
                        Pengingat Backup Database (&gt; {BACKUP_OVERDUE_THRESHOLD_DAYS} Hari)
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-amber-900/90 dark:text-amber-200/90">
                        {backupOverdueInfo.reason === 'last_backup_older_than_7_days'
                          ? `Backup JSON terakhir dilakukan ${backupOverdueInfo.daysSinceLastBackup} hari lalu (${formatBackupDateTimeId(lastBackupAt)}).`
                          : `Belum ada backup JSON tercatat selama lebih dari ${BACKUP_OVERDUE_THRESHOLD_DAYS} hari.`}
                      </p>
                      {onOpenDatabaseBackup && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false);
                            onOpenDatabaseBackup();
                          }}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-amber-700 cursor-pointer"
                        >
                          <Database className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Buka Menu Database &amp; Backup JSON</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Quick Filter Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/70">
                {CATEGORY_TABS.map((tab) => {
                  const active = categoryFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCategoryFilter(tab.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white shadow-xs dark:bg-sky-600'
                          : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="max-h-[340px] divide-y divide-slate-100 overflow-y-auto overscroll-contain dark:divide-slate-800">
                {loading && entries.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 px-4 py-8 text-xs text-slate-500 dark:text-slate-400">
                    <Clock className="h-4 w-4 animate-spin text-[#3C8DBC]" />
                    <span>Memuat log aktivitas terbaru...</span>
                  </div>
                ) : visibleEntries.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <History className="mx-auto h-6 w-6 text-slate-300 dark:text-slate-400" />
                    <p className="mt-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                      {categoryFilter === 'semua'
                        ? 'Belum ada log aktivitas tercatat'
                        : 'Tidak ada aktivitas untuk kategori ini'}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Penambahan barang, perubahan status, pengalihan pengguna, atau penghapusan akan tampil langsung di sini.
                    </p>
                  </div>
                ) : (
                  visibleEntries.map((entry) => {
                    const item = itemsById.get(entry.itemId);
                    const isDeleted =
                      Boolean(entry.isDeletedItem) ||
                      entry.fieldChanged === 'dihapus' ||
                      !item;
                    const displayName =
                      item?.namaBarang ?? entry.itemName ?? 'Aset Inventaris';
                    const displaySn =
                      item?.snBarang ?? entry.itemSn ?? entry.itemId;
                    const unread = isEntryUnread(entry);
                    const timeStr = formatEntryTime(entry);
                    const badge = getActionBadge(entry.fieldChanged);

                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => handleEntryNavigate(entry, item)}
                        className={`block w-full px-4 py-3 text-left transition-colors hover:bg-slate-50 cursor-pointer dark:hover:bg-slate-800/70 ${
                          entry.fieldChanged === 'dihapus'
                            ? unread
                              ? 'bg-rose-50/70 dark:bg-rose-950/30'
                              : 'bg-rose-50/25 dark:bg-rose-950/10'
                            : unread
                              ? 'bg-sky-50/60 dark:bg-sky-950/25'
                              : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 flex-1 items-start gap-2">
                            <span className="mt-0.5 shrink-0">
                              {renderActionIcon(entry.fieldChanged)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {unread && (
                                  <span
                                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                      entry.fieldChanged === 'dihapus'
                                        ? 'bg-rose-500'
                                        : 'bg-[#3C8DBC]'
                                    }`}
                                    aria-hidden="true"
                                  />
                                )}
                                <p className="truncate font-display text-xs font-semibold text-slate-900 dark:text-white">
                                  {displayName}
                                </p>
                                <span
                                  className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-semibold ${badge.badgeClass}`}
                                >
                                  {badge.label}
                                </span>
                                {isDeleted && entry.fieldChanged !== 'dihapus' && (
                                  <span className="inline-flex rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                    Arsip
                                  </span>
                                )}
                              </div>
                              {displaySn && (
                                <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                  {displaySn}
                                  {entry.itemModel ? ` · ${entry.itemModel}` : ''}
                                </p>
                              )}
                            </div>
                          </div>

                          <span className="shrink-0 font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {entry.tanggal}
                            {timeStr ? ` · ${timeStr}` : ''}
                          </span>
                        </div>

                        <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
                          {describeEntry(entry)}
                        </p>

                        <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {entry.fieldChanged === 'dihapus' ? 'Dihapus oleh ' : 'Oleh '}
                          <strong className="font-medium text-slate-700 dark:text-slate-200">
                            {entry.changedBy || 'Sistem'}
                          </strong>
                          {entry.changedByEmail &&
                          entry.changedByEmail !== entry.changedBy
                            ? ` · ${entry.changedByEmail}`
                            : ''}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="border-t border-slate-100 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900/80">
                <button
                  type="button"
                  onClick={() => {
                    handleMarkAllRead();
                    setOpen(false);
                    onOpenAllHistory();
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-[#3C8DBC] transition-colors hover:bg-white cursor-pointer dark:text-sky-400 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <span>Lihat Semua Riwayat &amp; Audit Penghapusan</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Non-blocking Real-Time Operational Toast Alerts */}
      <div
        aria-live="polite"
        aria-label="Pemberitahuan aktivitas langsung"
        className="no-print pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
      >
        <AnimatePresence>
          {liveToasts.map((toast) => {
            const badge = getActionBadge(toast.entry.fieldChanged);
            return (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.96 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className={`pointer-events-auto overflow-hidden rounded-xl border border-slate-200/90 border-l-4 bg-white/95 p-3.5 shadow-lg backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95 ${badge.toastAccentClass}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      dismissToast(toast.id);
                      markSingleRead(toast.entry.id);
                      if (toast.isDeleted) {
                        onOpenAllHistory();
                      } else {
                        onOpenHistoryForItem(toast.entry.itemId);
                      }
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5">
                      {renderActionIcon(toast.entry.fieldChanged)}
                      <span
                        className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-semibold ${badge.badgeClass}`}
                      >
                        {badge.label}
                      </span>
                      <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                        · Aktivitas Baru
                      </span>
                    </div>
                    <p className="mt-1 truncate font-display text-xs font-semibold text-slate-900 dark:text-white">
                      {toast.itemName}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                      {describeEntry(toast.entry)}
                    </p>
                    <p className="mt-1 truncate text-[10px] text-slate-500 dark:text-slate-400">
                      {toast.entry.fieldChanged === 'dihapus'
                        ? 'Dihapus oleh '
                        : 'Oleh '}
                      <strong className="font-medium text-slate-700 dark:text-slate-200">
                        {toast.entry.changedBy || 'Sistem'}
                      </strong>
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => dismissToast(toast.id)}
                    aria-label="Tutup pemberitahuan"
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </>
  );
}
