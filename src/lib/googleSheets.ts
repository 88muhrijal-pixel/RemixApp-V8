import {
  FIELD_LIMITS,
  getDisplayKodeBarang,
  INVENTORY_STATUSES,
  type InventoryFormInput,
  type InventoryItem,
  type InventoryStatus,
} from '../types/inventory';
import {
  DEVICE_INPUT_CATEGORIES,
  getDeviceCategoryById,
  matchItemToDeviceCategory,
  requiresIdRadioForCategory,
  type DeviceCategoryDefinition,
} from '../utils/deviceCatalog';
import { PRESET_ASSET_IMAGES } from '../utils/imageUtils';
import { toTitleCase } from '../utils/textCase';

export function getLocalDateYmd(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export class WorkspaceAuthError extends Error {
  constructor(message = 'Sesi akses Google Sheets berakhir. Silakan hubungkan ulang akun Google Anda.') {
    super(message);
    this.name = 'WorkspaceAuthError';
  }
}

export interface DriveSpreadsheetFile {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
  owners?: Array<{
    displayName?: string;
    emailAddress?: string;
  }>;
}

export interface SheetTabMetadata {
  sheetId: number;
  title: string;
  index: number;
  rowCount: number;
  columnCount: number;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: SheetTabMetadata[];
}

export const INVENTORY_SHEET_HEADERS = [
  'No',
  'ID Aset',
  'Nama Barang',
  'Model Barang',
  'Kode Barang',
  'ID Radio',
  'IP Address',
  'Nomor SIM Card',
  'SN Barang',
  'Pengguna',
  'Lokasi Barang',
  'QR Code',
  'Tanggal',
  'Status Barang',
  'Jumlah',
  'Min Stok',
  'Keterangan',
  'Terakhir Diubah Oleh',
  'Waktu Aksi Terakhir',
] as const;

export type ImportFieldKey =
  | 'namaBarang'
  | 'modelBarang'
  | 'kodeBarang'
  | 'idRadio'
  | 'ipAddress'
  | 'noSimCard'
  | 'snBarang'
  | 'pengguna'
  | 'lokasiBarang'
  | 'qrcode'
  | 'tanggal'
  | 'statusBarang'
  | 'jumlahBarang'
  | 'minStok'
  | 'keterangan';

export type ImportColumnMapping = Record<ImportFieldKey, number | null>;

export function createEmptySheetColumnMapping(): ImportColumnMapping {
  return {
    namaBarang: null,
    modelBarang: null,
    kodeBarang: null,
    idRadio: null,
    ipAddress: null,
    noSimCard: null,
    snBarang: null,
    pengguna: null,
    lokasiBarang: null,
    qrcode: null,
    tanggal: null,
    statusBarang: null,
    jumlahBarang: null,
    minStok: null,
    keterangan: null,
  };
}

export interface SheetImportCandidate {
  rowIndex: number; // 1-based row number in the spreadsheet
  input: InventoryFormInput;
  valid: boolean;
  errors: string[];
  existingMatch: InventoryItem | null;
}

export interface GoogleSheetsAutoSyncConfig {
  enabled: boolean;
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetId: number;
  sheetTitle: string;
  spreadsheetUrl: string;
  lastSyncedAt?: string;
  lastSyncedCount?: number;
  lastSyncFingerprint?: string;
}

const AUTO_SYNC_STORAGE_PREFIX = 'inventa_gsheets_autosync_v1_';

export function loadAutoSyncConfig(
  uid: string,
): GoogleSheetsAutoSyncConfig | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = localStorage.getItem(`${AUTO_SYNC_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GoogleSheetsAutoSyncConfig>;
    if (
      !parsed ||
      typeof parsed.spreadsheetId !== 'string' ||
      typeof parsed.sheetTitle !== 'string'
    ) {
      return null;
    }
    return {
      enabled: Boolean(parsed.enabled),
      spreadsheetId: parsed.spreadsheetId,
      spreadsheetTitle: String(parsed.spreadsheetTitle ?? 'Spreadsheet'),
      sheetId: typeof parsed.sheetId === 'number' ? parsed.sheetId : 0,
      sheetTitle: parsed.sheetTitle,
      spreadsheetUrl:
        typeof parsed.spreadsheetUrl === 'string' && parsed.spreadsheetUrl
          ? parsed.spreadsheetUrl
          : `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId}/edit`,
      lastSyncedAt:
        typeof parsed.lastSyncedAt === 'string'
          ? parsed.lastSyncedAt
          : undefined,
      lastSyncedCount:
        typeof parsed.lastSyncedCount === 'number'
          ? parsed.lastSyncedCount
          : undefined,
      lastSyncFingerprint:
        typeof parsed.lastSyncFingerprint === 'string'
          ? parsed.lastSyncFingerprint
          : undefined,
    };
  } catch {
    return null;
  }
}

export function saveAutoSyncConfig(
  uid: string,
  config: GoogleSheetsAutoSyncConfig | null,
): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    const key = `${AUTO_SYNC_STORAGE_PREFIX}${uid}`;
    if (!config) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(config));
    }
  } catch {
    // ignore storage errors
  }
}

function escapeSheetTitle(sheetTitle: string): string {
  const escaped = sheetTitle.replace(/'/g, "''");
  return `'${escaped}'`;
}

export function extractSpreadsheetId(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }
  const idMatch = trimmed.match(/^[a-zA-Z0-9-_]{15,}$/);
  return idMatch ? trimmed : '';
}

async function googleFetch<T>(
  url: string,
  accessToken: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401) {
    throw new WorkspaceAuthError();
  }

  let payload: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { message: text };
    }
  }

  if (!res.ok) {
    const apiMsg =
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      payload.error &&
      typeof payload.error === 'object' &&
      'message' in payload.error
        ? String((payload.error as { message?: unknown }).message)
        : `Permintaan Google API gagal (${res.status}).`;
    if (res.status === 403 && apiMsg.toLowerCase().includes('insufficient')) {
      throw new WorkspaceAuthError(
        'Izin akses Google Sheets atau Drive belum lengkap. Silakan otorisasi ulang melalui tombol Masuk dengan Google.',
      );
    }
    throw new Error(apiMsg);
  }

  return payload as T;
}

export async function listDriveSpreadsheets(
  accessToken: string,
  searchTerm = '',
  pageSize = 30,
): Promise<DriveSpreadsheetFile[]> {
  const cleanSearch = searchTerm.trim().replace(/'/g, "\\'");
  const queryParts = [
    "mimeType = 'application/vnd.google-apps.spreadsheet'",
    'trashed = false',
  ];
  if (cleanSearch) {
    queryParts.push(`name contains '${cleanSearch}'`);
  }

  const params = new URLSearchParams({
    q: queryParts.join(' and '),
    orderBy: 'modifiedTime desc',
    pageSize: String(pageSize),
    fields:
      'files(id,name,modifiedTime,webViewLink,owners(displayName,emailAddress))',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const data = await googleFetch<{ files?: DriveSpreadsheetFile[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    accessToken,
  );

  return Array.isArray(data.files) ? data.files : [];
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string,
): Promise<SpreadsheetMetadata> {
  const params = new URLSearchParams({
    fields:
      'spreadsheetId,properties.title,spreadsheetUrl,sheets(properties(sheetId,title,index,gridProperties(rowCount,columnCount)))',
  });

  const raw = await googleFetch<{
    spreadsheetId?: string;
    properties?: { title?: string };
    spreadsheetUrl?: string;
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        index?: number;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?${params.toString()}`,
    accessToken,
  );

  const sheets: SheetTabMetadata[] = (raw.sheets ?? [])
    .map((s, idx) => ({
      sheetId: s.properties?.sheetId ?? idx,
      title: s.properties?.title ?? `Sheet ${idx + 1}`,
      index: s.properties?.index ?? idx,
      rowCount: s.properties?.gridProperties?.rowCount ?? 1000,
      columnCount: s.properties?.gridProperties?.columnCount ?? 26,
    }))
    .sort((a, b) => a.index - b.index);

  return {
    spreadsheetId: raw.spreadsheetId ?? spreadsheetId,
    title: raw.properties?.title ?? 'Spreadsheet Tanpa Judul',
    spreadsheetUrl:
      raw.spreadsheetUrl ??
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheets,
  };
}

