import { useEffect } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  Eye,
  EyeOff,
  History,
  Image as ImageIcon,
  QrCode,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_TABLE_ACTION_ITEMS,
  type TableActionId,
  type TableActionMenuItemConfig,
} from '../utils/tableActionsConfig';

interface TableActionsModalProps {
  open: boolean;
  onClose: () => void;
  items: TableActionMenuItemConfig[];
  canEdit: boolean;
  canDelete: boolean;
  onUpdate: (next: TableActionMenuItemConfig[]) => void;
}

import { render3DIcon, type Icon3DVariant } from './SidebarSettingsView';

export function renderTableActionIcon(
  actionId: TableActionId,
  className = 'h-4 w-4',
) {
  let iconNode = <ImageIcon className={className} />;
  let variant: Icon3DVariant = 'blue';

  switch (actionId) {
    case 'photo':
      iconNode = <ImageIcon className={className} />;
      variant = 'blue';
      break;
    case 'qr':
      iconNode = <QrCode className={className} />;
      variant = 'indigo';
      break;
    case 'history':
      iconNode = <History className={className} />;
      variant = 'amber';
      break;
    case 'edit':
      iconNode = <Edit3 className={className} />;
      variant = 'emerald';
      break;
    case 'delete':
      iconNode = <Trash2 className={className} />;
      variant = 'rose';
      break;
  }

  return render3DIcon(iconNode, variant, className, 'w-7 h-7');
}

export function getTableActionIconTone(actionId: TableActionId): string {
  switch (actionId) {
    case 'photo':
      return 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-sky-300';
    case 'qr':
      return 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300';
    case 'history':
      return 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300';
    case 'edit':
      return 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300';
    case 'delete':
      return 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300';
  }
}

export function getTableActionButtonHoverTone(actionId: TableActionId): string {
  switch (actionId) {
    case 'photo':
      return 'hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/60 dark:hover:text-sky-300';
    case 'qr':
      return 'hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300';
    case 'history':
      return 'hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-950/60 dark:hover:text-amber-300';
    case 'edit':
      return 'hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-300';
    case 'delete':
      return 'hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-300';
  }
}

export function TableActionsModal({
  open,
  onClose,
  items,
  canEdit,
  canDelete,
  onUpdate,
}: TableActionsModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const visibleCount = items.filter((item) => item.visible).length;
  const effectivePreviewItems = items.filter((item) => {
    if (!item.visible) return false;
    if (item.id === 'edit' && !canEdit) return false;
    if (item.id === 'delete' && !canDelete) return false;
    return true;
  });

  const handleToggle = (id: TableActionId) => {
    onUpdate(
      items.map((item) =>
        item.id === id ? { ...item, visible: !item.visible } : item,
      ),
    );
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const temp = next[index];
    next[index] = next[target];
    next[target] = temp;
    onUpdate(next);
  };

  const handleShowAll = () => {
    onUpdate(items.map((item) => ({ ...item, visible: true })));
  };

  const handleResetDefault = () => {
    onUpdate(DEFAULT_TABLE_ACTION_ITEMS.map((item) => ({ ...item })));
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="table-actions-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-sky-400">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="table-actions-modal-title"
                  className="font-display text-sm font-bold text-slate-900 dark:text-white"
                >
                  Edit Tombol Menu Tabel Aksi
                </h2>
                <span className="font-mono text-[11px] font-semibold text-blue-700 dark:text-sky-300 tabular-nums">
                  · {visibleCount}/{items.length} aktif
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Pilih tombol aksi yang ditampilkan dan atur urutannya pada kolom Aksi di seluruh tabel aplikasi.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela pengaturan tombol aksi"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live Preview Bar */}
        <div className="border-b border-slate-100 bg-slate-50/80 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Pratinjau Kolom Aksi
            </span>
            {effectivePreviewItems.length > 0 ? (
              <div className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white px-1.5 py-1 shadow-2xs dark:border-slate-700 dark:bg-slate-900">
                {effectivePreviewItems.map((act) => (
                  <span
                    key={`preview-${act.id}`}
                    title={act.label}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 dark:text-slate-300"
                  >
                    {renderTableActionIcon(act.id, 'h-3.5 w-3.5')}
                  </span>
                ))}
              </div>
            ) : (
              <span className="text-[11px] italic text-slate-500 dark:text-slate-400">
                Kolom Aksi disembunyikan (tidak ada tombol aktif)
              </span>
            )}
          </div>
        </div>

        {/* Action Items List */}
        <div className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto px-5 py-2 dark:divide-slate-800">
          {items.map((item, idx) => {
            const roleLocked =
              (item.id === 'edit' && !canEdit) ||
              (item.id === 'delete' && !canDelete);

            return (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-3 py-3 transition-opacity ${
                  item.visible ? 'opacity-100' : 'opacity-70'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${getTableActionIconTone(item.id)}`}
                  >
                    {renderTableActionIcon(item.id, 'h-4 w-4')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {item.label}
                      </span>
                      {roleLocked && (
                        <span className="text-[10px] font-medium text-amber-700 dark:text-amber-300">
                          · Terkunci izin level
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    title="Geser ke kiri / lebih awal"
                    aria-label={`Geser ${item.label} lebih awal`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-blue-600 disabled:pointer-events-none disabled:opacity-30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    title="Geser ke kanan / lebih akhir"
                    aria-label={`Geser ${item.label} lebih akhir`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-blue-600 disabled:pointer-events-none disabled:opacity-30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.visible}
                    onClick={() => handleToggle(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      item.visible
                        ? 'border-emerald-500/35 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-600/40 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'border-slate-200 bg-slate-100 text-slate-500 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {item.visible ? (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        <span>Tampil</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>Sembunyi</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex flex-wrap items-center gap-1.5">
            {items.some((i) => !i.visible) && (
              <button
                type="button"
                onClick={handleShowAll}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 whitespace-nowrap cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Tampilkan Semua</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleResetDefault}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Default</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 whitespace-nowrap cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Selesai</span>
          </button>
        </div>
      </div>
    </div>
  );
}
