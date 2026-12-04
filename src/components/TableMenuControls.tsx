import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowDownAZ,
  ArrowUp,
  ArrowUpAZ,
  ArrowUpDown,
  BellRing,
  Check,
  ChevronDown,
  Clock,
  FileText,
  Layers,
  ListFilter,
  Radio,
  RadioTower,
  Smartphone,
  Tag,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import {
  STATUS_COLOR_META,
  type InventoryCategoryRecord,
} from '../types/inventory';
import {
  type DeviceCategoryDefinition,
  type DeviceCategoryId,
} from '../utils/deviceCatalog';
import type { PrintPaperSize } from './PrintReportView';
import { getStatusIconComponent } from './StatusIndicator';

export type TableSortField =
  | 'tanggal-desc'
  | 'tanggal-asc'
  | 'kode-asc'
  | 'kode-desc'
  | 'model-asc'
  | 'model-desc'
  | 'status';

interface MenuPosition {
  top: number;
  left: number;
  width: number;
  openUpward: boolean;
  inheritUppercase: boolean;
}

function usePortalMenu(preferredWidth: number, estimatedHeight: number) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = Math.max(preferredWidth, rect.width);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
    const maxLeft = Math.max(12, window.innerWidth - width - 12);
    const left = Math.min(Math.max(12, rect.left), maxLeft);
    const top = openUpward
      ? Math.max(12, rect.top - 6)
      : Math.min(window.innerHeight - 12, rect.bottom + 6);
    const inheritUppercase = el.closest('.uppercase') !== null;

    setMenuPos({ top, left, width, openUpward, inheritUppercase });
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
  }, [open, preferredWidth, estimatedHeight]);

  const toggle = () => {
    if (!open) {
      updatePosition();
    }
    setOpen((prev) => !prev);
  };

  return {
    open,
    setOpen,
    menuPos,
    triggerRef,
    menuRef,
    toggle,
  };
}

export function resolveDeviceCategoryVisual(
  categoryId: string,
  categoryRecords: InventoryCategoryRecord[] = [],
): { Icon: LucideIcon; iconTone: string; surfaceTone: string } {
  const slugLower = categoryId.trim().toLowerCase();
  const builtins: Record<
    string,
    { Icon: LucideIcon; iconTone: string; surfaceTone: string }
  > = {
    ht: {
      Icon: Radio,
      iconTone: 'text-blue-600 dark:text-sky-400',
      surfaceTone:
        'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/60 dark:text-sky-300 dark:border-blue-800/70',
    },
    rig: {
      Icon: RadioTower,
      iconTone: 'text-indigo-600 dark:text-indigo-400',
      surfaceTone:
        'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/70',
    },
    hht: {
      Icon: Smartphone,
      iconTone: 'text-cyan-600 dark:text-cyan-400',
      surfaceTone:
        'bg-cyan-50 text-cyan-700 border-cyan-200/80 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800/70',
    },
    pager: {
      Icon: BellRing,
      iconTone: 'text-amber-600 dark:text-amber-400',
      surfaceTone:
        'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
    },
    vmt: {
      Icon: Truck,
      iconTone: 'text-emerald-600 dark:text-emerald-400',
      surfaceTone:
        'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
    },
  };

  if (builtins[slugLower]) {
    return builtins[slugLower];
  }

  const rec = categoryRecords.find(
    (r) => r.slug.trim().toLowerCase() === slugLower,
  );
  const colorStyle = rec
    ? (STATUS_COLOR_META[rec.warna] ?? STATUS_COLOR_META.blue)
    : STATUS_COLOR_META.blue;

  return {
    Icon: getStatusIconComponent(rec?.ikon),
    iconTone: colorStyle.iconClass,
    surfaceTone: `${colorStyle.surfaceClass} ${colorStyle.textClass}`,
  };
}

