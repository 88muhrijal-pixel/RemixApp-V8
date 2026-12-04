import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, Package, MapPin, X } from 'lucide-react';
import { getDisplayKodeBarang, type InventoryItem } from '../types/inventory';

interface FloatingPortalPos {
  top: number;
  left: number;
  width: number;
  openUpward: boolean;
  inheritUppercase: boolean;
}

function useFloatingDropdown(
  minWidth: number,
  estimatedHeight: number,
  align: 'left' | 'right' = 'left',
  matchTriggerWidth = false,
) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<FloatingPortalPos | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const updatePos = useCallback(() => {
    const el = containerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const maxViewportW = Math.max(200, window.innerWidth - 24);
    const width = matchTriggerWidth
      ? Math.min(rect.width, maxViewportW)
      : Math.min(Math.max(minWidth, rect.width), maxViewportW);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
    const desiredLeft = align === 'right' ? rect.right - width : rect.left;
    const maxLeft = Math.max(12, window.innerWidth - width - 12);
    const left = Math.min(Math.max(12, desiredLeft), maxLeft);
    const top = openUpward
      ? Math.max(12, rect.top - 6)
      : Math.min(window.innerHeight - 12, rect.bottom + 6);
    const inheritUppercase = el.closest('.uppercase') !== null;
    setPos({ top, left, width, openUpward, inheritUppercase });
  }, [minWidth, estimatedHeight, align, matchTriggerWidth]);

  useEffect(() => {
    if (!open) return;
    updatePos();

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (
        containerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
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
      updatePos();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, updatePos]);

  return { open, setOpen, pos, containerRef, menuRef, updatePos };
}

export interface SelectMenuOption {
  value: string;
  label: string;
  description?: string;
  meta?: string;
}

interface CustomSelectMenuProps {
  value: string;
  onChange: (nextValue: string) => void;
  options: SelectMenuOption[];
  placeholder?: string;
  prefixLabel?: string;
  icon?: React.ReactNode;
  ariaLabel?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  disabled?: boolean;
  align?: 'left' | 'right';
}

