import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import {
  FIELD_LIMITS,
  type InventoryFormInput,
  type InventoryItem,
  type InventoryStatusRecord,
} from '../types/inventory';
import {
  DEVICE_INPUT_CATEGORIES,
  getDeviceCategoryById,
  matchItemToDeviceCategory,
  requiresIdRadioForCategory,
  requiresKodeBarangForCategory,
  requiresNetworkSimForCategory,
  type DeviceCategoryDefinition,
  type DeviceCategoryId,
} from './deviceCatalog';
import {
  compressImageToDataUrl,
  loadPresetImageAsDataUrl,
  PRESET_ASSET_IMAGES,
} from './imageUtils';
import { toTitleCase, toUppercaseText } from './textCase';

export type ExcelImportFieldKey =
  | 'namaBarang'
  | 'modelBarang'
  | 'snBarang'
  | 'statusBarang'
  | 'pengguna'
  | 'kodeBarang'
  | 'idRadio'
  | 'ipAddress'
  | 'noSimCard'
  | 'lokasiBarang'
  | 'qrcode'
  | 'tanggal'
  | 'keterangan'
  | 'jumlahBarang'
  | 'minStok'
  | 'gambar';

export interface ExcelImportFieldDef {
  key: ExcelImportFieldKey;
  label: string;
  requiredHint: string;
  aliases: string[];
}

export const EXCEL_IMPORT_FIELDS: ExcelImportFieldDef[] = [
  {
    key: 'namaBarang',
    label: 'Nama Barang',
    requiredHint: 'Wajib (atau otomatis dari tabel kategori)',
    aliases: [
      'nama barang',
      'namabarang',
      'nama',
      'kategori',
      'kategori barang',
      'jenis barang',
      'jenis perangkat',
      'device',
      'item name',
      'category',
      'nama perangkat',
    ],
  },
  {
    key: 'modelBarang',
    label: 'Model / Merk',
    requiredHint: 'Wajib',
    aliases: [
      'model / tipe',
      'model/tipe',
      'model barang',
      'modelbarang',
      'model',
      'tipe',
      'type',
      'merk',
      'brand',
      'seri',
      'model / merk',
    ],
  },
  {
    key: 'snBarang',
    label: 'SN Barang',
    requiredHint: 'Wajib & Unik',
    aliases: [
      'sn barang',
      'snbarang',
      'sn',
      'serial number',
      'serialnumber',
      'serial',
      'no seri',
      'nomor seri',
      's/n',
    ],
  },
  {
    key: 'statusBarang',
    label: 'Status Barang',
    requiredHint: 'Default: Tersedia',
    aliases: ['status barang', 'statusbarang', 'status', 'kondisi', 'condition'],
  },
  {
    key: 'pengguna',
    label: 'Pengguna / PIC',
    requiredHint: 'Wajib jika Digunakan/Pindah',
    aliases: [
      'pengguna',
      'user',
      'pic',
      'pemegang',
      'personel',
      'unit / pengguna',
      'regu',
      'assigned to',
      'operator',
    ],
  },
  {
    key: 'kodeBarang',
    label: 'Kode Barang',
    requiredHint: 'Khusus HHT/Pager/VMT/Kustom',
    aliases: [
      'kode barang',
      'kodebarang',
      'kode',
      'kode aset',
      'asset code',
      'item code',
      'code',
    ],
  },
  {
    key: 'idRadio',
    label: 'ID Radio',
    requiredHint: 'Wajib & Unik (HT & RIG)',
    aliases: [
      'id radio',
      'idradio',
      'radio id',
      'call sign',
      'callsign',
      'id ht',
      'id rig',
    ],
  },
  {
    key: 'ipAddress',
    label: 'IP Address',
    requiredHint: 'Khusus HHT/Pager/VMT',
    aliases: ['ip address', 'ipaddress', 'ip', 'alamat ip'],
  },
  {
    key: 'noSimCard',
    label: 'Nomor SIM Card',
    requiredHint: 'Khusus HHT/Pager/VMT',
    aliases: [
      'nomor sim card',
      'no sim card',
      'nosimcard',
      'sim card',
      'simcard',
      'no sim',
      'nomor sim',
      'iccid',
      'msisdn',
    ],
  },
  {
    key: 'lokasiBarang',
    label: 'Lokasi Penyimpanan',
    requiredHint: 'Opsional',
    aliases: [
      'lokasi barang',
      'lokasibarang',
      'lokasi',
      'lokasi penyimpanan',
      'gudang',
      'ruangan',
      'pos',
      'area',
      'location',
    ],
  },
  {
    key: 'qrcode',
    label: 'Kode QR',
    requiredHint: 'Otomatis jika kosong',
    aliases: ['kode qr', 'qrcode', 'qr code', 'qr', 'barcode'],
  },
  {
    key: 'tanggal',
    label: 'Tanggal (YYYY-MM-DD)',
    requiredHint: 'Default: Hari ini',
    aliases: ['tanggal', 'tgl', 'date', 'tanggal input', 'tanggal catat'],
  },
  {
    key: 'keterangan',
    label: 'Keterangan',
    requiredHint: 'Opsional',
    aliases: [
      'keterangan',
      'catatan',
      'note',
      'notes',
      'deskripsi',
      'description',
      'spesifikasi',
    ],
  },
  {
    key: 'jumlahBarang',
    label: 'Jumlah Unit',
    requiredHint: 'Default: 1',
    aliases: ['jumlah barang', 'jumlah', 'qty', 'quantity', 'stok', 'unit'],
  },
  {
    key: 'minStok',
    label: 'Min. Stok',
    requiredHint: 'Default: 1',
    aliases: ['min stok', 'minstok', 'stok minimal', 'minimum stock', 'min stock'],
  },
  {
    key: 'gambar',
    label: 'Gambar / Foto',
    requiredHint: 'Otomatis jika kosong',
    aliases: [
      'gambar / foto',
      'gambar',
      'foto',
      'foto barang',
      'gambar barang',
      'image',
      'photo',
      'url gambar',
      'url foto',
      'link gambar',
      'file gambar',
      'nama file foto',
      'thumbnail',
      'lampiran',
    ],
  },
];

export type ExcelColumnMapping = Record<ExcelImportFieldKey, number | null>;

export interface EmbeddedExcelImageEntry {
  blob: Blob;
  previewUrl: string;
}

export interface ParsedExcelSheet {
  name: string;
  rows: string[][];
  rowSourceIndices: number[];
  embeddedRowImages: Record<number, EmbeddedExcelImageEntry>;
  truncatedRows: boolean;
}

export interface ParsedExcelWorkbook {
  fileName: string;
  fileSizeBytes: number;
  sheets: ParsedExcelSheet[];
  dispimgById: Record<string, EmbeddedExcelImageEntry>;
  embeddedImageCount: number;
  previewObjectUrls: string[];
}

export interface AttachedImportImage {
  id: string;
  file: File;
  fileNameLower: string;
  stemLower: string;
  previewUrl: string;
}