function renderPortalPopover({
  open,
  menuPos,
  menuRef,
  ariaLabel,
  children,
}: {
  open: boolean;
  menuPos: MenuPosition | null;
  menuRef: React.RefObject<HTMLDivElement | null>;
  ariaLabel: string;
  children: ReactNode;
}) {
  if (!open || !menuPos || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={menuRef}
      role="listbox"
      aria-label={ariaLabel}
      style={{
        position: 'fixed',
        top: menuPos.top,
        left: menuPos.left,
        width: menuPos.width,
        transform: menuPos.openUpward ? 'translateY(-100%)' : undefined,
        zIndex: 90,
      }}
      className={`overflow-hidden rounded-2xl border border-slate-200/95 bg-white/98 p-1.5 shadow-2xl ring-1 ring-slate-950/8 backdrop-blur-md dark:border-slate-700/90 dark:bg-slate-900/98 dark:ring-white/10 ${
        menuPos.inheritUppercase ? 'uppercase' : ''
      }`}
    >
      {children}
    </div>,
    document.body,
  );
}

export interface PortalSelectOption {
  value: string;
  label: string;
  shortLabel?: string;
  hint?: string;
  badge?: string;
  Icon?: LucideIcon;
  swatchClass?: string;
  disabled?: boolean;
}

