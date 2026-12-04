import { useMemo } from 'react';
import { AlertTriangle, ArrowRight, Table2 } from 'lucide-react';
import {
  getDisplayKodeBarang,
  type InventoryFormInput,
  type InventoryItem,
  type InventoryStatusRecord,
} from '../types/inventory';
import {
  getDeviceCategoryById,
  matchItemToDeviceCategory,
  type DeviceCategoryId,
} from '../utils/deviceCatalog';
import {
  DEFAULT_APP_MENU_CONTROLS,
  type AppMenuControlsConfig,
} from '../utils/appMenuControls';
import { AssetImage } from './AssetImage';
import { useCategoryDefinitions } from './CategoryContext';
import {
  InventoryFormContent,
  type InventoryModelTemplate,
} from './InventoryFormModal';
import { StatusIndicator } from './StatusIndicator';
import { resolveDeviceCategoryVisual } from './TableMenuControls';

interface InputBarangViewProps {
  items: InventoryItem[];
  selectedCategoryId: DeviceCategoryId;
  onSelectCategory: (categoryId: DeviceCategoryId) => void;
  statusRecords?: InventoryStatusRecord[];
  isAdmin?: boolean;
  canCreate: boolean;
  allowedCreateCategoryIds?: string[];
  allowedViewCategoryIds?: string[];
  appMenuControls?: AppMenuControlsConfig;
  recentlyCreatedSn?: string | null;
  recentlyCreatedItemId?: string | null;
  onCreateItem: (
    data: InventoryFormInput,
    meta?: { keepAddingSameModel?: boolean },
  ) => Promise<void>;
  onOpenItemDetail: (item: InventoryItem) => void;
  onOpenCategoryTable: (categoryId: DeviceCategoryId) => void;
}

