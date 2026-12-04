import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import {
  getDisplayKodeBarang,
  requiresStatusDescription,
  shouldClearStatusDescription,
  type InventoryItem,
  type InventoryStatusRecord,
} from '../types/inventory';
import {
  DEVICE_INPUT_CATEGORIES,
  matchItemToDeviceCategory,
  type DeviceCategoryDefinition,
} from './deviceCatalog';
import type { MonthlyInventorySummary } from './monthlyReport';
import {
  buildDynamicPrintStatusColumns,
  normalizeStatusKey,
  resolveStatusPrintEntry,
} from './statusPrint';

export type PrintSignatureLayout = 'two' | 'three' | 'right-only' | 'left-only' | 'none';
export type PrintReportDensity = 'normal' | 'compact';
export type PrintFontScale = 'sm' | 'md' | 'lg';
export type PrintSignatureSpace = 'compact' | 'normal' | 'tall';
export type PrintMarginPreset = 'narrow' | 'normal' | 'wide';
export type PrintColorTheme = 'blue' | 'slate' | 'emerald' | 'mono';
export type PrintTableBorderStyle = 'grid' | 'horizontal';
export type PrintKopAlignment = 'left' | 'center';
export type PrintSortOption =
  | 'default'
  | 'date_desc'
  | 'date_asc'
  | 'name_asc'
  | 'kode_asc'
  | 'status_asc'
  | 'pic_asc';
export type PrintLabelColumns = 2 | 3 | 4;
export type PrintLabelBorderStyle = 'dashed' | 'solid' | 'none';

export interface CompanyLetterheadConfig {
  companyName: string;
  department: string;
  address: string;
  contact: string;
  reportTitle: string;
  reportSubtitle?: string;
  customDocNumber?: string;
  signerName: string;
  signerTitle: string;
  // Pengaturan Yang Bertanda Tangan
  signatureLayout?: PrintSignatureLayout;
  signatureLocation?: string;
  showSignatureDate?: boolean;
  showSignerDocRef?: boolean;
  signatureAlign?: 'left' | 'center';
  signatureSpaceSize?: PrintSignatureSpace;
  leftSignerHeader?: string;
  leftSignerTitle?: string;
  leftSignerName?: string;
  leftSignerNip?: string;
  middleSignerHeader?: string;
  middleSignerTitle?: string;
  middleSignerName?: string;
  middleSignerNip?: string;
  rightSignerHeader?: string;
  rightSignerNip?: string;
  // Pengaturan Kop, Logo, Catatan & Watermark
  showKopSurat?: boolean;
  showKopLogo?: boolean;
  kopLogoDataUrl?: string;
  kopAlignment?: PrintKopAlignment;
  footerNoteText?: string;
  showPdfPageNumbers?: boolean;
  watermarkText?: string;
  // Pengaturan Bagian Dokumen Print
  showDocMetadata?: boolean;
  showReportTitleHeader?: boolean;
  showExecutiveSummary?: boolean;
  showSummaryMatrix?: boolean;
  showPicDistribution?: boolean;
  showDetailTable?: boolean;
  showExceptionsAppendix?: boolean;
  showDocumentFooter?: boolean;
  // Pengaturan Kolom Tabel Print
  showNoColumn?: boolean;
  showPhotoColumn?: boolean;
  showKodeBarangColumn?: boolean;
  showModelColumn?: boolean;
  showCategoryColumn?: boolean;
  showSnColumn?: boolean;
  showPicColumn?: boolean;
  showDateColumn?: boolean;
  showStatusColumn?: boolean;
  showItemNotesInTable?: boolean;
  showQrColumn?: boolean;
  // Pengaturan Kertas, Margin, Gaya Tabel & Pengurutan
  printMarginPreset?: PrintMarginPreset;
  printColorTheme?: PrintColorTheme;
  tableBorderStyle?: PrintTableBorderStyle;
  showZebraStripes?: boolean;
  repeatTableHeader?: boolean;
  printSortBy?: PrintSortOption;
  // Pengaturan Kerapatan, Huruf & Label QR
  reportDensity?: PrintReportDensity;
  fontScale?: PrintFontScale;
  tableQrSize?: number;
  labelQrSize?: number;
  showLabelHeader?: boolean;
  labelGridColumns?: PrintLabelColumns;
  labelBorderStyle?: PrintLabelBorderStyle;
  labelShowCompanyName?: boolean;
  labelShowKode?: boolean;
  labelShowModel?: boolean;
  labelShowSn?: boolean;
  labelShowStatus?: boolean;
  labelShowPicDate?: boolean;
}

export const DEFAULT_LETTERHEAD_CONFIG: CompanyLetterheadConfig = {
  companyName: 'PT INVENTA NUSANTARA',
  department: 'DIVISI SARANA, PRASARANA & MANAJEMEN ASET',
  address: 'JL. JENDERAL SUDIRMAN KAV. 45, JAKARTA SELATAN 12930',
  contact: 'TELP. (021) 555-0192 · EMAIL: INVENTARIS@INVENTA-APP.ID',
  reportTitle: 'LAPORAN RINGKASAN INVENTARIS BARANG',
  reportSubtitle: '',
  customDocNumber: '',
  signerName: '',
  signerTitle: 'PENANGGUNG JAWAB INVENTARIS',
  signatureLayout: 'two',
  signatureLocation: '',
  showSignatureDate: true,
  showSignerDocRef: true,
  signatureAlign: 'center',
  signatureSpaceSize: 'normal',
  leftSignerHeader: 'DISUSUN / DIPERIKSA OLEH,',
  leftSignerTitle: '',
  leftSignerName: '',
  leftSignerNip: '',
  middleSignerHeader: 'DIKETAHUI / DIVERIFIKASI OLEH,',
  middleSignerTitle: 'KEPALA BAGIAN OPERASIONAL',
  middleSignerName: '',
  middleSignerNip: '',
  rightSignerHeader: 'MENGETAHUI & MENYETUJUI,',
  rightSignerNip: '',
  showKopSurat: true,
  showKopLogo: true,
  kopLogoDataUrl: '',
  kopAlignment: 'left',
  footerNoteText: '',
  showPdfPageNumbers: true,
  watermarkText: '',
  showDocMetadata: true,
  showReportTitleHeader: true,
  showExecutiveSummary: true,
  showSummaryMatrix: true,
  showPicDistribution: true,
  showDetailTable: true,
  showExceptionsAppendix: true,
  showDocumentFooter: true,
  showNoColumn: true,
  showPhotoColumn: true,
  showKodeBarangColumn: true,
  showModelColumn: true,
  showCategoryColumn: true,
  showSnColumn: true,
  showPicColumn: true,
  showDateColumn: true,
  showStatusColumn: true,
  showItemNotesInTable: true,
  showQrColumn: true,
  printMarginPreset: 'normal',
  printColorTheme: 'blue',
  tableBorderStyle: 'grid',
  showZebraStripes: true,
  repeatTableHeader: true,
  printSortBy: 'default',
  reportDensity: 'normal',
  fontScale: 'md',
  tableQrSize: 30,
  labelQrSize: 70,
  showLabelHeader: true,
  labelGridColumns: 3,
  labelBorderStyle: 'dashed',
  labelShowCompanyName: false,
  labelShowKode: true,
  labelShowModel: true,
  labelShowSn: true,
  labelShowStatus: false,
  labelShowPicDate: true,
};

