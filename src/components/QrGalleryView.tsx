import { useState } from 'react';
import {
  Archive,
  Barcode,
  Check,
  Copy,
  GripVertical,
  QrCode,
  RotateCcw,
  SlidersHorizontal,
  ZoomIn,
} from 'lucide-react';
import { BarcodeImage } from './BarcodeImage';
import type { InventoryItem } from '../types/inventory';
import { getItemImages } from '../utils/imageUtils';
import type { QrZipImageStyle } from '../utils/qrZipExport';
import {
  DEFAULT_TABLE_ACTION_ITEMS,
  type TableActionMenuItemConfig,
} from '../utils/tableActionsConfig';
import { AssetImage } from './AssetImage';
import { QrCodeImage } from './QrCodeImage';
import { StatusIndicator } from './StatusIndicator';
import {
  getTableActionButtonHoverTone,
  renderTableActionIcon,
} from './TableActionsModal';
import { PortalSelectMenu } from './TableMenuControls';

export type QrCardsLayout = 'grid' | 'list';

interface QrGalleryViewProps {
  layout: QrCardsLayout;
  gridItems: InventoryItem[];
  listItems: InventoryItem[];
  qrCardsOrder: string[];
  draggedCardId: string | null;
  dragOverCardId: string | null;
  copiedSnId: string | null;
  canEdit: boolean;
  canDelete: boolean;
  canExport: boolean;
  canEditItem?: (item: InventoryItem) => boolean;
  canDeleteItem?: (item: InventoryItem) => boolean;
  canExportItem?: (item: InventoryItem) => boolean;
  qrZipStyle: QrZipImageStyle;
  exportBusy: boolean;
  zipExportActive: boolean;
  zipExportProgress: number;
  onChangeQrZipStyle: (style: QrZipImageStyle) => void;
  onExportQrZip: (items: InventoryItem[]) => void;
  onResetOrder: () => void;
  onDragStartCard: (itemId: string) => void;
  onDragOverCard: (itemId: string) => void;
  onDropCard: (targetItemId: string, fallbackSourceId?: string) => void;
  onDragEndCard: () => void;
  onPreviewImage: (item: InventoryItem) => void;
  onOpenQrDetail: (itemId: string) => void;
  onCopySn: (item: InventoryItem) => void;
  onEditItem: (item: InventoryItem) => void;
  onDeleteItem: (item: InventoryItem) => void;
  tableActions?: TableActionMenuItemConfig[];
  onOpenHistoryItem?: (item: InventoryItem) => void;
  onOpenTableActionsEditor?: () => void;
  showActionsCustomizeButton?: boolean;
  showReorderReset?: boolean;
}