export function InputBarangView({
  items,
  selectedCategoryId,
  onSelectCategory,
  isAdmin,
  canCreate,
  allowedCreateCategoryIds,
  allowedViewCategoryIds,
  appMenuControls,
  recentlyCreatedSn,
  recentlyCreatedItemId,
  onCreateItem,
  onOpenItemDetail,
  onOpenCategoryTable,
}: InputBarangViewProps) {
  const controls = appMenuControls ?? DEFAULT_APP_MENU_CONTROLS;
  const { activeCategories, records: categoryRecords } = useCategoryDefinitions();

  const selectableCategories = useMemo(() => {
    if (!allowedCreateCategoryIds) return activeCategories;
    const allowedSet = new Set(allowedCreateCategoryIds);
    const filtered = activeCategories.filter((c) => allowedSet.has(c.id));
    if (filtered.length > 0) return filtered;
    if (allowedViewCategoryIds) {
      const viewSet = new Set(allowedViewCategoryIds);
      return activeCategories.filter((c) => viewSet.has(c.id));
    }
    return [];
  }, [activeCategories, allowedCreateCategoryIds, allowedViewCategoryIds]);

  const effectiveSelectedCategoryId = useMemo(() => {
    if (selectableCategories.some((c) => c.id === selectedCategoryId)) {
      return selectedCategoryId;
    }
    return selectableCategories[0]?.id ?? selectedCategoryId;
  }, [selectableCategories, selectedCategoryId]);

  const category = useMemo(
    () => getDeviceCategoryById(effectiveSelectedCategoryId, activeCategories),
    [effectiveSelectedCategoryId, activeCategories],
  );

  const canCreateInCategory = useMemo(() => {
    if (!canCreate) return false;
    if (!allowedCreateCategoryIds) return true;
    return allowedCreateCategoryIds.includes(category.id);
  }, [canCreate, allowedCreateCategoryIds, category.id]);

  // Memoize strictly by category ID & default name so Firestore item snapshots
  // never trigger a form reset while the operator is typing.
  const categoryTemplate = useMemo<InventoryModelTemplate>(
    () => ({
      namaBarang: category.defaultNamaBarang,
      modelBarang: '',
      statusBarang: 'Tersedia',
      isCategoryPreset: true,
      categoryId: category.id,
    }),
    [category.id, category.defaultNamaBarang],
  );

  const categoryStats = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cat of activeCategories) {
      counts[cat.id] = 0;
    }
    for (const item of items) {
      const matched = matchItemToDeviceCategory(item, activeCategories);
      if (matched) {
        counts[matched] = (counts[matched] ?? 0) + 1;
      }
    }
    return counts;
  }, [items, activeCategories]);

  const recentCategoryItems = useMemo(() => {
    return items
      .filter(
        (item) =>
          matchItemToDeviceCategory(item, activeCategories) === category.id,
      )
      .slice(0, 5);
  }, [items, activeCategories, category.id]);

  return (
    <div className="space-y-5">
      {/* Category Selector Bar & Permission Notice (no duplicate page heading) */}
      {(controls.inputShowCategoryCards || controls.inputShowViewTableLink || !canCreateInCategory) && (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          {(controls.inputShowCategoryCards || controls.inputShowViewTableLink) && (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Pilih Kategori Perangkat
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pilih jenis perangkat untuk mengisi kode barang, saran model, dan awalan QR secara otomatis.
                </p>
              </div>

              {controls.inputShowViewTableLink && (
                <button
                  type="button"
                  onClick={() => onOpenCategoryTable(category.id)}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-700 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-700 dark:hover:bg-sky-950/50 dark:hover:text-sky-300 cursor-pointer"
                >
                  <Table2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Lihat Tabel {category.shortTitle}</span>
                </button>
              )}
            </div>
          )}

          {controls.inputShowCategoryCards && (
            <div
              role="tablist"
              aria-label="Pilih kategori perangkat input barang"
              className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5"
            >
              {selectableCategories.map((cat) => {
                const isSelected = cat.id === category.id;
                const totalUnits = categoryStats[cat.id] ?? 0;
                const visual = resolveDeviceCategoryVisual(
                  cat.id,
                  categoryRecords,
                );
                const CatIcon = visual.Icon;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => onSelectCategory(cat.id)}
                    className={`group flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/90 text-blue-950 shadow-xs ring-1 ring-blue-600/20 dark:border-sky-500 dark:bg-sky-950/50 dark:text-white dark:ring-sky-500/25'
                        : 'border-slate-200 bg-slate-50/60 text-slate-700 hover:border-slate-300 hover:bg-slate-100/80 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                          isSelected
                            ? visual.surfaceTone
                            : 'border-slate-200/80 bg-white text-slate-500 group-hover:text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                        }`}
                      >
                        <CatIcon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <span
                          className={`block font-mono text-[10px] font-bold tracking-wider uppercase ${
                            isSelected
                              ? 'text-blue-700 dark:text-sky-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {cat.orderNumber} · {cat.qrPrefix}
                        </span>
                        <span className="mt-0.5 block truncate text-xs font-semibold">
                          {cat.shortTitle}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                        isSelected
                          ? 'bg-blue-600 text-white dark:bg-sky-500 dark:text-slate-950'
                          : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
                      }`}
                    >
                      {totalUnits}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {!canCreateInCategory && (
            <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <p>
                <strong>Izin Tambah Terbatas:</strong>{' '}
                {!canCreate
                  ? 'Level akun Anda saat ini tidak memiliki izin untuk menambah data barang baru.'
                  : allowedCreateCategoryIds && allowedCreateCategoryIds.length === 0
                    ? 'Akun Anda belum diizinkan menambah barang pada kategori mana pun.'
                    : `Akun Anda tidak memiliki izin tambah barang pada kategori ${category.shortTitle}.`}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Unified Form (hide duplicate quick-picker when category tabs above are visible) */}
      <InventoryFormContent
        variant="page"
        idPrefix="page-"
        active={true}
        templateItem={categoryTemplate}
        existingItems={items}
        isAdmin={isAdmin}
        canCreate={canCreateInCategory}
        allowedCategoryIds={allowedCreateCategoryIds}
        appMenuControls={controls}
        hideCategoryQuickPicker={controls.inputShowCategoryCards}
        onSelectCategory={onSelectCategory}
        onSubmit={onCreateItem}
      />

      {/* Recent Units Registered in Active Category */}
      {controls.inputShowRecentItems && (
        <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          {(() => {
            const catVisual = resolveDeviceCategoryVisual(
              category.id,
              categoryRecords,
            );
            const CatIcon = catVisual.Icon;
            return (
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 px-4 py-3.5 sm:px-5 dark:border-slate-800">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${catVisual.surfaceTone}`}
                  >
                    <CatIcon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                        Terbaru · {category.shortTitle}
                      </h2>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        · {categoryStats[category.id] ?? 0} unit
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      Unit terakhir yang tercatat untuk kategori {category.defaultNamaBarang}.
                    </p>
                  </div>
                </div>

                {!controls.inputShowViewTableLink && (
                  <button
                    type="button"
                    onClick={() => onOpenCategoryTable(category.id)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-50/70 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-sky-400 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <span>Buka Tabel {category.qrPrefix}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })()}

          {recentCategoryItems.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Belum ada unit {category.shortTitle} terdaftar. Gunakan formulir di atas untuk menambahkan unit pertama.
            </div>
          ) : (
            <div className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-2 lg:grid-cols-3 lg:divide-x lg:divide-y-0 dark:divide-slate-800">
              {recentCategoryItems.map((item) => {
                const isRecent = Boolean(
                  (recentlyCreatedItemId && item.id === recentlyCreatedItemId) ||
                  (recentlyCreatedSn &&
                    item.snBarang.trim().toLowerCase() === recentlyCreatedSn),
                );
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenItemDetail(item)}
                    className={`flex flex-col justify-between gap-2.5 px-4 py-3.5 text-left transition-colors sm:px-5 cursor-pointer ${
                      isRecent
                        ? 'row-new-highlight-5s bg-emerald-50/80 ring-1 ring-inset ring-emerald-400/60 dark:bg-emerald-950/40 dark:ring-emerald-500/50'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <AssetImage
                          src={item.gambar}
                          alt={item.namaBarang}
                          className="h-10 w-10 shrink-0 rounded-xl border border-slate-200/80 dark:border-slate-700"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                              {getDisplayKodeBarang(item)
                                ? `${getDisplayKodeBarang(item)} · ${item.modelBarang || item.namaBarang}`
                                : item.modelBarang || item.namaBarang}
                            </p>
                            {isRecent && (
                              <span
                                title="Barang baru ditambahkan ke tabel (disorot 5 detik)"
                                className="no-print inline-flex items-center gap-1 shrink-0 rounded-md bg-emerald-600 px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wide text-white uppercase shadow-xs dark:bg-emerald-500 dark:text-slate-950"
                              >
                                <span className="relative flex h-1.5 w-1.5">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white dark:bg-slate-950"></span>
                                </span>
                                Baru
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                            {item.snBarang} · {item.tanggal}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11.5px]">
                      <StatusIndicator status={item.statusBarang} />
                      <span className="truncate text-slate-500 dark:text-slate-400">
                        {item.pengguna || 'Belum ditugaskan'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