export function normalizeLetterheadConfig(raw: unknown): CompanyLetterheadConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_LETTERHEAD_CONFIG };
  }
  const r = raw as Partial<CompanyLetterheadConfig>;
  const clampUpper = (val: unknown, max: number) =>
    typeof val === 'string' ? val.trim().slice(0, max).toUpperCase() : '';

  const companyName = clampUpper(r.companyName, 160) || DEFAULT_LETTERHEAD_CONFIG.companyName;
  const department = clampUpper(r.department, 160) || DEFAULT_LETTERHEAD_CONFIG.department;
  const address = clampUpper(r.address, 240) || DEFAULT_LETTERHEAD_CONFIG.address;
  const contact = clampUpper(r.contact, 240) || DEFAULT_LETTERHEAD_CONFIG.contact;
  const reportTitle = clampUpper(r.reportTitle, 160) || DEFAULT_LETTERHEAD_CONFIG.reportTitle;
  const reportSubtitle = clampUpper(r.reportSubtitle, 160);
  const customDocNumber = clampUpper(r.customDocNumber, 80);
  const footerNoteText = clampUpper(r.footerNoteText, 200);
  const watermarkText = clampUpper(r.watermarkText, 80);
  const signatureLocation = clampUpper(r.signatureLocation, 100);
  const leftSignerHeader =
    clampUpper(r.leftSignerHeader, 120) || DEFAULT_LETTERHEAD_CONFIG.leftSignerHeader;
  const leftSignerTitle = clampUpper(r.leftSignerTitle, 160);
  const leftSignerName = clampUpper(r.leftSignerName, 160);
  const leftSignerNip = clampUpper(r.leftSignerNip, 60);
  const middleSignerHeader =
    clampUpper(r.middleSignerHeader, 120) || DEFAULT_LETTERHEAD_CONFIG.middleSignerHeader;
  const middleSignerTitle =
    clampUpper(r.middleSignerTitle, 160) || DEFAULT_LETTERHEAD_CONFIG.middleSignerTitle;
  const middleSignerName = clampUpper(r.middleSignerName, 160);
  const middleSignerNip = clampUpper(r.middleSignerNip, 60);
  const rightSignerHeader =
    clampUpper(r.rightSignerHeader, 120) || DEFAULT_LETTERHEAD_CONFIG.rightSignerHeader;
  const signerTitle = clampUpper(r.signerTitle, 160) || DEFAULT_LETTERHEAD_CONFIG.signerTitle;
  const signerName = clampUpper(r.signerName, 160);
  const rightSignerNip = clampUpper(r.rightSignerNip, 60);
  const kopLogoDataUrl =
    typeof r.kopLogoDataUrl === 'string' && r.kopLogoDataUrl.length <= 350000
      ? r.kopLogoDataUrl
      : '';

  const boolOr = (val: unknown, fallback: boolean): boolean =>
    typeof val === 'boolean' ? val : fallback;
  const pickEnum = <T extends string>(
    val: unknown,
    allowed: readonly T[],
    fallback: T,
  ): T => (typeof val === 'string' && (allowed as readonly string[]).includes(val) ? (val as T) : fallback);
  const clampNumber = (val: unknown, min: number, max: number, fallback: number): number => {
    const n = typeof val === 'number' ? val : Number(val);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
  };
  const labelGridColumnsRaw = Number(r.labelGridColumns);
  const labelGridColumns: PrintLabelColumns =
    labelGridColumnsRaw === 2 || labelGridColumnsRaw === 3 || labelGridColumnsRaw === 4
      ? labelGridColumnsRaw
      : (DEFAULT_LETTERHEAD_CONFIG.labelGridColumns ?? 3);

  return {
    companyName,
    department,
    address,
    contact,
    reportTitle,
    reportSubtitle,
    customDocNumber,
    signerName,
    signerTitle,
    signatureLayout: pickEnum(
      r.signatureLayout,
      ['two', 'three', 'right-only', 'left-only', 'none'] as const,
      DEFAULT_LETTERHEAD_CONFIG.signatureLayout ?? 'two',
    ),
    signatureLocation,
    showSignatureDate: boolOr(r.showSignatureDate, DEFAULT_LETTERHEAD_CONFIG.showSignatureDate ?? true),
    showSignerDocRef: boolOr(r.showSignerDocRef, DEFAULT_LETTERHEAD_CONFIG.showSignerDocRef ?? true),
    signatureAlign: pickEnum(
      r.signatureAlign,
      ['left', 'center'] as const,
      DEFAULT_LETTERHEAD_CONFIG.signatureAlign ?? 'center',
    ),
    signatureSpaceSize: pickEnum(
      r.signatureSpaceSize,
      ['compact', 'normal', 'tall'] as const,
      DEFAULT_LETTERHEAD_CONFIG.signatureSpaceSize ?? 'normal',
    ),
    leftSignerHeader,
    leftSignerTitle,
    leftSignerName,
    leftSignerNip,
    middleSignerHeader,
    middleSignerTitle,
    middleSignerName,
    middleSignerNip,
    rightSignerHeader,
    rightSignerNip,
    showKopSurat: boolOr(r.showKopSurat, DEFAULT_LETTERHEAD_CONFIG.showKopSurat ?? true),
    showKopLogo: boolOr(r.showKopLogo, DEFAULT_LETTERHEAD_CONFIG.showKopLogo ?? true),
    kopLogoDataUrl,
    kopAlignment: pickEnum(
      r.kopAlignment,
      ['left', 'center'] as const,
      DEFAULT_LETTERHEAD_CONFIG.kopAlignment ?? 'left',
    ),
    footerNoteText,
    showPdfPageNumbers: boolOr(
      r.showPdfPageNumbers,
      DEFAULT_LETTERHEAD_CONFIG.showPdfPageNumbers ?? true,
    ),
    watermarkText,
    showDocMetadata: boolOr(r.showDocMetadata, DEFAULT_LETTERHEAD_CONFIG.showDocMetadata ?? true),
    showReportTitleHeader: boolOr(
      r.showReportTitleHeader,
      DEFAULT_LETTERHEAD_CONFIG.showReportTitleHeader ?? true,
    ),
    showExecutiveSummary: boolOr(
      r.showExecutiveSummary,
      DEFAULT_LETTERHEAD_CONFIG.showExecutiveSummary ?? true,
    ),
    showSummaryMatrix: boolOr(
      r.showSummaryMatrix,
      DEFAULT_LETTERHEAD_CONFIG.showSummaryMatrix ?? true,
    ),
    showPicDistribution: boolOr(
      r.showPicDistribution,
      DEFAULT_LETTERHEAD_CONFIG.showPicDistribution ?? true,
    ),
    showDetailTable: boolOr(r.showDetailTable, DEFAULT_LETTERHEAD_CONFIG.showDetailTable ?? true),
    showExceptionsAppendix: boolOr(
      r.showExceptionsAppendix,
      DEFAULT_LETTERHEAD_CONFIG.showExceptionsAppendix ?? true,
    ),
    showDocumentFooter: boolOr(
      r.showDocumentFooter,
      DEFAULT_LETTERHEAD_CONFIG.showDocumentFooter ?? true,
    ),
    showNoColumn: boolOr(r.showNoColumn, DEFAULT_LETTERHEAD_CONFIG.showNoColumn ?? true),
    showPhotoColumn: boolOr(r.showPhotoColumn, DEFAULT_LETTERHEAD_CONFIG.showPhotoColumn ?? true),
    showKodeBarangColumn: boolOr(
      r.showKodeBarangColumn,
      DEFAULT_LETTERHEAD_CONFIG.showKodeBarangColumn ?? true,
    ),
    showModelColumn: boolOr(r.showModelColumn, DEFAULT_LETTERHEAD_CONFIG.showModelColumn ?? true),
    showCategoryColumn: boolOr(
      r.showCategoryColumn,
      DEFAULT_LETTERHEAD_CONFIG.showCategoryColumn ?? true,
    ),
    showSnColumn: boolOr(r.showSnColumn, DEFAULT_LETTERHEAD_CONFIG.showSnColumn ?? true),
    showPicColumn: boolOr(r.showPicColumn, DEFAULT_LETTERHEAD_CONFIG.showPicColumn ?? true),
    showDateColumn: boolOr(r.showDateColumn, DEFAULT_LETTERHEAD_CONFIG.showDateColumn ?? true),
    showStatusColumn: boolOr(r.showStatusColumn, DEFAULT_LETTERHEAD_CONFIG.showStatusColumn ?? true),
    showItemNotesInTable: boolOr(
      r.showItemNotesInTable,
      DEFAULT_LETTERHEAD_CONFIG.showItemNotesInTable ?? true,
    ),
    showQrColumn: boolOr(r.showQrColumn, DEFAULT_LETTERHEAD_CONFIG.showQrColumn ?? true),
    printMarginPreset: pickEnum(
      r.printMarginPreset,
      ['narrow', 'normal', 'wide'] as const,
      DEFAULT_LETTERHEAD_CONFIG.printMarginPreset ?? 'normal',
    ),
    printColorTheme: pickEnum(
      r.printColorTheme,
      ['blue', 'slate', 'emerald', 'mono'] as const,
      DEFAULT_LETTERHEAD_CONFIG.printColorTheme ?? 'blue',
    ),
    tableBorderStyle: pickEnum(
      r.tableBorderStyle,
      ['grid', 'horizontal'] as const,
      DEFAULT_LETTERHEAD_CONFIG.tableBorderStyle ?? 'grid',
    ),
    showZebraStripes: boolOr(r.showZebraStripes, DEFAULT_LETTERHEAD_CONFIG.showZebraStripes ?? true),
    repeatTableHeader: boolOr(
      r.repeatTableHeader,
      DEFAULT_LETTERHEAD_CONFIG.repeatTableHeader ?? true,
    ),
    printSortBy: pickEnum(
      r.printSortBy,
      ['default', 'date_desc', 'date_asc', 'name_asc', 'kode_asc', 'status_asc', 'pic_asc'] as const,
      DEFAULT_LETTERHEAD_CONFIG.printSortBy ?? 'default',
    ),
    reportDensity: pickEnum(
      r.reportDensity,
      ['normal', 'compact'] as const,
      DEFAULT_LETTERHEAD_CONFIG.reportDensity ?? 'normal',
    ),
    fontScale: pickEnum(
      r.fontScale,
      ['sm', 'md', 'lg'] as const,
      DEFAULT_LETTERHEAD_CONFIG.fontScale ?? 'md',
    ),
    tableQrSize: clampNumber(
      r.tableQrSize,
      16,
      80,
      DEFAULT_LETTERHEAD_CONFIG.tableQrSize ?? 30,
    ),
    labelQrSize: clampNumber(
      r.labelQrSize,
      32,
      160,
      DEFAULT_LETTERHEAD_CONFIG.labelQrSize ?? 70,
    ),
    showLabelHeader: boolOr(r.showLabelHeader, DEFAULT_LETTERHEAD_CONFIG.showLabelHeader ?? true),
    labelGridColumns,
    labelBorderStyle: pickEnum(
      r.labelBorderStyle,
      ['dashed', 'solid', 'none'] as const,
      DEFAULT_LETTERHEAD_CONFIG.labelBorderStyle ?? 'dashed',
    ),
    labelShowCompanyName: boolOr(
      r.labelShowCompanyName,
      DEFAULT_LETTERHEAD_CONFIG.labelShowCompanyName ?? false,
    ),
    labelShowKode: boolOr(r.labelShowKode, DEFAULT_LETTERHEAD_CONFIG.labelShowKode ?? true),
    labelShowModel: boolOr(r.labelShowModel, DEFAULT_LETTERHEAD_CONFIG.labelShowModel ?? true),
    labelShowSn: boolOr(r.labelShowSn, DEFAULT_LETTERHEAD_CONFIG.labelShowSn ?? true),
    labelShowStatus: boolOr(r.labelShowStatus, DEFAULT_LETTERHEAD_CONFIG.labelShowStatus ?? false),
    labelShowPicDate: boolOr(
      r.labelShowPicDate,
      DEFAULT_LETTERHEAD_CONFIG.labelShowPicDate ?? true,
    ),
  };
}

function uppercasePdfMatrix(rows: string[][]): string[][] {
  return rows.map((row) => row.map((cell) => String(cell ?? '').toUpperCase()));
}

export interface PdfExportOptions {
  letterhead: CompanyLetterheadConfig;
  printedBy: string;
  filterSummary?: string;
  orientation?: 'portrait' | 'landscape';
  activeCategories?: DeviceCategoryDefinition[];
  activeStatuses?: InventoryStatusRecord[];
}

export function sortPrintItems(
  items: InventoryItem[],
  sortBy: PrintSortOption = 'default',
): InventoryItem[] {
  if (!sortBy || sortBy === 'default') return items;
  const copy = [...items];
  switch (sortBy) {
    case 'date_desc':
      return copy.sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
    case 'date_asc':
      return copy.sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || ''));
    case 'name_asc':
      return copy.sort((a, b) => (a.namaBarang || '').localeCompare(b.namaBarang || '', 'id'));
    case 'kode_asc':
      return copy.sort((a, b) =>
        (getDisplayKodeBarang(a) || 'zzz').localeCompare(
          getDisplayKodeBarang(b) || 'zzz',
          'id',
          { numeric: true },
        ),
      );
    case 'status_asc':
      return copy.sort((a, b) =>
        (a.statusBarang || '').localeCompare(b.statusBarang || '', 'id'),
      );
    case 'pic_asc':
      return copy.sort((a, b) =>
        (a.pengguna || 'zzz').localeCompare(b.pengguna || 'zzz', 'id'),
      );
    default:
      return copy;
  }
}

interface PdfThemePalette {
  accent: [number, number, number];
  deptText: [number, number, number];
  kopRule: [number, number, number];
  tableHeadBg: [number, number, number];
  tableHeadText: [number, number, number];
  tableFootBg: [number, number, number];
  readinessBar: [number, number, number];
  logoFill: [number, number, number];
}

const PDF_THEME_RGB: Record<PrintColorTheme, PdfThemePalette> = {
  blue: {
    accent: [29, 78, 216],
    deptText: [30, 64, 175],
    kopRule: [29, 78, 216],
    tableHeadBg: [241, 245, 249],
    tableHeadText: [15, 23, 42],
    tableFootBg: [241, 245, 249],
    readinessBar: [37, 99, 235],
    logoFill: [29, 78, 216],
  },
  slate: {
    accent: [51, 65, 85],
    deptText: [51, 65, 85],
    kopRule: [100, 116, 139],
    tableHeadBg: [241, 245, 249],
    tableHeadText: [15, 23, 42],
    tableFootBg: [241, 245, 249],
    readinessBar: [51, 65, 85],
    logoFill: [30, 41, 59],
  },
  emerald: {
    accent: [4, 120, 87],
    deptText: [6, 95, 70],
    kopRule: [4, 120, 87],
    tableHeadBg: [236, 253, 245],
    tableHeadText: [15, 23, 42],
    tableFootBg: [236, 253, 245],
    readinessBar: [5, 150, 105],
    logoFill: [4, 120, 87],
  },
  mono: {
    accent: [15, 23, 42],
    deptText: [15, 23, 42],
    kopRule: [15, 23, 42],
    tableHeadBg: [241, 245, 249],
    tableHeadText: [2, 6, 23],
    tableFootBg: [241, 245, 249],
    readinessBar: [15, 23, 42],
    logoFill: [15, 23, 42],
  },
};

function getPdfMarginMm(preset?: PrintMarginPreset): number {
  if (preset === 'narrow') return 9;
  if (preset === 'wide') return 18;
  return 13;
}

function drawPdfKopLogo(
  doc: jsPDF,
  lh: CompanyLetterheadConfig,
  logoX: number,
  logoY: number,
  logoSize: number,
  theme: PdfThemePalette,
): void {
  const customLogo = lh.kopLogoDataUrl?.trim();
  if (customLogo && customLogo.startsWith('data:image/')) {
    try {
      const format =
        customLogo.includes('image/jpeg') || customLogo.includes('image/jpg')
          ? 'JPEG'
          : 'PNG';
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.roundedRect(logoX, logoY, logoSize, logoSize, 0.8, 0.8, 'FD');
      doc.addImage(
        customLogo,
        format,
        logoX + 0.8,
        logoY + 0.8,
        logoSize - 1.6,
        logoSize - 1.6,
      );
      return;
    } catch {
      // Fallback to crisp vector badge if custom image fails to decode
    }
  }
  doc.setFillColor(...theme.logoFill);
  doc.roundedRect(logoX, logoY, logoSize, logoSize, 2, 2, 'F');
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.35);
  doc.roundedRect(
    logoX + 0.8,
    logoY + 0.8,
    logoSize - 1.6,
    logoSize - 1.6,
    1.5,
    1.5,
    'S',
  );
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('IN', logoX + logoSize / 2, logoY + logoSize / 2 + 1.4, {
    align: 'center',
  });
}

