import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Edit3,
  History,
  Image as ImageIcon,
  QrCode,
} from 'lucide-react';
import {
  getDisplayKodeBarang,
  parseLocalDateTimeMs,
  type InventoryCategoryRecord,
  type InventoryItem,
  type InventoryStatus,
  type InventoryStatusRecord,
} from '../types/inventory';
import type { DeviceCategoryDefinition } from '../utils/deviceCatalog';
import { getItemImages } from '../utils/imageUtils';
import { StatusIndicator } from './StatusIndicator';
import { StatusQuickSelect } from './StatusQuickSelect';
import { resolveDeviceCategoryVisual } from './TableMenuControls';
import { normalizeStatusKey } from '../utils/statusPrint';

interface CategoryTableRecentStripProps {
  items: InventoryItem[];
  activeCategoryMeta: DeviceCategoryDefinition | null;
  categoryRecords: InventoryCategoryRecord[];
  showKodeBarangColumn: boolean;
  recentlyCreatedSn?: string | null;
  recentlyCreatedItemId?: string | null;
  copiedSnId: string | null;
  canEdit: boolean;
  canChangeStatus: boolean;
  canEditItem?: (item: InventoryItem) => boolean;
  canChangeStatusItem?: (item: InventoryItem) => boolean;
  selectableStatusNames: InventoryStatus[];
  statusRecords: InventoryStatusRecord[];
  onCopySn: (item: InventoryItem) => void;
  onOpenDetail: (item: InventoryItem) => void;
  onPreviewPhoto: (item: InventoryItem) => void;
  onOpenHistory: (item: InventoryItem) => void;
  onEditItem: (item: InventoryItem) => void;
  onQuickStatusChange: (item: InventoryItem, nextStatus: InventoryStatus) => void;
}

const COLLAPSE_STORAGE_KEY = 'inventa_table_recent_strip_open_v1';

function getItemTimestampMs(item: InventoryItem): number {
  const ts = (item.createdAt ?? item.updatedAt) as
    | { toMillis?: () => number; seconds?: number }
    | null
    | undefined;
  if (ts) {
    if (typeof ts.toMillis === 'function') return ts.toMillis();
    if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  }
  if (item.tanggal) {
    return parseLocalDateTimeMs(item.tanggal);
  }
  return 0;
}