export async function readSheetValues(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  cellRange = 'A1:Z500',
): Promise<string[][]> {
  const range = `${escapeSheetTitle(sheetTitle)}!${cellRange}`;
  const params = new URLSearchParams({
    majorDimension: 'ROWS',
    valueRenderOption: 'FORMATTED_VALUE',
  });

  const data = await googleFetch<{ values?: unknown[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?${params.toString()}`,
    accessToken,
  );

  if (!Array.isArray(data.values)) return [];
  return data.values.map((row) =>
    Array.isArray(row) ? row.map((cell) => String(cell ?? '')) : [],
  );
}

export function sortInventoryForSheet(items: InventoryItem[]): InventoryItem[] {
  return [...items].sort((a, b) => {
    const dateCmp = (b.tanggal || '').localeCompare(a.tanggal || '');
    if (dateCmp !== 0) return dateCmp;
    const nameCmp = (a.namaBarang || '').localeCompare(b.namaBarang || '', 'id');
    if (nameCmp !== 0) return nameCmp;
    return a.id.localeCompare(b.id);
  });
}

export function buildInventorySyncFingerprint(items: InventoryItem[]): string {
  const sorted = sortInventoryForSheet(items);
  return sorted
    .map((item) =>
      [
        item.id,
        item.namaBarang,
        item.modelBarang,
        getDisplayKodeBarang(item),
        item.idRadio || '',
        item.ipAddress || '',
        item.noSimCard || '',
        item.snBarang,
        item.pengguna || '',
        item.lokasiBarang || '',
        item.qrcode,
        item.tanggal,
        item.statusBarang,
        String(item.jumlahBarang ?? 1),
        String(item.minStok ?? 1),
        item.keterangan || '',
        item.lastStatusChangedBy || item.lastActionBy || '',
        item.lastStatusChangedAt || '',
        item.lastActionLabel || '',
      ].join('\u001f'),
    )
    .join('\u001e');
}

export function inventoryItemsToSheetRows(items: InventoryItem[]): (string | number)[][] {
  return sortInventoryForSheet(items).map((item, idx) => [
    idx + 1,
    item.id,
    item.namaBarang,
    item.modelBarang,
    getDisplayKodeBarang(item),
    item.idRadio || '',
    item.ipAddress || '',
    item.noSimCard || '',
    item.snBarang,
    item.pengguna || '',
    item.lokasiBarang || '',
    item.qrcode,
    item.tanggal,
    item.statusBarang,
    item.jumlahBarang ?? 1,
    item.minStok ?? 1,
    item.keterangan || '',
    item.lastStatusChangedBy || item.lastActionBy || '',
    item.lastStatusChangedAt || '',
  ]);
}

async function applyInventoryHeaderFormatting(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  columnCount: number,
): Promise<void> {
  try {
    await googleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              updateSheetProperties: {
                properties: {
                  sheetId,
                  gridProperties: { frozenRowCount: 1 },
                },
                fields: 'gridProperties.frozenRowCount',
              },
            },
            {
              repeatCell: {
                range: {
                  sheetId,
                  startRowIndex: 0,
                  endRowIndex: 1,
                  startColumnIndex: 0,
                  endColumnIndex: columnCount,
                },
                cell: {
                  userEnteredFormat: {
                    backgroundColor: { red: 0.09, green: 0.24, blue: 0.54 },
                    textFormat: {
                      foregroundColor: { red: 1, green: 1, blue: 1 },
                      bold: true,
                      fontSize: 10,
                    },
                    horizontalAlignment: 'LEFT',
                    verticalAlignment: 'MIDDLE',
                  },
                },
                fields:
                  'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
              },
            },
            {
              autoResizeDimensions: {
                dimensions: {
                  sheetId,
                  dimension: 'COLUMNS',
                  startIndex: 0,
                  endIndex: columnCount,
                },
              },
            },
          ],
        }),
      },
    );
  } catch {
    // Non-fatal: data write already succeeded even if styling fails
  }
}

export async function createInventorySpreadsheet(
  accessToken: string,
  title: string,
  items: InventoryItem[],
  sheetTitle = 'Data Inventaris',
): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  sheetTitle: string;
  sheetId: number;
  rowsWritten: number;
}> {
  const cleanTitle = title.trim() || `Inventaris Inventa (${getLocalDateYmd()})`;
  const cleanSheetTitle = sheetTitle.trim() || 'Data Inventaris';

  const created = await googleFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        title: cleanTitle,
      },
      sheets: [
        {
          properties: {
            title: cleanSheetTitle,
          },
        },
      ],
    }),
  });

  const createdSheetId = created.sheets?.[0]?.properties?.sheetId ?? 0;
  const resolvedSheetTitle =
    created.sheets?.[0]?.properties?.title ?? cleanSheetTitle;

  const values: (string | number)[][] = [
    [...INVENTORY_SHEET_HEADERS],
    ...inventoryItemsToSheetRows(items),
  ];

  const writeRange = `${escapeSheetTitle(resolvedSheetTitle)}!A1`;
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(created.spreadsheetId)}/values/${encodeURIComponent(writeRange)}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        range: writeRange,
        majorDimension: 'ROWS',
        values,
      }),
    },
  );

  await applyInventoryHeaderFormatting(
    accessToken,
    created.spreadsheetId,
    createdSheetId,
    INVENTORY_SHEET_HEADERS.length,
  );

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl:
      created.spreadsheetUrl ??
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    title: created.properties?.title ?? cleanTitle,
    sheetTitle: resolvedSheetTitle,
    sheetId: createdSheetId,
    rowsWritten: items.length,
  };
}

export async function overwriteSheetWithInventory(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  sheetId: number,
  items: InventoryItem[],
): Promise<{ rowsWritten: number }> {
  const clearRange = `${escapeSheetTitle(sheetTitle)}!A:Z`;
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(clearRange)}:clear`,
    accessToken,
    { method: 'POST', body: JSON.stringify({}) },
  );

  const values: (string | number)[][] = [
    [...INVENTORY_SHEET_HEADERS],
    ...inventoryItemsToSheetRows(items),
  ];

  const writeRange = `${escapeSheetTitle(sheetTitle)}!A1`;
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(writeRange)}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        range: writeRange,
        majorDimension: 'ROWS',
        values,
      }),
    },
  );

  await applyInventoryHeaderFormatting(
    accessToken,
    spreadsheetId,
    sheetId,
    INVENTORY_SHEET_HEADERS.length,
  );

  return { rowsWritten: items.length };
}