function drawPdfDocumentHeader(
  doc: jsPDF,
  params: {
    lh: CompanyLetterheadConfig;
    theme: PdfThemePalette;
    marginX: number;
    pageWidth: number;
    contentWidth: number;
    docNumber: string;
    printedDate: string;
    printedDateLong: string;
    printedTime: string;
    printedBy: string;
    reportTitle: string;
    reportSubtitle?: string;
    scopeLine: string;
    totalCountText: string;
    extraMetaRow?: { label: string; value: string };
  },
): number {
  const {
    lh,
    theme,
    marginX,
    pageWidth,
    contentWidth,
    docNumber,
    printedDate,
    printedTime,
    printedBy,
    reportTitle,
    reportSubtitle,
    scopeLine,
    totalCountText,
    extraMetaRow,
  } = params;

  // Crisp top accent bar matching print view border-t-4
  doc.setFillColor(...theme.accent);
  doc.rect(0, 0, pageWidth, 1.3, 'F');

  let cursorY = Math.max(10, marginX);
  const showKop = lh.showKopSurat !== false;
  const showLogo = lh.showKopLogo !== false;
  const showMeta = lh.showDocMetadata !== false;
  const isCenterKop = lh.kopAlignment === 'center';
  const companyName = (
    lh.companyName || DEFAULT_LETTERHEAD_CONFIG.companyName
  ).toUpperCase();
  const department = (
    lh.department || DEFAULT_LETTERHEAD_CONFIG.department
  ).toUpperCase();
  const address = (
    lh.address || DEFAULT_LETTERHEAD_CONFIG.address
  ).toUpperCase();
  const contact = (
    lh.contact || DEFAULT_LETTERHEAD_CONFIG.contact
  ).toUpperCase();

  if (showKop || showMeta) {
    const metaBoxW = showMeta ? (contentWidth > 220 ? 70 : 62) : 0;
    const gapBetweenKopAndMeta = showKop && showMeta ? 6 : 0;
    const kopAreaW = showKop ? contentWidth - metaBoxW - gapBetweenKopAndMeta : 0;
    let kopBottomY = cursorY;
    let metaBottomY = cursorY;

    if (showKop) {
      const logoSize = showLogo ? 13 : 0;
      const textStartX =
        isCenterKop && !showMeta
          ? pageWidth / 2
          : isCenterKop
            ? marginX + (showLogo ? logoSize + 3.5 : 0) + (kopAreaW - (showLogo ? logoSize + 3.5 : 0)) / 2
            : marginX + (showLogo ? logoSize + 4 : 0);
      const maxTextW = Math.max(40, kopAreaW - (showLogo ? logoSize + 4.5 : 0));
      const textAlign = isCenterKop ? 'center' : 'left';

      if (showLogo) {
        drawPdfKopLogo(doc, lh, marginX, cursorY, logoSize, theme);
      }

      doc.setTextColor(2, 6, 23);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12.5);
      const compLines = doc.splitTextToSize(companyName, maxTextW) as string[];
      doc.text(compLines, textStartX, cursorY + 3.8, { align: textAlign });
      let textY = cursorY + 3.8 + compLines.length * 4.4;

      doc.setTextColor(...theme.deptText);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      const deptLines = doc.splitTextToSize(department, maxTextW) as string[];
      doc.text(deptLines, textStartX, textY, { align: textAlign });
      textY += deptLines.length * 3.6 + 0.6;

      doc.setTextColor(71, 85, 105);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      const addrLines = doc.splitTextToSize(address, maxTextW) as string[];
      doc.text(addrLines, textStartX, textY, { align: textAlign });
      textY += addrLines.length * 3.4;

      const contactLines = doc.splitTextToSize(contact, maxTextW) as string[];
      doc.text(contactLines, textStartX, textY, { align: textAlign });
      textY += contactLines.length * 3.4;

      kopBottomY = Math.max(cursorY + logoSize + 1, textY - 1);
    }

    if (showMeta) {
      const boxX = pageWidth - marginX - metaBoxW;
      const metaRows: Array<{ label: string; value: string; bold?: boolean }> = [
        { label: 'NO. DOKUMEN', value: docNumber.toUpperCase(), bold: true },
        ...(extraMetaRow
          ? [{ label: extraMetaRow.label.toUpperCase(), value: extraMetaRow.value.toUpperCase(), bold: true }]
          : []),
        { label: 'TANGGAL', value: printedDate.toUpperCase() },
        { label: 'WAKTU CETAK', value: printedTime.toUpperCase() },
        { label: 'PENYUSUN', value: (printedBy || 'ADMINISTRATOR').toUpperCase(), bold: true },
      ];
      const headerH = 5.2;
      const rowH = 4.9;
      const boxH = headerH + metaRows.length * rowH;

      // Outer box & header strip
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.roundedRect(boxX, cursorY, metaBoxW, boxH, 0.7, 0.7, 'FD');

      doc.setFillColor(241, 245, 249);
      doc.rect(boxX, cursorY, metaBoxW, headerH, 'F');
      doc.setDrawColor(203, 213, 225);
      doc.line(boxX, cursorY + headerH, boxX + metaBoxW, cursorY + headerH);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(71, 85, 105);
      doc.text('IDENTITAS DOKUMEN', boxX + 2.6, cursorY + 3.6);

      metaRows.forEach((r, idx) => {
        const rowY = cursorY + headerH + idx * rowH;
        if (idx > 0) {
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.2);
          doc.line(boxX + 2, rowY, boxX + metaBoxW - 2, rowY);
        }
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.8);
        doc.setTextColor(100, 116, 139);
        doc.text(r.label.toUpperCase(), boxX + 2.6, rowY + 3.4);

        doc.setFont('helvetica', r.bold ? 'bold' : 'normal');
        doc.setFontSize(6.9);
        doc.setTextColor(r.bold ? 15 : 30, r.bold ? 23 : 41, r.bold ? 42 : 59);
        const maxValW = metaBoxW - 24;
        let valText = r.value.toUpperCase();
        while (valText.length > 4 && doc.getTextWidth(valText) > maxValW) {
          valText = `${valText.slice(0, -2)}…`;
        }
        doc.text(valText, boxX + metaBoxW - 2.6, rowY + 3.4, { align: 'right' });
      });

      metaBottomY = cursorY + boxH;
    }

    cursorY = Math.max(kopBottomY, metaBottomY) + 3.2;

    if (showKop) {
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.65);
      doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
      doc.setDrawColor(...theme.kopRule);
      doc.setLineWidth(0.25);
      doc.line(marginX, cursorY + 1.1, pageWidth - marginX, cursorY + 1.1);
      cursorY += 5.8;
    } else {
      cursorY += 2.2;
    }
  }

  if (lh.showReportTitleHeader !== false) {
    doc.setTextColor(2, 6, 23);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    const titleLines = doc.splitTextToSize(reportTitle.toUpperCase(), contentWidth) as string[];
    doc.text(titleLines, pageWidth / 2, cursorY, { align: 'center' });
    cursorY += titleLines.length * 4.8;

    if (reportSubtitle?.trim()) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(51, 65, 85);
      doc.text(reportSubtitle.trim().toUpperCase(), pageWidth / 2, cursorY + 0.5, {
        align: 'center',
        maxWidth: contentWidth,
      });
      cursorY += 4.3;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    const metaCombined = `${scopeLine}  ·  ${totalCountText}`.toUpperCase();
    doc.text(metaCombined, pageWidth / 2, cursorY + 0.8, {
      align: 'center',
      maxWidth: contentWidth,
    });
    cursorY += 3.8;

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
    cursorY += 5.5;
  }

  return cursorY;
}

function drawPdfEditorialSectionHeading(
  doc: jsPDF,
  params: {
    sectionNum?: string;
    title: string;
    subtitle?: string;
    readinessPct?: number;
    theme: PdfThemePalette;
    marginX: number;
    pageWidth: number;
    pageHeight: number;
    cursorY: number;
  },
): number {
  let { cursorY } = params;
  const { sectionNum, title, subtitle, readinessPct, theme, marginX, pageWidth, pageHeight } =
    params;

  if (cursorY + 18 > pageHeight - 18) {
    doc.addPage();
    cursorY = 16;
  }

  let titleX = marginX;
  if (sectionNum) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(100, 116, 139);
    const prefix = `${sectionNum}. `;
    doc.text(prefix, marginX, cursorY);
    titleX += doc.getTextWidth(prefix) + 0.4;
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(title.toUpperCase(), titleX, cursorY);

  if (typeof readinessPct === 'number') {
    const barW = 19;
    const barH = 1.6;
    const barX = pageWidth - marginX - barW;
    const barY = cursorY - 2.1;

    doc.setFillColor(226, 232, 240);
    doc.roundedRect(barX, barY, barW, barH, 0.8, 0.8, 'F');

    const fillW = Math.max(0, Math.min(barW, (barW * readinessPct) / 100));
    if (fillW > 0.3) {
      doc.setFillColor(...theme.readinessBar);
      doc.roundedRect(barX, barY, fillW, barH, 0.8, 0.8, 'F');
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `KESIAPAN OPERASIONAL: ${readinessPct.toFixed(1).replace('.', ',')}%`,
      barX - 2.5,
      cursorY,
      { align: 'right' },
    );
  } else if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(100, 116, 139);
    doc.text(subtitle.toUpperCase(), pageWidth - marginX, cursorY, { align: 'right' });
  }

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(marginX, cursorY + 1.8, pageWidth - marginX, cursorY + 1.8);
  return cursorY + 5.2;
}

function drawPdfLedgerGrid(
  doc: jsPDF,
  marginX: number,
  cursorY: number,
  contentWidth: number,
  cells: Array<{
    label: string;
    value: string;
    subtext: string;
    tone: [number, number, number];
    tinted?: boolean;
  }>,
): number {
  if (cells.length === 0) return cursorY;
  const maxPerRow = contentWidth > 220 ? 7 : 6;
  const rowCount = Math.max(1, Math.ceil(cells.length / maxPerRow));
  const perRow = Math.ceil(cells.length / rowCount);
  const rowH = 16.5;
  const gridH = rowH * rowCount;

  const pageHeight = doc.internal.pageSize.getHeight();
  let startY = cursorY;
  if (startY + gridH > pageHeight - 18) {
    doc.addPage();
    startY = 16;
  }

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, startY, contentWidth, gridH, 0.6, 0.6, 'FD');

  for (let rowIdx = 0; rowIdx < rowCount; rowIdx++) {
    const rowCells = cells.slice(rowIdx * perRow, (rowIdx + 1) * perRow);
    const colW = contentWidth / rowCells.length;
    const rowY = startY + rowIdx * rowH;

    if (rowIdx > 0) {
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.22);
      doc.line(marginX + 0.2, rowY, marginX + contentWidth - 0.2, rowY);
    }

    rowCells.forEach((cell, idx) => {
      const x = marginX + idx * colW;
      if (cell.tinted) {
        doc.setFillColor(248, 250, 252);
        doc.rect(x + 0.15, rowY + 0.15, colW - 0.3, rowH - 0.3, 'F');
      }
      if (idx > 0) {
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.2);
        doc.line(x, rowY + 0.2, x, rowY + rowH - 0.2);
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(100, 116, 139);
      doc.text(cell.label.toUpperCase(), x + 2.6, rowY + 4.4, { maxWidth: colW - 4 });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(...cell.tone);
      doc.text(cell.value.toUpperCase(), x + 2.6, rowY + 10.4, { maxWidth: colW - 4 });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.4);
      doc.setTextColor(100, 116, 139);
      doc.text(cell.subtext.toUpperCase(), x + 2.6, rowY + 14.4, { maxWidth: colW - 4 });
    });
  }

  // Re-stroke clean outer border so tinted rect never overlaps corners
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, startY, contentWidth, gridH, 0.6, 0.6, 'S');

  return startY + gridH + 5.5;
}