export function PortalSelectMenu({
  id,
  value,
  options,
  onChange,
  ariaLabel,
  title,
  placeholder = 'Pilih opsi...',
  headerLabel,
  leadingIcon: LeadingIcon,
  leadingPrefix,
  disabled = false,
  size = 'sm',
  fullWidth = false,
  minMenuWidth = 220,
  triggerVariant = 'default',
  className = '',
}: {
  id?: string;
  value: string;
  options: PortalSelectOption[];
  onChange: (nextValue: string) => void;
  ariaLabel?: string;
  title?: string;
  placeholder?: string;
  headerLabel?: string;
  leadingIcon?: LucideIcon;
  leadingPrefix?: string;
  disabled?: boolean;
  size?: 'xs' | 'sm' | 'md';
  fullWidth?: boolean;
  minMenuWidth?: number;
  triggerVariant?: 'default' | 'embedded' | 'amber';
  className?: string;
}) {
  const activeOption = options.find((opt) => opt.value === value) ?? null;
  const ActiveOptIcon = activeOption?.Icon ?? LeadingIcon;

  const { open, setOpen, menuPos, triggerRef, menuRef, toggle } = usePortalMenu(
    minMenuWidth,
    Math.min(options.length * 46 + (headerLabel ? 46 : 16), 360),
  );

  const sizeClass =
    size === 'xs'
      ? 'h-8 px-2.5 text-xs rounded-lg'
      : size === 'md'
        ? 'h-10 px-3.5 text-xs rounded-xl'
        : 'h-9 px-3 text-xs rounded-xl';

  const variantClass =
    triggerVariant === 'embedded'
      ? 'rounded-none border-0 border-r border-slate-200 bg-transparent hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700/60'
      : triggerVariant === 'amber'
        ? open
          ? 'border-amber-500 bg-white text-slate-900 ring-2 ring-amber-500/20 dark:border-amber-500 dark:bg-slate-900 dark:text-white'
          : 'border-amber-300 bg-white text-slate-900 hover:border-amber-400 dark:border-amber-700 dark:bg-slate-800 dark:text-white'
        : disabled
          ? 'border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-500'
          : open
            ? 'border-blue-500 bg-blue-50/70 text-blue-900 ring-2 ring-blue-500/15 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-100'
            : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50/90 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-700/70';

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        title={title ?? activeOption?.hint ?? activeOption?.label}
        onClick={() => {
          if (!disabled) toggle();
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel ?? headerLabel ?? placeholder}
        className={`inline-flex items-center justify-between gap-2 border font-medium transition-all whitespace-nowrap ${
          fullWidth ? 'w-full min-w-0' : 'shrink-0'
        } ${disabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'} ${sizeClass} ${variantClass} ${className}`}
      >
        <span className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-left">
          {activeOption?.swatchClass ? (
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${activeOption.swatchClass}`}
              aria-hidden="true"
            />
          ) : ActiveOptIcon ? (
            <ActiveOptIcon
              className={`h-3.5 w-3.5 shrink-0 ${
                open
                  ? 'text-blue-600 dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
              aria-hidden="true"
            />
          ) : null}
          {leadingPrefix && (
            <span className="hidden text-slate-500 dark:text-slate-400 sm:inline">
              {leadingPrefix}
            </span>
          )}
          <span
            className={`truncate ${
              activeOption
                ? 'font-semibold'
                : 'font-normal text-slate-400 dark:text-slate-500'
            }`}
          >
            {activeOption
              ? activeOption.shortLabel ?? activeOption.label
              : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 opacity-60 transition-transform duration-150 ${
            open ? 'rotate-180 opacity-100 text-blue-600 dark:text-sky-400' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {renderPortalPopover({
        open: open && !disabled,
        menuPos,
        menuRef,
        ariaLabel: ariaLabel ?? headerLabel ?? 'Pilihan menu',
        children: (
          <>
            {headerLabel && (
              <div className="flex items-center justify-between border-b border-slate-100 px-2.5 py-1.5 dark:border-slate-800">
                <span className="font-display text-[10.5px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  {headerLabel}
                </span>
                <span className="font-mono text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
                  {options.length} opsi
                </span>
              </div>
            )}
            <div
              className={`${
                headerLabel ? 'mt-1' : ''
              } max-h-[300px] space-y-0.5 overflow-y-auto pr-0.5`}
            >
              {options.map((opt) => {
                const OptIcon = opt.Icon;
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    disabled={opt.disabled}
                    aria-selected={isSelected}
                    onClick={() => {
                      if (opt.disabled) return;
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                      opt.disabled
                        ? 'cursor-not-allowed opacity-50 border-transparent text-slate-400'
                        : isSelected
                          ? 'cursor-pointer border-blue-200/90 bg-blue-50/85 text-blue-900 dark:border-sky-800/70 dark:bg-sky-950/55 dark:text-sky-100'
                          : 'cursor-pointer border-transparent text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/75'
                    }`}
                  >
                    {OptIcon ? (
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                          isSelected
                            ? 'border-blue-200 bg-white text-blue-600 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-400'
                            : 'border-slate-200/80 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        <OptIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    ) : opt.swatchClass ? (
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${opt.swatchClass}`}
                        aria-hidden="true"
                      />
                    ) : null}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold">
                          {opt.label}
                        </p>
                        {opt.badge && (
                          <span className="shrink-0 font-mono text-[10px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      {opt.hint && (
                        <p className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                          {opt.hint}
                        </p>
                      )}
                    </div>

                    {isSelected && (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white dark:bg-sky-500 dark:text-slate-950">
                        <Check
                          className="h-3 w-3 stroke-[2.5]"
                          aria-hidden="true"
                        />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        ),
      })}
    </>
  );
}

export function PortalMultiSelectMenu({
  id,
  values,
  options,
  onChange,
  allLabel = 'Semua Kategori',
  ariaLabel,
  title,
  headerLabel,
  leadingIcon: LeadingIcon,
  leadingPrefix,
  disabled = false,
  size = 'sm',
  fullWidth = false,
  minMenuWidth = 240,
  className = '',
}: {
  id?: string;
  values: string[];
  options: PortalSelectOption[];
  onChange: (nextValues: string[]) => void;
  allLabel?: string;
  ariaLabel?: string;
  title?: string;
  headerLabel?: string;
  leadingIcon?: LucideIcon;
  leadingPrefix?: string;
  disabled?: boolean;
  size?: 'xs' | 'sm' | 'md';
  fullWidth?: boolean;
  minMenuWidth?: number;
  className?: string;
}) {
  const selectedOptions = useMemo(
    () => options.filter((opt) => values.includes(opt.value)),
    [options, values],
  );
  const singleOption = selectedOptions.length === 1 ? selectedOptions[0] : null;
  const ActiveOptIcon = singleOption?.Icon ?? LeadingIcon;

  const summaryLabel = useMemo(() => {
    if (selectedOptions.length === 0) return allLabel;
    if (selectedOptions.length === 1) {
      return selectedOptions[0].shortLabel ?? selectedOptions[0].label;
    }
    const joined = selectedOptions
      .map((o) => o.shortLabel ?? o.label)
      .join(', ');
    if (joined.length <= 24) return joined;
    return `${selectedOptions.length} Kategori Dipilih`;
  }, [selectedOptions, allLabel]);

  const fullTitle =
    selectedOptions.length > 0
      ? selectedOptions.map((o) => o.label).join(', ')
      : allLabel;

  const { open, setOpen, menuPos, triggerRef, menuRef, toggle } = usePortalMenu(
    minMenuWidth,
    Math.min((options.length + 1) * 46 + (headerLabel ? 46 : 16), 380),
  );

  const sizeClass =
    size === 'xs'
      ? 'h-8 px-2.5 text-xs rounded-lg'
      : size === 'md'
        ? 'h-10 px-3.5 text-xs rounded-xl'
        : 'h-9 px-3 text-xs rounded-xl';

  const hasSelection = values.length > 0;
  const variantClass = disabled
    ? 'border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-500'
    : open || hasSelection
      ? 'border-blue-500/60 bg-blue-50/75 text-blue-900 ring-1 ring-blue-500/15 dark:border-sky-500/60 dark:bg-sky-950/50 dark:text-sky-100'
      : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50/90 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-700/70';

  const toggleOption = (optValue: string) => {
    if (values.includes(optValue)) {
      onChange(values.filter((v) => v !== optValue));
    } else {
      onChange([...values, optValue]);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        title={title ?? fullTitle}
        onClick={() => {
          if (!disabled) toggle();
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel ?? headerLabel ?? allLabel}
        className={`inline-flex items-center justify-between gap-2 border font-medium transition-all whitespace-nowrap ${
          fullWidth ? 'w-full min-w-0' : 'shrink-0'
        } ${disabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'} ${sizeClass} ${variantClass} ${className}`}
      >
        <span className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-left">
          {ActiveOptIcon ? (
            <ActiveOptIcon
              className={`h-3.5 w-3.5 shrink-0 ${
                open || hasSelection
                  ? 'text-blue-600 dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
              aria-hidden="true"
            />
          ) : null}
          {leadingPrefix && (
            <span className="hidden text-slate-500 dark:text-slate-400 sm:inline">
              {leadingPrefix}
            </span>
          )}
          <span className="max-w-[180px] truncate font-semibold">
            {summaryLabel}
          </span>
          {selectedOptions.length > 1 && (
            <span className="inline-flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded-md bg-blue-600 px-1 font-mono text-[10px] font-bold text-white tabular-nums dark:bg-sky-500 dark:text-slate-950">
              {selectedOptions.length}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 opacity-60 transition-transform duration-150 ${
            open ? 'rotate-180 opacity-100 text-blue-600 dark:text-sky-400' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {renderPortalPopover({
        open: open && !disabled,
        menuPos,
        menuRef,
        ariaLabel: ariaLabel ?? headerLabel ?? 'Pilihan multi kategori',
        children: (
          <>
            <div className="flex items-center justify-between border-b border-slate-100 px-2.5 py-1.5 dark:border-slate-800">
              <span className="font-display text-[10.5px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                {headerLabel ?? 'Pilih Multi Kategori'}
              </span>
              {hasSelection ? (
                <button
                  type="button"
                  onClick={() => onChange([])}
                  className="text-[10.5px] font-semibold text-blue-600 hover:underline dark:text-sky-400 cursor-pointer"
                >
                  Reset ({values.length})
                </button>
              ) : (
                <span className="font-mono text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
                  Multi-pilih
                </span>
              )}
            </div>
            <div className="mt-1 max-h-[300px] space-y-0.5 overflow-y-auto pr-0.5">
              <button
                type="button"
                role="option"
                aria-selected={!hasSelection}
                onClick={() => {
                  onChange([]);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                  !hasSelection
                    ? 'border-blue-200/90 bg-blue-50/85 text-blue-900 dark:border-sky-800/70 dark:bg-sky-950/55 dark:text-sky-100'
                    : 'border-transparent text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/75'
                }`}
              >
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                    !hasSelection
                      ? 'border-blue-600 bg-blue-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                      : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                  }`}
                >
                  {!hasSelection && (
                    <Check className="h-3 w-3 stroke-[2.75]" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold">{allLabel}</p>
                </div>
              </button>

              {options.map((opt) => {
                const OptIcon = opt.Icon;
                const isSelected = values.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    disabled={opt.disabled}
                    aria-selected={isSelected}
                    onClick={() => {
                      if (opt.disabled) return;
                      toggleOption(opt.value);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                      opt.disabled
                        ? 'cursor-not-allowed opacity-50 border-transparent text-slate-400'
                        : isSelected
                          ? 'cursor-pointer border-blue-200/90 bg-blue-50/85 text-blue-900 dark:border-sky-800/70 dark:bg-sky-950/55 dark:text-sky-100'
                          : 'cursor-pointer border-transparent text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/75'
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        isSelected
                          ? 'border-blue-600 bg-blue-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                          : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                      }`}
                    >
                      {isSelected && (
                        <Check className="h-3 w-3 stroke-[2.75]" aria-hidden="true" />
                      )}
                    </span>

                    {OptIcon ? (
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                          isSelected
                            ? 'border-blue-200 bg-white text-blue-600 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-400'
                            : 'border-slate-200/80 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        <OptIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    ) : opt.swatchClass ? (
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${opt.swatchClass}`}
                        aria-hidden="true"
                      />
                    ) : null}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold">
                          {opt.label}
                        </p>
                        {opt.badge && (
                          <span className="shrink-0 font-mono text-[10px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      {opt.hint && (
                        <p className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                          {opt.hint}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        ),
      })}
    </>
  );
}

interface SortOptionMeta {
  value: TableSortField;
  label: string;
  shortLabel: string;
  hint: string;
  Icon: LucideIcon;
}

export function TableSortMenu({
  value,
  showKodeBarangColumn,
  onChange,
}: {
  value: TableSortField;
  showKodeBarangColumn: boolean;
  onChange: (next: TableSortField) => void;
}) {
  const options = useMemo<SortOptionMeta[]>(() => {
    const base: SortOptionMeta[] = [
      {
        value: 'tanggal-desc',
        label: 'Terbaru',
        shortLabel: 'Terbaru',
        hint: 'Unit paling baru masuk & diperbarui di atas',
        Icon: ArrowDown,
      },
      {
        value: 'tanggal-asc',
        label: 'Terlama',
        shortLabel: 'Terlama',
        hint: 'Urutkan dari tanggal pencatatan awal',
        Icon: ArrowUp,
      },
    ];

    if (showKodeBarangColumn) {
      base.push(
        {
          value: 'kode-asc',
          label: 'Kode Barang (A–Z)',
          shortLabel: 'Kode A–Z',
          hint: 'Urutkan kode inventaris menaik',
          Icon: ArrowDownAZ,
        },
        {
          value: 'kode-desc',
          label: 'Kode Barang (Z–A)',
          shortLabel: 'Kode Z–A',
          hint: 'Urutkan kode inventaris menurun',
          Icon: ArrowUpAZ,
        },
      );
    }

    base.push(
      {
        value: 'model-asc',
        label: 'Model Barang (A–Z)',
        shortLabel: 'Model A–Z',
        hint: 'Urutkan nama tipe / model A ke Z',
        Icon: ArrowDownAZ,
      },
      {
        value: 'model-desc',
        label: 'Model Barang (Z–A)',
        shortLabel: 'Model Z–A',
        hint: 'Urutkan nama tipe / model Z ke A',
        Icon: ArrowUpAZ,
      },
      {
        value: 'status',
        label: 'Status Barang',
        shortLabel: 'Status',
        hint: 'Kelompokkan berdasarkan status operasional',
        Icon: Tag,
      },
    );

    return base;
  }, [showKodeBarangColumn]);

  const activeOption =
    options.find((opt) => opt.value === value) ?? options[0];
  const ActiveIcon = activeOption.Icon;

  const { open, setOpen, menuPos, triggerRef, menuRef, toggle } = usePortalMenu(
    280,
    Math.min(options.length * 52 + 48, 380),
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Urutkan barang"
        className={`inline-flex h-9 items-center justify-between gap-2 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          open || value !== 'tanggal-desc'
            ? 'border-blue-500/50 bg-blue-50/70 text-blue-800 dark:border-sky-500/50 dark:bg-blue-950/50 dark:text-sky-200'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
        }`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <ArrowUpDown
            className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-sky-400"
            aria-hidden="true"
          />
          <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">
            Urutkan:
          </span>
          <span className="inline-flex items-center gap-1 font-semibold truncate">
            <ActiveIcon className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
            <span>{activeOption.shortLabel}</span>
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 opacity-60 transition-transform duration-150 ${
            open ? 'rotate-180 opacity-100' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {renderPortalPopover({
        open,
        menuPos,
        menuRef,
        ariaLabel: 'Pilihan urutan tabel barang',
        children: (
          <>
            <div className="flex items-center justify-between border-b border-slate-100 px-2.5 py-1.5 dark:border-slate-800">
              <span className="font-display text-[10.5px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                Urutkan Daftar
              </span>
              <span className="font-mono text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
                {options.length} opsi
              </span>
            </div>
            <div className="mt-1 max-h-[310px] space-y-0.5 overflow-y-auto pr-0.5">
              {options.map((opt) => {
                const OptIcon = opt.Icon;
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-blue-200/90 bg-blue-50/85 text-blue-900 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-100'
                        : 'border-transparent text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                        isSelected
                          ? 'border-blue-200 bg-white text-blue-600 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-400'
                          : 'border-slate-200/80 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      <OptIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">
                        {opt.label}
                      </p>
                      <p className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                        {opt.hint}
                      </p>
                    </div>
                    {isSelected && (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white dark:bg-sky-500 dark:text-slate-950">
                        <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        ),
      })}
    </>
  );
}

export function TableCategoryMenu({
  activeCategory,
  categories,
  categoryRecords,
  categoryItemCounts,
  totalItems,
  onSelect,
  className = '',
}: {
  activeCategory: 'all' | DeviceCategoryId;
  categories: DeviceCategoryDefinition[];
  categoryRecords: InventoryCategoryRecord[];
  categoryItemCounts: Record<string, number>;
  totalItems: number;
  onSelect: (categoryId: 'all' | DeviceCategoryId) => void;
  className?: string;
}) {
  const activeMeta =
    activeCategory === 'all'
      ? null
      : categories.find((c) => c.id === activeCategory) ?? null;

  const activeVisual = activeMeta
    ? resolveDeviceCategoryVisual(activeMeta.id, categoryRecords)
    : null;
  const ActiveIcon = activeVisual?.Icon ?? Layers;

  const { open, setOpen, menuPos, triggerRef, menuRef, toggle } = usePortalMenu(
    300,
    Math.min((categories.length + 1) * 54 + 48, 390),
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Menu pilih kategori tabel"
        className={`inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          activeMeta
            ? 'border-blue-200 bg-blue-50/75 text-blue-800 hover:bg-blue-50 dark:border-sky-800/70 dark:bg-sky-950/45 dark:text-sky-200'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
        } ${className}`}
      >
        <ActiveIcon
          className={`h-3.5 w-3.5 shrink-0 ${
            activeVisual?.iconTone ?? 'text-slate-500 dark:text-slate-400'
          }`}
          aria-hidden="true"
        />
        <span className="max-w-[170px] truncate font-semibold">
          {activeMeta ? activeMeta.shortTitle : 'Semua Kategori'}
        </span>
        <span className="font-mono text-[11px] opacity-75 tabular-nums">
          {activeMeta ? (categoryItemCounts[activeMeta.id] ?? 0) : totalItems}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 opacity-60 transition-transform duration-150 ${
            open ? 'rotate-180 opacity-100' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {renderPortalPopover({
        open,
        menuPos,
        menuRef,
        ariaLabel: 'Daftar pilihan kategori tabel barang',
        children: (
          <>
            <div className="flex items-center justify-between border-b border-slate-100 px-2.5 py-1.5 dark:border-slate-800">
              <span className="font-display text-[10.5px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                Pilih Tabel Kategori
              </span>
              <span className="font-mono text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
                {categories.length} kategori
              </span>
            </div>
            <div className="mt-1 max-h-[330px] space-y-0.5 overflow-y-auto pr-0.5">
              <button
                type="button"
                role="option"
                aria-selected={activeCategory === 'all'}
                onClick={() => {
                  onSelect('all');
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                  activeCategory === 'all'
                    ? 'border-blue-200/90 bg-blue-50/85 text-blue-900 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-100'
                    : 'border-transparent text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold">Semua Barang</p>
                  <p className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                    Gabungan seluruh kategori inventaris
                  </p>
                </div>
                <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                  {totalItems}
                </span>
                {activeCategory === 'all' && (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white dark:bg-sky-500 dark:text-slate-950">
                    <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                  </span>
                )}
              </button>

              {categories.map((cat) => {
                const visual = resolveDeviceCategoryVisual(
                  cat.id,
                  categoryRecords,
                );
                const CatIcon = visual.Icon;
                const selected = activeCategory === cat.id;
                const count = categoryItemCounts[cat.id] ?? 0;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onSelect(cat.id);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-blue-200/90 bg-blue-50/85 text-blue-900 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-100'
                        : 'border-transparent text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${visual.surfaceTone}`}
                    >
                      <CatIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">
                        <span className="mr-1 font-mono text-[10.5px] opacity-65">
                          {cat.orderNumber}.
                        </span>
                        {cat.shortTitle}
                      </p>
                      <p className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                        Prefix {cat.qrPrefix} · {cat.description}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                      {count}
                    </span>
                    {selected && (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white dark:bg-sky-500 dark:text-slate-950">
                        <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        ),
      })}
    </>
  );
}

const PAPER_SIZE_OPTIONS: Array<{
  value: PrintPaperSize;
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  {
    value: 'a4',
    label: 'A4 Potret',
    shortLabel: 'A4',
    hint: '210 × 297 mm · Dokumen standar',
  },
  {
    value: 'a4-landscape',
    label: 'A4 Landscape',
    shortLabel: 'A4 Wide',
    hint: '297 × 210 mm · Optimal untuk tabel lebar',
  },
  {
    value: 'thermal-58',
    label: 'Thermal 58mm',
    shortLabel: '58mm',
    hint: 'Label & struk ringkas 58 mm',
  },
  {
    value: 'thermal-80',
    label: 'Thermal 80mm',
    shortLabel: '80mm',
    hint: 'Label & struk standar 80 mm',
  },
];

export function PrintPaperMenu({
  value,
  onChange,
  includeThermal = true,
  heightClass = 'h-8',
}: {
  value: PrintPaperSize;
  onChange: (next: PrintPaperSize) => void;
  includeThermal?: boolean;
  heightClass?: string;
}) {
  const visibleOptions = useMemo(
    () =>
      includeThermal
        ? PAPER_SIZE_OPTIONS
        : PAPER_SIZE_OPTIONS.filter(
            (opt) => opt.value === 'a4' || opt.value === 'a4-landscape',
          ),
    [includeThermal],
  );

  const activeOption =
    visibleOptions.find((opt) => opt.value === value) ?? visibleOptions[0];

  const { open, setOpen, menuPos, triggerRef, menuRef, toggle } = usePortalMenu(
    252,
    Math.min(visibleOptions.length * 52 + 48, 260),
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Pilih ukuran kertas cetak"
        className={`inline-flex ${heightClass} items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          open
            ? 'border-blue-500/50 bg-blue-50/70 text-blue-800 dark:border-sky-500/50 dark:bg-blue-950/50 dark:text-sky-200'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
        }`}
      >
        <FileText
          className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400"
          aria-hidden="true"
        />
        <span className="font-semibold">{activeOption.shortLabel}</span>
        <ChevronDown
          className={`h-3 w-3 shrink-0 opacity-60 transition-transform duration-150 ${
            open ? 'rotate-180 opacity-100' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {renderPortalPopover({
        open,
        menuPos,
        menuRef,
        ariaLabel: 'Pilihan ukuran kertas cetak',
        children: (
          <>
            <div className="flex items-center justify-between border-b border-slate-100 px-2.5 py-1.5 dark:border-slate-800">
              <span className="font-display text-[10.5px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                Ukuran Kertas Cetak
              </span>
            </div>
            <div className="mt-1 space-y-0.5">
              {visibleOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-blue-200/90 bg-blue-50/85 text-blue-900 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-100'
                        : 'border-transparent text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">
                        {opt.label}
                      </p>
                      <p className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                        {opt.hint}
                      </p>
                    </div>
                    {isSelected && (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white dark:bg-sky-500 dark:text-slate-950">
                        <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        ),
      })}
    </>
  );
}

const PAGE_SIZE_OPTIONS = [
  { value: 10, label: '10', hint: 'Ringkas' },
  { value: 25, label: '25', hint: 'Standar' },
  { value: 50, label: '50', hint: 'Banyak' },
  { value: 0, label: 'Semua', hint: 'Tampilkan seluruh unit' },
];

export function TablePageSizeMenu({
  value,
  onChange,
}: {
  value: number;
  onChange: (next: number) => void;
}) {
  const activeOption =
    PAGE_SIZE_OPTIONS.find((opt) => opt.value === value) ??
    PAGE_SIZE_OPTIONS[1];

  const { open, setOpen, menuPos, triggerRef, menuRef, toggle } = usePortalMenu(
    188,
    220,
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Pilih jumlah baris per halaman"
        className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
      >
        <ListFilter className="h-3 w-3 text-slate-400" aria-hidden="true" />
        <span className="font-mono tabular-nums">{activeOption.label}</span>
        <ChevronDown
          className={`h-3 w-3 opacity-60 transition-transform duration-150 ${
            open ? 'rotate-180 opacity-100' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {renderPortalPopover({
        open,
        menuPos,
        menuRef,
        ariaLabel: 'Jumlah baris per halaman',
        children: (
          <>
            <div className="flex items-center justify-between border-b border-slate-100 px-2.5 py-1.5 dark:border-slate-800">
              <span className="font-display text-[10.5px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                Baris per Halaman
              </span>
              <Clock className="h-3 w-3 text-slate-400" aria-hidden="true" />
            </div>
            <div className="mt-1 space-y-0.5">
              {PAGE_SIZE_OPTIONS.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-blue-200/90 bg-blue-50/85 text-blue-900 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-100'
                        : 'border-transparent text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-semibold tabular-nums">
                        {opt.label}
                      </span>
                      <span className="ml-2 text-[10.5px] text-slate-500 dark:text-slate-400">
                        {opt.hint}
                      </span>
                    </div>
                    {isSelected && (
                      <Check
                        className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-sky-400"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </>
        ),
      })}
    </>
  );
}
