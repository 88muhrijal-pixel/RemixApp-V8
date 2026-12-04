export type TableActionId = 'photo' | 'qr' | 'history' | 'edit' | 'delete';

export interface TableActionMenuItemConfig {
  id: TableActionId;
  label: string;
  description: string;
  visible: boolean;
}

export const DEFAULT_TABLE_ACTION_ITEMS: TableActionMenuItemConfig[] = [
  {
    id: 'photo',
    label: 'Lihat Foto',
    description: 'Buka pratinjau galeri foto aset',
    visible: true,
  },
  {
    id: 'qr',
    label: 'Detail & Label QR',
    description: 'Lihat detail aset, QR code & cetak label',
    visible: true,
  },
  {
    id: 'history',
    label: 'Riwayat Perubahan',
    description: 'Buka log audit perubahan barang ini',
    visible: true,
  },
  {
    id: 'edit',
    label: 'Ubah Data Barang',
    description: 'Edit informasi aset (mengikuti izin level)',
    visible: true,
  },
  {
    id: 'delete',
    label: 'Hapus Barang',
    description: 'Hapus aset dari inventaris (mengikuti izin level)',
    visible: true,
  },
];

export const TABLE_ACTIONS_CONFIG_STORAGE_KEY = 'inventa_table_action_buttons_v1';

const VALID_TABLE_ACTION_IDS = new Set<TableActionId>([
  'photo',
  'qr',
  'history',
  'edit',
  'delete',
]);

export function normalizeTableActionsConfig(
  raw?: unknown,
): TableActionMenuItemConfig[] {
  const defaultById = new Map<TableActionId, TableActionMenuItemConfig>(
    DEFAULT_TABLE_ACTION_ITEMS.map((item) => [item.id, item]),
  );

  if (!Array.isArray(raw)) {
    return DEFAULT_TABLE_ACTION_ITEMS.map((item) => ({ ...item }));
  }

  const result: TableActionMenuItemConfig[] = [];
  const seen = new Set<TableActionId>();

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = obj.id as TableActionId;
    if (!VALID_TABLE_ACTION_IDS.has(id) || seen.has(id)) continue;
    const def = defaultById.get(id);
    if (!def) continue;
    seen.add(id);
    result.push({
      id: def.id,
      label: def.label,
      description: def.description,
      visible: typeof obj.visible === 'boolean' ? obj.visible : def.visible,
    });
  }

  for (const def of DEFAULT_TABLE_ACTION_ITEMS) {
    if (!seen.has(def.id)) {
      result.push({ ...def });
    }
  }

  return result;
}

export function getTableActionsConfig(): TableActionMenuItemConfig[] {
  if (typeof window === 'undefined') {
    return DEFAULT_TABLE_ACTION_ITEMS.map((item) => ({ ...item }));
  }
  try {
    const raw = localStorage.getItem(TABLE_ACTIONS_CONFIG_STORAGE_KEY);
    if (raw) {
      return normalizeTableActionsConfig(JSON.parse(raw));
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_TABLE_ACTION_ITEMS.map((item) => ({ ...item }));
}

export function saveTableActionsConfig(
  items: TableActionMenuItemConfig[],
): TableActionMenuItemConfig[] {
  const normalized = normalizeTableActionsConfig(items);
  if (typeof window === 'undefined') return normalized;
  try {
    const serialized = JSON.stringify(normalized);
    localStorage.setItem(TABLE_ACTIONS_CONFIG_STORAGE_KEY, serialized);
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: TABLE_ACTIONS_CONFIG_STORAGE_KEY,
        newValue: serialized,
      }),
    );
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel('inventa_workspace_sync');
      channel.postMessage({
        type: 'table_actions_updated',
        payload: normalized,
      });
      channel.close();
    }
  } catch {
    // ignore storage/channel errors
  }
  return normalized;
}