function drawPdfSignatureSection(
  doc: jsPDF,
  params: {
    lh: CompanyLetterheadConfig;
    marginX: number;
    pageWidth: number;
    pageHeight: number;
    startY: number;
    printedDate: string;
    printedBy: string;
    docNumber: string;
  },
): void {
  const { lh, marginX, pageWidth, pageHeight, startY, printedDate, printedBy, docNumber } =
    params;
  const signatureLayout = lh.signatureLayout ?? 'two';
  if (signatureLayout === 'none') return;

  const spaceGap =
    lh.signatureSpaceSize === 'compact'
      ? 15
      : lh.signatureSpaceSize === 'tall'
        ? 25
        : 20;

  let sigY = startY + 9;
  if (sigY + spaceGap + 24 > pageHeight - 16) {
    doc.addPage();
    sigY = 22;
  }

  // Top divider matching print footer border
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.line(marginX, sigY - 4, pageWidth - marginX, sigY - 4);

  const alignCenter = (lh.signatureAlign ?? 'center') === 'center';
  const locationDateLine = lh.signatureLocation?.trim()
    ? lh.showSignatureDate !== false
      ? `${lh.signatureLocation.trim()}, ${printedDate}`
      : lh.signatureLocation.trim()
    : lh.showSignatureDate !== false
      ? `Tanggal: ${printedDate}`
      : '';

  const drawSignerBlock = (
    x: number,
    width: number,
    header: string,
    title: string,
    name: string,
    nip: string,
    topLine: string,
    bottomDateOrRef: string[],
  ) => {
    const anchorX = alignCenter ? x + width / 2 : x;
    const textAlign = alignCenter ? 'center' : 'left';
    let y = sigY;

    if (topLine) {
      doc.setTextColor(71, 85, 105);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.text(topLine.toUpperCase(), anchorX, y, { align: textAlign });
      y += 4;
    }

    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(header.toUpperCase(), anchorX, y, { align: textAlign });
    y += 4;

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(title.toUpperCase(), anchorX, y, { align: textAlign, maxWidth: width });

    const lineY = sigY + spaceGap + 5;
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.3);
    doc.line(x, lineY, x + width, lineY);

    doc.setTextColor(2, 6, 23);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.text(name.toUpperCase(), anchorX, lineY + 4.2, { align: textAlign, maxWidth: width });

    let extraY = lineY + 8;
    if (nip.trim()) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(71, 85, 105);
      doc.text(nip.trim().toUpperCase(), anchorX, extraY, { align: textAlign });
      extraY += 3.6;
    }

    bottomDateOrRef.forEach((line) => {
      if (!line.trim()) return;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(100, 116, 139);
      doc.text(line.toUpperCase(), anchorX, extraY, { align: textAlign });
      extraY += 3.5;
    });
  };

  const showLeft =
    signatureLayout === 'two' ||
    signatureLayout === 'three' ||
    signatureLayout === 'left-only';
  const showMiddle = signatureLayout === 'three';
  const showRight =
    signatureLayout === 'two' ||
    signatureLayout === 'three' ||
    signatureLayout === 'right-only';
  const blockWidth = signatureLayout === 'three' ? 52 : 60;

  if (showLeft) {
    const leftExtraLines: string[] = [];
    if (lh.showSignatureDate !== false) {
      leftExtraLines.push(
        signatureLayout === 'left-only' ? locationDateLine : `TANGGAL: ${printedDate}`,
      );
    }
    drawSignerBlock(
      marginX,
      blockWidth,
      lh.leftSignerHeader?.trim() || 'DISUSUN / DIPERIKSA OLEH,',
      lh.leftSignerTitle?.trim() || 'PETUGAS INVENTARIS',
      lh.leftSignerName?.trim() || printedBy || 'ADMINISTRATOR INVENTARIS',
      lh.leftSignerNip ?? '',
      '',
      leftExtraLines,
    );
  }

  if (showMiddle) {
    const midX = pageWidth / 2 - blockWidth / 2;
    drawSignerBlock(
      midX,
      blockWidth,
      lh.middleSignerHeader?.trim() || 'DIKETAHUI / DIVERIFIKASI OLEH,',
      lh.middleSignerTitle?.trim() || 'KEPALA BAGIAN OPERASIONAL',
      lh.middleSignerName?.trim() || 'PEJABAT PEMERIKSA',
      lh.middleSignerNip ?? '',
      '',
      [],
    );
  }

  if (showRight) {
    const rightX = pageWidth - marginX - blockWidth;
    const rightTopLine =
      signatureLayout === 'right-only'
        ? locationDateLine
        : lh.signatureLocation?.trim()
          ? lh.showSignatureDate !== false
            ? `${lh.signatureLocation.trim()}, ${printedDate}`
            : lh.signatureLocation.trim()
          : '';
    const rightBottomLines: string[] = [];
    if (lh.showSignerDocRef !== false && docNumber) {
      rightBottomLines.push(`REF: ${docNumber}`);
    }
    drawSignerBlock(
      rightX,
      blockWidth,
      lh.rightSignerHeader?.trim() || 'MENGETAHUI & MENYETUJUI,',
      lh.signerTitle.trim() || DEFAULT_LETTERHEAD_CONFIG.signerTitle,
      lh.signerName.trim() || printedBy || 'ADMINISTRATOR INVENTARIS',
      lh.rightSignerNip ?? '',
      rightTopLine,
      rightBottomLines,
    );
  }
}

function applyWatermarkAndFooterToPdf(
  doc: jsPDF,
  lh: CompanyLetterheadConfig,
  companyName: string,
  defaultFooterLabel: string,
  marginX: number,
  printedStamp?: string,
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const totalPages = doc.getNumberOfPages();
  const watermark = lh.watermarkText?.trim().toUpperCase();
  const showFooter = lh.showDocumentFooter !== false;
  const showPages = lh.showPdfPageNumbers !== false;
  const footerText = (
    lh.footerNoteText?.trim() || `${companyName} — ${defaultFooterLabel}`
  ).toUpperCase();

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    if (watermark) {
      doc.saveGraphicsState();
      try {
        const gStateCtor = (doc as unknown as { GState?: new (opts: { opacity: number }) => unknown }).GState;
        if (gStateCtor) {
          doc.setGState(new gStateCtor({ opacity: 0.07 }) as never);
        }
      } catch {
        // Fallback to light color without GState
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(46);
      doc.setTextColor(148, 163, 184);
      doc.text(watermark, pageWidth / 2, pageHeight / 2, {
        align: 'center',
        angle: 35,
      });
      doc.restoreGraphicsState();
    }

    if (showFooter || showPages) {
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(100, 116, 139);
      const rightLabel = (
        showPages
          ? printedStamp
            ? `${printedStamp}  ·  HAL. ${p}/${totalPages}`
            : `HALAMAN ${p} DARI ${totalPages}`
          : printedStamp || ''
      ).toUpperCase();
      const reservedRightW = rightLabel ? doc.getTextWidth(rightLabel) + 8 : 0;

      if (showFooter) {
        doc.text(footerText, marginX, pageHeight - 8.5, {
          maxWidth: Math.max(40, pageWidth - marginX * 2 - reservedRightW),
        });
      }
      if (rightLabel && (showPages || showFooter)) {
        doc.text(rightLabel, pageWidth - marginX, pageHeight - 8.5, {
          align: 'right',
        });
      }
    }
  }
}

