export type BuiltinDashboardWidgetId =
  | 'clock-date'
  | 'kpi-summary'
  | 'device-categories'
  | 'monthly-report'
  | 'device-input'
  | 'status-pie'
  | 'trend-chart'
  | 'recent-items'
  | 'recent-logs'
  | 'attention-assets'
  | 'asset-holders';

export type DashboardWidgetId = BuiltinDashboardWidgetId | (string & {});

export type DashboardKpiId = 'total' | 'tersedia' | 'digunakan' | 'perhatian';

export type DashboardWidgetSpan = 'full' | 'half';

export type DashboardWidgetCategory =
  | 'ringkasan'
  | 'analitik'
  | 'aktivitas'
  | 'laporan'
  | 'lainnya';

export interface DashboardWidgetConfig {
  id: DashboardWidgetId;
  visible: boolean;
  span: DashboardWidgetSpan;
}

export interface DashboardLayoutConfig {
  widgets: DashboardWidgetConfig[];
  visibleKpis: DashboardKpiId[];
}

export interface DashboardWidgetMeta {
  id: DashboardWidgetId;
  title: string;
  description: string;
  defaultSpan: DashboardWidgetSpan;
  defaultVisible?: boolean;
  category?: DashboardWidgetCategory;
  /** Optional anchor widget ID so newly introduced views appear right after a related panel */
  insertAfter?: DashboardWidgetId;
  /** Deprecated legacy widgets kept only for backward-compatibility and hidden from settings UI */
  deprecated?: boolean;
}

export const BUILTIN_DASHBOARD_WIDGET_DEFINITIONS: readonly DashboardWidgetMeta[] = [
  {
    id: 'clock-date',
    title: 'Jam & Tanggal',
    description: 'Jam real-time, tanggal lengkap, kalender pekan ini, dan zona waktu.',
    defaultSpan: 'full',
    defaultVisible: true,
    category: 'ringkasan',
  },
  {
    id: 'kpi-summary',
    title: 'Kartu Statistik KPI',
    description: 'Ringkasan angka total barang, tersedia, digunakan, dan perlu perhatian.',
    defaultSpan: 'full',
    defaultVisible: true,
    category: 'ringkasan',
    insertAfter: 'clock-date',
  },
  {
    id: 'device-categories',
    title: 'Jumlah Barang per Perangkat',
    description: 'Statistik jumlah unit Radio Handy Talky, Radio RIG, HHT, Pageer, dan VMT beserta akses cepat tabel.',
    defaultSpan: 'full',
    defaultVisible: true,
    category: 'ringkasan',
    insertAfter: 'kpi-summary',
  },
  {
    id: 'monthly-report',
    title: 'Laporan Bulanan Otomatis PDF',
    description: 'Ringkasan inventaris bulan berjalan, pratinjau jadwal, dan unduh PDF bulanan otomatis.',
    defaultSpan: 'full',
    defaultVisible: true,
    category: 'laporan',
    insertAfter: 'device-categories',
  },
  {
    id: 'device-input',
    title: 'Menu Input Barang Perangkat',
    description: 'Akses cepat 5 kategori perangkat (Radio HT, Radio RIG, HHT, Pager, VMT).',
    defaultSpan: 'full',
    defaultVisible: false,
    category: 'ringkasan',
    insertAfter: 'kpi-summary',
    deprecated: true,
  },
  {
    id: 'status-pie',
    title: 'Komposisi Status Barang',
    description: 'Diagram lingkaran proporsi kondisi dan status seluruh aset.',
    defaultSpan: 'full',
    defaultVisible: true,
    category: 'analitik',
    insertAfter: 'monthly-report',
  },
  {
    id: 'trend-chart',
    title: 'Tren & Pergerakan Inventaris',
    description: 'Grafik pertumbuhan jumlah aset dan aktivitas mutasi dari waktu ke waktu.',
    defaultSpan: 'full',
    defaultVisible: true,
    category: 'analitik',
    insertAfter: 'status-pie',
  },
  {
    id: 'recent-items',
    title: 'Barang Terbaru',
    description: 'Daftar aset yang paling terakhir ditambahkan atau diperbarui.',
    defaultSpan: 'half',
    defaultVisible: true,
    category: 'aktivitas',
    insertAfter: 'trend-chart',
  },
  {
    id: 'recent-logs',
    title: 'Riwayat Log Terbaru',
    description: 'Catatan aktivitas perubahan status, pengguna, dan data aset terkini.',
    defaultSpan: 'half',
    defaultVisible: true,
    category: 'aktivitas',
    insertAfter: 'recent-items',
  },
  {
    id: 'attention-assets',
    title: 'Aset Perlu Perhatian',
    description: 'Daftar cepat aset berstatus Perbaikan, Rusak, atau Hilang.',
    defaultSpan: 'half',
    defaultVisible: false,
    category: 'aktivitas',
    insertAfter: 'recent-logs',
  },
  {
    id: 'asset-holders',
    title: 'Distribusi Pemegang Aset',
    description: 'Ringkasan pengguna/divisi dengan jumlah unit aset terbanyak.',
    defaultSpan: 'half',
    defaultVisible: false,
    category: 'analitik',
    insertAfter: 'attention-assets',
  },
];