export function CategoryTableRecentStrip({
  items,
  activeCategoryMeta,
  categoryRecords,
  showKodeBarangColumn,
  recentlyCreatedSn,
  recentlyCreatedItemId,
  copiedSnId,
  canEdit,
  canChangeStatus,
  canEditItem,
  canChangeStatusItem,
  selectableStatusNames,
  statusRecords,
  onCopySn,
  onOpenDetail,
  onPreviewPhoto,
  onOpenHistory,
  onEditItem,
  onQuickStatusChange,
}: CategoryTableRecentStripProps) {
  const [expanded, setExpanded] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = localStorage.getItem(COLLAPSE_STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const toggleExpanded = () => {
    setExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const recentItems = useMemo(() => {
    return [...items]
      .sort((a, b) => {
        if (recentlyCreatedSn || recentlyCreatedItemId) {
          const aRecent =
            (recentlyCreatedItemId && a.id === recentlyCreatedItemId) ||
            (recentlyCreatedSn &&
              a.snBarang.trim().toLowerCase() === recentlyCreatedSn)
              ? 1
              : 0;
          const bRecent =
            (recentlyCreatedItemId && b.id === recentlyCreatedItemId) ||
            (recentlyCreatedSn &&
              b.snBarang.trim().toLowerCase() === recentlyCreatedSn)
              ? 1
              : 0;
          if (bRecent !== aRecent) return bRecent - aRecent;
        }
        const dateCmp = b.tanggal.localeCompare(a.tanggal);
        if (dateCmp !== 0) return dateCmp;
        return getItemTimestampMs(b) - getItemTimestampMs(a);
      })
      .slice(0, 3);
  }, [items, recentlyCreatedSn, recentlyCreatedItemId]);

  const statusSummary = useMemo(() => {
    let available = 0;
    let inUse = 0;
    for (const item of items) {
      const stKey = normalizeStatusKey(item.statusBarang);
      if (stKey === 'tersedia') available += 1;
      else if (stKey === 'digunakan') inUse += 1;
    }
    return { available, inUse };
  }, [items]);

  if (recentItems.length === 0) return null;

  const categoryVisual = activeCategoryMeta
    ? resolveDeviceCategoryVisual(activeCategoryMeta.id, categoryRecords)
    : null;
  const HeaderIcon = categoryVisual?.Icon ?? Clock;

  const titleText = activeCategoryMeta
    ? `Terbaru · ${activeCategoryMeta.shortTitle}`
    : 'Unit Terbaru';

  const gridColsClass =
    recentItems.length === 1
      ? 'grid-cols-1'
      : recentItems.length === 2
        ? 'grid-cols-1 lg:grid-cols-2 lg:divide-x lg:divide-y-0'
        : 'grid-cols-1 lg:grid-cols-3 lg:divide-x lg:divide-y-0';

  return (
    <section
      aria-label={titleText}
      className="no-print mb-5 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 px-4 py-3 sm:px-5 dark:border-slate-800">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              categoryVisual
                ? categoryVisual.surfaceTone
                : 'border-blue-200/80 bg-blue-50 text-blue-700 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300'
            }`}
          >
            <HeaderIcon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                {titleText}
              </h2>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                · {recentItems.length} terbaru dari {items.length} unit
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11.5px] text-slate-500 tabular-nums dark:text-slate-400">
              {statusSummary.available} tersedia · {statusSummary.inUse} digunakan
              {activeCategoryMeta
                ? ` · Prefix ${activeCategoryMeta.qrPrefix}`
                : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleExpanded}
            aria-expanded={expanded}
            title={
              expanded
                ? 'Sembunyikan bagian terbaru'
                : 'Tampilkan bagian terbaru'
            }
            className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white whitespace-nowrap cursor-pointer"
          >
            <span>{expanded ? 'Ringkas' : 'Tampilkan'}</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Hairline-divided 1-to-3 Column Recent Unit Strip */}
      {expanded && (
        <div
          className={`grid divide-y divide-slate-100 dark:divide-slate-800 ${gridColsClass}`}
        >
          {recentItems.map((item, idx) => {
            const isRecent = Boolean(
              (recentlyCreatedItemId && item.id === recentlyCreatedItemId) ||
              (recentlyCreatedSn &&
                item.snBarang.trim().toLowerCase() === recentlyCreatedSn),
            );
            const photoCount = getItemImages(item).length;
            const displayKode = getDisplayKodeBarang(item);
            const primaryLabel =
              showKodeBarangColumn && displayKode
                ? displayKode
                : item.modelBarang || item.namaBarang;
            const secondaryLabel =
              showKodeBarangColumn && displayKode
                ? item.modelBarang || item.namaBarang
                : '';

            return (
              <div
                key={`recent-strip-${item.id}`}
                className={`flex flex-col justify-between gap-3 px-4 py-3.5 sm:px-5 transition-colors ${
                  isRecent
                    ? 'row-new-highlight-5s bg-emerald-50/75 ring-1 ring-inset ring-emerald-400/60 dark:bg-emerald-950/35 dark:ring-emerald-500/50'
                    : 'hover:bg-slate-50/75 dark:hover:bg-slate-800/35'
                }`}
              >
                {/* Top row: Primary Title + Timestamp (Image removed) */}
                <div className="flex items-start gap-3 min-w-0">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenDetail(item)}
                        className="truncate text-left font-display text-[13px] font-semibold text-slate-900 transition-colors hover:text-blue-700 dark:text-white dark:hover:text-sky-400 cursor-pointer"
                        title={`${primaryLabel} — Klik untuk detail lengkap`}
                      >
                        {primaryLabel}
                      </button>
                      <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                        {isRecent ? (
                          <span
                            title="Barang baru ditambahkan ke tabel (disorot 5 detik)"
                            className="no-print inline-flex items-center gap-1 shrink-0 rounded-md bg-emerald-600 px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wide text-white uppercase shadow-xs dark:bg-emerald-500 dark:text-slate-950"
                          >
                            <span className="relative flex h-1.5 w-1.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white dark:bg-slate-950"></span>
                            </span>
                            Baru Ditambahkan
                          </span>
                        ) : (
                          `#${String(idx + 1).padStart(2, '0')}`
                        )}
                      </span>
                    </div>

                    {secondaryLabel && (
                      <p className="mt-0.5 truncate text-xs font-medium text-slate-600 dark:text-slate-300">
                        {secondaryLabel}
                      </p>
                    )}

                    {/* Clean Unboxed Metadata Line */}
                    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        <span>{item.snBarang}</span>
                        <button
                          type="button"
                          onClick={() => onCopySn(item)}
                          title={
                            copiedSnId === item.id
                              ? 'SN disalin'
                              : `Salin SN ${item.snBarang}`
                          }
                          aria-label={`Salin SN ${item.snBarang}`}
                          className="rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-800 dark:hover:bg-slate-700 dark:hover:text-white cursor-pointer"
                        >
                          {copiedSnId === item.id ? (
                            <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {item.tanggal}
                      </span>
                      {item.pengguna && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[140px]">
                            {item.pengguna}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bottom row: Status Quick Menu & Item Quick Actions */}
                {(() => {
                  const rowCanChangeStatus = canChangeStatusItem
                    ? canChangeStatusItem(item)
                    : canChangeStatus;
                  const rowCanEdit = canEditItem ? canEditItem(item) : canEdit;
                  return (
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="min-w-0">
                        {rowCanChangeStatus ? (
                          <StatusQuickSelect
                            value={item.statusBarang}
                            options={selectableStatusNames}
                            statusRecords={statusRecords}
                            itemLabel={item.namaBarang}
                            compact
                            onSelect={(nextStatus) =>
                              onQuickStatusChange(item, nextStatus)
                            }
                          />
                        ) : (
                          <StatusIndicator
                            status={item.statusBarang}
                            variant="badge"
                          />
                        )}
                      </div>

                      <div className="inline-flex shrink-0 items-center gap-0.5 rounded-xl border border-slate-200/80 bg-slate-50/75 p-0.5 dark:border-slate-700/80 dark:bg-slate-800/70">
                        <button
                          type="button"
                          onClick={() => onPreviewPhoto(item)}
                          title={`Lihat Foto (${photoCount})`}
                          aria-label={`Lihat foto ${item.namaBarang}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-sky-300 cursor-pointer"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenDetail(item)}
                          title="Detail & QR Code"
                          aria-label={`Detail dan QR ${item.namaBarang}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-indigo-300 cursor-pointer"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenHistory(item)}
                          title="Riwayat Perubahan"
                          aria-label={`Riwayat ${item.namaBarang}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white hover:text-amber-600 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-amber-300 cursor-pointer"
                        >
                          <History className="h-3.5 w-3.5" />
                        </button>
                        {rowCanEdit && (
                          <button
                            type="button"
                            onClick={() => onEditItem(item)}
                            title="Edit Unit"
                            aria-label={`Edit ${item.namaBarang}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white hover:text-emerald-600 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-emerald-300 cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