function waitTick(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatIndonesianDate(date: Date): string {
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function formatIndonesianLongDate(date: Date): string {
  return date.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function formatIndonesianTime(date: Date): string {
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatPctId(count: number, total: number): string {
  if (total <= 0) return '0,0%';
  return `${((count / total) * 100).toFixed(1).replace('.', ',')}%`;
}

export async function exportInventorySummaryToPdfWithProgress(
  items: InventoryItem[],
  options: PdfExportOptions,
  onProgress?: (percent: number) => void,
): Promise<void> {
  onProgress?.(10);
  await waitTick(70);

  const lh = { ...DEFAULT_LETTERHEAD_CONFIG, ...options.letterhead };
  const doc = new jsPDF({
    orientation: options.orientation ?? 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = getPdfMarginMm(lh.printMarginPreset);
  const contentWidth = pageWidth - marginX * 2;
  const theme = PDF_THEME_RGB[lh.printColorTheme ?? 'blue'];
  const companyName = (
    lh.companyName || DEFAULT_LETTERHEAD_CONFIG.companyName
  ).toUpperCase();
  const sortedItems = sortPrintItems(items, lh.printSortBy);
  const activeCategories = options.activeCategories ?? DEVICE_INPUT_CATEGORIES;

  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const defaultDocCode = `INV/LAP/${yyyy}/${mm}-${dd}`;
  const docNumber = lh.customDocNumber?.trim() || defaultDocCode;
  const printedDateShort = formatIndonesianDate(now);
  const printedDateLong = formatIndonesianLongDate(now);
  const printedTime = formatIndonesianTime(now);
  const printedByName =
    lh.leftSignerName?.trim() || options.printedBy || 'Administrator';

  const getTableFinalY = (fallbackY: number): number => {
    const val = (doc as unknown as { lastAutoTable?: { finalY?: number } })
      .lastAutoTable?.finalY;
    return typeof val === 'number' && Number.isFinite(val) ? val : fallbackY;
  };

  // --- 1 & 2. Kop Surat, Identitas Dokumen & Judul ---
  let cursorY = drawPdfDocumentHeader(doc, {
    lh,
    theme,
    marginX,
    pageWidth,
    contentWidth,
    docNumber,
    printedDate: printedDateShort,
    printedDateLong,
    printedTime,
    printedBy: printedByName,
    reportTitle: lh.reportTitle || DEFAULT_LETTERHEAD_CONFIG.reportTitle,
    reportSubtitle: lh.reportSubtitle,
    scopeLine: options.filterSummary || 'Semua Kategori · Semua Status',
    totalCountText: `Total Tercatat: ${sortedItems.length} unit`,
  });

  onProgress?.(25);
  await waitTick(60);

  // Compute summary metrics & section numbering dynamically
  const statusCols = buildDynamicPrintStatusColumns(
    sortedItems,
    options.activeStatuses,
  );
  const statusColLabelByKey = new Map<string, string>(
    statusCols.map((col) => [col.key, col.label]),
  );
  const countsByLabel: Record<string, number> = {};
  for (const col of statusCols) {
    countsByLabel[col.label] = 0;
  }

  let operationalCount = 0;
  let attentionCount = 0;
  for (const item of sortedItems) {
    const key = normalizeStatusKey(item.statusBarang);
    const label = statusColLabelByKey.get(key) || item.statusBarang.trim();
    if (label) {
      countsByLabel[label] = (countsByLabel[label] ?? 0) + 1;
    }
    if (key === 'tersedia' || key === 'digunakan') {
      operationalCount += 1;
    } else if (requiresStatusDescription(item.statusBarang)) {
      attentionCount += 1;
    }
  }
  const totalCount = sortedItems.length;
  const operationalPct =
    totalCount > 0 ? (operationalCount / totalCount) * 100 : 0;

  // Build PIC distribution upfront so section numbering knows whether it renders
  const picMap = new Map<
    string,
    {
      pic: string;
      total: number;
      digunakan: number;
      tersedia: number;
      bermasalah: number;
      categories: Set<string>;
    }
  >();
  for (const item of sortedItems) {
    const picName = item.pengguna?.trim() || 'Belum Ditugaskan (Gudang / Stok)';
    let entry = picMap.get(picName);
    if (!entry) {
      entry = {
        pic: picName,
        total: 0,
        digunakan: 0,
        tersedia: 0,
        bermasalah: 0,
        categories: new Set<string>(),
      };
      picMap.set(picName, entry);
    }
    const stKey = normalizeStatusKey(item.statusBarang);
    entry.total += 1;
    if (stKey === 'digunakan') entry.digunakan += 1;
    else if (stKey === 'tersedia') entry.tersedia += 1;
    else if (requiresStatusDescription(item.statusBarang)) entry.bermasalah += 1;
    const catId = matchItemToDeviceCategory(item, activeCategories);
    const catMeta = activeCategories.find(
      (c: DeviceCategoryDefinition) => c.id === catId,
    );
    entry.categories.add(catMeta?.shortTitle || 'Umum');
  }
  const picRows = Array.from(picMap.values())
    .sort((a, b) => b.total - a.total || a.pic.localeCompare(b.pic))
    .slice(0, 12);

  let secStep = 0;
  const nextSec = () => String(++secStep).padStart(2, '0');
  const secNumbers = {
    executive: lh.showExecutiveSummary !== false ? nextSec() : '',
    matrix: lh.showSummaryMatrix !== false ? nextSec() : '',
    pic:
      lh.showPicDistribution !== false && picRows.length > 0 ? nextSec() : '',
    detail: lh.showDetailTable !== false ? nextSec() : '',
    exceptions: lh.showExceptionsAppendix !== false ? nextSec() : '',
  };

  const tableTheme = lh.tableBorderStyle === 'horizontal' ? 'plain' : 'grid';
  const showHeadMode =
    lh.repeatTableHeader === false ? 'firstPage' : 'everyPage';
  const baseFontSize =
    lh.fontScale === 'sm' ? 6.9 : lh.fontScale === 'lg' ? 8.1 : 7.4;
  const baseCellPad =
    lh.reportDensity === 'compact'
      ? { top: 1.4, right: 1.5, bottom: 1.4, left: 1.5 }
      : { top: 2.0, right: 1.8, bottom: 2.0, left: 1.8 };
  const zebraStyle =
    lh.showZebraStripes === false ? undefined : { fillColor: [248, 250, 252] as [number, number, number] };

  const applyHorizontalTableRule = (hookData: {
    section: string;
    row: { index: number };
    cell: { x: number; y: number; width: number; height: number };
  }) => {
    if (lh.tableBorderStyle !== 'horizontal') return;
    if (hookData.section === 'head') {
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.35);
      doc.line(
        hookData.cell.x,
        hookData.cell.y + hookData.cell.height,
        hookData.cell.x + hookData.cell.width,
        hookData.cell.y + hookData.cell.height,
      );
    } else if (hookData.section === 'body') {
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(
        hookData.cell.x,
        hookData.cell.y + hookData.cell.height,
        hookData.cell.x + hookData.cell.width,
        hookData.cell.y + hookData.cell.height,
      );
    }
  };

  // --- 3. 01. Ringkasan Eksekutif & Kinerja Operasional Aset ---
  if (lh.showExecutiveSummary !== false) {
    cursorY = drawPdfEditorialSectionHeading(doc, {
      sectionNum: secNumbers.executive,
      title: 'Ringkasan Eksekutif & Kinerja Operasional Aset',
      readinessPct: operationalPct,
      theme,
      marginX,
      pageWidth,
      pageHeight,
      cursorY,
    });

    const narrativeText = `BERDASARKAN REKAPITULASI SISTEM INVENTARIS PADA ${printedDateLong}, TERCATAT SEBANYAK ${totalCount} UNIT PERANGKAT DALAM CAKUPAN LAPORAN INI. SEBANYAK ${operationalCount} UNIT (${formatPctId(operationalCount, totalCount)}) BERSTATUS OPERASIONAL AKTIF (TERSEDIA & DIGUNAKAN), SEDANGKAN ${attentionCount} UNIT MEMERLUKAN PERHATIAN TINDAK LANJUT (PERBAIKAN, RUSAK, ATAU HILANG).`.toUpperCase();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.9);
    doc.setTextColor(51, 65, 85);
    const narrativeLines = doc.splitTextToSize(
      narrativeText,
      contentWidth,
    ) as string[];
    doc.text(narrativeLines, marginX, cursorY, { lineHeightFactor: 1.42 });
    cursorY += narrativeLines.length * 3.8 + 2;

    cursorY = drawPdfLedgerGrid(doc, marginX, cursorY, contentWidth, [
      {
        label: 'Total Aset',
        value: String(totalCount),
        subtext: '100,0% dari total',
        tone: [2, 6, 23],
        tinted: true,
      },
      ...statusCols.map((col) => {
        const val = countsByLabel[col.label] ?? 0;
        return {
          label: col.label,
          value: String(val),
          subtext: `${formatPctId(val, totalCount)} dari total`,
          tone: col.rgb,
        };
      }),
    ]);
  }

  onProgress?.(42);
  await waitTick(60);

  // --- 4. Matriks Rekapitulasi per Kategori & Kondisi ---
  if (lh.showSummaryMatrix !== false) {
    const emptyStatusMap = (): Record<string, number> => {
      const out: Record<string, number> = {};
      for (const col of statusCols) out[col.label] = 0;
      return out;
    };

    const catMap = new Map<
      string,
      {
        label: string;
        order: number;
        byStatus: Record<string, number>;
        total: number;
      }
    >();
    for (const cat of activeCategories) {
      catMap.set(cat.id, {
        label: cat.shortTitle,
        order: Number(cat.orderNumber) || 99,
        byStatus: emptyStatusMap(),
        total: 0,
      });
    }
    const otherRow = {
      label: 'Lainnya / Umum',
      order: 999,
      byStatus: emptyStatusMap(),
      total: 0,
    };
    for (const item of sortedItems) {
      const catId = matchItemToDeviceCategory(item, activeCategories);
      const target = (catId && catMap.get(catId)) || otherRow;
      target.total += 1;
      const key = normalizeStatusKey(item.statusBarang);
      const label = statusColLabelByKey.get(key) || item.statusBarang.trim();
      if (label) {
        target.byStatus[label] = (target.byStatus[label] ?? 0) + 1;
      }
    }
    const catRows = Array.from(catMap.values()).sort(
      (a, b) => a.order - b.order,
    );
    if (otherRow.total > 0) catRows.push(otherRow);

    cursorY = drawPdfEditorialSectionHeading(doc, {
      sectionNum: secNumbers.matrix,
      title: 'Matriks Rekapitulasi per Kategori & Kondisi',
      subtitle: `${catRows.length} kategori`,
      theme,
      marginX,
      pageWidth,
      pageHeight,
      cursorY,
    });

    const matrixBody = catRows.map((r, idx) => [
      String(idx + 1).padStart(2, '0'),
      r.label,
      ...statusCols.map((col) => String(r.byStatus[col.label] ?? 0)),
      String(r.total),
      formatPctId(r.total, totalCount),
    ]);
    matrixBody.push([
      '',
      'Total Keseluruhan',
      ...statusCols.map((col) => String(countsByLabel[col.label] ?? 0)),
      String(totalCount),
      '100,0%',
    ]);

    const statusStartColIdx = 2;
    const statusEndColIdx = 2 + statusCols.length - 1;
    const totalColIdx = 2 + statusCols.length;
    const porsiColIdx = totalColIdx + 1;
    const matrixColumnStyles: Record<
      number,
      {
        cellWidth?: number;
        halign?: 'left' | 'center' | 'right';
        fontStyle?: 'normal' | 'bold';
        textColor?: [number, number, number];
      }
    > = {
      0: { cellWidth: 9, halign: 'center', textColor: [100, 116, 139] },
      1: {
        cellWidth: statusCols.length > 6 ? 38 : 48,
        fontStyle: 'bold',
        textColor: [15, 23, 42],
      },
    };
    statusCols.forEach((col, i) => {
      matrixColumnStyles[statusStartColIdx + i] = {
        halign: 'right',
        textColor: col.rgb,
      };
    });
    matrixColumnStyles[totalColIdx] = {
      halign: 'right',
      fontStyle: 'bold',
      textColor: [2, 6, 23],
    };
    matrixColumnStyles[porsiColIdx] = {
      halign: 'right',
      textColor: [71, 85, 105],
    };

    const matrixFontSize = statusCols.length > 6 ? 6.8 : 7.3;

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX, top: 16, bottom: 18 },
      head: uppercasePdfMatrix([
        [
          'No.',
          'Kategori Perangkat',
          ...statusCols.map((col) => col.label),
          'Total Unit',
          'Porsi',
        ],
      ]),
      body: uppercasePdfMatrix(matrixBody),
      theme: tableTheme,
      showHead: showHeadMode,
      styles: {
        font: 'helvetica',
        fontSize: matrixFontSize,
        cellPadding: { top: 1.8, right: 1.5, bottom: 1.8, left: 1.5 },
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: theme.tableHeadBg,
        textColor: theme.tableHeadText,
        fontStyle: 'bold',
        fontSize: matrixFontSize,
      },
      alternateRowStyles: zebraStyle,
      columnStyles: matrixColumnStyles,
      didParseCell: (hookData) => {
        if (hookData.section === 'head' && hookData.column.index >= 2) {
          hookData.cell.styles.halign = 'right';
        }
        if (hookData.section === 'body') {
          if (hookData.row.index === matrixBody.length - 1) {
            hookData.cell.styles.fillColor = theme.tableFootBg;
            hookData.cell.styles.fontStyle = 'bold';
            hookData.cell.styles.textColor = [2, 6, 23];
          } else if (
            hookData.column.index >= statusStartColIdx &&
            hookData.column.index <= statusEndColIdx &&
            String(hookData.cell.raw) === '0'
          ) {
            hookData.cell.styles.textColor = [203, 213, 225];
          }
        }
      },
      didDrawCell: (hookData) => {
        applyHorizontalTableRule(hookData);
        if (
          hookData.section === 'body' &&
          hookData.row.index === matrixBody.length - 1
        ) {
          doc.setDrawColor(148, 163, 184);
          doc.setLineWidth(0.35);
          doc.line(
            hookData.cell.x,
            hookData.cell.y,
            hookData.cell.x + hookData.cell.width,
            hookData.cell.y,
          );
        }
      },
    });
    cursorY = getTableFinalY(cursorY + 20) + 6;
  }

  // --- 5. Rekapitulasi Distribusi Penanggung Jawab (PIC) ---
  if (lh.showPicDistribution !== false && picRows.length > 0) {
    cursorY = drawPdfEditorialSectionHeading(doc, {
      sectionNum: secNumbers.pic,
      title: 'Rekapitulasi Distribusi Penanggung Jawab / Pengguna (PIC)',
      subtitle: `${picRows.length} PIC teratas`,
      theme,
      marginX,
      pageWidth,
      pageHeight,
      cursorY,
    });

    const picBody = picRows.map((r, idx) => [
      String(idx + 1).padStart(2, '0'),
      r.pic,
      Array.from(r.categories).join(', '),
      String(r.digunakan),
      String(r.tersedia),
      String(r.bermasalah),
      String(r.total),
    ]);

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX, top: 16, bottom: 18 },
      head: uppercasePdfMatrix([
        [
          'No.',
          'Pengguna / Divisi Penanggung Jawab',
          'Kategori Tercakup',
          'Digunakan',
          'Tersedia',
          'Bermasalah',
          'Total Unit',
        ],
      ]),
      body: uppercasePdfMatrix(picBody),
      theme: tableTheme,
      showHead: showHeadMode,
      styles: {
        font: 'helvetica',
        fontSize: 7.3,
        cellPadding: { top: 1.8, right: 1.8, bottom: 1.8, left: 1.8 },
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: theme.tableHeadBg,
        textColor: theme.tableHeadText,
        fontStyle: 'bold',
        fontSize: 7.3,
      },
      alternateRowStyles: zebraStyle,
      columnStyles: {
        0: { cellWidth: 9, halign: 'center', textColor: [100, 116, 139] },
        1: { cellWidth: 46, fontStyle: 'bold', textColor: [15, 23, 42] },
        2: { cellWidth: 47, textColor: [71, 85, 105] },
        3: { halign: 'right', textColor: [30, 64, 175] },
        4: { halign: 'right', textColor: [6, 95, 70] },
        5: { halign: 'right', textColor: [146, 64, 14] },
        6: { halign: 'right', fontStyle: 'bold', textColor: [2, 6, 23] },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'head' && hookData.column.index >= 3) {
          hookData.cell.styles.halign = 'right';
        }
        if (
          hookData.section === 'body' &&
          hookData.column.index >= 3 &&
          hookData.column.index <= 5 &&
          String(hookData.cell.raw) === '0'
        ) {
          hookData.cell.styles.textColor = [203, 213, 225];
        }
      },
      didDrawCell: (hookData) => {
        applyHorizontalTableRule(hookData);
      },
    });
    cursorY = getTableFinalY(cursorY + 20) + 6;
  }

  onProgress?.(58);
  await waitTick(60);

  // --- 6. Daftar Rincian Inventaris Aset Lengkap ---
  const showQrCol = lh.showQrColumn !== false && sortedItems.length <= 220;
  let qrDataUrls: string[] = [];
  if (lh.showDetailTable !== false && showQrCol && sortedItems.length > 0) {
    try {
      qrDataUrls = await Promise.all(
        sortedItems.map((item) =>
          QRCode.toDataURL(item.qrcode?.trim() || item.snBarang || 'INV-EMPTY', {
            width: 96,
            margin: 1,
            color: { dark: '#0f172a', light: '#ffffff' },
            errorCorrectionLevel: 'M',
          }).catch(() => ''),
        ),
      );
    } catch {
      qrDataUrls = [];
    }
  }

  interface PdfColumnDef {
    key: string;
    header: string;
    baseWidth: number;
    halign?: 'left' | 'center' | 'right';
    fontStyle?: 'normal' | 'bold';
    getValue: (item: InventoryItem, index: number) => string;
  }

  const allColumns: PdfColumnDef[] = [
    ...(lh.showNoColumn !== false
      ? [
          {
            key: 'no',
            header: 'No.',
            baseWidth: 8,
            halign: 'center' as const,
            getValue: (_item: InventoryItem, index: number) =>
              String(index + 1).padStart(2, '0'),
          },
        ]
      : []),
    ...(lh.showKodeBarangColumn !== false
      ? [
          {
            key: 'kode',
            header: 'Kode Barang',
            baseWidth: 19,
            fontStyle: 'bold' as const,
            getValue: (item: InventoryItem) => getDisplayKodeBarang(item) || '—',
          },
        ]
      : []),
    {
      key: 'nama',
      header: lh.showModelColumn !== false ? 'Nama & Model Barang' : 'Nama Barang',
      baseWidth: lh.showModelColumn !== false ? 34 : 28,
      fontStyle: 'bold',
      getValue: (item) =>
        lh.showModelColumn !== false && item.modelBarang?.trim()
          ? `${item.namaBarang}\n${item.modelBarang.trim()}`
          : item.namaBarang,
    },
    ...(lh.showCategoryColumn !== false
      ? [
          {
            key: 'category',
            header: 'Kategori',
            baseWidth: 21,
            getValue: (item: InventoryItem) => {
              const catId = matchItemToDeviceCategory(item, activeCategories);
              return (
                activeCategories.find(
                  (c: DeviceCategoryDefinition) => c.id === catId,
                )?.shortTitle || 'Umum'
              );
            },
          },
        ]
      : []),
    ...(lh.showSnColumn !== false
      ? [
          {
            key: 'sn',
            header: 'Serial Number & Teknis',
            baseWidth: 28,
            getValue: (item: InventoryItem) => {
              const extras: string[] = [];
              if (item.ipAddress?.trim()) extras.push(`IP: ${item.ipAddress.trim()}`);
              if (item.noSimCard?.trim()) extras.push(`SIM: ${item.noSimCard.trim()}`);
              if (item.idRadio?.trim()) extras.push(`ID Radio: ${item.idRadio.trim()}`);
              return extras.length > 0
                ? `${item.snBarang}\n${extras.join('\n')}`
                : item.snBarang;
            },
          },
        ]
      : []),
    ...(lh.showPicColumn !== false
      ? [
          {
            key: 'pic',
            header: 'Pengguna / PIC',
            baseWidth: 23,
            getValue: (item: InventoryItem) => item.pengguna?.trim() || '—',
          },
        ]
      : []),
    ...(lh.showDateColumn !== false
      ? [
          {
            key: 'tanggal',
            header: 'Tanggal',
            baseWidth: 18,
            halign: 'center' as const,
            getValue: (item: InventoryItem) => item.tanggal || '—',
          },
        ]
      : []),
    ...(lh.showStatusColumn !== false
      ? [
          {
            key: 'status',
            header: lh.showItemNotesInTable !== false ? 'Status & Keterangan' : 'Status',
            baseWidth: 23,
            halign: 'left' as const,
            fontStyle: 'bold' as const,
            getValue: (item: InventoryItem) =>
              lh.showItemNotesInTable !== false &&
              !shouldClearStatusDescription(item.statusBarang) &&
              item.keterangan?.trim()
                ? `${item.statusBarang}\n${item.keterangan.trim()}`
                : item.statusBarang,
          },
        ]
      : []),
    ...(showQrCol && qrDataUrls.length > 0
      ? [
          {
            key: 'qr',
            header: 'QR',
            baseWidth: 11,
            halign: 'center' as const,
            getValue: () => '',
          },
        ]
      : []),
  ];

  const totalBaseWidth = allColumns.reduce((acc, col) => acc + col.baseWidth, 0) || 182;
  const statusColIndex = allColumns.findIndex((c) => c.key === 'status');
  const qrColIndex = allColumns.findIndex((c) => c.key === 'qr');
  const columnStyles: Record<
    number,
    {
      cellWidth?: number;
      halign?: 'left' | 'center' | 'right';
      fontStyle?: 'normal' | 'bold';
      minCellHeight?: number;
    }
  > = {};
  allColumns.forEach((col, i) => {
    columnStyles[i] = {
      cellWidth: Number(((col.baseWidth / totalBaseWidth) * contentWidth).toFixed(2)),
      ...(col.halign ? { halign: col.halign } : {}),
      ...(col.fontStyle ? { fontStyle: col.fontStyle } : {}),
      ...(col.key === 'qr' ? { minCellHeight: lh.reportDensity === 'compact' ? 8.5 : 10 } : {}),
    };
  });

  if (lh.showDetailTable !== false) {
    cursorY = drawPdfEditorialSectionHeading(doc, {
      sectionNum: secNumbers.detail,
      title: 'Daftar Rincian Inventaris Aset Lengkap',
      subtitle: `${sortedItems.length} baris tercatat`,
      theme,
      marginX,
      pageWidth,
      pageHeight,
      cursorY,
    });

    if (sortedItems.length === 0) {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.roundedRect(marginX, cursorY, contentWidth, 10, 0.6, 0.6, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(71, 85, 105);
      doc.text(
        'TIDAK ADA DATA INVENTARIS YANG SESUAI DENGAN CAKUPAN FILTER LAPORAN INI.',
        pageWidth / 2,
        cursorY + 6.2,
        { align: 'center' },
      );
      cursorY += 14;
    } else {
      const tableRows = sortedItems.map((item, index) =>
        allColumns.map((col) => col.getValue(item, index)),
      );

      autoTable(doc, {
        startY: cursorY,
        margin: { left: marginX, right: marginX, top: 16, bottom: 20 },
        head: uppercasePdfMatrix([allColumns.map((col) => col.header)]),
        body: uppercasePdfMatrix(tableRows),
        theme: tableTheme,
        showHead: showHeadMode,
        styles: {
          font: 'helvetica',
          fontSize: baseFontSize,
          cellPadding: baseCellPad,
          textColor: [30, 41, 59],
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
          valign: 'top',
          overflow: 'linebreak',
        },
        headStyles: {
          fillColor: theme.tableHeadBg,
          textColor: theme.tableHeadText,
          fontStyle: 'bold',
          fontSize: baseFontSize + 0.1,
          halign: 'left',
        },
        alternateRowStyles: zebraStyle,
        columnStyles,
        didParseCell: (hookData) => {
          if (
            hookData.section === 'head' &&
            (hookData.column.index === 0 ||
              hookData.column.index === qrColIndex)
          ) {
            hookData.cell.styles.halign = 'center';
          }
          if (hookData.section === 'body') {
            if (hookData.column.index === 0 && allColumns[0]?.key === 'no') {
              hookData.cell.styles.textColor = [100, 116, 139];
            }
            if (
              statusColIndex >= 0 &&
              hookData.column.index === statusColIndex
            ) {
              const rawLine = String(hookData.cell.raw ?? '').split('\n')[0];
              if (rawLine) {
                hookData.cell.styles.textColor = resolveStatusPrintEntry(
                  rawLine,
                  options.activeStatuses,
                ).rgb;
              }
            }
          }
        },
        didDrawCell: (hookData) => {
          applyHorizontalTableRule(hookData);
          if (
            qrColIndex >= 0 &&
            hookData.section === 'body' &&
            hookData.column.index === qrColIndex
          ) {
            const url = qrDataUrls[hookData.row.index];
            if (url) {
              const imgSize = Math.min(
                lh.reportDensity === 'compact' ? 6.8 : 7.8,
                hookData.cell.width - 2.4,
                hookData.cell.height - 2,
              );
              if (imgSize > 3) {
                const imgX =
                  hookData.cell.x + (hookData.cell.width - imgSize) / 2;
                const imgY = hookData.cell.y + 1.1;
                doc.addImage(url, 'PNG', imgX, imgY, imgSize, imgSize);
              }
            }
          }
        },
      });
      cursorY = getTableFinalY(cursorY + 20) + 6;
    }
  }

  onProgress?.(76);
  await waitTick(60);

  // --- 7. Lampiran Catatan Kondisi Khusus ---
  if (lh.showExceptionsAppendix !== false) {
    const specialItems = sortedItems.filter(
      (item) =>
        requiresStatusDescription(item.statusBarang) ||
        (!shouldClearStatusDescription(item.statusBarang) &&
          Boolean(item.keterangan?.trim())),
    );

    cursorY = drawPdfEditorialSectionHeading(doc, {
      sectionNum: secNumbers.exceptions,
      title: 'Lampiran Catatan Kondisi Khusus (Pindah, Perbaikan, Rusak & Hilang)',
      subtitle: `${specialItems.length} temuan`,
      theme,
      marginX,
      pageWidth,
      pageHeight,
      cursorY,
    });

    if (specialItems.length === 0) {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.roundedRect(marginX, cursorY, contentWidth, 9.5, 0.6, 0.6, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(30, 41, 59);
      const nihilPrefix = 'NIHIL — ';
      doc.text(nihilPrefix, marginX + 3, cursorY + 6);
      const prefixW = doc.getTextWidth(nihilPrefix);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(
        'SELURUH UNIT ASET PADA CAKUPAN LAPORAN INI BERADA DALAM KONDISI BAIK DAN BEROPERASI NORMAL TANPA CATATAN KERUSAKAN ATAU PERBAIKAN.',
        marginX + 3 + prefixW,
        cursorY + 6,
        { maxWidth: contentWidth - 6 - prefixW },
      );
      cursorY += 13;
    } else {
      const includeKode = lh.showKodeBarangColumn !== false;
      const specHead = includeKode
        ? [
            'No.',
            'Kode Barang',
            'SN Barang',
            'Nama & Model',
            'Status',
            'Keterangan / Deskripsi Kondisi',
            'Pelapor / Update',
          ]
        : [
            'No.',
            'SN Barang',
            'Nama & Model',
            'Status',
            'Keterangan / Deskripsi Kondisi',
            'Pelapor / Update',
          ];

      const specBody = specialItems.map((item, idx) => {
        const snCellText = item.snPengganti
          ? `${item.snBarang}\n(Pengganti: ${item.snPengganti})`
          : item.snBarang || '—';
        const base = [
          String(idx + 1).padStart(2, '0'),
          ...(includeKode ? [getDisplayKodeBarang(item) || '—'] : []),
          snCellText,
          `${item.namaBarang}${item.modelBarang ? ` (${item.modelBarang})` : ''}`,
          item.statusBarang,
          item.keterangan?.trim() || 'Belum ada deskripsi kondisi tertulis.',
          item.lastStatusChangedBy || item.pengguna || '—',
        ];
        return base;
      });

      const statusIdx = includeKode ? 4 : 3;
      const specColWidths = includeKode
        ? [9, 19, 24, 38, 19, 49, 24]
        : [9, 26, 44, 20, 56, 27];
      const specTotalW = specColWidths.reduce((a, b) => a + b, 0);
      const specColStyles: Record<
        number,
        { cellWidth: number; halign?: 'left' | 'center'; fontStyle?: 'normal' | 'bold' }
      > = {};
      specColWidths.forEach((w, i) => {
        specColStyles[i] = {
          cellWidth: Number(((w / specTotalW) * contentWidth).toFixed(2)),
          ...(i === 0 ? { halign: 'center' } : {}),
          ...(i === statusIdx || (includeKode && i === 1)
            ? { fontStyle: 'bold' }
            : {}),
        };
      });

      autoTable(doc, {
        startY: cursorY,
        margin: { left: marginX, right: marginX, top: 16, bottom: 18 },
        head: uppercasePdfMatrix([specHead]),
        body: uppercasePdfMatrix(specBody),
        theme: tableTheme,
        showHead: showHeadMode,
        styles: {
          font: 'helvetica',
          fontSize: 7.1,
          cellPadding: { top: 1.8, right: 1.8, bottom: 1.8, left: 1.8 },
          textColor: [30, 41, 59],
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
          valign: 'top',
        },
        headStyles: {
          fillColor: theme.tableHeadBg,
          textColor: theme.tableHeadText,
          fontStyle: 'bold',
          fontSize: 7.2,
        },
        alternateRowStyles: zebraStyle,
        columnStyles: specColStyles,
        didParseCell: (hookData) => {
          if (hookData.section === 'body') {
            if (hookData.column.index === 0) {
              hookData.cell.styles.textColor = [100, 116, 139];
            }
            if (hookData.column.index === statusIdx) {
              const st = String(hookData.cell.raw ?? '');
              if (st) {
                hookData.cell.styles.textColor = resolveStatusPrintEntry(
                  st,
                  options.activeStatuses,
                ).rgb;
              }
            }
          }
        },
        didDrawCell: (hookData) => {
          applyHorizontalTableRule(hookData);
        },
      });
      cursorY = getTableFinalY(cursorY + 20) + 6;
    }
  }

  onProgress?.(88);
  await waitTick(60);

  // --- 8. Blok Tanda Tangan / Pengesahan ---
  const finalContentY = Math.max(cursorY, getTableFinalY(cursorY));
  drawPdfSignatureSection(doc, {
    lh,
    marginX,
    pageWidth,
    pageHeight,
    startY: finalContentY,
    printedDate: printedDateLong,
    printedBy: options.printedBy || 'Administrator Inventaris',
    docNumber,
  });

  // --- 9. Watermark, Footer & Penomoran Halaman ---
  applyWatermarkAndFooterToPdf(
    doc,
    lh,
    companyName,
    'Laporan Inventaris Resmi',
    marginX,
    `Dicetak ${printedDateShort} · ${printedTime}`,
  );

  onProgress?.(96);
  await waitTick(60);

  const todaySlug = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  doc.save(`laporan-inventaris-${todaySlug}.pdf`);

  onProgress?.(100);
  await waitTick(240);
}

export interface MonthlyPdfExportOptions {
  letterhead: CompanyLetterheadConfig;
  printedBy: string;
  includeAllAssetsTable?: boolean;
  orientation?: 'portrait' | 'landscape';
  activeStatuses?: InventoryStatusRecord[];
}

export async function exportMonthlyInventoryPdfWithProgress(
  summary: MonthlyInventorySummary,
  allItems: InventoryItem[],
  options: MonthlyPdfExportOptions,
  onProgress?: (percent: number) => void,
): Promise<string> {
  onProgress?.(10);
  await waitTick(70);

  const lh = { ...DEFAULT_LETTERHEAD_CONFIG, ...options.letterhead };
  const doc = new jsPDF({
    orientation: options.orientation ?? 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = getPdfMarginMm(lh.printMarginPreset);
  const contentWidth = pageWidth - marginX * 2;
  const theme = PDF_THEME_RGB[lh.printColorTheme ?? 'blue'];
  const companyName = (
    lh.companyName || DEFAULT_LETTERHEAD_CONFIG.companyName
  ).toUpperCase();
  const now = new Date();
  const docNumber = lh.customDocNumber?.trim() || summary.docNumberDefault;
  const printedDateShort = formatIndonesianDate(now);
  const printedDateLong = formatIndonesianLongDate(now);
  const printedTime = formatIndonesianTime(now);
  const printedByName =
    lh.leftSignerName?.trim() || options.printedBy || 'Administrator';

  const getTableFinalY = (fallbackY: number): number => {
    const val = (doc as unknown as { lastAutoTable?: { finalY?: number } })
      .lastAutoTable?.finalY;
    return typeof val === 'number' && Number.isFinite(val) ? val : fallbackY;
  };

  const tableTheme = lh.tableBorderStyle === 'horizontal' ? 'plain' : 'grid';
  const showHeadMode =
    lh.repeatTableHeader === false ? 'firstPage' : 'everyPage';
  const zebraStyle =
    lh.showZebraStripes === false ? undefined : { fillColor: [248, 250, 252] as [number, number, number] };

  const applyHorizontalTableRule = (hookData: {
    section: string;
    row: { index: number };
    cell: { x: number; y: number; width: number; height: number };
  }) => {
    if (lh.tableBorderStyle !== 'horizontal') return;
    if (hookData.section === 'head') {
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.35);
      doc.line(
        hookData.cell.x,
        hookData.cell.y + hookData.cell.height,
        hookData.cell.x + hookData.cell.width,
        hookData.cell.y + hookData.cell.height,
      );
    } else if (hookData.section === 'body') {
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(
        hookData.cell.x,
        hookData.cell.y + hookData.cell.height,
        hookData.cell.x + hookData.cell.width,
        hookData.cell.y + hookData.cell.height,
      );
    }
  };

  // --- 1 & 2. Kop Surat, Identitas Dokumen & Judul Bulanan ---
  let cursorY = drawPdfDocumentHeader(doc, {
    lh,
    theme,
    marginX,
    pageWidth,
    contentWidth,
    docNumber,
    printedDate: printedDateShort,
    printedDateLong,
    printedTime,
    printedBy: printedByName,
    reportTitle: `LAPORAN BULANAN INVENTARIS BARANG — ${summary.monthLabel.toUpperCase()}`,
    reportSubtitle: lh.reportSubtitle,
    scopeLine: `Periode: ${summary.periodRangeLabel}`,
    totalCountText: `Total Tercatat: ${summary.totalItems} unit`,
    extraMetaRow: { label: 'Periode', value: summary.monthLabel },
  });

  onProgress?.(25);
  await waitTick(60);

  let secStep = 0;
  const nextSec = () => String(++secStep).padStart(2, '0');

  const dynamicStatuses =
    summary.dynamicStatuses?.length > 0
      ? summary.dynamicStatuses
      : buildDynamicPrintStatusColumns(allItems, options.activeStatuses);

  const getSummaryStatusCount = (label: string): number => {
    if (summary.dynamicStatusCounts && label in summary.dynamicStatusCounts) {
      return summary.dynamicStatusCounts[label] ?? 0;
    }
    const key = normalizeStatusKey(label);
    if (key === 'tersedia') return summary.statusCounts.Tersedia;
    if (key === 'digunakan') return summary.statusCounts.Digunakan;
    if (key === 'perbaikan') return summary.statusCounts.Perbaikan;
    if (key === 'rusak') return summary.statusCounts.Rusak;
    if (key === 'hilang') return summary.statusCounts.Hilang;
    return 0;
  };

  // --- 3. Ringkasan Eksekutif Bulan Berjalan ---
  if (lh.showExecutiveSummary !== false) {
    cursorY = drawPdfEditorialSectionHeading(doc, {
      sectionNum: nextSec(),
      title: `Ringkasan Inventaris Bulan ${summary.monthLabel}`,
      readinessPct: summary.operationalRatePct,
      theme,
      marginX,
      pageWidth,
      pageHeight,
      cursorY,
    });

    cursorY = drawPdfLedgerGrid(doc, marginX, cursorY, contentWidth, [
      {
        label: 'Total Aset',
        value: String(summary.totalItems),
        subtext: 'Seluruh unit aktif',
        tone: [2, 6, 23],
        tinted: true,
      },
      {
        label: 'Baru Bulan Ini',
        value: `+${summary.newItemsThisMonth.length}`,
        subtext: `${summary.historySummary.totalLogs} log mutasi`,
        tone: [14, 116, 144],
      },
      ...dynamicStatuses.map((col) => {
        const val = getSummaryStatusCount(col.label);
        return {
          label: col.label,
          value: String(val),
          subtext: formatPctId(val, summary.totalItems),
          tone: col.rgb,
        };
      }),
    ]);
  }

  onProgress?.(42);
  await waitTick(60);

  // --- 4. Matriks Ringkasan per Kategori Perangkat ---
  if (lh.showSummaryMatrix !== false && summary.categoryRows.length > 0) {
    cursorY = drawPdfEditorialSectionHeading(doc, {
      sectionNum: nextSec(),
      title: 'Ringkasan per Kategori Perangkat',
      subtitle: `${summary.categoryRows.length} kategori`,
      theme,
      marginX,
      pageWidth,
      pageHeight,
      cursorY,
    });

    const getRowStatusCount = (
      row: MonthlyInventorySummary['categoryRows'][number],
      label: string,
    ): number => {
      if (row.statusCountsByName && label in row.statusCountsByName) {
        return row.statusCountsByName[label] ?? 0;
      }
      const key = normalizeStatusKey(label);
      if (key === 'tersedia') return row.tersedia;
      if (key === 'digunakan') return row.digunakan;
      if (key === 'perbaikan') return row.perbaikan;
      if (key === 'rusak') return row.rusak;
      if (key === 'hilang') return row.hilang;
      return 0;
    };

    const matrixBody = summary.categoryRows.map((row, idx) => [
      String(idx + 1).padStart(2, '0'),
      row.label,
      String(row.total),
      row.addedThisMonth > 0 ? `+${row.addedThisMonth}` : '0',
      ...dynamicStatuses.map((col) =>
        String(getRowStatusCount(row, col.label)),
      ),
      `${row.operationalPct.toFixed(1).replace('.', ',')}%`,
    ]);

    matrixBody.push([
      '',
      'Total Keseluruhan',
      String(summary.totalItems),
      summary.newItemsThisMonth.length > 0
        ? `+${summary.newItemsThisMonth.length}`
        : '0',
      ...dynamicStatuses.map((col) => String(getSummaryStatusCount(col.label))),
      `${summary.operationalRatePct.toFixed(1).replace('.', ',')}%`,
    ]);

    const statusStartColIdx = 4;
    const statusEndColIdx = 4 + dynamicStatuses.length - 1;
    const readinessColIdx = 4 + dynamicStatuses.length;
    const monthlyMatrixColStyles: Record<
      number,
      {
        cellWidth?: number;
        halign?: 'left' | 'center' | 'right';
        fontStyle?: 'normal' | 'bold';
        textColor?: [number, number, number];
      }
    > = {
      0: { cellWidth: 9, halign: 'center', textColor: [100, 116, 139] },
      1: {
        cellWidth: dynamicStatuses.length > 5 ? 36 : 44,
        fontStyle: 'bold',
        textColor: [15, 23, 42],
      },
      2: { halign: 'right', fontStyle: 'bold', textColor: [2, 6, 23] },
      3: { halign: 'right', textColor: [14, 116, 144] },
    };
    dynamicStatuses.forEach((col, i) => {
      monthlyMatrixColStyles[statusStartColIdx + i] = {
        halign: 'right',
        textColor: col.rgb,
      };
    });
    monthlyMatrixColStyles[readinessColIdx] = {
      halign: 'right',
      fontStyle: 'bold',
      textColor: [15, 23, 42],
    };

    const monthlyMatrixFontSize = dynamicStatuses.length > 5 ? 6.8 : 7.3;

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX, top: 16, bottom: 18 },
      head: uppercasePdfMatrix([
        [
          'No.',
          'Kategori Perangkat',
          'Total',
          'Baru Bln Ini',
          ...dynamicStatuses.map((col) => col.label),
          'Kesiapan',
        ],
      ]),
      body: uppercasePdfMatrix(matrixBody),
      theme: tableTheme,
      showHead: showHeadMode,
      styles: {
        font: 'helvetica',
        fontSize: monthlyMatrixFontSize,
        cellPadding: { top: 1.8, right: 1.5, bottom: 1.8, left: 1.5 },
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: theme.tableHeadBg,
        textColor: theme.tableHeadText,
        fontStyle: 'bold',
        fontSize: monthlyMatrixFontSize,
      },
      alternateRowStyles: zebraStyle,
      columnStyles: monthlyMatrixColStyles,
      didParseCell: (hookData) => {
        if (hookData.section === 'head' && hookData.column.index >= 2) {
          hookData.cell.styles.halign = 'right';
        }
        if (hookData.section === 'body') {
          if (hookData.row.index === matrixBody.length - 1) {
            hookData.cell.styles.fillColor = theme.tableFootBg;
            hookData.cell.styles.fontStyle = 'bold';
            hookData.cell.styles.textColor = [2, 6, 23];
          } else if (
            hookData.column.index >= 3 &&
            hookData.column.index <= statusEndColIdx &&
            String(hookData.cell.raw) === '0'
          ) {
            hookData.cell.styles.textColor = [203, 213, 225];
          }
        }
      },
      didDrawCell: (hookData) => {
        applyHorizontalTableRule(hookData);
        if (
          hookData.section === 'body' &&
          hookData.row.index === matrixBody.length - 1
        ) {
          doc.setDrawColor(148, 163, 184);
          doc.setLineWidth(0.35);
          doc.line(
            hookData.cell.x,
            hookData.cell.y,
            hookData.cell.x + hookData.cell.width,
            hookData.cell.y,
          );
        }
      },
    });

    cursorY = getTableFinalY(cursorY + 20) + 6;
  }

  onProgress?.(58);
  await waitTick(60);

  // --- 5. Penambahan Barang Bulan Berjalan ---
  cursorY = drawPdfEditorialSectionHeading(doc, {
    sectionNum: nextSec(),
    title: `Penambahan Unit Baru Bulan ${summary.monthLabel}`,
    subtitle: `${summary.newItemsThisMonth.length} unit tercatat`,
    theme,
    marginX,
    pageWidth,
    pageHeight,
    cursorY,
  });

  if (summary.newItemsThisMonth.length === 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(marginX, cursorY, contentWidth, 9, 0.6, 0.6, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `TIDAK ADA UNIT BARU YANG DIDAFTARKAN PADA PERIODE ${summary.monthLabel}.`.toUpperCase(),
      pageWidth / 2,
      cursorY + 5.7,
      { align: 'center' },
    );
    cursorY += 13;
  } else {
    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX, top: 16, bottom: 18 },
      head: uppercasePdfMatrix([
        [
          'No.',
          'Kode',
          'Nama & Model Barang',
          'Serial Number',
          'Pengguna',
          'Tanggal',
          'Status',
        ],
      ]),
      body: uppercasePdfMatrix(
        summary.newItemsThisMonth.map((item, idx) => [
          String(idx + 1).padStart(2, '0'),
          getDisplayKodeBarang(item) || '—',
          `${item.namaBarang}${item.modelBarang ? ` (${item.modelBarang})` : ''}`,
          item.snBarang || '—',
          item.pengguna || 'Belum ditugaskan',
          item.tanggal || '—',
          item.statusBarang,
        ]),
      ),
      theme: tableTheme,
      showHead: showHeadMode,
      styles: {
        font: 'helvetica',
        fontSize: 7.2,
        cellPadding: { top: 1.8, right: 1.8, bottom: 1.8, left: 1.8 },
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: theme.tableHeadBg,
        textColor: theme.tableHeadText,
        fontStyle: 'bold',
        fontSize: 7.3,
      },
      alternateRowStyles: zebraStyle,
      columnStyles: {
        0: { cellWidth: 9, halign: 'center', textColor: [100, 116, 139] },
        1: { cellWidth: 20, fontStyle: 'bold' },
        2: { cellWidth: 50 },
        3: { cellWidth: 30 },
        4: { cellWidth: 32 },
        5: { cellWidth: 20, halign: 'center' },
        6: { cellWidth: 21, halign: 'center', fontStyle: 'bold' },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && hookData.column.index === 6) {
          const statusText = String(hookData.cell.raw ?? '');
          if (statusText) {
            hookData.cell.styles.textColor = resolveStatusPrintEntry(
              statusText,
              options.activeStatuses,
            ).rgb;
          }
        }
      },
      didDrawCell: (hookData) => {
        applyHorizontalTableRule(hookData);
      },
    });
    cursorY = getTableFinalY(cursorY + 20) + 6;
  }

  onProgress?.(72);
  await waitTick(60);

  // --- 6. Aset Perlu Perhatian (Perbaikan / Rusak / Hilang) ---
  if (lh.showExceptionsAppendix !== false) {
    cursorY = drawPdfEditorialSectionHeading(doc, {
      sectionNum: nextSec(),
      title: 'Daftar Aset Perlu Perhatian (Perbaikan / Rusak / Hilang)',
      subtitle: `${summary.attentionItems.length} unit`,
      theme,
      marginX,
      pageWidth,
      pageHeight,
      cursorY,
    });

    if (summary.attentionItems.length === 0) {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.roundedRect(marginX, cursorY, contentWidth, 9, 0.6, 0.6, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(30, 41, 59);
      doc.text('NIHIL — ', marginX + 3, cursorY + 5.7);
      const pw = doc.getTextWidth('NIHIL — ');
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(
        'SELURUH ASET BERADA DALAM KONDISI BAIK (TERSEDIA / DIGUNAKAN).',
        marginX + 3 + pw,
        cursorY + 5.7,
      );
      cursorY += 13;
    } else {
      autoTable(doc, {
        startY: cursorY,
        margin: { left: marginX, right: marginX, top: 16, bottom: 18 },
        head: uppercasePdfMatrix([
          ['No.', 'Kode', 'Nama & Model', 'SN', 'Pengguna', 'Status', 'Keterangan'],
        ]),
        body: uppercasePdfMatrix(
          summary.attentionItems.map((item, idx) => [
            String(idx + 1).padStart(2, '0'),
            getDisplayKodeBarang(item) || '—',
            `${item.namaBarang}${item.modelBarang ? ` · ${item.modelBarang}` : ''}`,
            item.snBarang || '—',
            item.pengguna || 'Belum ditugaskan',
            item.statusBarang,
            !shouldClearStatusDescription(item.statusBarang)
              ? item.keterangan?.trim() || '—'
              : '—',
          ]),
        ),
        theme: tableTheme,
        showHead: showHeadMode,
        styles: {
          font: 'helvetica',
          fontSize: 7.2,
          cellPadding: { top: 1.8, right: 1.8, bottom: 1.8, left: 1.8 },
          textColor: [30, 41, 59],
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
        },
        headStyles: {
          fillColor: theme.tableHeadBg,
          textColor: theme.tableHeadText,
          fontStyle: 'bold',
          fontSize: 7.3,
        },
        alternateRowStyles: zebraStyle,
        columnStyles: {
          0: { cellWidth: 9, halign: 'center', textColor: [100, 116, 139] },
          1: { cellWidth: 18, fontStyle: 'bold' },
          2: { cellWidth: 44 },
          3: { cellWidth: 26 },
          4: { cellWidth: 26 },
          5: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
          6: { cellWidth: 39 },
        },
        didParseCell: (hookData) => {
          if (hookData.section === 'body' && hookData.column.index === 5) {
            const statusText = String(hookData.cell.raw ?? '');
            if (statusText) {
              hookData.cell.styles.textColor = resolveStatusPrintEntry(
                statusText,
                options.activeStatuses,
              ).rgb;
            }
          }
        },
        didDrawCell: (hookData) => {
          applyHorizontalTableRule(hookData);
        },
      });
      cursorY = getTableFinalY(cursorY + 20) + 6;
    }
  }

  // --- 7. Ringkasan Aktivitas & Mutasi Bulan Berjalan ---
  if (summary.historySummary.totalLogs > 0) {
    cursorY = drawPdfEditorialSectionHeading(doc, {
      sectionNum: nextSec(),
      title: `Ringkasan Log Aktivitas Bulan ${summary.monthLabel}`,
      subtitle: `${summary.historySummary.totalLogs} catatan mutasi`,
      theme,
      marginX,
      pageWidth,
      pageHeight,
      cursorY,
    });

    const logStatLine = `BARU: ${summary.historySummary.createdLogs}  ·  PERUBAHAN STATUS: ${summary.historySummary.statusChangeLogs}  ·  MUTASI PIC: ${summary.historySummary.picChangeLogs}  ·  EDIT DATA: ${summary.historySummary.dataEditLogs}  ·  HAPUS: ${summary.historySummary.deletedLogs}`;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    doc.text(logStatLine, marginX, cursorY);
    cursorY += 3.2;

    const historyRows = summary.historySummary.recentLogs.slice(0, 20).map((log) => [
      log.tanggal || '—',
      log.itemName || log.itemSn || log.itemId,
      log.fieldChanged === 'dibuat'
        ? 'Baru'
        : log.fieldChanged === 'dihapus'
          ? 'Hapus'
          : log.fieldChanged === 'statusBarang'
            ? 'Status'
            : log.fieldChanged === 'pengguna'
              ? 'Mutasi PIC'
              : log.fieldChanged === 'keduanya'
                ? 'Status & PIC'
                : 'Data',
      log.changeSummary?.trim() ||
        `${log.previousStatus ? `${log.previousStatus} -> ` : ''}${log.newStatus}`,
      log.changedBy || log.changedByEmail || 'Sistem',
    ]);

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX, top: 16, bottom: 18 },
      head: uppercasePdfMatrix([['Tanggal', 'Aset', 'Jenis', 'Ringkasan Perubahan', 'Petugas']]),
      body: uppercasePdfMatrix(historyRows),
      theme: tableTheme,
      showHead: showHeadMode,
      styles: {
        font: 'helvetica',
        fontSize: 7.1,
        cellPadding: { top: 1.7, right: 1.7, bottom: 1.7, left: 1.7 },
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: theme.tableHeadBg,
        textColor: theme.tableHeadText,
        fontStyle: 'bold',
        fontSize: 7.2,
      },
      alternateRowStyles: zebraStyle,
      columnStyles: {
        0: { cellWidth: 20, halign: 'center' },
        1: { cellWidth: 38, fontStyle: 'bold' },
        2: { cellWidth: 22, halign: 'center' },
        3: { cellWidth: 72 },
        4: { cellWidth: 30 },
      },
      didDrawCell: (hookData) => {
        applyHorizontalTableRule(hookData);
      },
    });

    cursorY = getTableFinalY(cursorY + 20) + 6;
  }

  // --- 8. Distribusi Penanggung Jawab (PIC) ---
  if (
    lh.showPicDistribution !== false &&
    summary.picDistribution.length > 0
  ) {
    cursorY = drawPdfEditorialSectionHeading(doc, {
      sectionNum: nextSec(),
      title: 'Distribusi Penanggung Jawab (PIC) Teratas',
      subtitle: `${summary.picDistribution.length} PIC`,
      theme,
      marginX,
      pageWidth,
      pageHeight,
      cursorY,
    });

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX, top: 16, bottom: 18 },
      head: uppercasePdfMatrix([
        ['No.', 'Penanggung Jawab / Unit', 'Total Unit', 'Digunakan', 'Tersedia', 'Perhatian'],
      ]),
      body: uppercasePdfMatrix(
        summary.picDistribution.slice(0, 10).map((pic, idx) => [
          String(idx + 1).padStart(2, '0'),
          pic.holder,
          String(pic.total),
          String(pic.inUse),
          String(pic.available),
          String(pic.attention),
        ]),
      ),
      theme: tableTheme,
      showHead: showHeadMode,
      styles: {
        font: 'helvetica',
        fontSize: 7.3,
        cellPadding: { top: 1.8, right: 1.8, bottom: 1.8, left: 1.8 },
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: theme.tableHeadBg,
        textColor: theme.tableHeadText,
        fontStyle: 'bold',
        fontSize: 7.4,
      },
      alternateRowStyles: zebraStyle,
      columnStyles: {
        0: { cellWidth: 10, halign: 'center', textColor: [100, 116, 139] },
        1: { cellWidth: 82, fontStyle: 'bold' },
        2: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
        3: { cellWidth: 22, halign: 'right', textColor: [30, 64, 175] },
        4: { cellWidth: 22, halign: 'right', textColor: [6, 95, 70] },
        5: { cellWidth: 22, halign: 'right', textColor: [146, 64, 14] },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'head' && hookData.column.index >= 2) {
          hookData.cell.styles.halign = 'right';
        }
        if (
          hookData.section === 'body' &&
          hookData.column.index >= 3 &&
          String(hookData.cell.raw) === '0'
        ) {
          hookData.cell.styles.textColor = [203, 213, 225];
        }
      },
      didDrawCell: (hookData) => {
        applyHorizontalTableRule(hookData);
      },
    });

    cursorY = getTableFinalY(cursorY + 20) + 6;
  }

  // --- 9. Lampiran Opsional: Daftar Seluruh Aset ---
  if (options.includeAllAssetsTable && allItems.length > 0) {
    const sortedMonthlyAssets = sortPrintItems(allItems, lh.printSortBy);
    cursorY = drawPdfEditorialSectionHeading(doc, {
      sectionNum: nextSec(),
      title: 'Lampiran Daftar Seluruh Aset Inventaris',
      subtitle: `${sortedMonthlyAssets.length} unit`,
      theme,
      marginX,
      pageWidth,
      pageHeight,
      cursorY,
    });

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX, top: 16, bottom: 18 },
      head: uppercasePdfMatrix([
        [
          'No.',
          'Kode Barang',
          'Nama Barang',
          'Model / Tipe',
          'SN',
          'Pengguna',
          'Tanggal',
          'Status',
        ],
      ]),
      body: uppercasePdfMatrix(
        sortedMonthlyAssets.map((item, idx) => [
          String(idx + 1).padStart(2, '0'),
          getDisplayKodeBarang(item) || '—',
          item.namaBarang,
          item.modelBarang || '—',
          item.snBarang || '—',
          item.pengguna || 'Belum ditugaskan',
          item.tanggal || '—',
          item.statusBarang,
        ]),
      ),
      theme: tableTheme,
      showHead: showHeadMode,
      styles: {
        font: 'helvetica',
        fontSize: 7,
        cellPadding: { top: 1.5, right: 1.5, bottom: 1.5, left: 1.5 },
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: theme.tableHeadBg,
        textColor: theme.tableHeadText,
        fontStyle: 'bold',
        fontSize: 7.1,
      },
      alternateRowStyles: zebraStyle,
      columnStyles: {
        0: { cellWidth: 8, halign: 'center', textColor: [100, 116, 139] },
        1: { cellWidth: 18, fontStyle: 'bold' },
        2: { cellWidth: 32, fontStyle: 'bold' },
        3: { cellWidth: 28 },
        4: { cellWidth: 28 },
        5: { cellWidth: 27 },
        6: { cellWidth: 19, halign: 'center' },
        7: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && hookData.column.index === 7) {
          const st = String(hookData.cell.raw ?? '');
          if (st) {
            hookData.cell.styles.textColor = resolveStatusPrintEntry(
              st,
              options.activeStatuses,
            ).rgb;
          }
        }
      },
      didDrawCell: (hookData) => {
        applyHorizontalTableRule(hookData);
      },
    });

    cursorY = getTableFinalY(cursorY + 20) + 6;
  }

  onProgress?.(88);
  await waitTick(60);

  // --- 10. Blok Tanda Tangan / Pengesahan ---
  const finalContentY = Math.max(cursorY, getTableFinalY(cursorY));
  drawPdfSignatureSection(doc, {
    lh,
    marginX,
    pageWidth,
    pageHeight,
    startY: finalContentY,
    printedDate: printedDateLong,
    printedBy: options.printedBy || 'Administrator Inventaris',
    docNumber,
  });

  // --- 11. Watermark, Footer & Penomoran Halaman ---
  applyWatermarkAndFooterToPdf(
    doc,
    lh,
    companyName,
    `Laporan Bulanan Inventaris (${summary.monthLabel})`,
    marginX,
    `Dicetak ${printedDateShort} · ${printedTime}`,
  );

  onProgress?.(96);
  await waitTick(60);

  const fileName = `laporan-bulanan-inventaris-${summary.monthKey}.pdf`;
  doc.save(fileName);

  onProgress?.(100);
  await waitTick(240);
  return fileName;
}

