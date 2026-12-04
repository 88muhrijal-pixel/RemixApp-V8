import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import {
  requiresStatusDescription,
  type InventoryStatus,
  type InventoryStatusRecord,
} from '../types/inventory';
import { resolveStatusMeta } from './StatusIndicator';

interface StatusQuickSelectProps {
  value: InventoryStatus;
  options: InventoryStatus[];
  statusRecords: InventoryStatusRecord[];
  itemLabel: string;
  compact?: boolean;
  onSelect: (nextStatus: InventoryStatus) => void;
}

interface MenuPosition {
  top: number;
  left: number;
  width: number;
  openUpward: boolean;
}

export function StatusQuickSelect({
  value,
  options,
  statusRecords,
  itemLabel,
  compact = false,
  onSelect,
}: StatusQuickSelectProps) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const orderedOptions = useMemo(() => {
    const unique = Array.from(new Set(options.filter(Boolean)));
    if (value && !unique.includes(value)) {
      return [value, ...unique];
    }
    return unique;
  }, [options, value]);

  const currentMeta = useMemo(
    () => resolveStatusMeta(value, statusRecords),
    [value, statusRecords],
  );
  const CurrentIcon = currentMeta.Icon;

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const menuWidth = 264;
    const estimatedHeight = Math.min(orderedOptions.length * 52 + 44, 340);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
    const rawLeft = rect.left;
    const maxLeft = Math.max(12, window.innerWidth - menuWidth - 12);
    const left = Math.min(Math.max(12, rawLeft), maxLeft);
    const top = openUpward
      ? Math.max(12, rect.top - 6)
      : Math.min(window.innerHeight - 12, rect.bottom + 6);

    setMenuPos({
      top,
      left,
      width: menuWidth,
      openUpward,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleViewportChange = (event: Event) => {
      if (
        event.type === 'scroll' &&
        menuRef.current &&
        event.target instanceof Node &&
        menuRef.current.contains(event.target)
      ) {
        return;
      }
      setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, orderedOptions.length]);

  const handleToggle = () => {
    if (!open) {
      updatePosition();
    }
    setOpen((prev) => !prev);
  };

  const handlePick = (nextStatus: InventoryStatus) => {
    setOpen(false);
    if (nextStatus !== value) {
      onSelect(nextStatus);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Ubah status ${itemLabel}`}
        title={
          currentMeta.description
            ? `${value} — ${currentMeta.description}`
            : `Status saat ini: ${value} (Klik untuk ubah)`
        }
        className={`group/st inline-flex items-center justify-between gap-2 rounded-xl border font-semibold transition-all duration-150 cursor-pointer select-none shadow-2xs hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/25 ${
          compact ? 'px-2.5 py-1 text-[11.5px]' : 'px-2.5 py-1.5 text-xs'
        } ${currentMeta.style.surfaceClass} ${currentMeta.style.textClass} ${
          open ? 'ring-2 ring-blue-500/25 shadow-sm' : ''
        }`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <span
            className={`h-2 w-2 rounded-full shrink-0 ring-2 ring-white/80 dark:ring-slate-900/80 ${currentMeta.style.swatchClass}`}
            aria-hidden="true"
          />
          <CurrentIcon
            className={`h-3.5 w-3.5 shrink-0 ${currentMeta.style.iconClass}`}
            aria-hidden="true"
          />
          <span className="truncate">{value}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 opacity-65 transition-transform duration-150 group-hover/st:opacity-100 ${
            open ? 'rotate-180 opacity-100' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={`Pilihan status untuk ${itemLabel}`}
            style={{
              position: 'fixed',
              top: menuPos.top,
              left: menuPos.left,
              width: menuPos.width,
              transform: menuPos.openUpward ? 'translateY(-100%)' : undefined,
              zIndex: 90,
            }}
            className="overflow-hidden rounded-2xl border border-slate-200/95 bg-white/95 p-1.5 shadow-xl ring-1 ring-slate-950/5 backdrop-blur-md dark:border-slate-700/90 dark:bg-slate-900/95 dark:ring-white/10"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-2.5 py-1.5 dark:border-slate-800">
              <span className="font-display text-[10.5px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                Pilih Status Barang
              </span>
              <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                {orderedOptions.length} opsi
              </span>
            </div>

            <div className="mt-1 max-h-[280px] space-y-1 overflow-y-auto pr-0.5">
              {orderedOptions.map((st) => {
                const meta = resolveStatusMeta(st, statusRecords);
                const OptIcon = meta.Icon;
                const isActive = st === value;
                const needsDesc = requiresStatusDescription(st);

                return (
                  <button
                    key={st}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onClick={() => handlePick(st)}
                    className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-all cursor-pointer ${
                      isActive
                        ? meta.style.activeButtonClass
                        : 'border-transparent hover:border-slate-200/80 hover:bg-slate-50/90 dark:hover:border-slate-700/70 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${meta.style.surfaceClass}`}
                    >
                      <OptIcon
                        className={`h-3.5 w-3.5 ${meta.style.iconClass}`}
                        aria-hidden="true"
                      />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`truncate text-xs font-semibold ${
                            isActive
                              ? meta.style.textClass
                              : 'text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {st}
                        </span>
                        {needsDesc && (
                          <span className="shrink-0 rounded bg-amber-100/80 px-1 py-0.5 text-[9px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                            Ket. Wajib
                          </span>
                        )}
                      </div>
                      {meta.description && (
                        <p className="mt-0.5 line-clamp-1 text-[10.5px] text-slate-500 dark:text-slate-400">
                          {meta.description}
                        </p>
                      )}
                    </div>

                    <span className="shrink-0">
                      {isActive ? (
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-md text-white shadow-2xs ${meta.style.swatchClass}`}
                        >
                          <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                        </span>
                      ) : (
                        <span
                          className={`block h-2 w-2 rounded-full opacity-55 ${meta.style.swatchClass}`}
                          aria-hidden="true"
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