export async function appendInventoryToSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  items: InventoryItem[],
  includeHeaderIfEmpty: boolean,
): Promise<{ rowsAppended: number }> {
  const existing = await readSheetValues(accessToken, spreadsheetId, sheetTitle, 'A1:S2');
  const isEmpty = existing.length === 0 || existing.every((r) => r.every((c) => !c.trim()));

  const rows: (string | number)[][] = [];
  if (isEmpty && includeHeaderIfEmpty) {
    rows.push([...INVENTORY_SHEET_HEADERS]);
  }
  rows.push(...inventoryItemsToSheetRows(items));

  const appendRange = `${escapeSheetTitle(sheetTitle)}!A1`;
  const params = new URLSearchParams({
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
  });

  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(appendRange)}:append?${params.toString()}`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        majorDimension: 'ROWS',
        values: rows,
      }),
    },
  );

  return { rowsAppended: items.length };
}

const HEADER_ALIASES: Record<ImportFieldKey, string[]> = {
  namaBarang: ['nama barang', 'nama', 'name', 'item name', 'aset', 'barang', 'kategori barang'],
  modelBarang: ['model barang', 'model', 'tipe', 'type', 'spesifikasi', 'model / merk'],
  kodeBarang: ['kode barang', 'kodebarang', 'kode aset', 'asset code', 'item code', 'kode'],
  idRadio: ['id radio', 'idradio', 'radio id', 'call sign', 'callsign', 'id ht', 'id rig'],
  ipAddress: ['ip address', 'ipaddress', 'alamat ip', 'ip'],
  noSimCard: ['nomor sim card', 'no sim card', 'nosimcard', 'sim card', 'simcard', 'no sim', 'nomor sim', 'iccid', 'msisdn'],
  snBarang: ['sn barang', 'sn', 'serial number', 'nomor seri', 'no seri', 'serial'],
  pengguna: ['pengguna', 'user', 'pemegang', 'custodian', 'pic', 'divisi'],
  lokasiBarang: ['lokasi barang', 'lokasibarang', 'lokasi penyimpanan', 'lokasi', 'gudang', 'ruangan', 'location'],
  qrcode: ['qr code', 'qrcode', 'qr', 'kode qr'],
  tanggal: ['tanggal', 'date', 'tgl', 'tanggal catat'],
  statusBarang: ['status barang', 'status', 'kondisi'],
  jumlahBarang: ['jumlah', 'jumlah barang', 'qty', 'quantity', 'stok'],
  minStok: ['min stok', 'minimum stok', 'min stock', 'batas stok'],
  keterangan: ['keterangan', 'catatan', 'note', 'notes', 'deskripsi', 'description'],
};

const FIELD_DETECT_ORDER: ImportFieldKey[] = [
  'namaBarang',
  'modelBarang',
  'qrcode',
  'kodeBarang',
  'idRadio',
  'ipAddress',
  'noSimCard',
  'snBarang',
  'pengguna',
  'lokasiBarang',
  'tanggal',
  'statusBarang',
  'jumlahBarang',
  'minStok',
  'keterangan',
];

export function autoDetectColumnMapping(headers: string[]): ImportColumnMapping {
  const normalizedHeaders = headers.map((h) => h.trim().toLowerCase());
  const mapping = createEmptySheetColumnMapping();
  const usedCols = new Set<number>();

  // Pass 1: exact alias matches
  for (const fieldKey of FIELD_DETECT_ORDER) {
    const aliases = HEADER_ALIASES[fieldKey];
    const exactIdx = normalizedHeaders.findIndex(
      (h, colIdx) => !usedCols.has(colIdx) && h !== '' && aliases.includes(h),
    );
    if (exactIdx !== -1) {
      mapping[fieldKey] = exactIdx;
      usedCols.add(exactIdx);
    }
  }

  // Pass 2: partial alias matches for remaining fields
  for (const fieldKey of FIELD_DETECT_ORDER) {
    if (mapping[fieldKey] !== null) continue;
    const aliases = HEADER_ALIASES[fieldKey].filter((a) => a.length >= 3);
    const partialIdx = normalizedHeaders.findIndex(
      (h, colIdx) =>
        !usedCols.has(colIdx) &&
        h !== '' &&
        aliases.some((alias) => h.includes(alias)),
    );
    if (partialIdx !== -1) {
      mapping[fieldKey] = partialIdx;
      usedCols.add(partialIdx);
    }
  }

  return mapping;
}

function normalizeStatusValue(raw: string): InventoryStatus {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return 'Tersedia';
  const lower = trimmed.toLowerCase();
  const matched = INVENTORY_STATUSES.find((s) => s.toLowerCase() === lower);
  if (matched) return matched;
  if (lower.includes('pakai') || lower.includes('guna') || lower.includes('used')) {
    return 'Digunakan';
  }
  if (lower.includes('pindah') || lower.includes('mutasi') || lower.includes('relokasi')) {
    return 'Pindah';
  }
  if (lower.includes('kembali') || lower.includes('return')) {
    return 'Kembali';
  }
  if (
    lower.includes('perbaikan') ||
    lower.includes('servis') ||
    lower.includes('service') ||
    lower.includes('repair') ||
    lower.includes('maintenance')
  ) {
    return 'Perbaikan';
  }
  if (lower.includes('rusak') || lower.includes('broken') || lower.includes('damaged')) {
    return 'Rusak';
  }
  if (lower.includes('hilang') || lower.includes('lost')) {
    return 'Hilang';
  }
  if (
    lower.includes('tersedia') ||
    lower.includes('baik') ||
    lower.includes('bagus') ||
    lower.includes('ready') ||
    lower.includes('normal') ||
    lower.includes('standby')
  ) {
    return 'Tersedia';
  }
  return trimmed.slice(0, FIELD_LIMITS.statusNamaMax);
}

function isValidCalendarYmd(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(year, month - 1, day);
  return (
    check.getFullYear() === year &&
    check.getMonth() === month - 1 &&
    check.getDate() === day
  );
}

function normalizeDateValue(raw: string): string {
  const trimmed = raw.trim();
  if (FIELD_LIMITS.tanggalPattern.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    if (isValidCalendarYmd(y, m, d)) {
      return trimmed;
    }
  }
  // Support DD/MM/YYYY or DD-MM-YYYY (with MM/DD fallback when month > 12)
  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const first = Number(dmy[1]);
    const second = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (isValidCalendarYmd(year, second, first)) {
      return `${year}-${String(second).padStart(2, '0')}-${String(first).padStart(2, '0')}`;
    }
    if (isValidCalendarYmd(year, first, second)) {
      return `${year}-${String(first).padStart(2, '0')}-${String(second).padStart(2, '0')}`;
    }
  }
  return getLocalDateYmd();
}

function normalizeSheetIpKey(ip: string): string {
  return ip.trim().replace(/\s+/g, '').toLowerCase();
}

function normalizeSheetSimKey(sim: string): string {
  return sim.trim().replace(/\s+/g, '').toLowerCase();
}

function resolveSheetCategoryPhotoFallback(
  category: DeviceCategoryDefinition | null,
): string {
  const raw =
    category?.imageSrc?.trim() ||
    DEVICE_INPUT_CATEGORIES[0]?.imageSrc?.trim() ||
    PRESET_ASSET_IMAGES[0]?.src?.trim() ||
    '';
  if (raw && raw.length <= FIELD_LIMITS.gambarMax) {
    return raw;
  }
  return '';
}

export function parseSheetRowsToImportCandidates(
  rows: string[][],
  mapping: ImportColumnMapping,
  existingItems: InventoryItem[],
  hasHeaderRow: boolean,
  activeCategories?: DeviceCategoryDefinition[],
): SheetImportCandidate[] {
  const startIndex = hasHeaderRow ? 1 : 0;
  const snLookup = new Map<string, InventoryItem>();
  const radioIdLookup = new Map<string, InventoryItem>();
  const ipLookup = new Map<string, InventoryItem>();
  const simLookup = new Map<string, InventoryItem>();
  for (const item of existingItems) {
    const snKey = item.snBarang.trim().replace(/\s+/g, ' ').toLowerCase();
    if (snKey && !snLookup.has(snKey)) {
      snLookup.set(snKey, item);
    }
    const radioKey = (item.idRadio ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
    if (radioKey && !radioIdLookup.has(radioKey)) {
      radioIdLookup.set(radioKey, item);
    }
    const ipKey = normalizeSheetIpKey(item.ipAddress ?? '');
    if (ipKey && !ipLookup.has(ipKey)) {
      ipLookup.set(ipKey, item);
    }
    const simKey = normalizeSheetSimKey(item.noSimCard ?? '');
    if (simKey && !simLookup.has(simKey)) {
      simLookup.set(simKey, item);
    }
  }

  const readCell = (row: string[], colIdx: number | null): string => {
    if (colIdx === null || colIdx < 0 || colIdx >= row.length) return '';
    return String(row[colIdx] ?? '').trim();
  };

  const candidates: SheetImportCandidate[] = [];
  const seenSheetSns = new Map<string, number>();
  const seenSheetRadioIds = new Map<string, number>();
  const seenSheetIps = new Map<string, number>();
  const seenSheetSims = new Map<string, number>();

  for (let i = startIndex; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((cell) => !String(cell ?? '').trim())) {
      continue;
    }

    const rowNumber = i + 1;
    const namaBarang = toTitleCase(readCell(row, mapping.namaBarang)).slice(0, FIELD_LIMITS.namaBarangMax);
    const modelBarang = toTitleCase(readCell(row, mapping.modelBarang)).slice(0, FIELD_LIMITS.modelBarangMax);
    const snBarang = readCell(row, mapping.snBarang).slice(0, FIELD_LIMITS.snBarangMax);

    const normalizedSn = snBarang.trim().replace(/\s+/g, ' ').toLowerCase();
    const existingMatch = normalizedSn ? (snLookup.get(normalizedSn) ?? null) : null;

    const rawKode = readCell(row, mapping.kodeBarang);
    const rawIdRadio = readCell(row, mapping.idRadio);
    const rawIp = readCell(row, mapping.ipAddress);
    const rawSim = readCell(row, mapping.noSimCard);
    const rawPengguna = readCell(row, mapping.pengguna);
    const rawLokasi = readCell(row, mapping.lokasiBarang);
    const rawQr = readCell(row, mapping.qrcode);
    const rawTanggal = readCell(row, mapping.tanggal);
    const rawStatus = readCell(row, mapping.statusBarang);
    const rawJumlah = readCell(row, mapping.jumlahBarang);
    const rawMinStok = readCell(row, mapping.minStok);
    const rawKeterangan = readCell(row, mapping.keterangan);

    const statusBarang = rawStatus
      ? normalizeStatusValue(rawStatus)
      : existingMatch?.statusBarang || normalizeStatusValue('');
    const kodeBarang = (rawKode || existingMatch?.kodeBarang || '')
        .trim()
        .toUpperCase()
        .slice(0, FIELD_LIMITS.kodeBarangMax);
    const idRadio = (rawIdRadio || existingMatch?.idRadio || '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, FIELD_LIMITS.idRadioMax);
    const ipAddress = (rawIp || existingMatch?.ipAddress || '')
      .trim()
      .slice(0, FIELD_LIMITS.ipAddressMax);
    const noSimCard = (rawSim || existingMatch?.noSimCard || '')
      .trim()
      .slice(0, FIELD_LIMITS.noSimCardMax);
    const pengguna = (
      mapping.pengguna !== null
        ? toTitleCase(rawPengguna)
        : existingMatch?.pengguna || ''
    ).slice(0, FIELD_LIMITS.penggunaMax);
    const lokasiBarang = (
      rawLokasi ? toTitleCase(rawLokasi) : existingMatch?.lokasiBarang || ''
    )
      .trim()
      .slice(0, FIELD_LIMITS.lokasiBarangMax);
    const qrcode = (
      rawQr ||
      existingMatch?.qrcode ||
      (snBarang ? `INV-${snBarang}` : '')
    ).slice(0, FIELD_LIMITS.qrcodeMax);
    const tanggal = rawTanggal
      ? normalizeDateValue(rawTanggal)
      : existingMatch?.tanggal && FIELD_LIMITS.tanggalPattern.test(existingMatch.tanggal)
        ? existingMatch.tanggal
        : normalizeDateValue('');
    const parsedQty = rawJumlah ? Number(rawJumlah) : NaN;
    const parsedMin = rawMinStok ? Number(rawMinStok) : NaN;
    const jumlahBarang =
      Number.isFinite(parsedQty) && parsedQty >= 0
        ? Math.round(parsedQty)
        : (existingMatch?.jumlahBarang ?? 1);
    const minStok =
      Number.isFinite(parsedMin) && parsedMin >= 0
        ? Math.round(parsedMin)
        : (existingMatch?.minStok ?? 1);
    const keterangan = (rawKeterangan || existingMatch?.keterangan || '')
      .trim()
      .slice(0, FIELD_LIMITS.keteranganMax);

    const errors: string[] = [];
    if (!namaBarang) errors.push('Nama Barang kosong');
    if (!modelBarang) errors.push('Model Barang kosong');
    if (!snBarang) errors.push('SN Barang kosong');

    if (normalizedSn) {
      const prevSnRow = seenSheetSns.get(normalizedSn);
      if (prevSnRow !== undefined) {
        errors.push(`Duplikat SN di sheet (sama dengan baris ${prevSnRow})`);
      } else {
        seenSheetSns.set(normalizedSn, rowNumber);
      }
    }

    const needsIdRadio = requiresIdRadioForCategory(
      { namaBarang, modelBarang, qrcode },
      activeCategories,
    );
    if (needsIdRadio && !idRadio) {
      errors.push('ID Radio wajib diisi untuk perangkat Radio HT / Radio RIG');
    }

    const normalizedRadioId = idRadio.trim().replace(/\s+/g, ' ').toLowerCase();
    if (normalizedRadioId) {
      const prevRadioRow = seenSheetRadioIds.get(normalizedRadioId);
      if (prevRadioRow !== undefined) {
        errors.push(`Duplikat ID Radio di sheet (sama dengan baris ${prevRadioRow})`);
      } else {
        seenSheetRadioIds.set(normalizedRadioId, rowNumber);
      }

      const duplicateRadioOwner = radioIdLookup.get(normalizedRadioId);
      if (
        duplicateRadioOwner &&
        (!existingMatch || duplicateRadioOwner.id !== existingMatch.id)
      ) {
        errors.push(
          `ID Radio "${idRadio}" sudah terdaftar pada "${duplicateRadioOwner.namaBarang}" (${duplicateRadioOwner.snBarang || 'SN kosong'})`,
        );
      }
    }

    const normalizedIp = normalizeSheetIpKey(ipAddress);
    if (normalizedIp) {
      const prevIpRow = seenSheetIps.get(normalizedIp);
      if (prevIpRow !== undefined) {
        errors.push(`Duplikat IP Address di sheet (sama dengan baris ${prevIpRow})`);
      } else {
        seenSheetIps.set(normalizedIp, rowNumber);
      }

      const duplicateIpOwner = ipLookup.get(normalizedIp);
      if (
        duplicateIpOwner &&
        (!existingMatch || duplicateIpOwner.id !== existingMatch.id)
      ) {
        errors.push(
          `IP Address "${ipAddress}" sudah terdaftar pada "${duplicateIpOwner.namaBarang}" (${duplicateIpOwner.snBarang || 'SN kosong'})`,
        );
      }
    }

    const normalizedSim = normalizeSheetSimKey(noSimCard);
    if (normalizedSim) {
      const prevSimRow = seenSheetSims.get(normalizedSim);
      if (prevSimRow !== undefined) {
        errors.push(`Duplikat Nomor SIM Card di sheet (sama dengan baris ${prevSimRow})`);
      } else {
        seenSheetSims.set(normalizedSim, rowNumber);
      }

      const duplicateSimOwner = simLookup.get(normalizedSim);
      if (
        duplicateSimOwner &&
        (!existingMatch || duplicateSimOwner.id !== existingMatch.id)
      ) {
        errors.push(
          `Nomor SIM Card "${noSimCard}" sudah terdaftar pada "${duplicateSimOwner.namaBarang}" (${duplicateSimOwner.snBarang || 'SN kosong'})`,
        );
      }
    }

    const statusLower = statusBarang.toLowerCase();
    const isDigunakanOrPindah = statusLower.includes('digunakan');
    if (isDigunakanOrPindah && !pengguna) {
      errors.push(`Pengguna wajib diisi untuk status "${statusBarang}"`);
    }

    const existingPhotos = existingMatch
      ? existingMatch.gambarList && existingMatch.gambarList.length > 0
        ? existingMatch.gambarList
        : existingMatch.gambar
          ? [existingMatch.gambar]
          : []
      : [];

    const matchedCategoryId = matchItemToDeviceCategory(
      { namaBarang, modelBarang, kodeBarang, qrcode },
      activeCategories,
    );
    const matchedCategoryMeta = matchedCategoryId
      ? getDeviceCategoryById(matchedCategoryId, activeCategories)
      : null;

    let resolvedGambar = existingMatch?.gambar ?? '';
    let resolvedGambarList = existingMatch?.gambarList;
    if (existingPhotos.length === 0 && isDigunakanOrPindah) {
      const fallbackPhoto = resolveSheetCategoryPhotoFallback(matchedCategoryMeta);
      if (fallbackPhoto) {
        resolvedGambar = fallbackPhoto;
        resolvedGambarList = [fallbackPhoto];
      } else {
        errors.push(`Status "${statusBarang}" memerlukan minimal 1 foto barang`);
      }
    }

    candidates.push({
      rowIndex: rowNumber,
      input: {
        namaBarang,
        modelBarang,
        kodeBarang,
        idRadio,
        ipAddress,
        noSimCard,
        snBarang,
        pengguna,
        lokasiBarang,
        gambar: resolvedGambar,
        gambarList: resolvedGambarList,
        qrcode,
        tanggal,
        statusBarang,
        keterangan,
        jumlahBarang,
        minStok,
        allowedForUserMovement: existingMatch?.allowedForUserMovement,
      },
      valid: errors.length === 0,
      errors,
      existingMatch,
    });
  }

  return candidates;
}