export type DuplicateImportMode = 'skip' | 'update';

export type ExcelCandidateStatus = 'create' | 'update' | 'duplicate' | 'invalid';

export type ExcelRowPhotoSource =
  | 'embedded'
  | 'attached-file'
  | 'url'
  | 'existing'
  | 'category-auto'
  | 'none';

export interface ExcelImportRowCandidate {
  rowNumber: number;
  status: ExcelCandidateStatus;
  reasons: string[];
  matchedCategoryId: DeviceCategoryId | null;
  matchedCategoryLabel: string;
  existingItem: InventoryItem | null;
  photoSource: ExcelRowPhotoSource;
  photoSourceLabel: string;
  photoPreviewUrl: string;
  pendingPhotoBlob: Blob | null;
  pendingPresetUrl: string;
  rawPhotoCell: string;
  payload: InventoryFormInput;
}

export const MAX_EXCEL_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_EXCEL_SHEETS = 20;
export const MAX_EXCEL_ROWS_PER_SHEET = 2000;
const MAX_EMBEDDED_IMAGES = 500;
const MAX_SINGLE_EMBEDDED_IMAGE_BYTES = 5 * 1024 * 1024;

const FORBIDDEN_HEADER_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateParts(year: number, month: number, day: number): string | null {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1970 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const test = new Date(Date.UTC(year, month - 1, day));
  if (
    test.getUTCFullYear() !== year ||
    test.getUTCMonth() !== month - 1 ||
    test.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function normalizeExcelDateValue(rawValue: string): {
  value: string;
  valid: boolean;
} {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { value: getLocalTodayIso(), valid: true };
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    const formatted = formatDateParts(y, m, d);
    return formatted ? { value: formatted, valid: true } : { value: trimmed, valid: false };
  }

  const isoPrefix = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoPrefix) {
    const formatted = formatDateParts(
      Number(isoPrefix[1]),
      Number(isoPrefix[2]),
      Number(isoPrefix[3]),
    );
    return formatted ? { value: formatted, valid: true } : { value: trimmed, valid: false };
  }

  const dmyMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyMatch) {
    const first = Number(dmyMatch[1]);
    const second = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    const formatted =
      first > 12
        ? formatDateParts(year, second, first)
        : second > 12
          ? formatDateParts(year, first, second)
          : formatDateParts(year, second, first);
    return formatted ? { value: formatted, valid: true } : { value: trimmed, valid: false };
  }

  if (/^\d{5}(\.\d+)?$/.test(trimmed)) {
    const serial = Number(trimmed);
    const parsed = XLSX.SSF.parse_date_code(serial);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const formatted = formatDateParts(parsed.y, parsed.m, parsed.d);
      if (formatted) {
        return { value: formatted, valid: true };
      }
    }
  }

  const parsedTs = Date.parse(trimmed);
  if (!Number.isNaN(parsedTs)) {
    const dt = new Date(parsedTs);
    const formatted = formatDateParts(
      dt.getFullYear(),
      dt.getMonth() + 1,
      dt.getDate(),
    );
    if (formatted) {
      return { value: formatted, valid: true };
    }
  }

  return { value: trimmed, valid: false };
}

function stringifyExcelCell(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) {
    if (Number.isNaN(cell.getTime())) return '';
    return formatDateParts(cell.getFullYear(), cell.getMonth() + 1, cell.getDate()) ?? '';
  }
  if (typeof cell === 'number') {
    if (!Number.isFinite(cell)) return '';
    return String(cell);
  }
  if (typeof cell === 'boolean') {
    return cell ? 'Ya' : 'Tidak';
  }
  const text = String(cell).replace(/\r\n/g, '\n').trim();
  if (!text) return '';
  if (/^[\t ]*=/.test(text)) {
    return text.replace(/^[\t ]*=+/, '').trim();
  }
  return text;
}

function resolveZipTargetPath(baseXmlPath: string, target: string): string {
  const cleanTarget = target.trim();
  if (!cleanTarget) return '';
  if (cleanTarget.startsWith('/')) {
    return cleanTarget.replace(/^\/+/, '');
  }
  const baseParts = baseXmlPath.split('/');
  baseParts.pop(); // remove filename
  for (const part of cleanTarget.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      baseParts.pop();
    } else {
      baseParts.push(part);
    }
  }
  return baseParts.join('/');
}

function inferImageMimeType(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'bmp') return 'image/bmp';
  return 'image/jpeg';
}

function getRelPathForXml(xmlPath: string): string {
  const idx = xmlPath.lastIndexOf('/');
  if (idx === -1) return `_rels/${xmlPath}.rels`;
  const dir = xmlPath.slice(0, idx);
  const file = xmlPath.slice(idx + 1);
  return `${dir}/_rels/${file}.rels`;
}

async function readZipRelationships(
  zip: JSZip,
  xmlPath: string,
): Promise<Map<string, { type: string; target: string }>> {
  const map = new Map<string, { type: string; target: string }>();
  const relsFile = zip.file(getRelPathForXml(xmlPath));
  if (!relsFile || typeof DOMParser === 'undefined') return map;
  try {
    const xmlText = await relsFile.async('string');
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    const rels = Array.from(doc.getElementsByTagName('Relationship'));
    for (const rel of rels) {
      const id = rel.getAttribute('Id') ?? '';
      const type = rel.getAttribute('Type') ?? '';
      const target = rel.getAttribute('Target') ?? '';
      if (id && target) {
        map.set(id, {
          type,
          target: resolveZipTargetPath(xmlPath, target),
        });
      }
    }
  } catch {
    // ignore malformed rels
  }
  return map;
}

function getElementsByLocalName(root: Document | Element, localName: string): Element[] {
  const results: Element[] = [];
  const all = root.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (el.localName === localName) {
      results.push(el);
    }
  }
  return results;
}

