import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  ArrowRightLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  Pencil,
  PlusCircle,
  RefreshCw,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  auth,
  fetchAllInventoryHistory,
  toTimestampMillis,
} from '../lib/firebase';
import {
  parseLocalDateTimeMs,
  type InventoryHistoryEntry,
  type InventoryItem,
} from '../types/inventory';

export interface LocalDeletedActivity {
  id: string;
  userId: string;
  itemId: string;
  itemName: string;
  snBarang: string;
  timestampMs: number;
  tanggal: string;
}

interface SidebarMyActivityPanelProps {
  userId: string;
  userEmail: string;
  isAdmin?: boolean;
  items: InventoryItem[];
  loadingItems: boolean;
  deletedActivities: LocalDeletedActivity[];
  forceExpandedTick?: number;
  onOpenHistoryForItem: (itemId: string) => void;
  onOpenAllHistory: () => void;
}

type ActivityKind =
  | 'create'
  | 'status'
  | 'user'
  | 'both'
  | 'edit'
  | 'delete';

interface UnifiedActivityRow {
  id: string;
  itemId: string;
  clickable: boolean;
  kind: ActivityKind;
  headline: string;
  detail: string;
  timestampMs: number;
  timeLabel: string;
}

const MAX_ACTIVITIES = 8;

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

function formatCompactTimestamp(ms: number, fallbackDate: string): string {
  if (!ms) return fallbackDate || '';
  const date = new Date(ms);
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const timePart = date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (isSameDay) {
    return timePart;
  }

  const dayPart = date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
  });
  return `${dayPart} · ${timePart}`;
}

function renderActivityIcon(kind: ActivityKind) {
  switch (kind) {
    case 'create':
      return <PlusCircle className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />;
    case 'status':
      return <ArrowRightLeft className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />;
    case 'user':
      return <UserCheck className="h-3.5 w-3.5 shrink-0 text-sky-400" aria-hidden="true" />;
    case 'both':
      return <ArrowRightLeft className="h-3.5 w-3.5 shrink-0 text-blue-400" aria-hidden="true" />;
    case 'delete':
      return <Trash2 className="h-3.5 w-3.5 shrink-0 text-rose-400" aria-hidden="true" />;
    case 'edit':
    default:
      return <Pencil className="h-3.5 w-3.5 shrink-0 text-indigo-400" aria-hidden="true" />;
  }
}