export function QrGalleryView({
  layout,
  gridItems,
  listItems,
  qrCardsOrder,
  draggedCardId,
  dragOverCardId,
  copiedSnId,
  canEdit,
  canDelete,
  canExport,
  canEditItem,
  canDeleteItem,
  canExportItem,
  qrZipStyle,
  exportBusy,
  zipExportActive,
  zipExportProgress,
  onChangeQrZipStyle,
  onExportQrZip,
  onResetOrder,
  onDragStartCard,
  onDragOverCard,
  onDropCard,
  onDragEndCard,
  onPreviewImage,
  onOpenQrDetail,
  onCopySn,
  onEditItem,
  onDeleteItem,
  tableActions,
  onOpenHistoryItem,
  onOpenTableActionsEditor,
  showActionsCustomizeButton = true,
  showReorderReset = true,
}: QrGalleryViewProps) {
  const [codeFormat, setCodeFormat] = useState<'qr' | 'barcode'>('qr');
  const effectiveActions = (tableActions ?? DEFAULT_TABLE_ACTION_ITEMS).filter(
    (act) => {
      if (!act.visible) return false;
      if (act.id === 'edit' && !canEdit && !canEditItem) return false;
      if (act.id === 'delete' && !canDelete && !canDeleteItem) return false;
      if (act.id === 'history' && !onOpenHistoryItem) return false;
      return true;
    },
  );
  const getActionsForItem = (item: InventoryItem) =>
    effectiveActions.filter((act) => {
      if (act.id === 'edit') return canEditItem ? canEditItem(item) : canEdit;
      if (act.id === 'delete') return canDeleteItem ? canDeleteItem(item) : canDelete;
      return true;
    });
  const exportableListItems = canExportItem
    ? listItems.filter((item) => canExportItem(item))
    : listItems;
  const activeCount = layout === 'grid' ? gridItems.length : listItems.length;
  const showControlBar =
    activeCount > 0 ||
    layout === 'grid' ||
    (canExport && exportableListItems.length > 0) ||
    Boolean(showActionsCustomizeButton && onOpenTableActionsEditor);

  return (
    <div className="space-y-4">
      {showControlBar && (
        <div className="no-print flex flex-col gap-2.5 rounded-xl border border-slate-200/90 bg-white px-4 py-2.5 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white tabular-nums">
              {codeFormat === 'qr' ? (
                <QrCode className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
              ) : (
                <Barcode className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              )}
              {activeCount} Label {codeFormat === 'qr' ? 'QR' : 'Barcode'}
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              •
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              {layout === 'grid'
                ? 'Seret kartu untuk mengatur urutan (tersimpan otomatis)'
                : `Klik ${codeFormat === 'qr' ? 'QR' : 'Barcode'} untuk pratinjau ukuran cetak atau unduh arsip ZIP`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-slate-100/90 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setCodeFormat('qr')}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-semibold transition-all cursor-pointer ${
                  codeFormat === 'qr'
                    ? 'bg-white text-blue-700 shadow-2xs dark:bg-slate-900 dark:text-sky-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>QR Code</span>
              </button>
              <button
                type="button"
                onClick={() => setCodeFormat('barcode')}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-semibold transition-all cursor-pointer ${
                  codeFormat === 'barcode'
                    ? 'bg-white text-blue-700 shadow-2xs dark:bg-slate-900 dark:text-sky-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Barcode className="h-3.5 w-3.5" />
                <span>Barcode</span>
              </button>
            </div>

            {showActionsCustomizeButton && onOpenTableActionsEditor && (
              <button
                type="button"
                onClick={onOpenTableActionsEditor}
                title="Edit tombol menu yang ditampilkan pada kolom Aksi"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                <span>Tombol Aksi</span>
              </button>
            )}

            {showReorderReset && layout === 'grid' && qrCardsOrder.length > 0 && (
              <button
                type="button"
                onClick={onResetOrder}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Urutan</span>
              </button>
            )}

            {canExport && exportableListItems.length > 0 && (
              <div className="inline-flex h-8 items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-700 dark:bg-slate-800">
                <PortalSelectMenu
                  ariaLabel="Format gambar PNG dalam arsip ZIP"
                  headerLabel="Format Gambar ZIP"
                  leadingIcon={QrCode}
                  triggerVariant="embedded"
                  size="xs"
                  minMenuWidth={220}
                  disabled={zipExportActive}
                  value={qrZipStyle}
                  onChange={(val) => onChangeQrZipStyle(val as QrZipImageStyle)}
                  options={[
                    {
                      value: 'label',
                      label: 'Label + Info (PNG)',
                      shortLabel: 'Label + Info',
                      hint: 'QR disertai nama, model, SN & kode barang',
                      Icon: QrCode,
                    },
                    {
                      value: 'qr-only',
                      label: 'QR Saja (PNG)',
                      shortLabel: 'QR Saja',
                      hint: 'Gambar kode QR polos resolusi tinggi',
                      Icon: QrCode,
                    },
                  ]}
                />
                <button
                  type="button"
                  disabled={exportBusy}
                  onClick={() => onExportQrZip(exportableListItems)}
                  className="inline-flex items-center gap-1.5 bg-blue-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap cursor-pointer dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  <Archive className="h-3.5 w-3.5" />
                  <span className="tabular-nums">
                    {zipExportActive
                      ? `Mengemas (${zipExportProgress}%)...`
                      : `Unduh ZIP (${exportableListItems.length} PNG)`}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {layout === 'grid' ? (
        <div className="print-label-grid-wide grid grid-cols-1 gap-4 @[520px]/main:grid-cols-2 @[840px]/main:grid-cols-3 @[1120px]/main:grid-cols-4 sm:gap-5">
          {gridItems.map((item) => {
            const isDragged = draggedCardId === item.id;
            const isDragTarget =
              dragOverCardId === item.id && draggedCardId !== item.id;
            const extraImages = getItemImages(item).length - 1;

            return (
              <article
                key={item.id}
                draggable={true}
                onDragStart={(e) => {
                  onDragStartCard(item.id);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', item.id);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  onDragOverCard(item.id);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const fallback = e.dataTransfer.getData('text/plain');
                  onDropCard(item.id, fallback);
                }}
                onDragEnd={onDragEndCard}
                className={`print-label-card group/card flex flex-col justify-between overflow-hidden rounded-2xl border bg-white shadow-xs transition-all duration-200 dark:bg-slate-900 ${
                  isDragged
                    ? 'scale-[0.98] border-dashed border-blue-500 opacity-45'
                    : isDragTarget
                      ? 'border-blue-500 bg-blue-50/40 ring-2 ring-blue-500/25 dark:bg-blue-950/30'
                      : 'border-slate-200/90 hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex flex-1 flex-col">
                  {/* Top Visual Showcase: Photo + QR Tile */}
                  <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/75 px-4 py-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        title="Seret untuk mengubah urutan"
                        className="no-print -ml-1 cursor-grab active:cursor-grabbing text-slate-300 transition-colors group-hover/card:text-slate-500 dark:text-slate-600 dark:group-hover/card:text-slate-400 shrink-0"
                      >
                        <GripVertical className="h-4 w-4" />
                      </div>
                      <div className="group/thumb relative shrink-0">
                        <AssetImage
                          src={item.gambar}
                          alt={item.namaBarang}
                          className="h-16 w-16 rounded-xl bg-white ring-1 ring-slate-200/80 dark:ring-slate-700 object-cover cursor-pointer transition-transform duration-200 group-hover/thumb:scale-[1.03]"
                          onClick={() => onPreviewImage(item)}
                        />
                        <div
                          onClick={() => onPreviewImage(item)}
                          className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-slate-900/35 opacity-0 transition-opacity duration-200 group-hover/thumb:opacity-100"
                        >
                          <ZoomIn className="h-4 w-4 text-white" />
                        </div>
                        {extraImages > 0 && (
                          <span className="pointer-events-none absolute right-1 bottom-1 rounded-md bg-slate-900/85 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white ring-1 ring-white/80 tabular-nums">
                            +{extraImages}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenQrDetail(item.id)}
                      title={codeFormat === 'qr' ? 'Perbesar & Cetak QR Code' : 'Perbesar & Cetak Barcode'}
                      className="shrink-0 rounded-xl border border-slate-200/90 bg-white p-1.5 transition-colors hover:border-blue-400 dark:border-slate-700 dark:bg-white cursor-pointer max-w-[140px]"
                    >
                      {codeFormat === 'qr' ? (
                        <QrCodeImage
                          value={item.qrcode}
                          size={60}
                          className="border-0 rounded-md"
                        />
                      ) : (
                        <BarcodeImage
                          value={item.snBarang || item.qrcode}
                          height={36}
                          width={1.0}
                          displayValue={true}
                          fontSize={9}
                          className="border-0 rounded-md"
                        />
                      )}
                    </button>
                  </div>

                  {/* Identity, Status & Metadata */}
                  <div className="flex flex-1 flex-col p-4">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenQrDetail(item.id)}
                        className="block max-w-full truncate text-left font-display text-sm font-semibold text-slate-900 hover:text-blue-700 hover:underline dark:text-white dark:hover:text-sky-400 cursor-pointer"
                        title={item.namaBarang}
                      >
                        {item.namaBarang}
                      </button>
                      <p
                        className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400"
                        title={item.modelBarang || 'Tanpa model'}
                      >
                        {item.modelBarang || '—'}
                      </p>
                    </div>

                    <div className="mt-2.5">
                      <StatusIndicator status={item.statusBarang} />
                    </div>

                    <dl className="mt-3.5 space-y-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="shrink-0 text-slate-400 dark:text-slate-500">
                          SN
                        </dt>
                        <dd className="flex min-w-0 items-center gap-1.5">
                          <span
                            className="truncate font-mono text-[11px] font-medium text-slate-800 dark:text-slate-200 tabular-nums"
                            title={item.snBarang}
                          >
                            {item.snBarang}
                          </span>
                          <button
                            type="button"
                            onClick={() => onCopySn(item)}
                            className="no-print shrink-0 rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                            title={`Salin SN ${item.snBarang}`}
                            aria-label={`Salin SN ${item.snBarang}`}
                          >
                            {copiedSnId === item.id ? (
                              <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </dd>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <dt className="shrink-0 text-slate-400 dark:text-slate-500">
                          Pengguna
                        </dt>
                        <dd
                          className="truncate text-right font-medium text-slate-700 dark:text-slate-300"
                          title={item.pengguna || 'Belum ditugaskan'}
                        >
                          {item.pengguna || 'Belum ditugaskan'}
                        </dd>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <dt className="shrink-0 text-slate-400 dark:text-slate-500">
                          Tanggal
                        </dt>
                        <dd className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {item.tanggal}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>

                {/* Card Footer */}
                {(() => {
                  const rowActions = getActionsForItem(item);
                  if (rowActions.length === 0) return null;
                  return (
                    <div className="no-print flex items-center justify-between gap-1.5 border-t border-slate-100 bg-slate-50/50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-800/30">
                      <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                        Aksi
                      </span>
                      <div className="flex items-center gap-1">
                        {rowActions.map((act) => {
                          const handleActionClick = () => {
                            if (act.id === 'photo') {
                              onPreviewImage(item);
                            } else if (act.id === 'qr') {
                              onOpenQrDetail(item.id);
                            } else if (act.id === 'history') {
                              onOpenHistoryItem?.(item);
                            } else if (act.id === 'edit') {
                              onEditItem(item);
                            } else if (act.id === 'delete') {
                              onDeleteItem(item);
                            }
                          };
                          return (
                            <button
                              key={`qr-grid-act-${item.id}-${act.id}`}
                              type="button"
                              onClick={handleActionClick}
                              title={act.label}
                              aria-label={`${act.label} ${item.namaBarang}`}
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-slate-500 transition-colors dark:text-slate-400 cursor-pointer ${getTableActionButtonHoverTone(act.id)}`}
                            >
                              {renderTableActionIcon(act.id, 'h-4 w-4')}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </article>
            );
          })}
        </div>
      ) : (
        /* List View: Clean High-Density Horizontal Asset & QR Cards */
        <div className="space-y-2.5">
          {listItems.map((item) => {
            const extraImages = getItemImages(item).length - 1;

            return (
              <article
                key={`list-${item.id}`}
                className="print-avoid-break group flex flex-col justify-between gap-3.5 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs transition-all hover:border-slate-300 hover:shadow-md sm:flex-row sm:items-center sm:gap-4 sm:px-4 sm:py-3.5 print:p-2.5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  {/* Photo + QR Lockup */}
                  <div className="flex shrink-0 items-center gap-2.5">
                    <div className="group/thumb relative shrink-0">
                      <AssetImage
                        src={item.gambar}
                        alt={item.namaBarang}
                        className="h-16 w-16 rounded-xl bg-white ring-1 ring-slate-200/80 dark:ring-slate-700"
                        onClick={() => onPreviewImage(item)}
                      />
                      <div
                        onClick={() => onPreviewImage(item)}
                        className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-slate-900/35 opacity-0 transition-opacity duration-200 group-hover/thumb:opacity-100"
                      >
                        <ZoomIn className="h-4 w-4 text-white" />
                      </div>
                      {extraImages > 0 && (
                        <span className="pointer-events-none absolute right-1 bottom-1 rounded-md bg-slate-900/85 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-white ring-1 ring-white/80 tabular-nums">
                          +{extraImages}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenQrDetail(item.id)}
                      title={codeFormat === 'qr' ? 'Perbesar & Cetak QR Code' : 'Perbesar & Cetak Barcode'}
                      className="shrink-0 rounded-xl border border-slate-200/90 bg-white p-1.5 transition-colors hover:border-blue-400 dark:border-slate-700 dark:bg-white cursor-pointer max-w-[140px]"
                    >
                      {codeFormat === 'qr' ? (
                        <QrCodeImage
                          value={item.qrcode}
                          size={54}
                          className="border-0 rounded-md"
                        />
                      ) : (
                        <BarcodeImage
                          value={item.snBarang || item.qrcode}
                          height={34}
                          width={1.0}
                          displayValue={true}
                          fontSize={9}
                          className="border-0 rounded-md"
                        />
                      )}
                    </button>
                  </div>

                  {/* Asset Information */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <button
                        type="button"
                        onClick={() => onOpenQrDetail(item.id)}
                        className="max-w-full truncate text-left font-display text-sm font-semibold text-slate-900 hover:text-blue-700 hover:underline dark:text-white dark:hover:text-sky-400 cursor-pointer"
                        title={item.namaBarang}
                      >
                        {item.namaBarang}
                      </button>
                      <StatusIndicator status={item.statusBarang} />
                    </div>

                    <p
                      className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400"
                      title={item.modelBarang || 'Tanpa model'}
                    >
                      {item.modelBarang || '—'}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <div className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                        <span className="text-slate-400 dark:text-slate-500">
                          SN:
                        </span>
                        <span>{item.snBarang}</span>
                        <button
                          type="button"
                          onClick={() => onCopySn(item)}
                          className="no-print rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                          title={`Salin SN ${item.snBarang}`}
                          aria-label={`Salin SN ${item.snBarang}`}
                        >
                          {copiedSnId === item.id ? (
                            <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>

                      <span
                        className="text-slate-300 dark:text-slate-700"
                        aria-hidden="true"
                      >
                        ·
                      </span>

                      <div className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                        <span className="text-slate-400 dark:text-slate-500">
                          Pengguna:
                        </span>
                        <span className="max-w-[160px] truncate font-medium">
                          {item.pengguna || 'Belum ditugaskan'}
                        </span>
                      </div>

                      <span
                        className="text-slate-300 dark:text-slate-700"
                        aria-hidden="true"
                      >
                        ·
                      </span>

                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {item.tanggal}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                {(() => {
                  const rowActions = getActionsForItem(item);
                  if (rowActions.length === 0) return null;
                  return (
                    <div className="no-print flex shrink-0 items-center justify-end gap-1 border-t border-slate-100 pt-2.5 sm:border-t-0 sm:border-l sm:border-slate-100 sm:pt-0 sm:pl-4 dark:border-slate-800 dark:sm:border-slate-800">
                      {rowActions.map((act) => {
                        const handleActionClick = () => {
                          if (act.id === 'photo') {
                            onPreviewImage(item);
                          } else if (act.id === 'qr') {
                            onOpenQrDetail(item.id);
                          } else if (act.id === 'history') {
                            onOpenHistoryItem?.(item);
                          } else if (act.id === 'edit') {
                            onEditItem(item);
                          } else if (act.id === 'delete') {
                            onDeleteItem(item);
                          }
                        };
                        return (
                          <button
                            key={`qr-list-act-${item.id}-${act.id}`}
                            type="button"
                            onClick={handleActionClick}
                            title={act.label}
                            aria-label={`${act.label} ${item.namaBarang}`}
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-slate-500 transition-colors dark:text-slate-400 cursor-pointer ${getTableActionButtonHoverTone(act.id)}`}
                          >
                            {renderTableActionIcon(act.id, 'h-4 w-4')}
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