const widgetRegistryMap = new Map<string, DashboardWidgetMeta>(
  BUILTIN_DASHBOARD_WIDGET_DEFINITIONS.map((def) => [def.id, { ...def }]),
);

const registryListeners = new Set<() => void>();
const persistedListeners = new Set<() => void>();
let lastPersistedWidgetIdSet: Set<string> | null = null;

function notifyRegistryListeners() {
  for (const listener of registryListeners) {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  }
}

function notifyPersistedListeners() {
  for (const listener of persistedListeners) {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  }
}

export const CATEGORY_WIDGET_PREFIX = 'cat-';
export const MAX_DYNAMIC_CATEGORY_DASHBOARD_WIDGETS = 13;

export function isValidDashboardWidgetId(id: string): boolean {
  return (
    typeof id === 'string' &&
    id.length >= 2 &&
    id.length <= 48 &&
    /^[a-z0-9-]+$/.test(id)
  );
}

export function buildCategoryDashboardWidgetId(slug: string): DashboardWidgetId {
  const clean = slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${CATEGORY_WIDGET_PREFIX}${clean || 'custom'}`;
}

export function formatFallbackWidgetTitle(id: string): string {
  return id
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function getRegisteredDashboardWidgetMetaList(): DashboardWidgetMeta[] {
  return Array.from(widgetRegistryMap.values()).map((meta) => ({ ...meta }));
}

export function getActiveDashboardWidgetMetaList(): DashboardWidgetMeta[] {
  return Array.from(widgetRegistryMap.values())
    .filter((meta) => !meta.deprecated)
    .map((meta) => ({ ...meta }));
}

export function isDeprecatedDashboardWidget(id: DashboardWidgetId): boolean {
  return Boolean(widgetRegistryMap.get(id)?.deprecated);
}

export function getDashboardWidgetMeta(
  id: DashboardWidgetId,
): DashboardWidgetMeta {
  const found = widgetRegistryMap.get(id);
  if (found) return found;
  return {
    id,
    title: formatFallbackWidgetTitle(id) || 'Panel Dashboard',
    description: 'Tampilan dashboard tambahan yang terdaftar otomatis.',
    defaultSpan: 'full',
    defaultVisible: true,
    category: 'lainnya',
  };
}

/**
 * Registers or updates one or more dashboard views in the global layout registry.
 * Any newly added view registered here will automatically appear in both the
 * Dashboard panel selector and the Admin Tata Letak Dashboard settings menu.
 */
export function registerDashboardWidgets(
  definitions: readonly DashboardWidgetMeta[],
): boolean {
  let changed = false;
  for (const rawDef of definitions) {
    const cleanId = String(rawDef.id ?? '').trim().toLowerCase();
    if (!isValidDashboardWidgetId(cleanId)) continue;
    const normalizedMeta: DashboardWidgetMeta = {
      id: cleanId,
      title: rawDef.title.trim() || formatFallbackWidgetTitle(cleanId),
      description:
        rawDef.description.trim() ||
        'Panel tampilan dashboard yang dapat diatur posisi dan visibilitasnya.',
      defaultSpan: rawDef.defaultSpan === 'half' ? 'half' : 'full',
      defaultVisible:
        rawDef.deprecated === true ? false : rawDef.defaultVisible !== false,
      category: rawDef.category ?? 'lainnya',
      insertAfter: rawDef.insertAfter,
      deprecated: Boolean(rawDef.deprecated),
    };

    const existing = widgetRegistryMap.get(cleanId);
    if (
      !existing ||
      existing.title !== normalizedMeta.title ||
      existing.description !== normalizedMeta.description ||
      existing.defaultSpan !== normalizedMeta.defaultSpan ||
      existing.defaultVisible !== normalizedMeta.defaultVisible ||
      existing.category !== normalizedMeta.category ||
      existing.insertAfter !== normalizedMeta.insertAfter ||
      Boolean(existing.deprecated) !== Boolean(normalizedMeta.deprecated)
    ) {
      widgetRegistryMap.set(cleanId, normalizedMeta);
      changed = true;
    }
  }

  if (changed) {
    syncLegacyExports();
    notifyRegistryListeners();
  }
  return changed;
}

export function registerDashboardWidget(
  definition: DashboardWidgetMeta,
): boolean {
  return registerDashboardWidgets([definition]);
}

export function syncDynamicDashboardWidgetsByPrefix(
  prefix: string,
  definitions: readonly DashboardWidgetMeta[],
): boolean {
  const cleanPrefix = prefix.trim().toLowerCase();
  const nextById = new Map<string, DashboardWidgetMeta>();

  for (const rawDef of definitions) {
    const cleanId = String(rawDef.id ?? '').trim().toLowerCase();
    if (!cleanId.startsWith(cleanPrefix) || !isValidDashboardWidgetId(cleanId)) {
      continue;
    }
    nextById.set(cleanId, {
      id: cleanId,
      title: rawDef.title.trim() || formatFallbackWidgetTitle(cleanId),
      description:
        rawDef.description.trim() ||
        'Panel tampilan kategori barang yang terdaftar otomatis di dashboard.',
      defaultSpan: rawDef.defaultSpan === 'half' ? 'half' : 'full',
      defaultVisible:
        rawDef.deprecated === true ? false : rawDef.defaultVisible !== false,
      category: rawDef.category ?? 'ringkasan',
      insertAfter: rawDef.insertAfter,
      deprecated: Boolean(rawDef.deprecated),
    });
  }

  let changed = false;

  for (const existingId of Array.from(widgetRegistryMap.keys())) {
    if (existingId.startsWith(cleanPrefix) && !nextById.has(existingId)) {
      widgetRegistryMap.delete(existingId);
      changed = true;
    }
  }

  for (const [cleanId, normalizedMeta] of nextById.entries()) {
    const existing = widgetRegistryMap.get(cleanId);
    if (
      !existing ||
      existing.title !== normalizedMeta.title ||
      existing.description !== normalizedMeta.description ||
      existing.defaultSpan !== normalizedMeta.defaultSpan ||
      existing.defaultVisible !== normalizedMeta.defaultVisible ||
      existing.category !== normalizedMeta.category ||
      existing.insertAfter !== normalizedMeta.insertAfter ||
      Boolean(existing.deprecated) !== Boolean(normalizedMeta.deprecated)
    ) {
      widgetRegistryMap.set(cleanId, normalizedMeta);
      changed = true;
    }
  }

  if (changed) {
    syncLegacyExports();
    notifyRegistryListeners();
  }
  return changed;
}

export function subscribeDashboardWidgetRegistry(
  listener: () => void,
): () => void {
  registryListeners.add(listener);
  return () => {
    registryListeners.delete(listener);
  };
}

export function setLastPersistedDashboardWidgetIds(
  ids: readonly string[] | null,
): void {
  lastPersistedWidgetIdSet = ids ? new Set(ids) : null;
  notifyPersistedListeners();
}

export function getNewlyDiscoveredDashboardWidgetIds(): Set<DashboardWidgetId> {
  if (!lastPersistedWidgetIdSet) return new Set();
  const discovered = new Set<DashboardWidgetId>();
  for (const meta of widgetRegistryMap.values()) {
    if (meta.deprecated) continue;
    if (!lastPersistedWidgetIdSet.has(meta.id)) {
      discovered.add(meta.id);
    }
  }
  return discovered;
}

export function subscribePersistedDashboardWidgetIds(
  listener: () => void,
): () => void {
  persistedListeners.add(listener);
  return () => {
    persistedListeners.delete(listener);
  };
}

export const DASHBOARD_WIDGET_META: Record<string, DashboardWidgetMeta> = {};

function buildDefaultDashboardLayoutFromRegistry(): DashboardLayoutConfig {
  const widgets: DashboardWidgetConfig[] = [];
  for (const meta of widgetRegistryMap.values()) {
    const entry: DashboardWidgetConfig = {
      id: meta.id,
      visible: meta.deprecated ? false : meta.defaultVisible !== false,
      span: meta.defaultSpan,
    };
    if (meta.id === 'clock-date') {
      widgets.unshift(entry);
    } else if (meta.insertAfter) {
      const anchorIdx = widgets.findIndex((w) => w.id === meta.insertAfter);
      if (anchorIdx >= 0) {
        widgets.splice(anchorIdx + 1, 0, entry);
      } else {
        widgets.push(entry);
      }
    } else {
      widgets.push(entry);
    }
  }
  return {
    widgets,
    visibleKpis: ['total', 'tersedia', 'digunakan', 'perhatian'],
  };
}

export const DASHBOARD_KPI_META: Array<{ id: DashboardKpiId; label: string }> = [
  { id: 'total', label: 'Total Barang' },
  { id: 'tersedia', label: 'Barang Tersedia' },
  { id: 'digunakan', label: 'Sedang Digunakan' },
  { id: 'perhatian', label: 'Perlu Perhatian' },
];

export let DEFAULT_DASHBOARD_LAYOUT: DashboardLayoutConfig =
  buildDefaultDashboardLayoutFromRegistry();

export interface DashboardPreset {
  id: string;
  label: string;
  description: string;
  config: DashboardLayoutConfig;
}

function buildPresetConfig(
  overrides: Partial<
    Record<DashboardWidgetId, { visible: boolean; span?: DashboardWidgetSpan }>
  >,
  preferredOrder: DashboardWidgetId[],
  fallbackVisibleForNew: boolean,
): DashboardLayoutConfig {
  const registered = Array.from(widgetRegistryMap.values());
  const byId = new Map(registered.map((m) => [m.id, m]));
  const seen = new Set<string>();
  const widgets: DashboardWidgetConfig[] = [];

  for (const id of preferredOrder) {
    const meta = byId.get(id);
    if (!meta) continue;
    seen.add(id);
    const ov = overrides[id];
    widgets.push({
      id,
      visible: meta.deprecated
        ? false
        : ov
          ? ov.visible
          : meta.defaultVisible !== false,
      span: ov?.span ?? meta.defaultSpan,
    });
  }

  for (const meta of registered) {
    if (seen.has(meta.id)) continue;
    const ov = overrides[meta.id];
    widgets.push({
      id: meta.id,
      visible: meta.deprecated
        ? false
        : ov
          ? ov.visible
          : fallbackVisibleForNew,
      span: ov?.span ?? meta.defaultSpan,
    });
  }

  return {
    widgets,
    visibleKpis: ['total', 'tersedia', 'digunakan', 'perhatian'],
  };
}

export function getDashboardPresets(): DashboardPreset[] {
  return [
    {
      id: 'default',
      label: 'Standar',
      description: 'Panel utama bawaan ringkasan & analitik dashboard',
      config: buildDefaultDashboardLayoutFromRegistry(),
    },
    {
      id: 'compact',
      label: 'Ringkas',
      description: 'Jam, KPI, perangkat, barang terbaru, log & perhatian',
      config: buildPresetConfig(
        {
          'clock-date': { visible: true, span: 'full' },
          'kpi-summary': { visible: true, span: 'full' },
          'device-categories': { visible: true, span: 'full' },
          'monthly-report': { visible: false, span: 'full' },
          'recent-items': { visible: true, span: 'half' },
          'recent-logs': { visible: true, span: 'half' },
          'attention-assets': { visible: true, span: 'full' },
          'status-pie': { visible: false, span: 'half' },
          'trend-chart': { visible: false, span: 'full' },
          'asset-holders': { visible: false, span: 'half' },
        },
        [
          'clock-date',
          'kpi-summary',
          'device-categories',
          'monthly-report',
          'device-input',
          'recent-items',
          'recent-logs',
          'attention-assets',
          'status-pie',
          'trend-chart',
          'asset-holders',
        ],
        false,
      ),
    },
    {
      id: 'analytics',
      label: 'Analitik',
      description: 'Fokus perangkat, grafik komposisi, distribusi & tren aset',
      config: buildPresetConfig(
        {
          'clock-date': { visible: true, span: 'full' },
          'kpi-summary': { visible: true, span: 'full' },
          'device-categories': { visible: true, span: 'full' },
          'monthly-report': { visible: true, span: 'full' },
          'status-pie': { visible: true, span: 'half' },
          'asset-holders': { visible: true, span: 'half' },
          'trend-chart': { visible: true, span: 'full' },
          'recent-items': { visible: false, span: 'half' },
          'recent-logs': { visible: false, span: 'half' },
          'attention-assets': { visible: false, span: 'half' },
        },
        [
          'clock-date',
          'kpi-summary',
          'device-categories',
          'monthly-report',
          'device-input',
          'status-pie',
          'asset-holders',
          'trend-chart',
          'recent-items',
          'recent-logs',
          'attention-assets',
        ],
        false,
      ),
    },
    {
      id: 'all',
      label: 'Tampilkan Semua',
      description: 'Aktifkan seluruh tampilan & panel yang tersedia di dashboard',
      config: buildPresetConfig(
        {
          'clock-date': { visible: true, span: 'full' },
          'kpi-summary': { visible: true, span: 'full' },
          'device-categories': { visible: true, span: 'full' },
          'monthly-report': { visible: true, span: 'full' },
          'status-pie': { visible: true, span: 'half' },
          'asset-holders': { visible: true, span: 'half' },
          'trend-chart': { visible: true, span: 'full' },
          'recent-items': { visible: true, span: 'half' },
          'recent-logs': { visible: true, span: 'half' },
          'attention-assets': { visible: true, span: 'full' },
        },
        [
          'clock-date',
          'kpi-summary',
          'device-categories',
          'monthly-report',
          'device-input',
          'status-pie',
          'asset-holders',
          'trend-chart',
          'recent-items',
          'recent-logs',
          'attention-assets',
        ],
        true,
      ),
    },
  ];
}

export let DASHBOARD_PRESETS: DashboardPreset[] = getDashboardPresets();

function syncLegacyExports() {
  for (const key of Object.keys(DASHBOARD_WIDGET_META)) {
    if (!widgetRegistryMap.has(key)) {
      delete DASHBOARD_WIDGET_META[key];
    }
  }
  for (const [key, meta] of widgetRegistryMap.entries()) {
    DASHBOARD_WIDGET_META[key] = meta;
  }
  DEFAULT_DASHBOARD_LAYOUT = buildDefaultDashboardLayoutFromRegistry();
  DASHBOARD_PRESETS = getDashboardPresets();
}

syncLegacyExports();

export const DASHBOARD_LAYOUT_STORAGE_PREFIX = 'inventa_dashboard_layout_v1';

export function getDashboardLayoutStorageKey(userId?: string): string {
  const cleanUid = userId?.trim();
  return cleanUid
    ? `${DASHBOARD_LAYOUT_STORAGE_PREFIX}_${cleanUid}`
    : DASHBOARD_LAYOUT_STORAGE_PREFIX;
}

export function normalizeDashboardLayoutConfig(
  raw: unknown,
): DashboardLayoutConfig {
  const registeredList = getRegisteredDashboardWidgetMetaList();
  const defaultMap = new Map(registeredList.map((w) => [w.id, w]));

  if (!raw || typeof raw !== 'object') {
    return buildDefaultDashboardLayoutFromRegistry();
  }

  const candidate = raw as Partial<DashboardLayoutConfig>;
  const seen = new Set<string>();
  const normalizedWidgets: DashboardWidgetConfig[] = [];

  if (Array.isArray(candidate.widgets)) {
    for (const item of candidate.widgets) {
      if (!item || typeof item !== 'object') continue;
      const id = String(item.id ?? '').trim() as DashboardWidgetId;
      if (!defaultMap.has(id) || seen.has(id)) continue;
      seen.add(id);
      const def = defaultMap.get(id)!;
      normalizedWidgets.push({
        id,
        visible: def.deprecated
          ? false
          : typeof item.visible === 'boolean'
            ? item.visible
            : def.defaultVisible !== false,
        span:
          item.span === 'full' || item.span === 'half'
            ? item.span
            : def.defaultSpan,
      });
    }
  }

  // Auto-discover & insert any registered dashboard widgets not yet present in saved layout
  for (const def of registeredList) {
    if (seen.has(def.id)) continue;
    seen.add(def.id);
    const widgetConfig: DashboardWidgetConfig = {
      id: def.id,
      visible: def.deprecated ? false : def.defaultVisible !== false,
      span: def.defaultSpan,
    };

    if (def.id === 'clock-date') {
      normalizedWidgets.unshift(widgetConfig);
    } else if (def.insertAfter) {
      const anchorIdx = normalizedWidgets.findIndex(
        (w) => w.id === def.insertAfter,
      );
      if (anchorIdx >= 0) {
        normalizedWidgets.splice(anchorIdx + 1, 0, widgetConfig);
      } else {
        normalizedWidgets.push(widgetConfig);
      }
    } else {
      normalizedWidgets.push(widgetConfig);
    }
  }

  const validKpis = new Set<DashboardKpiId>([
    'total',
    'tersedia',
    'digunakan',
    'perhatian',
  ]);
  const seenKpis = new Set<DashboardKpiId>();
  const normalizedKpis: DashboardKpiId[] = [];
  if (Array.isArray(candidate.visibleKpis)) {
    for (const k of candidate.visibleKpis) {
      if (
        validKpis.has(k as DashboardKpiId) &&
        !seenKpis.has(k as DashboardKpiId)
      ) {
        seenKpis.add(k as DashboardKpiId);
        normalizedKpis.push(k as DashboardKpiId);
      }
    }
  } else {
    normalizedKpis.push(...DEFAULT_DASHBOARD_LAYOUT.visibleKpis);
  }

  return {
    widgets: normalizedWidgets,
    visibleKpis: normalizedKpis,
  };
}

export function getDashboardLayoutConfig(userId?: string): DashboardLayoutConfig {
  if (typeof window === 'undefined') {
    return normalizeDashboardLayoutConfig(null);
  }
  const key = getDashboardLayoutStorageKey(userId);
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      return normalizeDashboardLayoutConfig(JSON.parse(raw));
    }
  } catch {
    // ignore storage errors
  }
  return normalizeDashboardLayoutConfig(null);
}

export function saveDashboardLayoutConfig(
  config: DashboardLayoutConfig,
  userId?: string,
): void {
  if (typeof window === 'undefined') return;
  const key = getDashboardLayoutStorageKey(userId);
  const normalized = normalizeDashboardLayoutConfig(config);
  const serialized = JSON.stringify(normalized);
  try {
    localStorage.setItem(key, serialized);
    window.dispatchEvent(
      new StorageEvent('storage', {
        key,
        newValue: serialized,
      }),
    );
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel('inventa_workspace_sync');
      channel.postMessage({
        type: 'dashboard_layout_updated',
        storageKey: key,
        payload: normalized,
      });
      channel.close();
    }
  } catch {
    // ignore storage/channel errors
  }
}