export const CustomSelectMenu: React.FC<CustomSelectMenuProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Pilih opsi...',
  prefixLabel,
  icon,
  ariaLabel,
  searchable = false,
  searchPlaceholder = 'Cari pilihan...',
  size = 'sm',
  fullWidth = false,
  disabled = false,
  align = 'left',
}) => {
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const { open, setOpen, pos, containerRef, menuRef } = useFloatingDropdown(
    220,
    searchable ? 310 : 250,
    align,
  );

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    if (!searchable || !query.trim()) return options;
    const q = query.trim().toLowerCase();
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.description && opt.description.toLowerCase().includes(q)) ||
        (opt.meta && opt.meta.toLowerCase().includes(q)),
    );
  }, [options, searchable, query]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    let focusTimer: number | null = null;
    if (searchable) {
      focusTimer = window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 30);
    }
    return () => {
      if (focusTimer !== null) {
        window.clearTimeout(focusTimer);
      }
    };
  }, [open, searchable]);

  const heightClass = size === 'md' ? 'min-h-[42px] px-3.5 text-sm' : 'min-h-[38px] px-3 text-xs';

  return (
    <div
      ref={containerRef}
      className={`relative ${fullWidth ? 'w-full' : 'inline-block max-w-full'}`}
    >
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || prefixLabel || placeholder}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center justify-between gap-2 rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 ${heightClass} ${
          fullWidth ? 'w-full' : 'min-w-[140px]'
        } ${
          open
            ? 'border-emerald-500 bg-white text-slate-900 ring-2 ring-emerald-500/15 dark:border-emerald-500 dark:bg-slate-900 dark:text-white'
            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800'
        }`}
      >
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          {icon && (
            <span className="shrink-0 text-slate-400 dark:text-slate-500">
              {icon}
            </span>
          )}
          {prefixLabel && (
            <span className="shrink-0 text-slate-400 dark:text-slate-500">
              {prefixLabel}:
            </span>
          )}
          <span className="truncate font-medium text-slate-900 dark:text-slate-100">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 ${
            open ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''
          }`}
        />
      </button>

      {open &&
        pos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              width: pos.width,
              transform: pos.openUpward ? 'translateY(-100%)' : undefined,
              zIndex: 90,
            }}
            className={`overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900 ${
              pos.inheritUppercase ? 'uppercase' : ''
            }`}
          >
          {searchable && (
            <div className="border-b border-slate-100 p-2 dark:border-slate-800">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="min-h-[34px] w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          )}

          <div className="max-h-60 overflow-y-auto p-1">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-400">
                Tidak ada opsi yang cocok.
              </div>
            ) : (
              filteredOptions.map((opt) => {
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
                    className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-emerald-50 font-semibold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'text-slate-700 hover:bg-slate-100/80 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{opt.label}</div>
                      {opt.description && (
                        <div className="mt-0.5 truncate text-[11px] font-normal text-slate-500 dark:text-slate-400">
                          {opt.description}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {opt.meta && (
                        <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                          {opt.meta}
                        </span>
                      )}
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
};

interface CustomMultiSelectMenuProps {
  values: string[];
  onChange: (nextValues: string[]) => void;
  options: SelectMenuOption[];
  allLabel?: string;
  allMeta?: string;
  prefixLabel?: string;
  icon?: React.ReactNode;
  ariaLabel?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  disabled?: boolean;
  align?: 'left' | 'right';
}

export const CustomMultiSelectMenu: React.FC<CustomMultiSelectMenuProps> = ({
  values,
  onChange,
  options,
  allLabel = 'Semua Kategori',
  allMeta,
  prefixLabel,
  icon,
  ariaLabel,
  searchable = false,
  searchPlaceholder = 'Cari pilihan...',
  size = 'sm',
  fullWidth = false,
  disabled = false,
  align = 'left',
}) => {
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const { open, setOpen, pos, containerRef, menuRef } = useFloatingDropdown(
    235,
    searchable ? 340 : 285,
    align,
  );

  const selectedOptions = useMemo(
    () => options.filter((opt) => values.includes(opt.value)),
    [options, values],
  );

  const summaryLabel = useMemo(() => {
    if (selectedOptions.length === 0) return allLabel;
    if (selectedOptions.length === 1) return selectedOptions[0].label;
    const joined = selectedOptions.map((o) => o.label).join(', ');
    if (joined.length <= 24) return joined;
    return `${selectedOptions.length} Kategori Dipilih`;
  }, [selectedOptions, allLabel]);

  const filteredOptions = useMemo(() => {
    if (!searchable || !query.trim()) return options;
    const q = query.trim().toLowerCase();
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.description && opt.description.toLowerCase().includes(q)) ||
        (opt.meta && opt.meta.toLowerCase().includes(q)),
    );
  }, [options, searchable, query]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    let focusTimer: number | null = null;
    if (searchable) {
      focusTimer = window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 30);
    }
    return () => {
      if (focusTimer !== null) {
        window.clearTimeout(focusTimer);
      }
    };
  }, [open, searchable]);

  const heightClass = size === 'md' ? 'min-h-[42px] px-3.5 text-sm' : 'min-h-[38px] px-3 text-xs';
  const hasSelection = values.length > 0;

  const toggleOption = (optValue: string) => {
    if (values.includes(optValue)) {
      onChange(values.filter((v) => v !== optValue));
    } else {
      onChange([...values, optValue]);
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative ${fullWidth ? 'w-full' : 'inline-block max-w-full'}`}
    >
      <button
        type="button"
        disabled={disabled}
        title={
          hasSelection
            ? selectedOptions.map((o) => o.label).join(', ')
            : allLabel
        }
        aria-label={ariaLabel || prefixLabel || allLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center justify-between gap-2 rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${heightClass} ${
          fullWidth ? 'w-full' : 'min-w-[155px]'
        } ${
          open || hasSelection
            ? 'border-emerald-500/80 bg-emerald-50/50 text-slate-900 ring-1 ring-emerald-500/15 dark:border-emerald-500 dark:bg-emerald-950/35 dark:text-white'
            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800'
        }`}
      >
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          {icon && (
            <span className="shrink-0 text-slate-400 dark:text-slate-500">
              {icon}
            </span>
          )}
          {prefixLabel && (
            <span className="shrink-0 text-slate-400 dark:text-slate-500">
              {prefixLabel}:
            </span>
          )}
          <span className="truncate font-medium text-slate-900 dark:text-slate-100">
            {summaryLabel}
          </span>
          {selectedOptions.length > 1 && (
            <span className="inline-flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded bg-emerald-600 px-1 font-mono text-[10px] font-bold text-white tabular-nums dark:bg-emerald-500 dark:text-slate-950">
              {selectedOptions.length}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 ${
            open ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''
          }`}
        />
      </button>

      {open &&
        pos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              width: pos.width,
              transform: pos.openUpward ? 'translateY(-100%)' : undefined,
              zIndex: 90,
            }}
            className={`overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900 ${
              pos.inheritUppercase ? 'uppercase' : ''
            }`}
          >
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-1.5 dark:border-slate-800">
            <span className="text-[10.5px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
              Pilih Multi Kategori
            </span>
            {hasSelection ? (
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-[11px] font-semibold text-emerald-600 hover:underline dark:text-emerald-400 cursor-pointer"
              >
                Reset ({values.length})
              </button>
            ) : (
              <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                Multi-pilih
              </span>
            )}
          </div>

          {searchable && (
            <div className="border-b border-slate-100 p-2 dark:border-slate-800">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="min-h-[34px] w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          )}

          <div className="max-h-60 overflow-y-auto p-1 space-y-0.5">
            {!query.trim() && (
              <button
                type="button"
                role="option"
                aria-selected={!hasSelection}
                onClick={() => {
                  onChange([]);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                  !hasSelection
                    ? 'bg-emerald-50 font-semibold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'text-slate-700 hover:bg-slate-100/80 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                      !hasSelection
                        ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                        : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                    }`}
                  >
                    {!hasSelection && <Check className="h-3 w-3 stroke-[2.75]" />}
                  </span>
                  <span className="truncate">{allLabel}</span>
                </span>
                {allMeta && (
                  <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                    {allMeta}
                  </span>
                )}
              </button>
            )}

            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-400">
                Tidak ada opsi yang cocok.
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = values.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => toggleOption(opt.value)}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50 font-semibold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'text-slate-700 hover:bg-slate-100/80 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                            : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                        }`}
                      >
                        {isSelected && <Check className="h-3 w-3 stroke-[2.75]" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate">{opt.label}</div>
                        {opt.description && (
                          <div className="mt-0.5 truncate text-[11px] font-normal text-slate-500 dark:text-slate-400">
                            {opt.description}
                          </div>
                        )}
                      </div>
                    </div>

                    {opt.meta && (
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                        {opt.meta}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
};

interface SearchableAssetSelectProps {
  items: InventoryItem[];
  selectedItemId: string;
  onSelect: (itemId: string) => void;
  getCategoryLabel: (item: InventoryItem) => string;
  placeholder?: string;
  emptyMessage?: string;
}

export const SearchableAssetSelect: React.FC<SearchableAssetSelectProps> = ({
  items,
  selectedItemId,
  onSelect,
  getCategoryLabel,
  placeholder = 'Pilih aset barang dari master...',
  emptyMessage = 'Tidak ada barang yang tersedia pada filter ini.',
}) => {
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement | null>(null);
  const { open, setOpen, pos, containerRef, menuRef } = useFloatingDropdown(
    280,
    330,
    'left',
    true,
  );

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedItemId) || null,
    [items, selectedItemId],
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((it) => {
      const cat = getCategoryLabel(it).toLowerCase();
      return (
        it.namaBarang.toLowerCase().includes(q) ||
        (it.modelBarang || '').toLowerCase().includes(q) ||
        getDisplayKodeBarang(it).toLowerCase().includes(q) ||
        (it.snBarang || '').toLowerCase().includes(q) ||
        (it.pengguna || '').toLowerCase().includes(q) ||
        cat.includes(q)
      );
    });
  }, [items, query, getCategoryLabel]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const focusTimer = window.setTimeout(() => {
      searchRef.current?.focus();
    }, 30);
    return () => {
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg border px-3.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 ${
          open
            ? 'border-emerald-500 bg-white ring-2 ring-emerald-500/15 dark:border-emerald-500 dark:bg-slate-900'
            : 'border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800/80 dark:hover:border-slate-600 dark:hover:bg-slate-800'
        }`}
      >
        {selectedItem ? (
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
              {selectedItem.gambar ? (
                <img
                  src={selectedItem.gambar}
                  alt={selectedItem.namaBarang}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <Package className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                {selectedItem.namaBarang}
              </div>
              <div className="flex items-center gap-1.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                <span>{getCategoryLabel(selectedItem)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {getDisplayKodeBarang(selectedItem) || selectedItem.snBarang}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{selectedItem.pengguna || 'Gudang Utama'}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Package className="h-4 w-4 shrink-0" />
            <span>{placeholder}</span>
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1.5">
          {selectedItem && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Hapus pilihan barang"
              onClick={(e) => {
                e.stopPropagation();
                onSelect('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                  e.preventDefault();
                  onSelect('');
                }
              }}
              className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-slate-400 transition-transform duration-150 ${
              open ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''
            }`}
          />
        </div>
      </button>

      {open &&
        pos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              width: pos.width,
              transform: pos.openUpward ? 'translateY(-100%)' : undefined,
              zIndex: 90,
            }}
            className={`overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900 ${
              pos.inheritUppercase ? 'uppercase' : ''
            }`}
          >
          <div className="border-b border-slate-100 p-2.5 dark:border-slate-800">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama barang, SN, kode, kategori, atau lokasi..."
                className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto p-1.5">
            {filteredItems.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-400">
                {emptyMessage}
              </div>
            ) : (
              filteredItems.map((it) => {
                const isSelected = it.id === selectedItemId;
                const catLabel = getCategoryLabel(it);
                return (
                  <button
                    key={it.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onSelect(it.id);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-emerald-50 dark:bg-emerald-950/50'
                        : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                        {it.gambar ? (
                          <img
                            src={it.gambar}
                            alt={it.namaBarang}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Package className="h-4 w-4 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`truncate text-xs font-semibold ${
                            isSelected
                              ? 'text-emerald-900 dark:text-emerald-300'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {it.namaBarang}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span>{catLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {getDisplayKodeBarang(it) || it.snBarang}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="h-2.5 w-2.5" />
                            <span>{it.pengguna || 'Gudang Utama'}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    {isSelected && (
                      <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
};