async function extractEmbeddedXlsxImages(buffer: ArrayBuffer): Promise<{
  bySheetName: Record<string, Record<number, EmbeddedExcelImageEntry>>;
  dispimgById: Record<string, EmbeddedExcelImageEntry>;
  totalExtracted: number;
  previewObjectUrls: string[];
}> {
  const bySheetName: Record<string, Record<number, EmbeddedExcelImageEntry>> = {};
  const dispimgById: Record<string, EmbeddedExcelImageEntry> = {};
  const previewObjectUrls: string[] = [];
  let totalExtracted = 0;

  if (typeof DOMParser === 'undefined') {
    return { bySheetName, dispimgById, totalExtracted, previewObjectUrls };
  }

  try {
    const zip = await JSZip.loadAsync(buffer);
    const workbookFile = zip.file('xl/workbook.xml');
    if (!workbookFile) {
      return { bySheetName, dispimgById, totalExtracted, previewObjectUrls };
    }

    const mediaCache = new Map<string, EmbeddedExcelImageEntry>();
    const loadMediaEntry = async (
      mediaPath: string,
    ): Promise<EmbeddedExcelImageEntry | null> => {
      if (mediaCache.has(mediaPath)) return mediaCache.get(mediaPath) ?? null;
      if (totalExtracted >= MAX_EMBEDDED_IMAGES) return null;
      const entry = zip.file(mediaPath);
      if (!entry) return null;
      const ext = mediaPath.split('.').pop()?.toLowerCase() ?? '';
      if (!['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)) {
        return null;
      }
      const bytes = await entry.async('uint8array');
      if (bytes.byteLength === 0 || bytes.byteLength > MAX_SINGLE_EMBEDDED_IMAGE_BYTES) {
        return null;
      }
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy], { type: inferImageMimeType(mediaPath) });
      const previewUrl = URL.createObjectURL(blob);
      previewObjectUrls.push(previewUrl);
      const result: EmbeddedExcelImageEntry = { blob, previewUrl };
      mediaCache.set(mediaPath, result);
      totalExtracted += 1;
      return result;
    };

    const workbookXml = await workbookFile.async('string');
    const wbDoc = new DOMParser().parseFromString(workbookXml, 'application/xml');
    const wbRels = await readZipRelationships(zip, 'xl/workbook.xml');
    const sheetElements = getElementsByLocalName(wbDoc, 'sheet');

    for (const sheetEl of sheetElements) {
      const sheetName = sheetEl.getAttribute('name') ?? '';
      const rId =
        sheetEl.getAttribute('r:id') ??
        sheetEl.getAttributeNS(
          'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
          'id',
        ) ??
        '';
      if (!sheetName || !rId) continue;

      const sheetTarget = wbRels.get(rId)?.target;
      if (!sheetTarget) continue;

      const sheetRels = await readZipRelationships(zip, sheetTarget);
      const drawingTargets: string[] = [];
      for (const rel of sheetRels.values()) {
        if (rel.type.toLowerCase().includes('drawing')) {
          drawingTargets.push(rel.target);
        }
      }
      if (drawingTargets.length === 0) continue;

      const rowImages: Record<number, EmbeddedExcelImageEntry> = {};
      for (const drawingPath of drawingTargets) {
        const drawingFile = zip.file(drawingPath);
        if (!drawingFile) continue;
        const drawingXml = await drawingFile.async('string');
        const drawingDoc = new DOMParser().parseFromString(
          drawingXml,
          'application/xml',
        );
        const drawingRels = await readZipRelationships(zip, drawingPath);

        const anchors = [
          ...getElementsByLocalName(drawingDoc, 'twoCellAnchor'),
          ...getElementsByLocalName(drawingDoc, 'oneCellAnchor'),
        ];

        for (const anchor of anchors) {
          const fromEl = getElementsByLocalName(anchor, 'from')[0];
          const rowEl = fromEl ? getElementsByLocalName(fromEl, 'row')[0] : undefined;
          const rowIndex = rowEl ? Number(rowEl.textContent?.trim()) : NaN;
          if (!Number.isInteger(rowIndex) || rowIndex < 0) continue;

          const blipEl = getElementsByLocalName(anchor, 'blip')[0];
          const embedId =
            blipEl?.getAttribute('r:embed') ??
            blipEl?.getAttributeNS(
              'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
              'embed',
            ) ??
            '';
          if (!embedId) continue;

          const mediaPath = drawingRels.get(embedId)?.target;
          if (!mediaPath) continue;

          const mediaEntry = await loadMediaEntry(mediaPath);
          if (mediaEntry && !(rowIndex in rowImages)) {
            rowImages[rowIndex] = mediaEntry;
          }
        }
      }

      if (Object.keys(rowImages).length > 0) {
        bySheetName[sheetName] = rowImages;
      }
    }

    // Support WPS / Excel cellimages.xml (DISPIMG("ID_xxx", 1))
    const cellImagesFile = zip.file('xl/cellimages.xml');
    if (cellImagesFile) {
      const cellXml = await cellImagesFile.async('string');
      const cellDoc = new DOMParser().parseFromString(cellXml, 'application/xml');
      const cellRels = await readZipRelationships(zip, 'xl/cellimages.xml');
      const cellImageNodes = getElementsByLocalName(cellDoc, 'cellImage');
      for (const node of cellImageNodes) {
        const cNvPr = getElementsByLocalName(node, 'cNvPr')[0];
        const imgId = cNvPr?.getAttribute('name')?.trim() ?? '';
        const blip = getElementsByLocalName(node, 'blip')[0];
        const embedId =
          blip?.getAttribute('r:embed') ??
          blip?.getAttributeNS(
            'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
            'embed',
          ) ??
          '';
        if (!imgId || !embedId) continue;
        const mediaPath = cellRels.get(embedId)?.target;
        if (!mediaPath) continue;
        const mediaEntry = await loadMediaEntry(mediaPath);
        if (mediaEntry) {
          dispimgById[imgId] = mediaEntry;
        }
      }
    }
  } catch {
    // Gracefully fallback when file is CSV, legacy .xls, or has no OOXML media
  }

  return { bySheetName, dispimgById, totalExtracted, previewObjectUrls };
}

export function revokeWorkbookPreviewUrls(
  workbook: ParsedExcelWorkbook | null | undefined,
): void {
  if (!workbook) return;
  for (const url of workbook.previewObjectUrls) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }
}

export async function parseExcelFile(file: File): Promise<ParsedExcelWorkbook> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!['xlsx', 'xls', 'csv', 'ods'].includes(ext)) {
    throw new Error(
      'Format file tidak didukung. Pilih file Excel (.xlsx, .xls) atau CSV (.csv).',
    );
  }
  if (file.size === 0) {
    throw new Error('File Excel kosong dan tidak memiliki data.');
  }
  if (file.size > MAX_EXCEL_FILE_BYTES) {
    throw new Error(
      'Ukuran file melebihi batas maksimal 10 MB. Bagi file menjadi beberapa bagian lebih kecil.',
    );
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: true,
    dense: false,
  });

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('Workbook Excel tidak memiliki sheet yang dapat dibaca.');
  }

  const embedded =
    ext === 'xlsx'
      ? await extractEmbeddedXlsxImages(buffer)
      : {
          bySheetName: {},
          dispimgById: {},
          totalExtracted: 0,
          previewObjectUrls: [],
        };

  const sheets: ParsedExcelSheet[] = [];
  for (const sheetName of workbook.SheetNames.slice(0, MAX_EXCEL_SHEETS)) {
    const ws = workbook.Sheets[sheetName];
    if (!ws) continue;

    // Keep blankrows: true so rawIndex matches 0-based worksheet rows for embedded images
    const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      raw: true,
      defval: '',
      blankrows: true,
    });

    const normalizedRows: string[][] = [];
    const rowSourceIndices: number[] = [];
    let maxCols = 0;
    let truncatedRows = false;

    for (let i = 0; i < rawMatrix.length; i++) {
      const rawRow = Array.isArray(rawMatrix[i]) ? rawMatrix[i] : [];
      const rowStrings = rawRow.map((cell) => stringifyExcelCell(cell));
      if (rowStrings.every((c) => c === '')) continue;

      if (normalizedRows.length >= MAX_EXCEL_ROWS_PER_SHEET + 1) {
        truncatedRows = true;
        break;
      }

      if (rowStrings.length > maxCols) {
        maxCols = rowStrings.length;
      }
      normalizedRows.push(rowStrings);
      rowSourceIndices.push(i);
    }

    if (normalizedRows.length === 0 || maxCols === 0) continue;

    const paddedRows = normalizedRows.map((row) => {
      if (row.length === maxCols) return row;
      const padded = [...row];
      while (padded.length < maxCols) padded.push('');
      return padded;
    });

    sheets.push({
      name: sheetName,
      rows: paddedRows,
      rowSourceIndices,
      embeddedRowImages: embedded.bySheetName[sheetName] ?? {},
      truncatedRows,
    });
  }

  if (sheets.length === 0) {
    revokeWorkbookPreviewUrls({
      fileName: file.name,
      fileSizeBytes: file.size,
      sheets: [],
      dispimgById: {},
      embeddedImageCount: 0,
      previewObjectUrls: embedded.previewObjectUrls,
    });
    throw new Error('Tidak ditemukan baris data di dalam file Excel ini.');
  }

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    sheets,
    dispimgById: embedded.dispimgById,
    embeddedImageCount: embedded.totalExtracted,
    previewObjectUrls: embedded.previewObjectUrls,
  };
}