export function SidebarMyActivityPanel({
  userId,
  userEmail,
  isAdmin = false,
  items,
  loadingItems,
  deletedActivities,
  forceExpandedTick = 0,
  onOpenHistoryForItem,
  onOpenAllHistory,
}: SidebarMyActivityPanelProps) {
  const collapseStorageKey = `inventa_my_activity_open_v1_${userId}`;

  const [expanded, setExpanded] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = localStorage.getItem(collapseStorageKey);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [entries, setEntries] = useState<InventoryHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(collapseStorageKey);
      setExpanded(saved === null ? true : saved === 'true');
    } catch {
      setExpanded(true);
    }
  }, [collapseStorageKey]);

  useEffect(() => {
    if (forceExpandedTick > 0) {
      setExpanded(true);
      try {
        localStorage.setItem(collapseStorageKey, 'true');
      } catch {
        // ignore storage failures
      }
    }
  }, [forceExpandedTick, collapseStorageKey]);

  const toggleExpanded = () => {
    setExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(collapseStorageKey, String(next));
      } catch {
        // ignore storage failures
      }
      return next;
    });
  };

  const itemsMutationKey = useMemo(() => {
    let latestMs = 0;
    for (const item of items) {
      const ms = item.updatedAt?.toMillis?.() ?? 0;
      if (ms > latestMs) latestMs = ms;
    }
    return `${items.length}:${latestMs}`;
  }, [items]);

  const itemsById = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const item of items) {
      map.set(item.id, item);
    }
    return map;
  }, [items]);

  const itemsRef = useRef(items);
  itemsRef.current = items;

  const loadHistory = useCallback(async () => {
    if (loadingItems || !userId || !auth.currentUser) return;
    setLoading(true);
    try {
      const loaded = await fetchAllInventoryHistory(itemsRef.current, { ownerId: userId, isAdmin });
      setEntries(loaded);
    } catch {
      // keep existing entries silently
    } finally {
      setLoading(false);
    }
  }, [loadingItems, userId, isAdmin]);

  useEffect(() => {
    if (loadingItems || !auth.currentUser) return;
    const timer = window.setTimeout(() => {
      void loadHistory();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [itemsMutationKey, loadingItems, refreshTick, loadHistory]);

  const myActivities = useMemo<UnifiedActivityRow[]>(() => {
    const normalizedEmail = userEmail.trim().toLowerCase();
    const rows: UnifiedActivityRow[] = [];
    const loggedDeletedItemIds = new Set<string>();

    for (const entry of entries) {
      const entryUid = (entry.changedByUid ?? '').trim();
      const entryEmail = (entry.changedByEmail ?? '').trim().toLowerCase();
      const isMine = entryUid
        ? entryUid === userId
        : Boolean(normalizedEmail && entryEmail === normalizedEmail);

      if (!isMine) continue;

      const item = itemsById.get(entry.itemId);
      const itemName =
        item?.namaBarang?.trim() || entry.itemName?.trim() || 'Aset Inventaris';
      const ms = getEntryTimestampMs(entry);
      const timeLabel = formatCompactTimestamp(ms, entry.tanggal);

      let kind: ActivityKind = 'edit';
      let headline = `Anda memperbarui data ${itemName}`;
      let detail = entry.changeSummary || 'Detail barang diperbarui';

      if (entry.fieldChanged === 'dibuat') {
        kind = 'create';
        headline = `Anda menambahkan ${itemName}`;
        detail = entry.newPengguna
          ? `Status ${entry.newStatus} · ${entry.newPengguna}`
          : `Status awal ${entry.newStatus}`;
      } else if (entry.fieldChanged === 'dihapus') {
        kind = 'delete';
        loggedDeletedItemIds.add(entry.itemId);
        headline = `Anda menghapus ${itemName}`;
        detail = entry.itemSn
          ? `SN ${entry.itemSn}`
          : entry.changeSummary || 'Dihapus dari inventaris';
      } else if (entry.fieldChanged === 'statusBarang') {
        kind = 'status';
        headline = `Anda mengubah status ${itemName}`;
        detail = `${entry.previousStatus || '—'} → ${entry.newStatus}`;
      } else if (entry.fieldChanged === 'pengguna') {
        kind = 'user';
        headline = `Anda mengalihkan pengguna ${itemName}`;
        detail = entry.newPengguna
          ? `Ke ${entry.newPengguna}`
          : 'Pengguna dikosongkan';
      } else if (entry.fieldChanged === 'keduanya') {
        kind = 'both';
        headline = `Anda mengubah status & pengguna ${itemName}`;
        detail = `${entry.newStatus} · ${entry.newPengguna || 'Kosong'}`;
      }

      rows.push({
        id: entry.id,
        itemId: entry.itemId,
        clickable: Boolean(item),
        kind,
        headline,
        detail,
        timestampMs: ms,
        timeLabel,
      });
    }

    for (const del of deletedActivities) {
      if (del.userId !== userId || loggedDeletedItemIds.has(del.itemId)) continue;
      rows.push({
        id: del.id,
        itemId: del.itemId,
        clickable: false,
        kind: 'delete',
        headline: `Anda menghapus ${del.itemName}`,
        detail: del.snBarang
          ? `SN ${del.snBarang}`
          : 'Dihapus dari inventaris',
        timestampMs: del.timestampMs,
        timeLabel: formatCompactTimestamp(del.timestampMs, del.tanggal),
      });
    }

    rows.sort((a, b) => b.timestampMs - a.timestampMs);
    return rows.slice(0, MAX_ACTIVITIES);
  }, [entries, deletedActivities, itemsById, userId, userEmail]);

  return (
    <section
      aria-label="Aktivitas Saya"
      className="mx-2.5 mb-2.5 shrink-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70"
    >
      <div className="flex items-center justify-between gap-1 px-3 py-2">
        <button
          type="button"
          onClick={toggleExpanded}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-semibold text-slate-200 transition-colors hover:text-white cursor-pointer"
        >
          <Activity className="h-3.5 w-3.5 shrink-0 text-sky-400" aria-hidden="true" />
          <span className="truncate">Aktivitas Saya</span>
          {myActivities.length > 0 && (
            <span className="font-mono text-[10px] font-medium text-slate-400 tabular-nums">
              · {myActivities.length}
            </span>
          )}
        </button>

        <div className="flex shrink-0 items-center gap-0.5">
          {expanded && (
            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              disabled={loading}
              title="Muat ulang aktivitas saya"
              aria-label="Muat ulang aktivitas saya"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          )}
          <button
            type="button"
            onClick={toggleExpanded}
            aria-label={expanded ? 'Ciutkan Aktivitas Saya' : 'Tampilkan Aktivitas Saya'}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
          >
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-slate-800/90">
          {loading && myActivities.length === 0 ? (
            <div className="flex items-center gap-2 px-3 py-4 text-[11px] text-slate-400">
              <Clock className="h-3.5 w-3.5 animate-spin text-sky-400" aria-hidden="true" />
              <span>Memuat aktivitas Anda...</span>
            </div>
          ) : myActivities.length === 0 ? (
            <div className="px-3 py-3.5 text-[11px] leading-relaxed text-slate-400">
              Belum ada aksi tercatat untuk akun Anda. Perubahan atau penambahan barang akan muncul di sini.
            </div>
          ) : (
            <>
              <div className="max-h-48 divide-y divide-slate-800/70 overflow-y-auto overscroll-contain">
                {myActivities.map((act) => {
                  const rowBody = (
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 shrink-0">
                        {renderActivityIcon(act.kind)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-[11px] leading-snug font-medium text-slate-200">
                          {act.headline}
                        </p>
                        <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] text-slate-400">
                          <span className="truncate">{act.detail}</span>
                          {act.timeLabel && (
                            <span className="shrink-0 font-mono tabular-nums text-slate-400">
                              {act.timeLabel}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );

                  if (act.clickable) {
                    return (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => onOpenHistoryForItem(act.itemId)}
                        className="block w-full px-3 py-2 text-left transition-colors hover:bg-slate-800/70 cursor-pointer"
                      >
                        {rowBody}
                      </button>
                    );
                  }

                  return (
                    <div key={act.id} className="px-3 py-2 opacity-85">
                      {rowBody}
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-slate-800/90 bg-slate-950/35 px-3 py-1.5">
                <button
                  type="button"
                  onClick={onOpenAllHistory}
                  className="flex w-full items-center justify-between text-[11px] font-medium text-sky-400 transition-colors hover:text-sky-300 cursor-pointer"
                >
                  <span>Lihat Semua Riwayat</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
