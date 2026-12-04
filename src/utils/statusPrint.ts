import {
  DEFAULT_STATUS_DEFINITIONS,
  requiresStatusDescription,
  type InventoryItem,
  type InventoryStatusRecord,
  type StatusColorKey,
} from '../types/inventory';

export const PRINT_COLOR_TEXT_CLASS: Record<StatusColorKey, string> = {
  emerald: 'text-emerald-800',
  blue: 'text-blue-800',
  amber: 'text-amber-800',
  red: 'text-red-800',
  rose: 'text-rose-800',
  indigo: 'text-indigo-800',
  purple: 'text-purple-800',
  cyan: 'text-cyan-800',
  teal: 'text-teal-800',
  slate: 'text-slate-800',
};

export const PRINT_COLOR_RGB: Record<StatusColorKey, [number, number, number]> = {
  emerald: [6, 95, 70],
  blue: [30, 64, 175],
  amber: [146, 64, 14],
  red: [153, 27, 27],
  rose: [159, 18, 57],
  indigo: [55, 48, 163],
  purple: [107, 33, 168],
  cyan: [21, 94, 117],
  teal: [17, 94, 89],
  slate: [51, 65, 85],
};

export interface PrintStatusColumn {
  key: string;
  label: string;
  colorKey: StatusColorKey;
  textClass: string;
  rgb: [number, number, number];
  isActiveCatalog: boolean;
}

const DEFAULT_STATUS_BY_KEY = new Map(
  DEFAULT_STATUS_DEFINITIONS.map((def) => [def.namaStatus.trim().toLowerCase(), def]),
);

export function normalizeStatusKey(statusName: string | undefined | null): string {
  return String(statusName ?? '').trim().toLowerCase();
}

export function resolveStatusPrintEntry(
  statusName: string,
  records: InventoryStatusRecord[] = [],
): {
  label: string;
  colorKey: StatusColorKey;
  textClass: string;
  rgb: [number, number, number];
  isAttention: boolean;
} {
  const trimmed = statusName.trim();
  const key = trimmed.toLowerCase();
  const matched = records.find((r) => normalizeStatusKey(r.namaStatus) === key);
  const fallback = DEFAULT_STATUS_BY_KEY.get(key);
  const colorKey: StatusColorKey = matched?.warna ?? fallback?.warna ?? 'slate';

  return {
    label: matched?.namaStatus?.trim() || fallback?.namaStatus || trimmed || 'Lainnya',
    colorKey,
    textClass: PRINT_COLOR_TEXT_CLASS[colorKey] ?? PRINT_COLOR_TEXT_CLASS.slate,
    rgb: PRINT_COLOR_RGB[colorKey] ?? PRINT_COLOR_RGB.slate,
    isAttention: requiresStatusDescription(trimmed),
  };
}

/**
 * Membangun daftar kolom status terurut untuk tampilan cetak & ekspor PDF:
 * 1. Seluruh status aktif dari master `inventory_statuses` (diurutkan sesuai `urutan`),
 *    atau fallback ke status bawaan apabila master belum dimuat.
 * 2. Status tambahan yang muncul pada item laporan (mis. status nonaktif/historis)
 *    tetap disertakan di akhir agar tidak ada unit yang hilang dari rekap.
 */
export function buildDynamicPrintStatusColumns(
  items: InventoryItem[],
  records: InventoryStatusRecord[] = [],
): PrintStatusColumn[] {
  const columns: PrintStatusColumn[] = [];
  const seenKeys = new Set<string>();

  const activeCatalog =
    records.length > 0
      ? [...records]
          .filter((r) => r.aktif)
          .sort(
            (a, b) =>
              (Number(a.urutan) || 999) - (Number(b.urutan) || 999) ||
              a.namaStatus.localeCompare(b.namaStatus, 'id'),
          )
      : [];

  if (activeCatalog.length > 0) {
    for (const rec of activeCatalog) {
      const label = rec.namaStatus.trim();
      const key = label.toLowerCase();
      if (!label || seenKeys.has(key)) continue;
      seenKeys.add(key);
      const colorKey: StatusColorKey = rec.warna ?? 'slate';
      columns.push({
        key,
        label,
        colorKey,
        textClass: PRINT_COLOR_TEXT_CLASS[colorKey] ?? PRINT_COLOR_TEXT_CLASS.slate,
        rgb: PRINT_COLOR_RGB[colorKey] ?? PRINT_COLOR_RGB.slate,
        isActiveCatalog: true,
      });
    }
  } else {
    for (const def of DEFAULT_STATUS_DEFINITIONS) {
      const label = def.namaStatus.trim();
      const key = label.toLowerCase();
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      columns.push({
        key,
        label,
        colorKey: def.warna,
        textClass: PRINT_COLOR_TEXT_CLASS[def.warna] ?? PRINT_COLOR_TEXT_CLASS.slate,
        rgb: PRINT_COLOR_RGB[def.warna] ?? PRINT_COLOR_RGB.slate,
        isActiveCatalog: true,
      });
    }
  }

  for (const item of items) {
    const raw = (item.statusBarang ?? '').trim();
    const key = raw.toLowerCase();
    if (!raw || seenKeys.has(key)) continue;
    seenKeys.add(key);
    const resolved = resolveStatusPrintEntry(raw, records);
    columns.push({
      key,
      label: resolved.label,
      colorKey: resolved.colorKey,
      textClass: resolved.textClass,
      rgb: resolved.rgb,
      isActiveCatalog: false,
    });
  }

  return columns;
}
