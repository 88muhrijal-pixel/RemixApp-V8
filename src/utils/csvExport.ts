import {
  getDisplayKodeBarang,
  shouldClearStatusDescription,
  type InventoryHistoryEntry,
  type InventoryItem,
} from '../types/inventory';

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

function triggerCsvDownload(csvLines: string[], filename: string) {
  const bom = '\uFEFF';
  const blob = new Blob([bom + csvLines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

function waitTick(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getLocalDateYmd(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const INVENTORY_CSV_HEADERS = [
  'Nama Barang',
  'Model Barang',
  'Kode Barang',
  'SN Barang',
  'SN Pengganti',
  'IP Address',
  'Nomor SIM Card',
  'ID Radio',
  'Pengguna',
  'Gambar',
  'QR Code',
  'Tanggal',
  'Status Barang',
  'Keterangan',
  'Pengubah Status Terakhir',
  'Email Pengubah Status',
  'Waktu Ubah Status',
];

function mapInventoryItemToCsvRow(item: InventoryItem): string[] {
  return [
    item.namaBarang,
    item.modelBarang,
    getDisplayKodeBarang(item) || '-',
    item.snBarang,
    item.snPengganti || '-',
    item.ipAddress || '-',
    item.noSimCard || '-',
    item.idRadio || '-',
    item.pengguna || '-',
    item.gambar.startsWith('data:') ? '[Foto Terlampir]' : item.gambar || '-',
    item.qrcode,
    item.tanggal,
    item.statusBarang,
    !shouldClearStatusDescription(item.statusBarang) ? item.keterangan || '-' : '-',
    item.lastStatusChangedBy || '-',
    item.lastStatusChangedByEmail || '-',
    item.lastStatusChangedAt || '-',
  ];
}

export function exportInventoryToCsv(items: InventoryItem[]) {
  const rows = items.map(mapInventoryItemToCsvRow);
  const csvLines = [
    INVENTORY_CSV_HEADERS.map(escapeCsvCell).join(','),
    ...rows.map((row) =>
      row.map((cell) => escapeCsvCell(String(cell))).join(','),
    ),
  ];

  const today = getLocalDateYmd();
  triggerCsvDownload(csvLines, `inventaris-barang-${today}.csv`);
}

export async function exportInventoryToCsvWithProgress(
  items: InventoryItem[],
  onProgress?: (percent: number) => void,
): Promise<void> {
  onProgress?.(12);
  await waitTick(90);

  const csvLines: string[] = [
    INVENTORY_CSV_HEADERS.map(escapeCsvCell).join(','),
  ];

  const total = items.length;
  if (total > 0) {
    const steps = 4;
    const chunkSize = Math.max(1, Math.ceil(total / steps));
    for (let i = 0; i < total; i += chunkSize) {
      const slice = items.slice(i, i + chunkSize);
      for (const item of slice) {
        const row = mapInventoryItemToCsvRow(item);
        csvLines.push(
          row.map((cell) => escapeCsvCell(String(cell))).join(','),
        );
      }
      const processed = Math.min(total, i + slice.length);
      const pct = 18 + Math.round((processed / total) * 70);
      onProgress?.(pct);
      await waitTick(85);
    }
  } else {
    onProgress?.(80);
    await waitTick(120);
  }

  onProgress?.(94);
  await waitTick(70);

  const today = getLocalDateYmd();
  triggerCsvDownload(csvLines, `inventaris-barang-${today}.csv`);

  onProgress?.(100);
  await waitTick(280);
}

export interface HistoryCsvRow extends InventoryHistoryEntry {
  namaBarang?: string;
  modelBarang?: string;
  snBarang?: string;
}

const FIELD_LABEL_CSV: Record<InventoryHistoryEntry['fieldChanged'], string> = {
  dibuat: 'Pencatatan Awal',
  pengguna: 'Perubahan Pengguna',
  statusBarang: 'Perubahan Status',
  keduanya: 'Pengguna & Status',
  dataBarang: 'Perubahan Data & Stok',
  dihapus: 'Penghapusan Barang',
};

const HISTORY_CSV_HEADERS = [
  'Tanggal',
  'Waktu',
  'Nama Barang',
  'Model Barang',
  'SN Barang',
  'Jenis Perubahan',
  'Pengguna Sebelumnya',
  'Pengguna Baru',
  'Status Sebelumnya',
  'Status Baru',
  'Ringkasan Aksi',
  'Diubah Oleh',
  'Email Petugas',
  'UID Petugas',
];

function mapHistoryEntryToCsvRow(entry: HistoryCsvRow): string[] {
  const waktu =
    entry.createdAt && typeof entry.createdAt.toDate === 'function'
      ? entry.createdAt.toDate().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : '-';

  return [
    entry.tanggal,
    waktu,
    entry.namaBarang || entry.itemName || '-',
    entry.modelBarang || entry.itemModel || '-',
    entry.snBarang || entry.itemSn || '-',
    FIELD_LABEL_CSV[entry.fieldChanged],
    entry.previousPengguna || '-',
    entry.newPengguna || '-',
    entry.previousStatus || '-',
    entry.newStatus,
    entry.changeSummary || '-',
    entry.changedBy || '-',
    entry.changedByEmail || '-',
    entry.changedByUid || '-',
  ];
}

export function exportHistoryToCsv(entries: HistoryCsvRow[]) {
  const rows = entries.map(mapHistoryEntryToCsvRow);
  const csvLines = [
    HISTORY_CSV_HEADERS.map(escapeCsvCell).join(','),
    ...rows.map((row) =>
      row.map((cell) => escapeCsvCell(String(cell))).join(','),
    ),
  ];

  const today = getLocalDateYmd();
  triggerCsvDownload(csvLines, `riwayat-perubahan-inventaris-${today}.csv`);
}

export async function exportHistoryToCsvWithProgress(
  entries: HistoryCsvRow[],
  onProgress?: (percent: number) => void,
): Promise<void> {
  onProgress?.(12);
  await waitTick(90);

  const csvLines: string[] = [
    HISTORY_CSV_HEADERS.map(escapeCsvCell).join(','),
  ];

  const total = entries.length;
  if (total > 0) {
    const steps = 4;
    const chunkSize = Math.max(1, Math.ceil(total / steps));
    for (let i = 0; i < total; i += chunkSize) {
      const slice = entries.slice(i, i + chunkSize);
      for (const entry of slice) {
        const row = mapHistoryEntryToCsvRow(entry);
        csvLines.push(
          row.map((cell) => escapeCsvCell(String(cell))).join(','),
        );
      }
      const processed = Math.min(total, i + slice.length);
      const pct = 18 + Math.round((processed / total) * 70);
      onProgress?.(pct);
      await waitTick(85);
    }
  } else {
    onProgress?.(80);
    await waitTick(120);
  }

  onProgress?.(94);
  await waitTick(70);

  const today = getLocalDateYmd();
  triggerCsvDownload(csvLines, `riwayat-perubahan-inventaris-${today}.csv`);

  onProgress?.(100);
  await waitTick(280);
}