function normalizeHeaderToken(value: string): string {
  return value
    .toLowerCase()
    .replace(/[_/()-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function createEmptyExcelColumnMapping(): ExcelColumnMapping {
  return {
    namaBarang: null,
    modelBarang: null,
    snBarang: null,
    statusBarang: null,
    pengguna: null,
    kodeBarang: null,
    idRadio: null,
    ipAddress: null,
    noSimCard: null,
    lokasiBarang: null,
    qrcode: null,
    tanggal: null,
    keterangan: null,
    jumlahBarang: null,
    minStok: null,
    gambar: null,
  };
}

export function autoDetectExcelColumnMapping(headers: string[]): ExcelColumnMapping {
  const mapping = createEmptyExcelColumnMapping();
  const usedCols = new Set<number>();
  const normalizedHeaders = headers.map((h) => {
    const token = normalizeHeaderToken(h);
    return FORBIDDEN_HEADER_KEYS.has(token) ? '' : token;
  });

  // Pass 1: exact alias match
  for (const field of EXCEL_IMPORT_FIELDS) {
    const aliasSet = new Set(field.aliases.map(normalizeHeaderToken));
    const idx = normalizedHeaders.findIndex(
      (h, colIdx) => !usedCols.has(colIdx) && h !== '' && aliasSet.has(h),
    );
    if (idx !== -1) {
      mapping[field.key] = idx;
      usedCols.add(idx);
    }
  }

  // Pass 2: substring / partial match for unmapped fields
  for (const field of EXCEL_IMPORT_FIELDS) {
    if (mapping[field.key] !== null) continue;
    const normalizedAliases = field.aliases
      .map(normalizeHeaderToken)
      .filter((a) => a.length >= 3);
    const idx = normalizedHeaders.findIndex((h, colIdx) => {
      if (usedCols.has(colIdx) || !h) return false;
      return normalizedAliases.some(
        (alias) => h.includes(alias) || alias.includes(h),
      );
    });
    if (idx !== -1) {
      mapping[field.key] = idx;
      usedCols.add(idx);
    }
  }

  return mapping;
}

export function normalizeStatusFromExcel(
  rawStatus: string,
  statusRecords: InventoryStatusRecord[],
): string {
  const trimmed = rawStatus.trim();
  if (!trimmed) return 'Tersedia';

  const lower = trimmed.toLowerCase();
  const activeRecords = statusRecords.filter((s) => s.aktif);
  const pool = activeRecords.length > 0 ? activeRecords : statusRecords;

  const exactMatch = pool.find(
    (rec) => rec.namaStatus.trim().toLowerCase() === lower,
  );
  if (exactMatch) {
    return exactMatch.namaStatus.trim().slice(0, FIELD_LIMITS.statusNamaMax);
  }

  if (lower.includes('tersedia') || lower.includes('ready') || lower.includes('standby') || lower === 'stok') {
    return 'Tersedia';
  }
  if (lower.includes('digunakan') || lower.includes('pakai') || lower.includes('terpasang') || lower === 'in use') {
    return 'Digunakan';
  }
  if (lower.includes('pindah') || lower.includes('mutasi') || lower.includes('relokasi')) {
    return 'Pindah';
  }
  if (lower.includes('kembali') || lower.includes('return')) {
    return 'Kembali';
  }
  if (lower.includes('perbaikan') || lower.includes('servis') || lower.includes('service') || lower.includes('repair') || lower.includes('maintenance')) {
    return 'Perbaikan';
  }
  if (lower.includes('rusak') || lower.includes('broken') || lower.includes('damaged')) {
    return 'Rusak';
  }
  if (lower.includes('hilang') || lower.includes('lost')) {
    return 'Hilang';
  }

  return toTitleCase(trimmed).slice(0, FIELD_LIMITS.statusNamaMax) || 'Tersedia';
}

function normalizeSnKey(sn: string): string {
  return sn.trim().toLowerCase();
}

function normalizeRadioIdKey(id: string): string {
  return id.trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizeCodeKey(code: string): string {
  return code.trim().toUpperCase();
}

function normalizeFileMatchKey(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[^a-z0-9_-]+/g, '');
}

function parseNonNegInt(raw: string, fallback: number): { value: number; valid: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: fallback, valid: true };
  const cleaned = trimmed.replace(/[,\s]/g, '');
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0 || num > 1000000) {
    return { value: fallback, valid: false };
  }
  return { value: Math.round(num), valid: true };
}

function resolveCategoryPhotoFallback(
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

function isDirectImageUrlOrDataUrl(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return false;
  return (
    /^data:image\/[a-z0-9.+-]+;base64,/i.test(trimmed) ||
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith('/assets/')
  );
}

function extractDispimgId(val: string): string | null {
  const match = val.match(/DISPIMG\s*\(\s*["']([^"']+)["']/i);
  return match ? match[1].trim() : null;
}

export interface EvaluateExcelRowsParams {
  rows: string[][];
  rowSourceIndices: number[];
  embeddedRowImages: Record<number, EmbeddedExcelImageEntry>;
  dispimgById: Record<string, EmbeddedExcelImageEntry>;
  attachedImages: AttachedImportImage[];
  hasHeaderRow: boolean;
  mapping: ExcelColumnMapping;
  targetCategoryId: 'all' | DeviceCategoryId;
  forceTargetCategory: boolean;
  autoUploadImagesOnImport: boolean;
  existingItems: InventoryItem[];
  activeCategories: DeviceCategoryDefinition[];
  statusRecords: InventoryStatusRecord[];
  isRestrictedCategoryMode: boolean;
  creatableCategoryIds: string[];
  canEditItem: (item: InventoryItem) => boolean;
}

export function evaluateExcelImportRows(
  params: EvaluateExcelRowsParams,
): ExcelImportRowCandidate[] {
  const {
    rows,
    rowSourceIndices,
    embeddedRowImages,
    dispimgById,
    attachedImages,
    hasHeaderRow,
    mapping,
    targetCategoryId,
    forceTargetCategory,
    autoUploadImagesOnImport,
    existingItems,
    activeCategories,
    statusRecords,
    isRestrictedCategoryMode,
    creatableCategoryIds,
    canEditItem,
  } = params;

  const dataRows = hasHeaderRow ? rows.slice(1) : rows;
  const dataSourceIndices = hasHeaderRow
    ? rowSourceIndices.slice(1)
    : rowSourceIndices;
  const startRowNumber = hasHeaderRow ? 2 : 1;

  const normalizeIpKey = (ip: string) => ip.trim().replace(/\s+/g, '').toLowerCase();
  const normalizeSimKey = (sim: string) => sim.trim().replace(/\s+/g, '').toLowerCase();

  const existingBySn = new Map<string, InventoryItem>();
  const existingByKode = new Map<string, InventoryItem>();
  const existingByRadioId = new Map<string, InventoryItem>();
  const existingByIp = new Map<string, InventoryItem>();
  const existingBySim = new Map<string, InventoryItem>();
  for (const item of existingItems) {
    const snKey = normalizeSnKey(item.snBarang || '');
    if (snKey && !existingBySn.has(snKey)) {
      existingBySn.set(snKey, item);
    }
    const kodeKey = normalizeCodeKey(item.kodeBarang || '');
    if (kodeKey && !existingByKode.has(kodeKey)) {
      existingByKode.set(kodeKey, item);
    }
    const radioKey = normalizeRadioIdKey(item.idRadio || '');
    if (radioKey && !existingByRadioId.has(radioKey)) {
      existingByRadioId.set(radioKey, item);
    }
    const ipKey = normalizeIpKey(item.ipAddress || '');
    if (ipKey && !existingByIp.has(ipKey)) {
      existingByIp.set(ipKey, item);
    }
    const simKey = normalizeSimKey(item.noSimCard || '');
    if (simKey && !existingBySim.has(simKey)) {
      existingBySim.set(simKey, item);
    }
  }

  const attachedByExactName = new Map<string, AttachedImportImage>();
  const attachedByStem = new Map<string, AttachedImportImage>();
  for (const img of attachedImages) {
    if (!attachedByExactName.has(img.fileNameLower)) {
      attachedByExactName.set(img.fileNameLower, img);
    }
    const cleanStem = normalizeFileMatchKey(img.stemLower);
    if (cleanStem && !attachedByStem.has(cleanStem)) {
      attachedByStem.set(cleanStem, img);
    }
  }
  const singleSharedAttachment =
    attachedImages.length === 1 ? attachedImages[0] : null;

  const targetCategory =
    targetCategoryId !== 'all'
      ? getDeviceCategoryById(targetCategoryId, activeCategories)
      : null;
  const creatableSet = new Set(creatableCategoryIds);
  const seenFileSns = new Map<string, number>();
  const seenFileRadioIds = new Map<string, number>();
  const seenFileIps = new Map<string, number>();
  const seenFileSims = new Map<string, number>();

  const readCell = (row: string[], field: ExcelImportFieldKey): string => {
    const colIdx = mapping[field];
    if (colIdx === null || colIdx < 0 || colIdx >= row.length) return '';
    return String(row[colIdx] ?? '').trim();
  };

  return dataRows.map((row, idx) => {
    const physicalRowIdx0 = dataSourceIndices[idx] ?? idx + (hasHeaderRow ? 1 : 0);
    const rowNumber = physicalRowIdx0 + 1 || startRowNumber + idx;
    const reasons: string[] = [];

    const rawNama = readCell(row, 'namaBarang');
    const rawModel = readCell(row, 'modelBarang');
    const rawSn = readCell(row, 'snBarang');
    const rawStatus = readCell(row, 'statusBarang');
    const rawPengguna = readCell(row, 'pengguna');
    const rawKode = readCell(row, 'kodeBarang');
    const rawIdRadio = readCell(row, 'idRadio');
    const rawIp = readCell(row, 'ipAddress');
    const rawSim = readCell(row, 'noSimCard');
    const rawLokasi = readCell(row, 'lokasiBarang');
    const rawQr = readCell(row, 'qrcode');
    const rawTanggal = readCell(row, 'tanggal');
    const rawKeterangan = readCell(row, 'keterangan');
    const rawJumlah = readCell(row, 'jumlahBarang');
    const rawMinStok = readCell(row, 'minStok');
    const rawGambar = readCell(row, 'gambar');

    let namaBarang = toTitleCase(rawNama).slice(0, FIELD_LIMITS.namaBarangMax);
    if (targetCategory && (forceTargetCategory || !namaBarang)) {
      namaBarang = targetCategory.defaultNamaBarang.slice(0, FIELD_LIMITS.namaBarangMax);
    }

    const modelBarang = toUppercaseText(rawModel).slice(0, FIELD_LIMITS.modelBarangMax);
    const snBarang = rawSn.trim().slice(0, FIELD_LIMITS.snBarangMax);
    const statusBarang = normalizeStatusFromExcel(rawStatus, statusRecords);
    const kodeBarang = rawKode.trim().toUpperCase().slice(0, FIELD_LIMITS.kodeBarangMax);
    const idRadio = rawIdRadio.trim().replace(/\s+/g, ' ').slice(0, FIELD_LIMITS.idRadioMax);
    const ipAddress = rawIp.trim().slice(0, FIELD_LIMITS.ipAddressMax);
    const noSimCard = rawSim.trim().slice(0, FIELD_LIMITS.noSimCardMax);
    const pengguna = toUppercaseText(rawPengguna).slice(0, FIELD_LIMITS.penggunaMax);
    const lokasiBarang = toTitleCase(rawLokasi).slice(0, FIELD_LIMITS.lokasiBarangMax);
    const keterangan = rawKeterangan.trim().slice(0, FIELD_LIMITS.keteranganMax);

    const parsedDate = normalizeExcelDateValue(rawTanggal);
    if (!parsedDate.valid) {
      reasons.push(`Format tanggal tidak valid ("${rawTanggal}")`);
    }

    const parsedJumlah = parseNonNegInt(rawJumlah, 1);
    if (!parsedJumlah.valid) {
      reasons.push(`Jumlah unit harus angka 0–1.000.000`);
    }

    const parsedMinStok = parseNonNegInt(rawMinStok, 1);
    if (!parsedMinStok.valid) {
      reasons.push(`Min. stok harus angka 0–1.000.000`);
    }

    if (!namaBarang) {
      reasons.push('Nama Barang wajib diisi');
    }
    if (!modelBarang) {
      reasons.push('Model / Merk wajib diisi');
    }
    if (!snBarang) {
      reasons.push('SN Barang wajib diisi');
    }

    const resolvedCatId = targetCategory
      ? forceTargetCategory || !rawNama
        ? targetCategory.id
        : matchItemToDeviceCategory(
            {
              namaBarang,
              modelBarang,
              kodeBarang,
              qrcode: rawQr,
            },
            activeCategories,
          )
      : matchItemToDeviceCategory(
          {
            namaBarang,
            modelBarang,
            kodeBarang,
            qrcode: rawQr,
          },
          activeCategories,
        );

    const resolvedCatMeta = resolvedCatId
      ? getDeviceCategoryById(resolvedCatId, activeCategories)
      : null;
    const matchedCategoryLabel = resolvedCatMeta
      ? `${resolvedCatMeta.qrPrefix} · ${resolvedCatMeta.shortTitle}`
      : 'Umum / Lainnya';

    if (
      isRestrictedCategoryMode &&
      (!resolvedCatId || !creatableSet.has(resolvedCatId))
    ) {
      reasons.push(
        resolvedCatMeta
          ? `Akun Anda tidak memiliki izin tambah data untuk kategori ${resolvedCatMeta.shortTitle}`
          : 'Kategori baris ini tidak termasuk dalam kategori yang diizinkan akun Anda',
      );
    }

    const snKey = normalizeSnKey(snBarang);
    if (snKey) {
      const prevRow = seenFileSns.get(snKey);
      if (prevRow !== undefined) {
        reasons.push(`Duplikat SN di dalam file Excel (sama dengan baris ${prevRow})`);
      } else {
        seenFileSns.set(snKey, rowNumber);
      }
    }

    const rowNeedsIdRadio = requiresIdRadioForCategory(
      {
        selectedCategoryId: resolvedCatId,
        namaBarang,
        modelBarang,
        qrcode: rawQr,
      },
      activeCategories,
    );
    if (rowNeedsIdRadio && !idRadio) {
      reasons.push('ID Radio wajib diisi untuk perangkat Radio HT / Radio RIG');
    }

    const radioIdKey = normalizeRadioIdKey(idRadio);
    if (radioIdKey) {
      const prevRadioRow = seenFileRadioIds.get(radioIdKey);
      if (prevRadioRow !== undefined) {
        reasons.push(
          `Duplikat ID Radio di dalam file Excel (sama dengan baris ${prevRadioRow})`,
        );
      } else {
        seenFileRadioIds.set(radioIdKey, rowNumber);
      }
    }

    const existingItem =
      (snKey ? existingBySn.get(snKey) : undefined) ??
      (kodeBarang ? existingByKode.get(normalizeCodeKey(kodeBarang)) : undefined) ??
      null;

    const duplicateRadioOwner = radioIdKey
      ? existingByRadioId.get(radioIdKey)
      : undefined;
    if (
      duplicateRadioOwner &&
      (!existingItem || duplicateRadioOwner.id !== existingItem.id)
    ) {
      reasons.push(
        `ID Radio "${idRadio}" sudah terdaftar pada "${duplicateRadioOwner.namaBarang}" (${duplicateRadioOwner.snBarang || 'SN kosong'}). ID Radio tidak boleh dobel input`,
      );
    }

    const ipKey = normalizeIpKey(ipAddress);
    if (ipKey) {
      const prevIpRow = seenFileIps.get(ipKey);
      if (prevIpRow !== undefined) {
        reasons.push(
          `Duplikat IP Address di dalam file Excel (sama dengan baris ${prevIpRow})`,
        );
      } else {
        seenFileIps.set(ipKey, rowNumber);
      }

      const duplicateIpOwner = existingByIp.get(ipKey);
      if (
        duplicateIpOwner &&
        (!existingItem || duplicateIpOwner.id !== existingItem.id)
      ) {
        reasons.push(
          `IP Address "${ipAddress}" sudah terdaftar pada "${duplicateIpOwner.namaBarang}" (${duplicateIpOwner.snBarang || 'SN kosong'}). IP Address tidak boleh dobel input`,
        );
      }
    }

    const simKey = normalizeSimKey(noSimCard);
    if (simKey) {
      const prevSimRow = seenFileSims.get(simKey);
      if (prevSimRow !== undefined) {
        reasons.push(
          `Duplikat Nomor SIM Card di dalam file Excel (sama dengan baris ${prevSimRow})`,
        );
      } else {
        seenFileSims.set(simKey, rowNumber);
      }

      const duplicateSimOwner = existingBySim.get(simKey);
      if (
        duplicateSimOwner &&
        (!existingItem || duplicateSimOwner.id !== existingItem.id)
      ) {
        reasons.push(
          `Nomor SIM Card "${noSimCard}" sudah terdaftar pada "${duplicateSimOwner.namaBarang}" (${duplicateSimOwner.snBarang || 'SN kosong'}). Nomor SIM Card tidak boleh dobel input`,
        );
      }
    }

    const statusLower = statusBarang.toLowerCase();
    const isDigunakanOrPindah = statusLower.includes('digunakan');
    if (isDigunakanOrPindah && !pengguna) {
      reasons.push(`Pengguna wajib diisi untuk status "${statusBarang}"`);
    }

    const existingPhotos = existingItem
      ? existingItem.gambarList && existingItem.gambarList.length > 0
        ? existingItem.gambarList
        : existingItem.gambar
          ? [existingItem.gambar]
          : []
      : [];

    // Automatic photo resolution pipeline (embedded xlsx image -> attached image file -> URL -> existing -> automatic category photo)
    let photoSource: ExcelRowPhotoSource = 'none';
    let photoSourceLabel = 'Tanpa Foto';
    let photoPreviewUrl = '';
    let pendingPhotoBlob: Blob | null = null;
    let pendingPresetUrl = '';
    let rawPhotoCell = '';

    const dispImgId = rawGambar ? extractDispimgId(rawGambar) : null;
    const rowDispImg = dispImgId ? dispimgById[dispImgId] : undefined;
    const rowEmbedded = embeddedRowImages[physicalRowIdx0] ?? rowDispImg;

    if (rowEmbedded) {
      photoSource = 'embedded';
      photoSourceLabel = 'Gambar dari Excel';
      photoPreviewUrl = rowEmbedded.previewUrl;
      pendingPhotoBlob = rowEmbedded.blob;
    } else {
      const cleanGambarName = rawGambar.trim().toLowerCase();
      const matchedAttached =
        (cleanGambarName ? attachedByExactName.get(cleanGambarName) : undefined) ??
        (cleanGambarName
          ? attachedByStem.get(normalizeFileMatchKey(cleanGambarName))
          : undefined) ??
        (snBarang
          ? attachedByStem.get(normalizeFileMatchKey(snBarang))
          : undefined) ??
        (kodeBarang
          ? attachedByStem.get(normalizeFileMatchKey(kodeBarang))
          : undefined) ??
        (modelBarang
          ? attachedByStem.get(normalizeFileMatchKey(modelBarang))
          : undefined) ??
        (autoUploadImagesOnImport ? singleSharedAttachment : null);

      if (matchedAttached) {
        photoSource = 'attached-file';
        photoSourceLabel = matchedAttached.file.name;
        photoPreviewUrl = matchedAttached.previewUrl;
        pendingPhotoBlob = matchedAttached.file;
      } else if (rawGambar && isDirectImageUrlOrDataUrl(rawGambar)) {
        photoSource = 'url';
        photoSourceLabel = rawGambar.startsWith('data:')
          ? 'Data URL Excel'
          : 'URL Gambar Excel';
        photoPreviewUrl = rawGambar.trim();
        rawPhotoCell = rawGambar.trim();
      } else if (existingPhotos.length > 0) {
        photoSource = 'existing';
        photoSourceLabel = 'Foto Data Lama';
        photoPreviewUrl = existingPhotos[0];
      } else if (autoUploadImagesOnImport) {
        const autoUrl = resolveCategoryPhotoFallback(
          resolvedCatMeta ?? targetCategory,
        );
        if (autoUrl) {
          photoSource = 'category-auto';
          photoSourceLabel = resolvedCatMeta
            ? `Otomatis (${resolvedCatMeta.qrPrefix})`
            : 'Otomatis (Default)';
          photoPreviewUrl = autoUrl;
          pendingPresetUrl = autoUrl;
        }
      }
    }

    if (
      isDigunakanOrPindah &&
      photoSource === 'none' &&
      existingPhotos.length === 0
    ) {
      reasons.push(
        `Status "${statusBarang}" memerlukan foto barang (aktifkan upload gambar otomatis)`,
      );
    }

    const fallbackPhotos =
      existingPhotos.length > 0
        ? existingPhotos
        : photoPreviewUrl
          ? [photoPreviewUrl]
          : [];

    const qrPrefix = resolvedCatMeta?.qrPrefix ?? 'AST';
    const qrcode = (
      rawQr.trim() ||
      existingItem?.qrcode ||
      (snBarang ? `INV-${qrPrefix}-${snBarang}` : '')
    ).slice(0, FIELD_LIMITS.qrcodeMax);

    const payload: InventoryFormInput = {
      namaBarang: namaBarang || (targetCategory?.defaultNamaBarang ?? ''),
      modelBarang,
      kodeBarang,
      ipAddress,
      noSimCard,
      idRadio,
      snBarang,
      pengguna,
      lokasiBarang,
      gambar: fallbackPhotos[0] ?? '',
      gambarList: fallbackPhotos,
      qrcode,
      tanggal: parsedDate.valid ? parsedDate.value : getLocalTodayIso(),
      statusBarang,
      keterangan,
      jumlahBarang: parsedJumlah.value,
      minStok: parsedMinStok.value,
    };

    let status: ExcelCandidateStatus = 'create';
    if (reasons.length > 0) {
      status = 'invalid';
    } else if (existingItem) {
      if (canEditItem(existingItem)) {
        status = 'duplicate';
      } else {
        status = 'invalid';
        reasons.push(
          `SN "${snBarang}" sudah terdaftar pada "${existingItem.namaBarang}" dan Anda tidak memiliki izin mengubahnya`,
        );
      }
    }

    return {
      rowNumber,
      status,
      reasons,
      matchedCategoryId: resolvedCatId,
      matchedCategoryLabel,
      existingItem,
      photoSource,
      photoSourceLabel,
      photoPreviewUrl,
      pendingPhotoBlob,
      pendingPresetUrl,
      rawPhotoCell,
      payload,
    };
  });
}

export interface PhotoUploadRuntimeCache {
  blobCache: WeakMap<Blob, string>;
  presetUrlCache: Map<string, string>;
}

export function createPhotoUploadRuntimeCache(): PhotoUploadRuntimeCache {
  return {
    blobCache: new WeakMap<Blob, string>(),
    presetUrlCache: new Map<string, string>(),
  };
}

export async function resolveCandidatePhotosForImport(
  candidate: ExcelImportRowCandidate,
  cache: PhotoUploadRuntimeCache,
): Promise<{ gambar: string; gambarList: string[] }> {
  if (candidate.pendingPhotoBlob) {
    let dataUrl = cache.blobCache.get(candidate.pendingPhotoBlob);
    if (!dataUrl) {
      dataUrl = await compressImageToDataUrl(candidate.pendingPhotoBlob, {
        maxDataUrlChars: 140000,
      });
      cache.blobCache.set(candidate.pendingPhotoBlob, dataUrl);
    }
    return {
      gambar: dataUrl,
      gambarList: [dataUrl],
    };
  }

  if (candidate.rawPhotoCell) {
    const raw = candidate.rawPhotoCell.trim();
    if (raw.startsWith('data:image/') && raw.length > FIELD_LIMITS.gambarMax) {
      const resp = await fetch(raw);
      const blob = await resp.blob();
      const compressed = await compressImageToDataUrl(blob, {
        maxDataUrlChars: 140000,
      });
      return {
        gambar: compressed,
        gambarList: [compressed],
      };
    }
    const clean = raw.slice(0, FIELD_LIMITS.gambarMax);
    return {
      gambar: clean,
      gambarList: clean ? [clean] : [],
    };
  }

  if (candidate.photoSource === 'existing' && candidate.payload.gambarList?.length) {
    return {
      gambar: candidate.payload.gambarList[0] ?? '',
      gambarList: candidate.payload.gambarList,
    };
  }

  if (candidate.pendingPresetUrl) {
    let dataUrl = cache.presetUrlCache.get(candidate.pendingPresetUrl);
    if (!dataUrl) {
      dataUrl = await loadPresetImageAsDataUrl(candidate.pendingPresetUrl);
      if (dataUrl.length > FIELD_LIMITS.gambarMax) {
        dataUrl = candidate.pendingPresetUrl.slice(0, FIELD_LIMITS.gambarMax);
      }
      cache.presetUrlCache.set(candidate.pendingPresetUrl, dataUrl);
    }
    return {
      gambar: dataUrl,
      gambarList: dataUrl ? [dataUrl] : [],
    };
  }

  return {
    gambar: candidate.payload.gambar ?? '',
    gambarList: candidate.payload.gambarList ?? [],
  };
}

export function downloadExcelImportTemplate(params: {
  targetCategoryId: 'all' | DeviceCategoryId;
  activeCategories: DeviceCategoryDefinition[];
  statusRecords: InventoryStatusRecord[];
}): string {
  const { targetCategoryId, activeCategories, statusRecords } = params;
  const targetCat =
    targetCategoryId !== 'all'
      ? getDeviceCategoryById(targetCategoryId, activeCategories)
      : null;

  const today = getLocalTodayIso();
  const wb = XLSX.utils.book_new();

  let headers: string[];
  let sampleRows: string[][];

  if (targetCat) {
    const needKode = requiresKodeBarangForCategory(
      { selectedCategoryId: targetCat.id },
      activeCategories,
    );
    const needRadio = requiresIdRadioForCategory(
      { selectedCategoryId: targetCat.id },
      activeCategories,
    );
    const needNet = requiresNetworkSimForCategory(
      { selectedCategoryId: targetCat.id },
      activeCategories,
    );

    headers = [
      'Nama Barang',
      'Model / Merk',
      ...(needKode ? ['Kode Barang'] : []),
      ...(needRadio ? ['ID Radio'] : []),
      ...(needNet ? ['IP Address', 'Nomor SIM Card'] : []),
      'SN Barang',
      'Status Barang',
      'Pengguna',
      'Lokasi Penyimpanan',
      'Kode QR',
      'Tanggal',
      'Keterangan',
      'Jumlah Unit',
      'Min. Stok',
      'Gambar / Foto',
    ];

    const sampleModelA = targetCat.suggestedModels[0] ?? `${targetCat.qrPrefix}-PRO-01`;
    const sampleModelB = targetCat.suggestedModels[1] ?? sampleModelA;

    const buildSampleRow = (
      idx: number,
      model: string,
      status: string,
      pengguna: string,
      lokasi: string,
      note: string,
    ): string[] => [
      targetCat.defaultNamaBarang,
      model.toUpperCase(),
      ...(needKode ? [`${targetCat.qrPrefix}-${String(idx).padStart(3, '0')}`] : []),
      ...(needRadio ? [`${targetCat.qrPrefix}-RAD-0${idx}`] : []),
      ...(needNet ? [`10.10.20.${10 + idx}`, `0811990011${idx}`] : []),
      `${targetCat.qrPrefix}-SN-${today.replace(/-/g, '')}-00${idx}`,
      status,
      pengguna,
      lokasi,
      `INV-${targetCat.qrPrefix}-00${idx}`,
      today,
      note,
      '1',
      '1',
      '',
    ];

    sampleRows = [
      buildSampleRow(
        1,
        sampleModelA,
        'Tersedia',
        '',
        'Gudang Utama',
        'Unit siap pakai hasil impor Excel',
      ),
      buildSampleRow(
        2,
        sampleModelB,
        'Digunakan',
        'TIM OPERASIONAL 1',
        'Posko Lapangan',
        'Digunakan di lapangan',
      ),
    ];
  } else {
    headers = [
      'Nama Barang',
      'Model / Merk',
      'Kode Barang',
      'ID Radio',
      'IP Address',
      'Nomor SIM Card',
      'SN Barang',
      'Status Barang',
      'Pengguna',
      'Lokasi Penyimpanan',
      'Kode QR',
      'Tanggal',
      'Keterangan',
      'Jumlah Unit',
      'Min. Stok',
      'Gambar / Foto',
    ];

    const categoriesToSample =
      activeCategories.length > 0 ? activeCategories : DEVICE_INPUT_CATEGORIES;

    sampleRows = categoriesToSample.slice(0, 6).map((cat, idx) => {
      const num = idx + 1;
      const needKode = requiresKodeBarangForCategory(
        { selectedCategoryId: cat.id },
        activeCategories,
      );
      const needRadio = requiresIdRadioForCategory(
        { selectedCategoryId: cat.id },
        activeCategories,
      );
      const needNet = requiresNetworkSimForCategory(
        { selectedCategoryId: cat.id },
        activeCategories,
      );
      const model = (cat.suggestedModels[0] ?? `${cat.qrPrefix} SERIES`).toUpperCase();
      return [
        cat.defaultNamaBarang,
        model,
        needKode ? `${cat.qrPrefix}-${String(num).padStart(3, '0')}` : '',
        needRadio ? `RAD-${cat.qrPrefix}-0${num}` : '',
        needNet ? `10.10.30.${10 + num}` : '',
        needNet ? `0812880022${num}` : '',
        `${cat.qrPrefix}-SN-${today.replace(/-/g, '')}-00${num}`,
        num % 2 === 0 ? 'Digunakan' : 'Tersedia',
        num % 2 === 0 ? `REGU ${cat.qrPrefix} ${num}` : '',
        num % 2 === 0 ? 'Pos Operasional' : 'Gudang Utama',
        `INV-${cat.qrPrefix}-00${num}`,
        today,
        `Contoh data tabel ${cat.shortTitle}`,
        '1',
        '1',
        '',
      ];
    });
  }

  const mainSheetName = targetCat
    ? `Impor ${targetCat.qrPrefix}`.slice(0, 31)
    : 'Template Data Barang';
  const wsMain = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
  wsMain['!cols'] = headers.map((h) => ({
    wch: Math.max(h.length + 4, 18),
  }));
  XLSX.utils.book_append_sheet(wb, wsMain, mainSheetName);

  const activeStatuses = statusRecords
    .filter((s) => s.aktif)
    .map((s) => s.namaStatus);
  const statusListText =
    activeStatuses.length > 0
      ? activeStatuses.join(', ')
      : 'Tersedia, Digunakan, Perbaikan, Rusak, Hilang, Pindah, Kembali';

  const guideRows: string[][] = [
    ['Kolom / Aturan', 'Penjelasan'],
    ['Nama Barang', 'Menentukan pengelompokan tabel kategori (HT, RIG, HHT, Pager, VMT, atau kategori kustom).'],
    ['Model / Merk', 'Wajib diisi pada setiap baris.'],
    ['SN Barang', 'Wajib diisi dan harus unik. Jika SN sudah ada, bisa dipilih mode Lewati atau Perbarui Data Lama.'],
    ['Kode Barang', 'Untuk HHT, Pager, VMT, atau kategori berkode khusus, kode baru akan diurutkan otomatis oleh sistem saat penambahan.'],
    ['ID Radio', 'Wajib diisi dan harus unik (tidak boleh dobel) untuk tabel Radio HT dan Radio RIG.'],
    ['IP Address & Nomor SIM Card', 'Khusus untuk tabel HHT, Pager, dan VMT.'],
    ['Status Barang', `Status valid saat ini: ${statusListText}`],
    ['Pengguna', 'Wajib diisi jika Status Barang bernilai Digunakan.'],
    ['Tanggal', 'Gunakan format YYYY-MM-DD (misal 2026-11-27) atau format tanggal Excel standar.'],
    ['Gambar / Foto', 'Opsional: kosongkan agar foto kategori diunggah otomatis saat impor, tempel URL gambar, sisipkan gambar di file .xlsx, atau lampirkan file foto bernama SN/Kode.'],
    ['', ''],
    ['Daftar Kategori Aktif', 'Kode QR / Prefix'],
    ...activeCategories.map((c) => [c.defaultNamaBarang, c.qrPrefix]),
  ];

  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 30 }, { wch: 80 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan Pengisian');

  const safeSlug = targetCat
    ? targetCat.id.toLowerCase().replace(/[^a-z0-9_-]/g, '-')
    : 'semua-tabel';
  const fileName = `template-impor-${safeSlug}-${today}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}
