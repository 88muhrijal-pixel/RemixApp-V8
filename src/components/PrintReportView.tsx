import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowRightLeft,
  Barcode,
  CalendarRange,
  Clock,
  Download,
  FileText,
  ListFilter,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  Shield,
  Tag,
} from 'lucide-react';
import {
  auth,
  fetchAllInventoryHistory,
  toTimestampMillis,
} from '../lib/firebase';
import { AssetImage } from './AssetImage';
import { BarcodeImage } from './BarcodeImage';
import { BrandLogoMark } from './BrandLogo';
import { useCategoryDefinitions } from './CategoryContext';
import { QrCodeImage } from './QrCodeImage';
import { useStatusDefinitions } from './StatusIndicator';
import {
  PortalMultiSelectMenu,
  PortalSelectMenu,
  PrintPaperMenu,
} from './TableMenuControls';
import {
  getDisplayKodeBarang,
  requiresStatusDescription,
  shouldClearStatusDescription,
  type InventoryHistoryEntry,
  type InventoryItem,
} from '../types/inventory';
import { matchItemToDeviceCategory } from '../utils/deviceCatalog';
import {
  buildMonthlyInventorySummary,
  DEFAULT_MONTHLY_REPORT_SCHEDULE,
  describeMonthlyTriggerDay,
  formatMonthLabelId,
  getCurrentMonthKey,
  type MonthlyReportScheduleConfig,
} from '../utils/monthlyReport';
import {
  buildDynamicPrintStatusColumns,
  normalizeStatusKey,
  resolveStatusPrintEntry,
} from '../utils/statusPrint';
import {
  DEFAULT_LETTERHEAD_CONFIG,
  sortPrintItems,
  type CompanyLetterheadConfig,
  type PrintColorTheme,
  type PrintFontScale,
  type PrintKopAlignment,
  type PrintLabelBorderStyle,
  type PrintLabelColumns,
  type PrintMarginPreset,
  type PrintReportDensity,
  type PrintSignatureLayout,
  type PrintSignatureSpace,
  type PrintSortOption,
  type PrintTableBorderStyle,
} from '../utils/pdfExport';
import type { QrZipImageStyle } from '../utils/qrZipExport';
import type { AppMenuControlsConfig } from '../utils/appMenuControls';

export type PrintPaperSize = 'a4' | 'a4-landscape' | 'thermal-58' | 'thermal-80';
export type PrintViewSubMode = 'report' | 'monthly' | 'labels' | 'replacements';

interface PrintReportViewProps {
  items: InventoryItem[];
  userId?: string;
  isAdmin?: boolean;
  currentDisplayName: string;
  currentRoleLabel: string;
  canExport: boolean;
  appMenuControls?: AppMenuControlsConfig;
  letterheadConfig: CompanyLetterheadConfig;
  printPaperSize: PrintPaperSize;
  onChangePrintPaperSize: (size: PrintPaperSize) => void;
  onPrint: (paperSizeOverride?: PrintPaperSize) => void;
  onExportPdf: (targetItems: InventoryItem[]) => void;
  onExportMonthlyPdf?: (
    monthKey: string,
    includeAllAssets: boolean,
  ) => Promise<void> | void;
  onExportCsv: (targetItems: InventoryItem[], label?: string) => void;
  onExportQrZip: (targetItems: InventoryItem[], label?: string) => void;
  qrZipStyle: QrZipImageStyle;
  onChangeQrZipStyle: (style: QrZipImageStyle) => void;
  pdfBusy: boolean;
  pdfProgress: number;
  csvBusy: boolean;
  csvProgress: number;
  zipBusy: boolean;
  zipProgress: number;
  initialCategoryFilter?: string | string[];
  initialStatusFilter?: string;
  initialSubMode?: PrintViewSubMode;
  initialSubModeTick?: number;
  monthlySchedule?: MonthlyReportScheduleConfig;
  onChangeMonthlySchedule?: (next: MonthlyReportScheduleConfig) => void;
}

function getDynamicLedgerGridClass(cellCount: number): string {
  switch (cellCount) {
    case 1:
      return 'grid-cols-1';
    case 2:
      return 'grid-cols-2';
    case 3:
      return 'grid-cols-3';
    case 4:
      return 'grid-cols-2 sm:grid-cols-4 print:grid-cols-4';
    case 5:
      return 'grid-cols-2 sm:grid-cols-5 print:grid-cols-5';
    case 6:
      return 'grid-cols-3 sm:grid-cols-6 print:grid-cols-6';
    case 7:
      return 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 print:grid-cols-7';
    case 8:
      return 'grid-cols-2 sm:grid-cols-4 print:grid-cols-4';
    case 9:
      return 'grid-cols-3 sm:grid-cols-5 print:grid-cols-5';
    case 10:
      return 'grid-cols-2 sm:grid-cols-5 print:grid-cols-5';
    default:
      return 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 print:grid-cols-6';
  }
}

export function PrintReportView({
  items,
  userId,
  isAdmin = false,
  currentDisplayName,
  currentRoleLabel,
  canExport,
  appMenuControls,
  letterheadConfig,
  printPaperSize,
  onChangePrintPaperSize,
  onPrint,
  onExportPdf,
  onExportMonthlyPdf,
  onExportCsv,
  onExportQrZip,
  qrZipStyle,
  onChangeQrZipStyle,
  pdfBusy,
  pdfProgress,
  csvBusy,
  csvProgress,
  zipBusy,
  zipProgress,
  initialCategoryFilter = 'all',
  initialStatusFilter = 'Semua',
  initialSubMode = 'report',
  initialSubModeTick = 0,
  monthlySchedule,
  onChangeMonthlySchedule,
}: PrintReportViewProps) {
  const { activeCategories } = useCategoryDefinitions();
  const { statuses } = useStatusDefinitions();

  const selectableStatusNames = useMemo(
    () => buildDynamicPrintStatusColumns([], statuses).map((col) => col.label),
    [statuses],
  );

  const getReportStatusTextClass = (statusName: string) =>
    resolveStatusPrintEntry(statusName, statuses).textClass;

  const [subMode, setSubMode] = useState<PrintViewSubMode>(initialSubMode);
  const [labelCodeType, setLabelCodeType] = useState<'qr' | 'barcode'>('qr');

  const currentMonthKey = useMemo(() => getCurrentMonthKey(), []);
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(currentMonthKey);
  const [monthlyHistoryEntries, setMonthlyHistoryEntries] = useState<InventoryHistoryEntry[]>([]);
  const [loadingMonthlyHistory, setLoadingMonthlyHistory] = useState(false);

  const effectiveMonthlySchedule = useMemo(
    () => monthlySchedule ?? DEFAULT_MONTHLY_REPORT_SCHEDULE,
    [monthlySchedule],
  );
  const updateMonthlySchedule = (patch: Partial<MonthlyReportScheduleConfig>) => {
    if (!onChangeMonthlySchedule) return;
    onChangeMonthlySchedule({ ...effectiveMonthlySchedule, ...patch });
  };

  useEffect(() => {
    if (initialSubModeTick > 0) {
      setSubMode(initialSubMode);
    }
  }, [initialSubMode, initialSubModeTick]);

  const itemsRef = useRef(items);
  itemsRef.current = items;

  const itemsMutationKey = useMemo(() => {
    let maxUpdatedMs = 0;
    for (const item of items) {
      const ms = toTimestampMillis(item.updatedAt);
      if (ms > maxUpdatedMs) maxUpdatedMs = ms;
    }
    return `${items.length}:${maxUpdatedMs}`;
  }, [items]);

  useEffect(() => {
    if (subMode !== 'monthly' || !userId || !auth.currentUser) return;
    let active = true;
    setLoadingMonthlyHistory(true);
    void fetchAllInventoryHistory(itemsRef.current, { ownerId: userId, isAdmin })
      .then((entries) => {
        if (!active) return;
        setMonthlyHistoryEntries(entries);
      })
      .catch(() => {
        if (!active) return;
        setMonthlyHistoryEntries([]);
      })
      .finally(() => {
        if (active) setLoadingMonthlyHistory(false);
      });
    return () => {
      active = false;
    };
  }, [subMode, userId, isAdmin, itemsMutationKey]);

  const monthlySummary = useMemo(
    () =>
      buildMonthlyInventorySummary(
        items,
        activeCategories,
        monthlyHistoryEntries,
        selectedMonthKey,
        undefined,
        statuses,
      ),
    [items, activeCategories, monthlyHistoryEntries, selectedMonthKey, statuses],
  );

  const activeReplacementUsageMap = useMemo(() => {
    const map = new Map<
      string,
      Array<{
        hostItem: InventoryItem;
        hostSn: string;
        hostStatus: string;
        hostNama: string;
        hostModel: string;
      }>
    >();
    for (const item of items) {
      const isReplacementActive =
        shouldClearStatusDescription(item.statusBarang) === false &&
        (item.statusBarang.trim().toLowerCase() === 'perbaikan' ||
          item.statusBarang.trim().toLowerCase() === 'rusak' ||
          item.statusBarang.trim().toLowerCase() === 'hilang' ||
          item.statusBarang.toLowerCase().includes('perbaikan') ||
          item.statusBarang.toLowerCase().includes('rusak') ||
          item.statusBarang.toLowerCase().includes('hilang')) &&
        item.penggantiAda !== false;
      if (isReplacementActive) {
        const pSn = (item.snPengganti || '').trim().toLowerCase();
        const hostSn = (item.snBarang || '').trim();
        if (pSn && pSn !== hostSn.toLowerCase()) {
          const list = map.get(pSn) || [];
          list.push({
            hostItem: item,
            hostSn: hostSn || '—',
            hostStatus: item.statusBarang,
            hostNama: item.namaBarang,
            hostModel: item.modelBarang,
          });
          map.set(pSn, list);
        }
      }
    }
    return map;
  }, [items]);

  const replacementReportItems = useMemo(() => {
    return items.filter((item) => {
      const itemSnKey = (item.snBarang || '').trim().toLowerCase();
      const hasUsages = activeReplacementUsageMap.has(itemSnKey);
      const isHostWithReplacement =
        (item.statusBarang.toLowerCase().includes('perbaikan') ||
          item.statusBarang.toLowerCase().includes('rusak') ||
          item.statusBarang.toLowerCase().includes('hilang')) &&
        (Boolean(item.snPengganti) || item.penggantiAda);
      return hasUsages || isHostWithReplacement;
    });
  }, [items, activeReplacementUsageMap]);

  // Scoped report filters (clean, self-contained for print view)
  const [categoryFilter, setCategoryFilter] = useState<string[]>(() => {
    if (Array.isArray(initialCategoryFilter)) {
      return initialCategoryFilter.filter((c) => c && c !== 'all');
    }
    if (initialCategoryFilter && initialCategoryFilter !== 'all') {
      return [initialCategoryFilter];
    }
    return [];
  });
  const [statusFilter, setStatusFilter] = useState<string>(initialStatusFilter);
  const [searchTerm, setSearchTerm] = useState('');

  // Unified persisted print & signatory configuration (read-only; managed centrally in Pengaturan Aplikasi)
  const cfg = useMemo(
    () => ({ ...DEFAULT_LETTERHEAD_CONFIG, ...letterheadConfig }),
    [letterheadConfig],
  );
  const showCsvExportBtn = appMenuControls ? appMenuControls.showCsvButton : true;
  const showPdfExportBtn = appMenuControls ? appMenuControls.showPdfButton : true;
  const showQrZipExportBtn = appMenuControls ? appMenuControls.showQrZipButton : true;
  const showPrintExportBtn = appMenuControls ? appMenuControls.showPrintButton : true;

  const showKopSurat = cfg.showKopSurat !== false;
  const showKopLogo = cfg.showKopLogo !== false;
  const kopAlignment: PrintKopAlignment = cfg.kopAlignment ?? 'left';
  const showDocMetadata = cfg.showDocMetadata !== false;
  const showReportTitleHeader = cfg.showReportTitleHeader !== false;
  const showExecutiveSummary = cfg.showExecutiveSummary !== false;
  const includeSummaryMatrix = cfg.showSummaryMatrix !== false;
  const includePicDistribution = cfg.showPicDistribution !== false;
  const showDetailTable = cfg.showDetailTable !== false;
  const includeExceptionsAppendix = cfg.showExceptionsAppendix !== false;
  const showDocumentFooter = cfg.showDocumentFooter !== false;

  const showNoColumn = cfg.showNoColumn !== false;
  const showPhotoColumn = cfg.showPhotoColumn !== false;
  const showKodeBarangColumn = cfg.showKodeBarangColumn !== false;
  const showModelColumn = cfg.showModelColumn !== false;
  const showCategoryColumn = cfg.showCategoryColumn !== false;
  const showSnColumn = cfg.showSnColumn !== false;
  const showPicColumn = cfg.showPicColumn !== false;
  const showDateColumn = cfg.showDateColumn !== false;
  const showStatusColumn = cfg.showStatusColumn !== false;
  const showItemNotesInTable = cfg.showItemNotesInTable !== false;
  const showQrColumn = cfg.showQrColumn !== false;

  const printMarginPreset: PrintMarginPreset = cfg.printMarginPreset ?? 'normal';
  const printColorTheme: PrintColorTheme = cfg.printColorTheme ?? 'blue';
  const tableBorderStyle: PrintTableBorderStyle = cfg.tableBorderStyle ?? 'grid';
  const showZebraStripes = cfg.showZebraStripes !== false;
  const repeatTableHeader = cfg.repeatTableHeader !== false;
  const printSortBy: PrintSortOption = cfg.printSortBy ?? 'default';

  const reportDensity: PrintReportDensity = cfg.reportDensity ?? 'normal';
  const fontScale: PrintFontScale = cfg.fontScale ?? 'md';
  const tableQrSize = cfg.tableQrSize ?? 30;
  const labelQrSize = cfg.labelQrSize ?? 70;
  const showLabelHeader = cfg.showLabelHeader !== false;
  const labelGridColumns: PrintLabelColumns = cfg.labelGridColumns ?? 3;
  const labelBorderStyle: PrintLabelBorderStyle = cfg.labelBorderStyle ?? 'dashed';
  const labelShowCompanyName = Boolean(cfg.labelShowCompanyName);
  const labelShowKode = cfg.labelShowKode !== false;
  const labelShowModel = cfg.labelShowModel !== false;
  const labelShowSn = cfg.labelShowSn !== false;
  const labelShowStatus = Boolean(cfg.labelShowStatus);
  const labelShowPicDate = cfg.labelShowPicDate !== false;

  const signatureLayout: PrintSignatureLayout = cfg.signatureLayout ?? 'two';
  const signatureSpaceSize: PrintSignatureSpace = cfg.signatureSpaceSize ?? 'normal';
  const showSignatureDate = cfg.showSignatureDate !== false;
  const showSignerDocRef = cfg.showSignerDocRef !== false;
  const signatureAlign = cfg.signatureAlign ?? 'center';

  const isCompactDensity = reportDensity === 'compact';
  const cellPadClass = isCompactDensity ? 'px-1.5 py-1' : 'px-2 py-1.5';
  const tableTextClass =
    fontScale === 'sm'
      ? 'text-[10.5px] print:text-[8px]'
      : fontScale === 'lg'
        ? 'text-xs print:text-[10px]'
        : 'text-[11.5px] print:text-[9px]';
  const bodyCopyTextClass =
    fontScale === 'sm'
      ? 'text-[11px] print:text-[9px]'
      : fontScale === 'lg'
        ? 'text-[13px] print:text-[10.5px]'
        : 'text-xs print:text-[10px]';
  const signatureSpacerClass =
    signatureSpaceSize === 'compact'
      ? 'h-10'
      : signatureSpaceSize === 'tall'
        ? 'h-24'
        : 'h-16';
  const sheetMarginPadClass =
    printMarginPreset === 'narrow'
      ? 'p-4 sm:p-6'
      : printMarginPreset === 'wide'
        ? 'p-8 sm:p-14'
        : 'p-6 sm:p-10';

  const themePreviewTokens = useMemo(() => {
    switch (printColorTheme) {
      case 'emerald':
        return {
          deptText: 'text-emerald-800',
          kopAccentRule: 'border-emerald-700',
          topAccentBorder: 'border-t-emerald-700',
          tableHeadBg: 'bg-emerald-50/90 text-slate-900',
          tableFootBg: 'bg-emerald-50/60 text-slate-900',
          readinessBar: 'bg-emerald-600',
          kodeText: 'text-emerald-800',
        };
      case 'slate':
        return {
          deptText: 'text-slate-700',
          kopAccentRule: 'border-slate-500',
          topAccentBorder: 'border-t-slate-700',
          tableHeadBg: 'bg-slate-100 text-slate-900',
          tableFootBg: 'bg-slate-100/80 text-slate-900',
          readinessBar: 'bg-slate-700',
          kodeText: 'text-slate-800',
        };
      case 'mono':
        return {
          deptText: 'text-slate-900',
          kopAccentRule: 'border-slate-900',
          topAccentBorder: 'border-t-slate-900',
          tableHeadBg: 'bg-slate-100 text-slate-950',
          tableFootBg: 'bg-slate-100 text-slate-950',
          readinessBar: 'bg-slate-900',
          kodeText: 'text-slate-900',
        };
      case 'blue':
      default:
        return {
          deptText: 'text-blue-800',
          kopAccentRule: 'border-blue-700',
          topAccentBorder: 'border-t-blue-700',
          tableHeadBg: 'bg-slate-100/95 text-slate-900',
          tableFootBg: 'bg-slate-100/80 text-slate-900',
          readinessBar: 'bg-blue-600',
          kodeText: 'text-blue-800',
        };
    }
  }, [printColorTheme]);

  const tableLayoutUtilityClass = `${
    tableBorderStyle === 'horizontal' ? 'print-table-horizontal border-x-0' : ''
  } ${!repeatTableHeader ? 'print-no-repeat-head' : ''}`.trim();

  const anyExportBusy = pdfBusy || csvBusy || zipBusy;

  const filteredReportItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (categoryFilter.length > 0) {
        const matchedCat = matchItemToDeviceCategory(item, activeCategories);
        if (!matchedCat || !categoryFilter.includes(matchedCat)) return false;
      }
      if (statusFilter !== 'Semua') {
        if (item.statusBarang !== statusFilter) return false;
      }
      if (q) {
        const hay = `${getDisplayKodeBarang(item)} ${item.namaBarang} ${item.modelBarang} ${item.snBarang} ${item.pengguna} ${item.statusBarang} ${item.keterangan ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return sortPrintItems(filtered, printSortBy);
  }, [items, categoryFilter, statusFilter, searchTerm, activeCategories, printSortBy]);

  const statusColumns = useMemo(
    () => buildDynamicPrintStatusColumns(filteredReportItems, statuses),
    [filteredReportItems, statuses],
  );

  // Status summary counts (dynamic)
  const statusSummary = useMemo(() => {
    const labelByKey = new Map<string, string>(
      statusColumns.map((col) => [col.key, col.label]),
    );
    const byStatus: Record<string, number> = {};
    for (const col of statusColumns) {
      byStatus[col.label] = 0;
    }

    let operationalCount = 0;
    let attentionCount = 0;
    for (const item of filteredReportItems) {
      const key = normalizeStatusKey(item.statusBarang);
      const label = labelByKey.get(key) || item.statusBarang.trim();
      if (label) {
        byStatus[label] = (byStatus[label] ?? 0) + 1;
      }
      if (key === 'tersedia' || key === 'digunakan') {
        operationalCount += 1;
      } else if (requiresStatusDescription(item.statusBarang)) {
        attentionCount += 1;
      }
    }

    const total = filteredReportItems.length;
    const operationalPct =
      total > 0 ? Math.round((operationalCount / total) * 1000) / 10 : 0;
    return { total, byStatus, operationalCount, attentionCount, operationalPct };
  }, [filteredReportItems, statusColumns]);

  // Category x Status matrix (dynamic)
  const categoryMatrix = useMemo(() => {
    const labelByKey = new Map<string, string>(
      statusColumns.map((col) => [col.key, col.label]),
    );
    const createEmptyStatusMap = (): Record<string, number> => {
      const out: Record<string, number> = {};
      for (const col of statusColumns) out[col.label] = 0;
      return out;
    };

    const map = new Map<
      string,
      {
        id: string;
        label: string;
        order: number;
        byStatus: Record<string, number>;
        total: number;
      }
    >();

    for (const cat of activeCategories) {
      map.set(cat.id, {
        id: cat.id,
        label: cat.shortTitle,
        order: Number(cat.orderNumber) || 99,
        byStatus: createEmptyStatusMap(),
        total: 0,
      });
    }

    const otherRow = {
      id: '__lainnya__',
      label: 'Lainnya / Umum',
      order: 999,
      byStatus: createEmptyStatusMap(),
      total: 0,
    };

    for (const item of filteredReportItems) {
      const catId = matchItemToDeviceCategory(item, activeCategories);
      const target = (catId && map.get(catId)) || otherRow;
      target.total += 1;
      const key = normalizeStatusKey(item.statusBarang);
      const label = labelByKey.get(key) || item.statusBarang.trim();
      if (label) {
        target.byStatus[label] = (target.byStatus[label] ?? 0) + 1;
      }
    }

    const rows = Array.from(map.values()).sort((a, b) => a.order - b.order);
    if (otherRow.total > 0) rows.push(otherRow);
    return rows;
  }, [filteredReportItems, activeCategories, statusColumns]);

  // PIC / Pengguna distribution summary
  const picDistribution = useMemo(() => {
    const map = new Map<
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

    for (const item of filteredReportItems) {
      const picName = item.pengguna?.trim() || 'Belum Ditugaskan (Gudang / Stok)';
      let entry = map.get(picName);
      if (!entry) {
        entry = {
          pic: picName,
          total: 0,
          digunakan: 0,
          tersedia: 0,
          bermasalah: 0,
          categories: new Set<string>(),
        };
        map.set(picName, entry);
      }
      const stKey = normalizeStatusKey(item.statusBarang);
      entry.total += 1;
      if (stKey === 'digunakan') entry.digunakan += 1;
      else if (stKey === 'tersedia') entry.tersedia += 1;
      else if (requiresStatusDescription(item.statusBarang)) entry.bermasalah += 1;

      const catId = matchItemToDeviceCategory(item, activeCategories);
      const catMeta = activeCategories.find((c) => c.id === catId);
      entry.categories.add(catMeta?.shortTitle || 'Umum');
    }

    return Array.from(map.values())
      .sort((a, b) => b.total - a.total || a.pic.localeCompare(b.pic))
      .slice(0, 12);
  }, [filteredReportItems, activeCategories]);

  // Special Condition Audit Exceptions (Perbaikan / Rusak / Hilang)
  const specialConditionItems = useMemo(
    () =>
      filteredReportItems.filter(
        (item) =>
          requiresStatusDescription(item.statusBarang) ||
          (!shouldClearStatusDescription(item.statusBarang) &&
            Boolean(item.keterangan?.trim())),
      ),
    [filteredReportItems],
  );

  const reportSectionNumbers = useMemo(() => {
    let step = 0;
    const next = () => String(++step).padStart(2, '0');
    return {
      executive: showExecutiveSummary ? next() : '',
      matrix: includeSummaryMatrix ? next() : '',
      pic: includePicDistribution && picDistribution.length > 0 ? next() : '',
      detail: showDetailTable ? next() : '',
      exceptions: includeExceptionsAppendix ? next() : '',
    };
  }, [
    showExecutiveSummary,
    includeSummaryMatrix,
    includePicDistribution,
    picDistribution.length,
    showDetailTable,
    includeExceptionsAppendix,
  ]);

  // Document number & printed timestamp
  const generatedMeta = useMemo(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const docCode = `INV/LAP/${yyyy}/${mm}-${dd}`;
    const printedDate = now.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
    const printedTime = now.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return { docCode, printedDate, printedTime };
  }, []);

  const activeCategoryLabel = useMemo(() => {
    if (categoryFilter.length === 0) return 'Semua Kategori';
    return categoryFilter
      .map(
        (id) => activeCategories.find((c) => c.id === id)?.shortTitle || id,
      )
      .join(', ');
  }, [categoryFilter, activeCategories]);

  const scopeSummaryText = useMemo(() => {
    const parts: string[] = [
      `Kategori: ${activeCategoryLabel}`,
      `Status: ${statusFilter}`,
    ];
    if (searchTerm.trim()) {
      parts.push(`Kata kunci: "${searchTerm.trim()}"`);
    }
    return parts.join(' · ');
  }, [activeCategoryLabel, statusFilter, searchTerm]);

  const handleModeChange = (nextMode: PrintViewSubMode) => {
    setSubMode(nextMode);
    if (
      (nextMode === 'report' || nextMode === 'monthly') &&
      (printPaperSize === 'thermal-58' || printPaperSize === 'thermal-80')
    ) {
      onChangePrintPaperSize('a4');
    }
  };

  const handleTriggerPrint = () => {
    if (
      (subMode === 'report' || subMode === 'monthly') &&
      (printPaperSize === 'thermal-58' || printPaperSize === 'thermal-80')
    ) {
      onChangePrintPaperSize('a4');
      onPrint('a4');
      return;
    }
    onPrint();
  };

  const formatPct = (count: number, total: number) => {
    if (total <= 0) return '0,0%';
    return `${((count / total) * 100).toFixed(1).replace('.', ',')}%`;
  };

  const resolveCategoryLabel = (item: InventoryItem) => {
    const catId = matchItemToDeviceCategory(item, activeCategories);
    return activeCategories.find((c) => c.id === catId)?.shortTitle || 'Umum';
  };

  return (
    <div className="space-y-6 uppercase">
      {/* Modern Focused Print Mode Toolbar (no-print) */}
      <section className="no-print overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex flex-col gap-3.5 border-b border-slate-100 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Mode tampilan cetak"
              className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-100/90 p-1.5 dark:border-slate-700/80 dark:bg-slate-800/90"
            >
              <button
                type="button"
                onClick={() => handleModeChange('report')}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  subMode === 'report'
                    ? 'bg-white text-blue-700 shadow-sm ring-1 ring-slate-200/90 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                }`}
              >
                <FileText className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                <span>Laporan Resmi (A4)</span>
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('monthly')}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  subMode === 'monthly'
                    ? 'bg-white text-blue-700 shadow-sm ring-1 ring-slate-200/90 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                }`}
              >
                <CalendarRange className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Laporan Bulanan</span>
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('labels')}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  subMode === 'labels'
                    ? 'bg-white text-blue-700 shadow-sm ring-1 ring-slate-200/90 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                }`}
              >
                <Tag className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>Lembar Label QR</span>
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('replacements')}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  subMode === 'replacements'
                    ? 'bg-white text-blue-700 shadow-sm ring-1 ring-slate-200/90 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                }`}
              >
                <ArrowRightLeft className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <span>Laporan Unit Pengganti</span>
              </button>
            </div>

            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1.5 font-mono text-xs font-medium text-slate-700 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-200">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>
                {subMode === 'monthly'
                  ? `${monthlySummary.monthLabel} · ${monthlySummary.totalItems} unit`
                  : subMode === 'replacements'
                    ? `${replacementReportItems.length} unit terkait penggantian`
                    : `${filteredReportItems.length} dari ${items.length} aset terpilih`}
              </span>
            </div>
          </div>

          {canExport ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <PrintPaperMenu
                value={printPaperSize}
                onChange={onChangePrintPaperSize}
                includeThermal={subMode === 'labels'}
                heightClass="h-9.5"
              />

              {subMode === 'report' || subMode === 'replacements' ? (
                <>
                  {showCsvExportBtn && (
                    <button
                      type="button"
                      disabled={anyExportBusy}
                      onClick={() =>
                        onExportCsv(
                          subMode === 'replacements'
                            ? replacementReportItems
                            : filteredReportItems,
                          subMode === 'replacements'
                            ? 'Laporan_Unit_Pengganti'
                            : undefined,
                        )
                      }
                      className="inline-flex h-9.5 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-all hover:bg-slate-50 hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer shadow-2xs"
                    >
                      <Download className="h-3.5 w-3.5 text-slate-500" />
                      <span>
                        {csvBusy ? `CSV (${csvProgress}%)` : 'CSV'}
                      </span>
                    </button>
                  )}

                  {showPdfExportBtn && (
                    <button
                      type="button"
                      disabled={anyExportBusy}
                      onClick={() =>
                        onExportPdf(
                          subMode === 'replacements'
                            ? replacementReportItems
                            : filteredReportItems,
                        )
                      }
                      className="inline-flex h-9.5 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 text-xs font-semibold text-rose-800 transition-all hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200 dark:hover:bg-rose-950/70 whitespace-nowrap cursor-pointer shadow-2xs"
                    >
                      <FileText className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                      <span>
                        {pdfBusy
                          ? `PDF (${pdfProgress}%)`
                          : subMode === 'replacements'
                            ? 'Unduh PDF Pengganti'
                            : 'Unduh PDF'}
                      </span>
                    </button>
                  )}
                </>
              ) : subMode === 'monthly' ? (
                showPdfExportBtn && (
                  <button
                    type="button"
                    disabled={anyExportBusy}
                    onClick={() =>
                      onExportMonthlyPdf?.(
                        selectedMonthKey,
                        effectiveMonthlySchedule.includeAllAssetsTable,
                      )
                    }
                    className="inline-flex h-9.5 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 text-xs font-semibold text-rose-800 transition-all hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200 dark:hover:bg-rose-950/70 whitespace-nowrap cursor-pointer shadow-2xs"
                  >
                    <Download className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                    <span>
                      {pdfBusy
                        ? `Menyusun PDF (${pdfProgress}%)`
                        : `Unduh PDF ${monthlySummary.monthLabel}`}
                    </span>
                  </button>
                )
              ) : (
                showQrZipExportBtn && (
                  <div className="inline-flex h-9.5 items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-700 dark:bg-slate-800">
                    <PortalSelectMenu
                      ariaLabel="Format gambar PNG dalam arsip ZIP"
                      headerLabel="Format Gambar ZIP"
                      triggerVariant="embedded"
                      size="sm"
                      disabled={zipBusy}
                      value={qrZipStyle}
                      onChange={(val) => onChangeQrZipStyle(val as QrZipImageStyle)}
                      options={[
                        {
                          value: 'label',
                          label: 'Label + Info (PNG)',
                          shortLabel: 'Label + Info',
                          hint: 'QR lengkap dengan kode, model & SN',
                          Icon: Tag,
                        },
                        {
                          value: 'qr-only',
                          label: 'QR Saja (PNG)',
                          shortLabel: 'QR Saja',
                          hint: 'Gambar kode QR polos resolusi tinggi',
                          Icon: QrCode,
                        },
                      ]}
                    />
                    <button
                      type="button"
                      disabled={filteredReportItems.length === 0 || anyExportBusy}
                      onClick={() => onExportQrZip(filteredReportItems)}
                      className="inline-flex items-center gap-1.5 px-3.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-60 dark:text-indigo-300 dark:hover:bg-indigo-950/50 whitespace-nowrap cursor-pointer"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span>
                        {zipBusy
                          ? `ZIP (${zipProgress}%)`
                          : `ZIP QR (${filteredReportItems.length})`}
                      </span>
                    </button>
                  </div>
                )
              )}

              {showPrintExportBtn && (
                <button
                  type="button"
                  onClick={handleTriggerPrint}
                  className="inline-flex h-9.5 items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4.5 text-xs font-semibold text-white shadow-md shadow-blue-600/20 transition-all hover:from-blue-700 hover:to-indigo-700 hover:scale-[1.02] active:scale-[0.98] dark:from-blue-600 dark:to-indigo-600 dark:hover:from-blue-500 dark:hover:to-indigo-500 whitespace-nowrap cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  <span>
                    {subMode === 'report'
                      ? 'Cetak Laporan'
                      : subMode === 'monthly'
                        ? 'Cetak Ringkasan'
                        : 'Cetak Label QR'}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300">
              <Shield className="h-3.5 w-3.5" />
              <span>Hak Ekspor &amp; Cetak dinonaktifkan untuk level {currentRoleLabel}</span>
            </span>
          )}
        </div>

        {/* Clean Single-Row Report Scope & Section Controls */}
        {subMode === 'monthly' ? (
          <div className="space-y-3 bg-slate-50/60 px-4 py-3.5 sm:px-5 dark:bg-slate-800/40">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <span>Periode Bulan:</span>
                  <PortalSelectMenu
                    ariaLabel="Pilih periode bulan laporan"
                    headerLabel="Periode Laporan Bulanan"
                    leadingIcon={CalendarRange}
                    size="xs"
                    minMenuWidth={230}
                    value={selectedMonthKey}
                    onChange={setSelectedMonthKey}
                    options={monthlySummary.availableMonthKeys.map((mk) => ({
                      value: mk,
                      label: `${formatMonthLabelId(mk)}${mk === currentMonthKey ? ' (Bulan Berjalan)' : ''}`,
                      badge: mk === currentMonthKey ? 'Aktif' : undefined,
                    }))}
                  />
                </div>

                {selectedMonthKey !== currentMonthKey && (
                  <button
                    type="button"
                    onClick={() => setSelectedMonthKey(currentMonthKey)}
                    className="inline-flex h-8 items-center gap-1 px-2 text-xs font-medium text-blue-700 hover:underline dark:text-sky-400 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Kembali ke Bulan Ini</span>
                  </button>
                )}

                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={effectiveMonthlySchedule.includeAllAssetsTable}
                    onChange={(e) =>
                      updateMonthlySchedule({
                        includeAllAssetsTable: e.target.checked,
                      })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Sertakan lampiran seluruh daftar aset</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {loadingMonthlyHistory
                    ? 'Menghitung log aktivitas bulan ini...'
                    : `${monthlySummary.newItemsThisMonth.length} unit baru · ${monthlySummary.historySummary.totalLogs} log mutasi`}
                </span>
              </div>
            </div>

            {onChangeMonthlySchedule && (
              <div className="flex flex-col gap-2 border-t border-slate-200/80 pt-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700/70">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-100 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={effectiveMonthlySchedule.autoDownloadEnabled}
                      onChange={(e) =>
                        updateMonthlySchedule({
                          autoDownloadEnabled: e.target.checked,
                        })
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <Clock className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                    <span>Buat &amp; unduh PDF otomatis setiap bulan</span>
                  </label>

                  {effectiveMonthlySchedule.autoDownloadEnabled && (
                    <PortalSelectMenu
                      ariaLabel="Jadwal tanggal pembuatan laporan bulanan otomatis"
                      headerLabel="Tanggal Unduh Otomatis"
                      leadingIcon={Clock}
                      size="xs"
                      minMenuWidth={240}
                      value={String(effectiveMonthlySchedule.triggerDay)}
                      onChange={(val) =>
                        updateMonthlySchedule({
                          triggerDay: Number(val),
                        })
                      }
                      options={[
                        {
                          value: '0',
                          label: 'Akhir bulan (hari terakhir)',
                          hint: 'Dijalankan saat akhir bulan berjalan',
                        },
                        { value: '1', label: 'Tanggal 1 (awal bulan)' },
                        { value: '15', label: 'Tanggal 15 (tengah bulan)' },
                        { value: '25', label: 'Tanggal 25 setiap bulan' },
                        { value: '28', label: 'Tanggal 28 setiap bulan' },
                      ]}
                    />
                  )}
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {effectiveMonthlySchedule.lastGeneratedAt
                    ? `Terakhir diunduh: ${formatMonthLabelId(
                        effectiveMonthlySchedule.lastGeneratedMonth,
                      )} (${new Date(
                        effectiveMonthlySchedule.lastGeneratedAt,
                      ).toLocaleDateString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })})`
                    : effectiveMonthlySchedule.autoDownloadEnabled
                      ? `Aktif: ${describeMonthlyTriggerDay(
                          effectiveMonthlySchedule.triggerDay,
                        )}`
                      : 'Belum ada riwayat unduh otomatis'}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3 bg-slate-50/60 px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between dark:bg-slate-800/40">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Cari aset dalam laporan..."
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 text-xs uppercase text-slate-900 placeholder:uppercase placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
                />
              </div>

              <PortalMultiSelectMenu
                ariaLabel="Filter kategori laporan"
                headerLabel="Filter Kategori"
                allLabel="Semua Kategori"
                leadingIcon={ListFilter}
                size="xs"
                minMenuWidth={220}
                values={categoryFilter}
                onChange={setCategoryFilter}
                options={activeCategories.map((cat) => ({
                  value: cat.id,
                  label: cat.shortTitle,
                  badge: cat.qrPrefix,
                }))}
              />

              <PortalSelectMenu
                ariaLabel="Filter status laporan"
                headerLabel="Filter Status"
                leadingIcon={Tag}
                size="xs"
                minMenuWidth={200}
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: 'Semua', label: 'Semua Status' },
                  ...selectableStatusNames.map((st) => ({
                    value: st,
                    label: st,
                  })),
                ]}
              />

              {(categoryFilter.length > 0 || statusFilter !== 'Semua' || searchTerm.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter([]);
                    setStatusFilter('Semua');
                    setSearchTerm('');
                  }}
                  className="inline-flex h-8 items-center gap-1 px-2 text-xs font-medium text-blue-700 hover:underline dark:text-sky-400 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Shield className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-sky-400" />
              <span>Format &amp; kop laporan dikelola terpusat oleh Admin Utama</span>
            </div>
          </div>
        )}

      </section>

      <>
        {subMode === 'report' && (
        /* Live WYSIWYG A4 Formal Institutional Report Sheet */
        <div className="rounded-2xl border border-slate-200/80 bg-slate-100/75 p-3 sm:p-6 lg:p-8 dark:border-slate-800/80 dark:bg-slate-950/70 print:border-0 print:bg-transparent print:p-0">
          <div className="no-print mb-3.5 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                <FileText className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                <span>Pratinjau Lembar Cetak ({printPaperSize === 'a4-landscape' ? 'A4 Lanskap' : 'A4 Potret'})</span>
              </span>
              <span className="rounded-md bg-white/80 px-2 py-0.5 text-[10.5px] font-medium text-slate-600 ring-1 ring-slate-200/80 dark:bg-slate-900/80 dark:text-slate-300 dark:ring-slate-700/80">
                210 × 297 mm
              </span>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              {filteredReportItems.length} dari {items.length} aset terdata
            </span>
          </div>

          <article
            className={`print-report-sheet relative mx-auto overflow-hidden rounded-xl border border-slate-200/90 border-t-4 ${themePreviewTokens.topAccentBorder} bg-white text-slate-900 shadow-[0_4px_6px_-1px_rgba(15,23,42,0.07),0_16px_36px_-6px_rgba(15,23,42,0.12)] ring-1 ring-slate-900/5 ${sheetMarginPadClass} print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:p-0 print:shadow-none print:ring-0 ${
              printPaperSize === 'a4-landscape' ? 'max-w-[1180px]' : 'max-w-[960px]'
            }`}
          >
          {cfg.watermarkText?.trim() && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden select-none"
            >
              <span className="-rotate-35 font-display text-6xl font-black tracking-[0.22em] text-slate-900/[0.05] uppercase sm:text-7xl">
                {cfg.watermarkText.trim()}
              </span>
            </div>
          )}

          {/* 1. Kop Surat Resmi & Identitas Dokumen */}
          {(showKopSurat || showDocMetadata || showReportTitleHeader) && (
            <header className="print-avoid-break relative z-10">
              {(showKopSurat || showDocMetadata) && (
                <>
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                    {showKopSurat && (
                      <div
                        className={`flex min-w-0 flex-1 items-start gap-4 ${
                          kopAlignment === 'center'
                            ? 'flex-col items-center text-center sm:flex-row sm:justify-center'
                            : ''
                        }`}
                      >
                        {showKopLogo &&
                          (cfg.kopLogoDataUrl ? (
                            <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-sm border border-slate-200 bg-white p-1 print:h-11 print:w-11 print:border-0 print:p-0">
                              <img
                                src={cfg.kopLogoDataUrl}
                                alt="Logo Instansi"
                                className="h-full w-full object-contain"
                              />
                            </div>
                          ) : (
                            <BrandLogoMark
                              size="lg"
                              className="h-12 w-12 shrink-0 print:h-11 print:w-11"
                            />
                          ))}
                        <div className="min-w-0 space-y-0.5">
                          <h2 className="font-display text-base font-bold tracking-wide text-slate-950 uppercase sm:text-lg print:text-[15px]">
                            {cfg.companyName || DEFAULT_LETTERHEAD_CONFIG.companyName}
                          </h2>
                          <p
                            className={`text-xs font-semibold tracking-wider uppercase print:text-[10px] ${themePreviewTokens.deptText}`}
                          >
                            {cfg.department || DEFAULT_LETTERHEAD_CONFIG.department}
                          </p>
                          <p className="pt-0.5 text-[11px] leading-snug text-slate-600 print:text-[9px]">
                            {cfg.address || DEFAULT_LETTERHEAD_CONFIG.address}
                          </p>
                          <p className="text-[11px] leading-snug text-slate-600 print:text-[9px]">
                            {cfg.contact || DEFAULT_LETTERHEAD_CONFIG.contact}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Kotak Kontrol Metadata Dokumen */}
                    {showDocMetadata && (
                      <div
                        className={`shrink-0 overflow-hidden rounded-sm border border-slate-300 bg-white sm:min-w-[250px] print:min-w-[215px] ${
                          !showKopSurat ? 'sm:ml-auto' : ''
                        }`}
                      >
                        <div className="border-b border-slate-300 bg-slate-100/90 px-3 py-1 text-[10px] font-semibold tracking-wide text-slate-600 uppercase print:text-[8.5px]">
                          Identitas Dokumen
                        </div>
                        <dl className="divide-y divide-slate-200 px-3 py-1 text-[11px] print:text-[9px]">
                          <div className="flex items-center justify-between gap-4 py-1">
                            <dt className="font-medium text-slate-500">No. Dokumen</dt>
                            <dd className="font-mono font-bold text-slate-950 tabular-nums">
                              {cfg.customDocNumber?.trim() || generatedMeta.docCode}
                            </dd>
                          </div>
                          <div className="flex items-center justify-between gap-4 py-1">
                            <dt className="font-medium text-slate-500">Tanggal</dt>
                            <dd className="font-mono text-slate-800 tabular-nums">
                              {generatedMeta.printedDate}
                            </dd>
                          </div>
                          <div className="flex items-center justify-between gap-4 py-1">
                            <dt className="font-medium text-slate-500">Waktu Cetak</dt>
                            <dd className="font-mono text-slate-800 tabular-nums">
                              {generatedMeta.printedTime}
                            </dd>
                          </div>
                          <div className="flex items-center justify-between gap-4 py-1">
                            <dt className="font-medium text-slate-500">Penyusun</dt>
                            <dd className="max-w-[140px] truncate font-semibold text-slate-900">
                              {cfg.leftSignerName?.trim() || currentDisplayName}
                            </dd>
                          </div>
                        </dl>
                      </div>
                    )}
                  </div>

                  {showKopSurat && (
                    <>
                      {/* Garis Kop Surat Ganda */}
                      <div className="mt-4 border-b-2 border-slate-900" />
                      <div className={`mt-0.5 border-b ${themePreviewTokens.kopAccentRule}`} />
                    </>
                  )}
                </>
              )}

              {/* Blok Judul & Cakupan Dokumen */}
              {showReportTitleHeader && (
                <div
                  className={`${
                    showKopSurat || showDocMetadata ? 'mt-5' : ''
                  } border-b border-slate-200 pb-4 text-center`}
                >
                  <h1 className="font-display text-lg font-bold tracking-[0.04em] text-slate-950 uppercase sm:text-[21px] print:text-[14.5px]">
                    {cfg.reportTitle || DEFAULT_LETTERHEAD_CONFIG.reportTitle}
                  </h1>
                  {cfg.reportSubtitle?.trim() && (
                    <p className="mt-1 text-xs font-medium text-slate-700 print:text-[10px]">
                      {cfg.reportSubtitle.trim()}
                    </p>
                  )}
                  <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-xs text-slate-600 print:text-[9.5px]">
                    <span>{scopeSummaryText}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Total Tercatat:{' '}
                      <strong className="font-mono font-bold text-slate-900 tabular-nums">
                        {filteredReportItems.length} unit
                      </strong>
                    </span>
                  </div>
                </div>
              )}
            </header>
          )}

          {/* Ringkasan Eksekutif & Statistik KPI */}
          {showExecutiveSummary && (
            <section className="print-avoid-break mt-6">
              <div className="print-keep-with-next flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-2">
                <h3 className="font-display text-xs font-bold tracking-wider text-slate-900 uppercase print:text-[10.5px]">
                  <span className="mr-1.5 font-mono text-slate-500">{reportSectionNumbers.executive}.</span>
                  Ringkasan Eksekutif &amp; Kinerja Operasional Aset
                </h3>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums print:text-[9.5px]">
                    Kesiapan Operasional: {statusSummary.operationalPct.toFixed(1).replace('.', ',')}%
                  </span>
                  <div
                    aria-hidden="true"
                    className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200 print:w-16"
                  >
                    <div
                      className={`h-full ${themePreviewTokens.readinessBar}`}
                      style={{ width: `${Math.min(100, Math.max(0, statusSummary.operationalPct))}%` }}
                    />
                  </div>
                </div>
              </div>

              <p className={`mt-3 leading-relaxed text-slate-700 ${bodyCopyTextClass}`}>
                Berdasarkan rekapitulasi sistem inventaris pada {generatedMeta.printedDate}, tercatat
                sebanyak <strong className="font-mono text-slate-900 tabular-nums">{statusSummary.total}</strong> unit
                perangkat dalam cakupan laporan ini. Sebanyak{' '}
                <strong className="font-mono text-slate-900 tabular-nums">{statusSummary.operationalCount}</strong>{' '}
                unit ({formatPct(statusSummary.operationalCount, statusSummary.total)}) berstatus
                operasional aktif (Tersedia &amp; Digunakan), sedangkan{' '}
                <strong className="font-mono text-slate-900 tabular-nums">{statusSummary.attentionCount}</strong>{' '}
                unit memerlukan perhatian tindak lanjut (Perbaikan, Rusak, atau Hilang).
              </p>

              {/* Dynamic Formal Hairline Ledger Grid */}
              {(() => {
                const ledgerCells = [
                  {
                    label: 'Total Aset',
                    val: statusSummary.total,
                    pct: '100,0%',
                    tone: 'text-slate-950',
                    cellBg: 'bg-slate-50/90',
                  },
                  ...statusColumns.map((col) => {
                    const count = statusSummary.byStatus[col.label] ?? 0;
                    return {
                      label: col.label,
                      val: count,
                      pct: formatPct(count, statusSummary.total),
                      tone: col.textClass,
                      cellBg: 'bg-white',
                    };
                  }),
                ];
                return (
                  <div className="mt-3.5 overflow-hidden rounded-sm border border-slate-300 bg-white">
                    <div
                      className={`-mr-px -mb-px grid ${getDynamicLedgerGridClass(ledgerCells.length)}`}
                    >
                      {ledgerCells.map((stat) => (
                        <div
                          key={stat.label}
                          className={`border-r border-b border-slate-200 px-3 py-2.5 ${stat.cellBg}`}
                        >
                          <p className="truncate text-[10.5px] font-medium text-slate-500 print:text-[8.5px]">
                            {stat.label}
                          </p>
                          <p className={`mt-0.5 font-mono text-lg font-bold tabular-nums print:text-sm ${stat.tone}`}>
                            {stat.val}
                          </p>
                          <p className="font-mono text-[10px] text-slate-500 tabular-nums print:text-[8px]">
                            {stat.pct} dari total
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </section>
          )}

          {/* Matriks Rekapitulasi per Kategori & Kondisi */}
          {includeSummaryMatrix && (
            <section className="print-avoid-break mt-6">
              <div className="print-keep-with-next flex items-baseline justify-between border-b border-slate-300 pb-2">
                <h3 className="font-display text-xs font-bold tracking-wider text-slate-900 uppercase print:text-[10.5px]">
                  <span className="mr-1.5 font-mono text-slate-500">{reportSectionNumbers.matrix}.</span>
                  Matriks Rekapitulasi per Kategori &amp; Kondisi
                </h3>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums print:text-[9px]">
                  {categoryMatrix.length} kategori · {statusColumns.length} status
                </span>
              </div>

              <div className="mt-2.5 overflow-x-auto print:overflow-visible">
                <table
                  className={`w-full border-collapse border border-slate-300 text-left ${
                    statusColumns.length > 6
                      ? 'text-[11px] print:text-[8.5px]'
                      : 'text-xs print:text-[9.5px]'
                  } ${tableLayoutUtilityClass}`}
                >
                  <thead>
                    <tr className={themePreviewTokens.tableHeadBg}>
                      <th className="w-10 border border-slate-300 px-2 py-2 text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900">
                        No.
                      </th>
                      <th className="border border-slate-300 px-2.5 py-2 text-[10.5px] font-bold uppercase tracking-wider text-slate-900">
                        Kategori Perangkat
                      </th>
                      {statusColumns.map((col) => (
                        <th
                          key={col.key}
                          className="border border-slate-300 px-2 py-2 text-right text-[10.5px] font-bold uppercase tracking-wider whitespace-nowrap text-slate-900"
                        >
                          {col.label}
                        </th>
                      ))}
                      <th className="border border-slate-300 px-2 py-2 text-right text-[10.5px] font-bold uppercase tracking-wider whitespace-nowrap text-slate-900">
                        Total Unit
                      </th>
                      <th className="border border-slate-300 px-2 py-2 text-right text-[10.5px] font-bold uppercase tracking-wider whitespace-nowrap text-slate-900">
                        Porsi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {categoryMatrix.map((row, idx) => (
                      <tr key={row.id} className={showZebraStripes && idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                        <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-slate-500 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-semibold text-slate-900">
                          {row.label}
                        </td>
                        {statusColumns.map((col) => {
                          const count = row.byStatus[col.label] ?? 0;
                          return (
                            <td
                              key={col.key}
                              className={`border border-slate-300 px-2 py-1.5 text-right font-mono tabular-nums ${
                                count > 0 ? `font-medium ${col.textClass}` : 'text-slate-300'
                              }`}
                            >
                              {count}
                            </td>
                          );
                        })}
                        <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-bold text-slate-950 tabular-nums">
                          {row.total}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 text-right font-mono text-slate-600 tabular-nums">
                          {formatPct(row.total, statusSummary.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className={`border-t-2 border-slate-400 font-bold ${themePreviewTokens.tableFootBg}`}>
                      <td colSpan={2} className="border border-slate-300 px-2.5 py-2">
                        Total Keseluruhan
                      </td>
                      {statusColumns.map((col) => (
                        <td
                          key={col.key}
                          className="border border-slate-300 px-2 py-2 text-right font-mono tabular-nums"
                        >
                          {statusSummary.byStatus[col.label] ?? 0}
                        </td>
                      ))}
                      <td className="border border-slate-300 px-2 py-2 text-right font-mono tabular-nums">
                        {statusSummary.total}
                      </td>
                      <td className="border border-slate-300 px-2 py-2 text-right font-mono tabular-nums">
                        100,0%
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          )}

          {/* Rekapitulasi Distribusi Penanggung Jawab (PIC) */}
          {includePicDistribution && picDistribution.length > 0 && (
            <section className="print-avoid-break mt-6">
              <div className="print-keep-with-next flex items-baseline justify-between border-b border-slate-300 pb-2">
                <h3 className="font-display text-xs font-bold tracking-wider text-slate-900 uppercase print:text-[10.5px]">
                  <span className="mr-1.5 font-mono text-slate-500">{reportSectionNumbers.pic}.</span>
                  Rekapitulasi Distribusi Penanggung Jawab / Pengguna (PIC)
                </h3>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums print:text-[9px]">
                  {picDistribution.length} PIC teratas
                </span>
              </div>

              <div className="mt-2.5 overflow-x-auto print:overflow-visible">
                <table className={`w-full border-collapse border border-slate-300 text-left text-xs print:text-[9.5px] ${tableLayoutUtilityClass}`}>
                  <thead>
                    <tr className={themePreviewTokens.tableHeadBg}>
                      <th className="w-10 border border-slate-300 px-2.5 py-1.5 text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900">
                        No.
                      </th>
                      <th className="border border-slate-300 px-2.5 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-900">
                        Pengguna / Divisi Penanggung Jawab
                      </th>
                      <th className="border border-slate-300 px-2.5 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-900">
                        Kategori Tercakup
                      </th>
                      <th className="border border-slate-300 px-2.5 py-1.5 text-right text-[10.5px] font-bold uppercase tracking-wider text-slate-900">
                        Digunakan
                      </th>
                      <th className="border border-slate-300 px-2.5 py-1.5 text-right text-[10.5px] font-bold uppercase tracking-wider text-slate-900">
                        Tersedia
                      </th>
                      <th className="border border-slate-300 px-2.5 py-1.5 text-right text-[10.5px] font-bold uppercase tracking-wider text-slate-900">
                        Bermasalah
                      </th>
                      <th className="border border-slate-300 px-2.5 py-1.5 text-right text-[10.5px] font-bold uppercase tracking-wider text-slate-900">
                        Total Unit
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {picDistribution.map((row, idx) => (
                      <tr key={row.pic} className={showZebraStripes && idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-center font-mono text-slate-500 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-semibold text-slate-900">
                          {row.pic}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-slate-600">
                          {Array.from(row.categories).join(', ')}
                        </td>
                        <td className={`border border-slate-300 px-2.5 py-1.5 text-right font-mono tabular-nums ${row.digunakan > 0 ? 'text-blue-800 font-medium' : 'text-slate-300'}`}>
                          {row.digunakan}
                        </td>
                        <td className={`border border-slate-300 px-2.5 py-1.5 text-right font-mono tabular-nums ${row.tersedia > 0 ? 'text-emerald-800 font-medium' : 'text-slate-300'}`}>
                          {row.tersedia}
                        </td>
                        <td className={`border border-slate-300 px-2.5 py-1.5 text-right font-mono tabular-nums ${row.bermasalah > 0 ? 'text-amber-800 font-semibold' : 'text-slate-300'}`}>
                          {row.bermasalah}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono font-bold text-slate-950 tabular-nums">
                          {row.total}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Buku Besar Daftar Rincian Aset */}
          {showDetailTable && (
            <section className="mt-6">
              <div className="print-keep-with-next flex items-baseline justify-between border-b border-slate-300 pb-2">
                <h3 className="font-display text-xs font-bold tracking-wider text-slate-900 uppercase print:text-[10.5px]">
                  <span className="mr-1.5 font-mono text-slate-500">{reportSectionNumbers.detail}.</span>
                  Daftar Rincian Inventaris Aset Lengkap
                </h3>
                <span className="font-mono text-[11px] text-slate-600 tabular-nums print:text-[9.5px]">
                  {filteredReportItems.length} baris tercatat
                </span>
              </div>

              {filteredReportItems.length === 0 ? (
                <div className="mt-3 rounded-sm border border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-600">
                  Tidak ada data inventaris yang sesuai dengan cakupan filter laporan ini.
                </div>
              ) : (
                <div className="mt-2.5 overflow-x-auto print:overflow-visible">
                  <table
                    className={`w-full border-collapse border border-slate-300 text-left ${tableTextClass} ${tableLayoutUtilityClass}`}
                  >
                    <thead>
                      <tr className={themePreviewTokens.tableHeadBg}>
                        {showNoColumn && (
                          <th className={`w-9 border border-slate-300 ${cellPadClass} text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900`}>
                            No.
                          </th>
                        )}
                        {showPhotoColumn && (
                          <th className={`w-12 border border-slate-300 ${cellPadClass} text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900`}>
                            Foto
                          </th>
                        )}
                        {showKodeBarangColumn && (
                          <th className={`border border-slate-300 ${cellPadClass} text-[10.5px] font-bold uppercase tracking-wider text-slate-900 whitespace-nowrap`}>
                            Kode Barang
                          </th>
                        )}
                        <th className={`border border-slate-300 ${cellPadClass} text-[10.5px] font-bold uppercase tracking-wider text-slate-900`}>
                          {showModelColumn ? 'Nama & Model Barang' : 'Nama Barang'}
                        </th>
                        {showCategoryColumn && (
                          <th className={`border border-slate-300 ${cellPadClass} text-[10.5px] font-bold uppercase tracking-wider text-slate-900`}>
                            Kategori
                          </th>
                        )}
                        {showSnColumn && (
                          <th className={`border border-slate-300 ${cellPadClass} text-[10.5px] font-bold uppercase tracking-wider text-slate-900`}>
                            Serial Number &amp; Teknis
                          </th>
                        )}
                        {showPicColumn && (
                          <th className={`border border-slate-300 ${cellPadClass} text-[10.5px] font-bold uppercase tracking-wider text-slate-900`}>
                            Pengguna / PIC
                          </th>
                        )}
                        {showDateColumn && (
                          <th className={`border border-slate-300 ${cellPadClass} text-[10.5px] font-bold uppercase tracking-wider text-slate-900 whitespace-nowrap`}>
                            Tanggal
                          </th>
                        )}
                        {showStatusColumn && (
                          <th className={`border border-slate-300 ${cellPadClass} text-[10.5px] font-bold uppercase tracking-wider text-slate-900`}>
                            {showItemNotesInTable ? 'Status & Keterangan' : 'Status'}
                          </th>
                        )}
                        {showQrColumn && (
                          <th className={`w-12 border border-slate-300 ${cellPadClass} text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900`}>
                            QR
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredReportItems.map((item, idx) => {
                        const statusClass = getReportStatusTextClass(item.statusBarang);
                        return (
                          <tr
                            key={item.id}
                            className={showZebraStripes && idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}
                          >
                            {showNoColumn && (
                              <td className={`border border-slate-300 ${cellPadClass} text-center align-top font-mono text-slate-500 tabular-nums`}>
                                {String(idx + 1).padStart(2, '0')}
                              </td>
                            )}
                            {showPhotoColumn && (
                              <td className={`border border-slate-300 ${cellPadClass} text-center align-top`}>
                                <AssetImage
                                  src={item.gambar}
                                  alt={item.namaBarang}
                                  className={`mx-auto rounded-xs border border-slate-200 bg-white object-cover ${
                                    isCompactDensity
                                      ? 'h-6 w-6 print:h-5.5 print:w-5.5'
                                      : 'h-8 w-8 print:h-7 print:w-7'
                                  }`}
                                />
                              </td>
                            )}
                            {showKodeBarangColumn && (
                              <td className={`border border-slate-300 ${cellPadClass} align-top font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap`}>
                                {getDisplayKodeBarang(item) || '—'}
                              </td>
                            )}
                            <td className={`border border-slate-300 ${cellPadClass} align-top`}>
                              <p className="font-semibold leading-snug text-slate-950">
                                {item.namaBarang}
                              </p>
                              {showModelColumn && item.modelBarang && (
                                <p className="text-[10.5px] text-slate-600 print:text-[8.5px]">
                                  {item.modelBarang}
                                </p>
                              )}
                            </td>
                            {showCategoryColumn && (
                              <td className={`border border-slate-300 ${cellPadClass} align-top text-slate-700 whitespace-nowrap`}>
                                {resolveCategoryLabel(item)}
                              </td>
                            )}
                            {showSnColumn && (
                              <td className={`border border-slate-300 ${cellPadClass} align-top font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap`}>
                                <div>{item.snBarang}</div>
                                {item.ipAddress?.trim() && (
                                  <div className="mt-0.5 text-[9.5px] font-normal text-slate-600 print:text-[8px]">
                                    IP: {item.ipAddress.trim()}
                                  </div>
                                )}
                                {item.noSimCard?.trim() && (
                                  <div className="mt-0.5 text-[9.5px] font-normal text-slate-600 print:text-[8px]">
                                    SIM: {item.noSimCard.trim()}
                                  </div>
                                )}
                                {item.idRadio?.trim() && (
                                  <div className="mt-0.5 text-[9.5px] font-normal text-slate-600 print:text-[8px]">
                                    ID Radio: {item.idRadio.trim()}
                                  </div>
                                )}
                              </td>
                            )}
                            {showPicColumn && (
                              <td className={`border border-slate-300 ${cellPadClass} align-top text-slate-800`}>
                                {item.pengguna?.trim() || '—'}
                              </td>
                            )}
                            {showDateColumn && (
                              <td className={`border border-slate-300 ${cellPadClass} align-top font-mono text-slate-700 tabular-nums whitespace-nowrap`}>
                                {item.tanggal}
                              </td>
                            )}
                            {showStatusColumn && (
                              <td className={`border border-slate-300 ${cellPadClass} align-top`}>
                                <p className={`font-semibold ${statusClass}`}>
                                  {item.statusBarang}
                                </p>
                                {showItemNotesInTable &&
                                  !shouldClearStatusDescription(item.statusBarang) &&
                                  item.keterangan && (
                                    <p className="mt-0.5 text-[10px] leading-snug text-slate-600 print:text-[8.5px]">
                                      {item.keterangan}
                                    </p>
                                  )}
                              </td>
                            )}
                            {showQrColumn && (
                              <td className={`border border-slate-300 ${cellPadClass} text-center align-top`}>
                                <div className="inline-block rounded-xs border border-slate-200 bg-white p-0.5 print:border-0 print:p-0">
                                  <QrCodeImage value={item.qrcode} size={tableQrSize} />
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Lampiran Catatan Kondisi Khusus */}
          {includeExceptionsAppendix && (
            <section className="print-avoid-break mt-6">
              <div className="print-keep-with-next flex items-baseline justify-between border-b border-slate-300 pb-2">
                <h3 className="font-display text-xs font-bold tracking-wider text-slate-900 uppercase print:text-[10.5px]">
                  <span className="mr-1.5 font-mono text-slate-500">{reportSectionNumbers.exceptions}.</span>
                  Lampiran Catatan Kondisi Khusus (Pindah, Perbaikan, Rusak &amp; Hilang)
                </h3>
                <span className="font-mono text-[11px] text-slate-600 tabular-nums print:text-[9.5px]">
                  {specialConditionItems.length} temuan
                </span>
              </div>

              {specialConditionItems.length === 0 ? (
                <div className="mt-2.5 rounded-sm border border-slate-300 bg-slate-50/80 px-3.5 py-2.5 text-xs text-slate-700 print:text-[9.5px]">
                  <strong>Nihil</strong> — Seluruh unit aset pada cakupan laporan ini berada dalam kondisi baik dan beroperasi normal tanpa catatan kerusakan atau perbaikan.
                </div>
              ) : (
                <div className="mt-2.5 overflow-x-auto print:overflow-visible">
                  <table className={`w-full border-collapse border border-slate-300 text-left text-[11.5px] print:text-[9px] ${tableLayoutUtilityClass}`}>
                    <thead>
                      <tr className={themePreviewTokens.tableHeadBg}>
                        <th className="w-9 border border-slate-300 px-2 py-1.5 text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900">
                          No.
                        </th>
                        {showKodeBarangColumn && (
                          <th className="border border-slate-300 px-2 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-900 whitespace-nowrap">
                            Kode Barang
                          </th>
                        )}
                        <th className="border border-slate-300 px-2.5 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-900">
                          SN Barang
                        </th>
                        <th className="border border-slate-300 px-2.5 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-900">
                          Nama &amp; Model
                        </th>
                        <th className="border border-slate-300 px-2.5 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-900">
                          Status
                        </th>
                        <th className="border border-slate-300 px-2.5 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-900">
                          Keterangan / Deskripsi Kondisi
                        </th>
                        <th className="border border-slate-300 px-2.5 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-900">
                          Pelapor / Update
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {specialConditionItems.map((item, idx) => (
                        <tr
                          key={`exc-${item.id}`}
                          className={showZebraStripes && idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}
                        >
                          <td className="border border-slate-300 px-2 py-1.5 text-center align-top font-mono text-slate-500 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </td>
                          {showKodeBarangColumn && (
                            <td className="border border-slate-300 px-2 py-1.5 align-top font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                              {getDisplayKodeBarang(item) || '—'}
                            </td>
                          )}
                          <td className="border border-slate-300 px-2.5 py-1.5 align-top font-mono font-medium tabular-nums">
                            <div>{item.snBarang}</div>
                            {item.snPengganti && (
                              <div className="mt-1 inline-flex items-center gap-1 rounded bg-blue-100 px-1 py-0.5 text-[9.5px] font-bold text-blue-800 print:bg-blue-50 print:text-blue-900">
                                <span className="font-semibold">Pengganti:</span> {item.snPengganti}
                              </div>
                            )}
                          </td>
                          <td className="border border-slate-300 px-2.5 py-1.5 align-top">
                            <span className="font-semibold text-slate-900">
                              {item.namaBarang}
                            </span>
                            {item.modelBarang ? ` (${item.modelBarang})` : ''}
                          </td>
                          <td
                            className={`border border-slate-300 px-2 py-1.5 align-top font-semibold whitespace-nowrap ${getReportStatusTextClass(
                              item.statusBarang,
                            )}`}
                          >
                            {item.statusBarang}
                          </td>
                          <td className="border border-slate-300 px-2.5 py-1.5 align-top text-slate-800">
                            {item.keterangan?.trim() || 'Belum ada deskripsi kondisi tertulis.'}
                          </td>
                          <td className="border border-slate-300 px-2.5 py-1.5 align-top text-slate-600">
                            {item.lastStatusChangedBy || item.pengguna || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Lembar Pengesahan & Otorisasi Resmi */}
          {(signatureLayout !== 'none' || showDocumentFooter) && (
            <footer className="print-avoid-break relative z-10 mt-8 border-t border-slate-300 pt-5 text-xs text-slate-700 print:text-[9.5px]">
              {signatureLayout !== 'none' && (
                <div
                  className={
                    signatureLayout === 'three'
                      ? 'grid grid-cols-1 gap-6 sm:grid-cols-3'
                      : signatureLayout === 'two'
                        ? 'grid grid-cols-1 gap-8 sm:grid-cols-2'
                        : 'flex'
                  }
                >
                  {(signatureLayout === 'two' ||
                    signatureLayout === 'three' ||
                    signatureLayout === 'left-only') && (
                    <div
                      className={
                        signatureAlign === 'left'
                          ? 'text-left'
                          : 'text-center sm:text-left'
                      }
                    >
                      <p className="text-slate-600">
                        {cfg.leftSignerHeader?.trim() || 'Disusun / Diperiksa Oleh,'}
                      </p>
                      <p className="font-semibold text-slate-900">
                        {cfg.leftSignerTitle?.trim() || `${currentRoleLabel} Inventaris`}
                      </p>
                      <div className={signatureSpacerClass} />
                      <p className="inline-block min-w-[190px] border-t border-slate-800 pt-1.5 font-semibold text-slate-950">
                        {cfg.leftSignerName?.trim() || currentDisplayName}
                      </p>
                      {cfg.leftSignerNip?.trim() && (
                        <p className="font-mono text-[10px] text-slate-600 tabular-nums">
                          {cfg.leftSignerNip.trim()}
                        </p>
                      )}
                      {showSignatureDate && signatureLayout === 'left-only' && (
                        <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                          {cfg.signatureLocation?.trim()
                            ? `${cfg.signatureLocation.trim()}, ${generatedMeta.printedDate}`
                            : `Tanggal: ${generatedMeta.printedDate}`}
                        </p>
                      )}
                      {showSignatureDate &&
                        (signatureLayout === 'two' || signatureLayout === 'three') && (
                          <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                            Tanggal: {generatedMeta.printedDate}
                          </p>
                        )}
                    </div>
                  )}

                  {signatureLayout === 'three' && (
                    <div className={signatureAlign === 'left' ? 'text-left' : 'text-center'}>
                      <p className="text-slate-600">
                        {cfg.middleSignerHeader?.trim() || 'Diketahui / Diverifikasi Oleh,'}
                      </p>
                      <p className="font-semibold text-slate-900">
                        {cfg.middleSignerTitle?.trim() || 'Kepala Bagian Operasional'}
                      </p>
                      <div className={signatureSpacerClass} />
                      <p className="inline-block min-w-[190px] border-t border-slate-800 pt-1.5 font-semibold text-slate-950">
                        {cfg.middleSignerName?.trim() || 'Pejabat Pemeriksa'}
                      </p>
                      {cfg.middleSignerNip?.trim() && (
                        <p className="font-mono text-[10px] text-slate-600 tabular-nums">
                          {cfg.middleSignerNip.trim()}
                        </p>
                      )}
                    </div>
                  )}

                  {(signatureLayout === 'two' ||
                    signatureLayout === 'three' ||
                    signatureLayout === 'right-only') && (
                    <div
                      className={
                        signatureLayout === 'three'
                          ? signatureAlign === 'left'
                            ? 'text-left'
                            : 'text-center'
                          : signatureAlign === 'left'
                            ? 'text-left sm:ml-auto'
                            : 'text-center sm:ml-auto sm:text-center'
                      }
                    >
                      {(cfg.signatureLocation?.trim() || showSignatureDate) &&
                        signatureLayout !== 'two' &&
                        signatureLayout !== 'three' && (
                          <p className="mb-0.5 text-[11px] text-slate-600">
                            {cfg.signatureLocation?.trim()
                              ? showSignatureDate
                                ? `${cfg.signatureLocation.trim()}, ${generatedMeta.printedDate}`
                                : cfg.signatureLocation.trim()
                              : generatedMeta.printedDate}
                          </p>
                        )}
                      {(signatureLayout === 'two' || signatureLayout === 'three') &&
                        cfg.signatureLocation?.trim() && (
                          <p className="mb-0.5 text-[11px] text-slate-600">
                            {showSignatureDate
                              ? `${cfg.signatureLocation.trim()}, ${generatedMeta.printedDate}`
                              : cfg.signatureLocation.trim()}
                          </p>
                        )}
                      <p className="text-slate-600">
                        {cfg.rightSignerHeader?.trim() || 'Mengetahui & Menyetujui,'}
                      </p>
                      <p className="font-semibold text-slate-900">
                        {cfg.signerTitle || DEFAULT_LETTERHEAD_CONFIG.signerTitle}
                      </p>
                      <div className={signatureSpacerClass} />
                      <p className="inline-block min-w-[190px] border-t border-slate-800 pt-1.5 font-semibold text-slate-950">
                        {cfg.signerName || currentDisplayName}
                      </p>
                      {cfg.rightSignerNip?.trim() && (
                        <p className="font-mono text-[10px] text-slate-600 tabular-nums">
                          {cfg.rightSignerNip.trim()}
                        </p>
                      )}
                      {showSignerDocRef && (
                        <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                          Ref: {cfg.customDocNumber?.trim() || generatedMeta.docCode}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {showDocumentFooter && (
                <div
                  className={`${
                    signatureLayout !== 'none' ? 'mt-6 border-t border-slate-200 pt-2.5' : ''
                  } flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 print:text-[8.5px]`}
                >
                  <span>
                    {cfg.footerNoteText?.trim() ||
                      `${cfg.companyName || DEFAULT_LETTERHEAD_CONFIG.companyName} — Laporan Inventaris Resmi`}
                  </span>
                  <span className="font-mono tabular-nums">
                    Dicetak {generatedMeta.printedDate} · {generatedMeta.printedTime}
                  </span>
                </div>
              )}
            </footer>
          )}
          </article>
        </div>
      )}

      {subMode === 'replacements' && (
        /* Laporan Unit Pengganti Aktif & Unit Asal Preview Sheet (WYSIWYG A4) */
        <div className="rounded-2xl border border-slate-200/80 bg-slate-100/75 p-3 sm:p-6 lg:p-8 dark:border-slate-800/80 dark:bg-slate-950/70 print:border-0 print:bg-transparent print:p-0">
          <div className="no-print mb-3.5 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                <ArrowRightLeft className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                <span>Pratinjau Laporan Unit Pengganti Aktif & Unit Asal</span>
              </span>
              <span className="rounded-md bg-white/80 px-2 py-0.5 text-[10.5px] font-medium text-slate-600 ring-1 ring-slate-200/80 dark:bg-slate-900/80 dark:text-slate-300 dark:ring-slate-700/80">
                A4 Formal
              </span>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              {replacementReportItems.length} item terkait penggantian
            </span>
          </div>

          <article className="print-report-sheet relative mx-auto overflow-hidden rounded-xl border border-slate-200/90 bg-white p-8 text-slate-900 shadow-xl ring-1 ring-slate-900/5 max-w-[960px] print:max-w-none print:shadow-none">
            <header className="border-b border-slate-200 pb-6 mb-6">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-slate-900">
                    {cfg.companyName || DEFAULT_LETTERHEAD_CONFIG.companyName}
                  </h1>
                  <p className="text-xs text-slate-500 mt-1">
                    {cfg.address || DEFAULT_LETTERHEAD_CONFIG.address}
                  </p>
                </div>
                <div className="text-right">
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800 uppercase">
                    Laporan Khusus Pengganti
                  </span>
                  <p className="text-[11px] text-slate-500 font-mono mt-1">
                    Dicetak: {new Date().toLocaleDateString('id-ID', { dateStyle: 'full' })}
                  </p>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t border-slate-100 text-center">
                <h2 className="text-lg font-bold text-slate-900 uppercase tracking-wide">
                  REKAPITULASI UNIT PENGGANTI AKTIF & KONDISI UNIT ASAL (PERBAIKAN / HILANG / RUSAK)
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Laporan rincian unit yang bertugas sebagai pengganti lapangan beserta kondisi dan status unit asal yang bermasalah.
                </p>
              </div>
            </header>

            {/* Metric Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-center">
                <p className="text-[11px] font-semibold text-amber-800 uppercase">Unit Pengganti Aktif</p>
                <p className="text-xl font-bold font-mono text-amber-950 mt-0.5">
                  {replacementReportItems.filter(i => activeReplacementUsageMap.has((i.snBarang||'').trim().toLowerCase())).length}
                </p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-center">
                <p className="text-[11px] font-semibold text-rose-800 uppercase">Unit Perbaikan</p>
                <p className="text-xl font-bold font-mono text-rose-950 mt-0.5">
                  {items.filter(i => i.statusBarang.toLowerCase().includes('perbaikan') && (i.snPengganti || i.penggantiAda)).length}
                </p>
              </div>
              <div className="rounded-xl border border-purple-200 bg-purple-50/70 p-3 text-center">
                <p className="text-[11px] font-semibold text-purple-800 uppercase">Unit Hilang</p>
                <p className="text-xl font-bold font-mono text-purple-950 mt-0.5">
                  {items.filter(i => i.statusBarang.toLowerCase().includes('hilang') && (i.snPengganti || i.penggantiAda)).length}
                </p>
              </div>
              <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 text-center">
                <p className="text-[11px] font-semibold text-red-800 uppercase">Unit Rusak</p>
                <p className="text-xl font-bold font-mono text-red-950 mt-0.5">
                  {items.filter(i => i.statusBarang.toLowerCase().includes('rusak') && (i.snPengganti || i.penggantiAda)).length}
                </p>
              </div>
            </div>

            {/* Table 1: Active Replacement Units */}
            <div className="mb-8">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide mb-3 border-b pb-1.5 flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500"></span>
                <span>1. Rincian Unit Yang Bertugas Sebagai Pengganti di Lapangan</span>
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                      <th className="p-2.5">No</th>
                      <th className="p-2.5">Model / Nama Barang</th>
                      <th className="p-2.5 font-mono">SN Pengganti</th>
                      <th className="p-2.5">Status Unit</th>
                      <th className="p-2.5">Pengguna / Penanggung Jawab</th>
                      <th className="p-2.5">Menggantikan Unit Asal (Host)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {replacementReportItems.filter(i => activeReplacementUsageMap.has((i.snBarang||'').trim().toLowerCase())).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-4 text-center text-slate-400">
                          Tidak ada unit pengganti aktif saat ini.
                        </td>
                      </tr>
                    ) : (
                      replacementReportItems
                        .filter(i => activeReplacementUsageMap.has((i.snBarang||'').trim().toLowerCase()))
                        .map((item, idx) => {
                          const usages = activeReplacementUsageMap.get((item.snBarang || '').trim().toLowerCase()) || [];
                          return (
                            <tr key={`rep-t1-${item.id}`} className="hover:bg-slate-50">
                              <td className="p-2.5 font-mono">{idx + 1}</td>
                              <td className="p-2.5 font-semibold text-slate-900">{item.modelBarang || item.namaBarang}</td>
                              <td className="p-2.5 font-mono font-bold text-blue-700">{item.snBarang}</td>
                              <td className="p-2.5">
                                <span className="inline-flex rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                  {item.statusBarang}
                                </span>
                              </td>
                              <td className="p-2.5">{item.pengguna || '—'}</td>
                              <td className="p-2.5 text-[11px]">
                                {usages.map((u, uIdx) => (
                                  <div key={`u-host-${uIdx}`} className="font-medium text-slate-700">
                                    {u.hostModel || u.hostNama} (SN: {u.hostSn}) — <span className="font-bold text-rose-700 uppercase">{u.hostStatus}</span>
                                  </div>
                                ))}
                              </td>
                            </tr>
                          );
                        })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Table 2: Host Units under Repair/Lost/Damaged */}
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide mb-3 border-b pb-1.5 flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500"></span>
                <span>2. Rincian Unit Asal Yang Bermasalah (Perbaikan / Hilang / Rusak)</span>
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                      <th className="p-2.5">No</th>
                      <th className="p-2.5">Model / Nama Barang</th>
                      <th className="p-2.5 font-mono">SN Unit Asal</th>
                      <th className="p-2.5">Kondisi / Status</th>
                      <th className="p-2.5 font-mono">SN Unit Pengganti</th>
                      <th className="p-2.5">Keterangan / Kendala</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {replacementReportItems.filter(i => i.snPengganti || (i.statusBarang.toLowerCase().includes('perbaikan') || i.statusBarang.toLowerCase().includes('rusak') || i.statusBarang.toLowerCase().includes('hilang'))).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-4 text-center text-slate-400">
                          Tidak ada unit asal dalam kondisi perbaikan, hilang, atau rusak.
                        </td>
                      </tr>
                    ) : (
                      replacementReportItems
                        .filter(i => i.snPengganti || (i.statusBarang.toLowerCase().includes('perbaikan') || i.statusBarang.toLowerCase().includes('rusak') || i.statusBarang.toLowerCase().includes('hilang')))
                        .map((item, idx) => (
                          <tr key={`rep-t2-${item.id}`} className="hover:bg-slate-50">
                            <td className="p-2.5 font-mono">{idx + 1}</td>
                            <td className="p-2.5 font-semibold text-slate-900">{item.modelBarang || item.namaBarang}</td>
                            <td className="p-2.5 font-mono text-slate-800">{item.snBarang}</td>
                            <td className="p-2.5">
                              <span className="inline-flex rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 uppercase">
                                {item.statusBarang}
                              </span>
                            </td>
                            <td className="p-2.5 font-mono font-bold text-blue-700">{item.snPengganti || '—'}</td>
                            <td className="p-2.5 text-slate-600">{item.keterangan || '—'}</td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <footer className="mt-12 pt-8 border-t border-slate-200 flex justify-between items-end text-xs">
              <div>
                <p className="font-semibold text-slate-700">Disetujui Oleh:</p>
                <div className="h-16"></div>
                <p className="font-bold text-slate-900 border-b border-slate-400 pb-0.5">( {currentDisplayName || 'Administrator'} )</p>
                <p className="text-[10px] text-slate-500 mt-0.5">{currentRoleLabel}</p>
              </div>
              <div className="text-right">
                <p className="text-slate-500">Dicetak melalui sistem InventaApp</p>
                <p className="font-mono text-[10px] text-slate-400">ID Sesi: {userId?.slice(0, 8) || 'SYSTEM'}</p>
              </div>
            </footer>
          </article>
        </div>
      )}

      {subMode === 'monthly' && (
        /* Laporan Bulanan Otomatis Preview Sheet (WYSIWYG A4) */
        <div className="rounded-2xl border border-slate-200/80 bg-slate-100/75 p-3 sm:p-6 lg:p-8 dark:border-slate-800/80 dark:bg-slate-950/70 print:border-0 print:bg-transparent print:p-0">
          <div className="no-print mb-3.5 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                <CalendarRange className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                <span>Pratinjau Laporan Bulanan ({monthlySummary.monthLabel})</span>
              </span>
              <span className="rounded-md bg-white/80 px-2 py-0.5 text-[10.5px] font-medium text-slate-600 ring-1 ring-slate-200/80 dark:bg-slate-900/80 dark:text-slate-300 dark:ring-slate-700/80">
                Format Resmi A4
              </span>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              Periode {monthlySummary.periodRangeLabel} · {monthlySummary.totalItems} unit
            </span>
          </div>

          <article
            className={`print-report-sheet relative mx-auto overflow-hidden rounded-xl border border-slate-200/90 border-t-4 ${themePreviewTokens.topAccentBorder} bg-white text-slate-900 shadow-[0_4px_6px_-1px_rgba(15,23,42,0.07),0_16px_36px_-6px_rgba(15,23,42,0.12)] ring-1 ring-slate-900/5 ${sheetMarginPadClass} print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:p-0 print:shadow-none print:ring-0 ${
              printPaperSize === 'a4-landscape' ? 'max-w-[1180px]' : 'max-w-[960px]'
            }`}
          >
          {cfg.watermarkText?.trim() && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden select-none"
            >
              <span className="-rotate-35 font-display text-6xl font-black tracking-[0.22em] text-slate-900/[0.06] uppercase sm:text-7xl">
                {cfg.watermarkText.trim()}
              </span>
            </div>
          )}
          {(showKopSurat || showDocMetadata || showReportTitleHeader) && (
            <header className="print-avoid-break relative z-10">
              {(showKopSurat || showDocMetadata) && (
                <>
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    {showKopSurat && (
                      <div
                        className={`flex min-w-0 flex-1 items-start gap-3.5 ${
                          kopAlignment === 'center' ? 'flex-col items-center text-center sm:flex-row sm:justify-center' : ''
                        }`}
                      >
                        {showKopLogo &&
                          (cfg.kopLogoDataUrl ? (
                            <img
                              src={cfg.kopLogoDataUrl}
                              alt="Logo Instansi"
                              className="h-12 w-12 shrink-0 object-contain print:h-11 print:w-11"
                            />
                          ) : (
                            <BrandLogoMark
                              size="lg"
                              className="h-12 w-12 shrink-0 print:h-11 print:w-11"
                            />
                          ))}
                        <div className="min-w-0">
                          <h2 className="font-display text-base font-bold tracking-wide text-slate-900 uppercase sm:text-lg print:text-[15px]">
                            {cfg.companyName || DEFAULT_LETTERHEAD_CONFIG.companyName}
                          </h2>
                          <p
                            className={`text-xs font-semibold tracking-wide uppercase print:text-[10.5px] ${themePreviewTokens.deptText}`}
                          >
                            {cfg.department || DEFAULT_LETTERHEAD_CONFIG.department}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-600 print:text-[9.5px]">
                            {cfg.address || DEFAULT_LETTERHEAD_CONFIG.address}
                          </p>
                          <p className="text-[11px] text-slate-600 print:text-[9.5px]">
                            {cfg.contact || DEFAULT_LETTERHEAD_CONFIG.contact}
                          </p>
                        </div>
                      </div>
                    )}

                    {showDocMetadata && (
                      <dl
                        className={`shrink-0 border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 text-[11px] sm:min-w-[245px] print:bg-slate-50 print:text-[9px] ${
                          !showKopSurat ? 'sm:ml-auto' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-1">
                          <dt className="font-medium text-slate-500">No. Dokumen</dt>
                          <dd className="font-mono font-bold text-slate-900 tabular-nums">
                            {cfg.customDocNumber?.trim() || monthlySummary.docNumberDefault}
                          </dd>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-4 border-b border-slate-200 pb-1">
                          <dt className="font-medium text-slate-500">Periode</dt>
                          <dd className="font-semibold text-slate-900">
                            {monthlySummary.monthLabel}
                          </dd>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-4 border-b border-slate-200 pb-1">
                          <dt className="font-medium text-slate-500">Tanggal Cetak</dt>
                          <dd className="font-mono text-slate-800 tabular-nums">
                            {generatedMeta.printedDate}
                          </dd>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-4">
                          <dt className="font-medium text-slate-500">Penyusun</dt>
                          <dd className="max-w-[140px] truncate font-semibold text-slate-900">
                            {cfg.leftSignerName?.trim() || currentDisplayName}
                          </dd>
                        </div>
                      </dl>
                    )}
                  </div>

                  {showKopSurat && (
                    <>
                      <div className="mt-3.5 border-b-2 border-slate-900" />
                      <div className={`mt-0.5 border-b ${themePreviewTokens.kopAccentRule}`} />
                    </>
                  )}
                </>
              )}

              {showReportTitleHeader && (
                <div className={showKopSurat || showDocMetadata ? 'mt-5 text-center' : 'text-center'}>
                  <h1 className="font-display text-lg font-bold tracking-wide text-slate-900 uppercase sm:text-xl print:text-[14px]">
                    LAPORAN BULANAN INVENTARIS BARANG — {monthlySummary.monthLabel.toUpperCase()}
                  </h1>
                  {cfg.reportSubtitle?.trim() && (
                    <p className="mt-0.5 text-xs font-medium text-slate-700 print:text-[10px]">
                      {cfg.reportSubtitle.trim()}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-slate-600 print:text-[10px]">
                    Periode: {monthlySummary.periodRangeLabel} · Total Tercatat:{' '}
                    <strong className="font-mono text-slate-900 tabular-nums">
                      {monthlySummary.totalItems} unit
                    </strong>
                  </p>
                </div>
              )}
            </header>
          )}

          {/* Ringkasan Eksekutif Bulan Berjalan */}
          {showExecutiveSummary && (
            <section className="print-avoid-break mt-6">
              <div className="print-keep-with-next flex items-baseline justify-between border-b border-slate-300 pb-1.5">
                <h3 className="font-display text-xs font-bold tracking-wider text-slate-900 uppercase print:text-[10.5px]">
                  Ringkasan Inventaris Bulan {monthlySummary.monthLabel}
                </h3>
                <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums print:text-[9.5px]">
                  Kesiapan Operasional: {monthlySummary.operationalRatePct}%
                </span>
              </div>

              {(() => {
                const monthlyLedgerCells = [
                  {
                    label: 'Total Aset',
                    val: monthlySummary.totalItems as string | number,
                    sub: 'Seluruh unit aktif',
                    tone: 'text-slate-900',
                    cellBg: 'bg-slate-50/90',
                  },
                  {
                    label: 'Baru Bulan Ini',
                    val: `+${monthlySummary.newItemsThisMonth.length}`,
                    sub: monthlySummary.monthLabel,
                    tone: 'text-cyan-800',
                    cellBg: 'bg-white',
                  },
                  ...monthlySummary.dynamicStatuses.map((col) => {
                    const val = monthlySummary.dynamicStatusCounts[col.label] ?? 0;
                    return {
                      label: col.label,
                      val,
                      sub: formatPct(val, monthlySummary.totalItems),
                      tone: col.textClass,
                      cellBg: 'bg-white',
                    };
                  }),
                ];
                return (
                  <div className="mt-3 overflow-hidden rounded-sm border border-slate-300 bg-white">
                    <div
                      className={`-mr-px -mb-px grid ${getDynamicLedgerGridClass(monthlyLedgerCells.length)}`}
                    >
                      {monthlyLedgerCells.map((stat) => (
                        <div
                          key={stat.label}
                          className={`border-r border-b border-slate-200 px-3 py-2.5 ${stat.cellBg}`}
                        >
                          <p className="truncate text-[10.5px] font-medium text-slate-500 print:text-[9px]">
                            {stat.label}
                          </p>
                          <p
                            className={`mt-0.5 font-mono text-lg font-bold tabular-nums print:text-sm ${stat.tone}`}
                          >
                            {stat.val}
                          </p>
                          <p className="truncate font-mono text-[10px] text-slate-500 tabular-nums print:text-[8.5px]">
                            {stat.sub}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </section>
          )}

          {/* Matriks Ringkasan per Kategori */}
          {includeSummaryMatrix && monthlySummary.categoryRows.length > 0 && (
            <section className="print-avoid-break mt-6">
              <div className="print-keep-with-next flex items-baseline justify-between border-b border-slate-300 pb-1.5">
                <h3 className="font-display text-xs font-bold tracking-wider text-slate-900 uppercase print:text-[10.5px]">
                  Ringkasan per Kategori Perangkat
                </h3>
                <span className="font-mono text-[10.5px] text-slate-500 tabular-nums">
                  {monthlySummary.categoryRows.length} kategori · {monthlySummary.dynamicStatuses.length} status
                </span>
              </div>
              <div className="mt-2.5 overflow-x-auto print:overflow-visible">
                <table className={`w-full border-collapse border border-slate-300 ${tableTextClass}`}>
                  <thead>
                    <tr className="bg-slate-100 text-slate-800">
                      <th className={`border border-slate-300 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>
                        Kategori Perangkat
                      </th>
                      <th className={`border border-slate-300 text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>
                        Total
                      </th>
                      <th className={`border border-slate-300 text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900 whitespace-nowrap ${cellPadClass}`}>
                        Baru Bln Ini
                      </th>
                      {monthlySummary.dynamicStatuses.map((col) => (
                        <th
                          key={col.key}
                          className={`border border-slate-300 text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900 whitespace-nowrap ${cellPadClass}`}
                        >
                          {col.label}
                        </th>
                      ))}
                      <th className={`border border-slate-300 text-right text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>
                        Kesiapan
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthlySummary.categoryRows.map((row) => (
                      <tr key={row.id}>
                        <td className={`border border-slate-300 font-semibold ${cellPadClass}`}>
                          {row.label}
                        </td>
                        <td className={`border border-slate-300 text-center font-mono tabular-nums ${cellPadClass}`}>
                          {row.total}
                        </td>
                        <td className={`border border-slate-300 text-center font-mono font-semibold text-cyan-800 tabular-nums ${cellPadClass}`}>
                          {row.addedThisMonth > 0 ? `+${row.addedThisMonth}` : '0'}
                        </td>
                        {monthlySummary.dynamicStatuses.map((col) => {
                          const count = row.statusCountsByName[col.label] ?? 0;
                          return (
                            <td
                              key={col.key}
                              className={`border border-slate-300 text-center font-mono tabular-nums ${cellPadClass} ${
                                count > 0 ? `font-medium ${col.textClass}` : 'text-slate-300'
                              }`}
                            >
                              {count}
                            </td>
                          );
                        })}
                        <td className={`border border-slate-300 text-right font-mono font-semibold tabular-nums ${cellPadClass}`}>
                          {row.operationalPct.toFixed(1).replace('.', ',')}%
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-100 font-bold">
                      <td className={`border border-slate-300 ${cellPadClass}`}>
                        TOTAL KESELURUHAN
                      </td>
                      <td className={`border border-slate-300 text-center font-mono tabular-nums ${cellPadClass}`}>
                        {monthlySummary.totalItems}
                      </td>
                      <td className={`border border-slate-300 text-center font-mono tabular-nums ${cellPadClass}`}>
                        {monthlySummary.newItemsThisMonth.length > 0
                          ? `+${monthlySummary.newItemsThisMonth.length}`
                          : '0'}
                      </td>
                      {monthlySummary.dynamicStatuses.map((col) => (
                        <td
                          key={col.key}
                          className={`border border-slate-300 text-center font-mono tabular-nums ${cellPadClass}`}
                        >
                          {monthlySummary.dynamicStatusCounts[col.label] ?? 0}
                        </td>
                      ))}
                      <td className={`border border-slate-300 text-right font-mono tabular-nums ${cellPadClass}`}>
                        {monthlySummary.operationalRatePct.toFixed(1).replace('.', ',')}%
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Penambahan Unit Baru Bulan Berjalan */}
          <section className="mt-6">
            <div className="print-keep-with-next flex items-baseline justify-between border-b border-slate-300 pb-1.5">
              <h3 className="font-display text-xs font-bold tracking-wider text-slate-900 uppercase print:text-[10.5px]">
                Penambahan Unit Baru Bulan {monthlySummary.monthLabel}
              </h3>
              <span className="font-mono text-[10.5px] text-slate-500 tabular-nums">
                {monthlySummary.newItemsThisMonth.length} unit tercatat
              </span>
            </div>
            <div className="mt-2.5 overflow-x-auto">
              <table className={`w-full border-collapse border border-slate-300 ${tableTextClass}`}>
                <thead>
                  <tr className="bg-slate-100 text-slate-800">
                    <th className={`border border-slate-300 text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>No.</th>
                    <th className={`border border-slate-300 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Kode</th>
                    <th className={`border border-slate-300 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Nama &amp; Model</th>
                    <th className={`border border-slate-300 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Serial Number</th>
                    <th className={`border border-slate-300 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Pengguna</th>
                    <th className={`border border-slate-300 text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Tanggal</th>
                    <th className={`border border-slate-300 text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {monthlySummary.newItemsThisMonth.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="border border-slate-300 px-3 py-4 text-center text-slate-500"
                      >
                        Tidak ada unit baru yang didaftarkan pada periode {monthlySummary.monthLabel}.
                      </td>
                    </tr>
                  ) : (
                    monthlySummary.newItemsThisMonth.map((item, idx) => (
                      <tr key={item.id}>
                        <td className={`border border-slate-300 text-center font-mono tabular-nums ${cellPadClass}`}>
                          {idx + 1}
                        </td>
                        <td className={`border border-slate-300 font-mono font-semibold ${cellPadClass}`}>
                          {getDisplayKodeBarang(item) || '—'}
                        </td>
                        <td className={`border border-slate-300 ${cellPadClass}`}>
                          <span className="font-semibold text-slate-900">{item.namaBarang}</span>
                          {item.modelBarang && (
                            <span className="text-slate-600"> · {item.modelBarang}</span>
                          )}
                        </td>
                        <td className={`border border-slate-300 font-mono tabular-nums ${cellPadClass}`}>
                          {item.snBarang}
                        </td>
                        <td className={`border border-slate-300 ${cellPadClass}`}>
                          {item.pengguna || 'Belum ditugaskan'}
                        </td>
                        <td className={`border border-slate-300 text-center font-mono tabular-nums ${cellPadClass}`}>
                          {item.tanggal}
                        </td>
                        <td
                          className={`border border-slate-300 text-center font-semibold ${cellPadClass} ${getReportStatusTextClass(
                            item.statusBarang,
                          )}`}
                        >
                          {item.statusBarang}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Aset Perlu Perhatian */}
          {includeExceptionsAppendix && (
            <section className="mt-6">
              <div className="print-keep-with-next flex items-baseline justify-between border-b border-slate-300 pb-1.5">
                <h3 className="font-display text-xs font-bold tracking-wider text-slate-900 uppercase print:text-[10.5px]">
                  Daftar Aset Perlu Perhatian (Perbaikan / Rusak / Hilang)
                </h3>
                <span className="font-mono text-[10.5px] text-slate-500 tabular-nums">
                  {monthlySummary.attentionItems.length} unit
                </span>
              </div>
              <div className="mt-2.5 overflow-x-auto">
                <table className={`w-full border-collapse border border-slate-300 ${tableTextClass}`}>
                  <thead>
                    <tr className="bg-slate-100 text-slate-800">
                      <th className={`border border-slate-300 text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>No.</th>
                      <th className={`border border-slate-300 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Kode</th>
                      <th className={`border border-slate-300 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Nama &amp; Model</th>
                      <th className={`border border-slate-300 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>SN</th>
                      <th className={`border border-slate-300 text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Status</th>
                      <th className={`border border-slate-300 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Keterangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthlySummary.attentionItems.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="border border-slate-300 px-3 py-4 text-center text-slate-500"
                        >
                          Seluruh aset berada dalam kondisi baik (Tersedia / Digunakan).
                        </td>
                      </tr>
                    ) : (
                      monthlySummary.attentionItems.map((item, idx) => (
                        <tr key={item.id}>
                          <td className={`border border-slate-300 text-center font-mono tabular-nums ${cellPadClass}`}>
                            {idx + 1}
                          </td>
                          <td className={`border border-slate-300 font-mono font-semibold ${cellPadClass}`}>
                            {getDisplayKodeBarang(item) || '—'}
                          </td>
                          <td className={`border border-slate-300 ${cellPadClass}`}>
                            <span className="font-semibold text-slate-900">{item.namaBarang}</span>
                            {item.modelBarang && (
                              <span className="text-slate-600"> · {item.modelBarang}</span>
                            )}
                          </td>
                          <td className={`border border-slate-300 font-mono tabular-nums ${cellPadClass}`}>
                            {item.snBarang}
                          </td>
                          <td
                            className={`border border-slate-300 text-center font-semibold ${cellPadClass} ${getReportStatusTextClass(
                              item.statusBarang,
                            )}`}
                          >
                            {item.statusBarang}
                          </td>
                          <td className={`border border-slate-300 ${cellPadClass}`}>
                            {item.keterangan?.trim() || 'Belum ada keterangan tertulis.'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Ringkasan Log Aktivitas Bulan Berjalan */}
          <section className="mt-6">
            <div className="print-keep-with-next flex items-baseline justify-between border-b border-slate-300 pb-1.5">
              <h3 className="font-display text-xs font-bold tracking-wider text-slate-900 uppercase print:text-[10.5px]">
                Ringkasan Aktivitas &amp; Mutasi Bulan {monthlySummary.monthLabel}
              </h3>
              <span className="font-mono text-[10.5px] text-slate-500 tabular-nums">
                {monthlySummary.historySummary.totalLogs} catatan
              </span>
            </div>
            <p className={`mt-2 text-slate-600 ${tableTextClass}`}>
              Baru: <strong className="font-mono">{monthlySummary.historySummary.createdLogs}</strong> ·{' '}
              Perubahan Status: <strong className="font-mono">{monthlySummary.historySummary.statusChangeLogs}</strong> ·{' '}
              Mutasi PIC: <strong className="font-mono">{monthlySummary.historySummary.picChangeLogs}</strong> ·{' '}
              Pembaruan Data: <strong className="font-mono">{monthlySummary.historySummary.dataEditLogs}</strong> ·{' '}
              Hapus: <strong className="font-mono">{monthlySummary.historySummary.deletedLogs}</strong>
            </p>
            {monthlySummary.historySummary.recentLogs.length > 0 && (
              <div className="mt-2 overflow-x-auto">
                <table className={`w-full border-collapse border border-slate-300 ${tableTextClass}`}>
                  <thead>
                    <tr className="bg-slate-100 text-slate-800">
                      <th className={`border border-slate-300 text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Tanggal</th>
                      <th className={`border border-slate-300 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Aset</th>
                      <th className={`border border-slate-300 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Ringkasan Perubahan</th>
                      <th className={`border border-slate-300 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Petugas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthlySummary.historySummary.recentLogs.slice(0, 15).map((log) => (
                      <tr key={log.id}>
                        <td className={`border border-slate-300 text-center font-mono tabular-nums ${cellPadClass}`}>
                          {log.tanggal}
                        </td>
                        <td className={`border border-slate-300 font-semibold ${cellPadClass}`}>
                          {log.itemName || log.itemSn || log.itemId}
                        </td>
                        <td className={`border border-slate-300 ${cellPadClass}`}>
                          {log.changeSummary?.trim() ||
                            `${log.previousStatus ? `${log.previousStatus} → ` : ''}${log.newStatus}`}
                        </td>
                        <td className={`border border-slate-300 ${cellPadClass}`}>
                          {log.changedBy || log.changedByEmail || 'Sistem'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Lampiran Opsional Daftar Seluruh Aset */}
          {effectiveMonthlySchedule.includeAllAssetsTable && items.length > 0 && (
            <section className="mt-6">
              <div className="print-keep-with-next flex items-baseline justify-between border-b border-slate-300 pb-1.5">
                <h3 className="font-display text-xs font-bold tracking-wider text-slate-900 uppercase print:text-[10.5px]">
                  Lampiran Daftar Seluruh Aset
                </h3>
                <span className="font-mono text-[10.5px] text-slate-500 tabular-nums">
                  {items.length} unit
                </span>
              </div>
              <div className="mt-2.5 overflow-x-auto">
                <table className={`w-full border-collapse border border-slate-300 ${tableTextClass}`}>
                  <thead>
                    <tr className="bg-slate-100 text-slate-800">
                      <th className={`border border-slate-300 text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>No.</th>
                      <th className={`border border-slate-300 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Kode Barang</th>
                      <th className={`border border-slate-300 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Nama Barang</th>
                      <th className={`border border-slate-300 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Model</th>
                      <th className={`border border-slate-300 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>SN</th>
                      <th className={`border border-slate-300 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Pengguna</th>
                      <th className={`border border-slate-300 text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Tanggal</th>
                      <th className={`border border-slate-300 text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-900 ${cellPadClass}`}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, idx) => (
                      <tr key={item.id}>
                        <td className={`border border-slate-300 text-center font-mono tabular-nums ${cellPadClass}`}>{idx + 1}</td>
                        <td className={`border border-slate-300 font-mono font-semibold ${cellPadClass}`}>{getDisplayKodeBarang(item) || '—'}</td>
                        <td className={`border border-slate-300 font-semibold ${cellPadClass}`}>{item.namaBarang}</td>
                        <td className={`border border-slate-300 ${cellPadClass}`}>{item.modelBarang}</td>
                        <td className={`border border-slate-300 font-mono tabular-nums ${cellPadClass}`}>{item.snBarang}</td>
                        <td className={`border border-slate-300 ${cellPadClass}`}>{item.pengguna || '—'}</td>
                        <td className={`border border-slate-300 text-center font-mono tabular-nums ${cellPadClass}`}>{item.tanggal}</td>
                        <td className={`border border-slate-300 text-center font-semibold ${cellPadClass} ${getReportStatusTextClass(item.statusBarang)}`}>{item.statusBarang}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Pengesahan & Footer Laporan Bulanan */}
          {(signatureLayout !== 'none' || showDocumentFooter) && (
            <footer className="print-avoid-break relative z-10 mt-8 border-t border-slate-300 pt-5 text-xs text-slate-700 print:text-[9.5px]">
              {signatureLayout !== 'none' && (
                <div
                  className={
                    signatureLayout === 'three'
                      ? 'grid grid-cols-1 gap-6 sm:grid-cols-3'
                      : signatureLayout === 'two'
                        ? 'grid grid-cols-1 gap-8 sm:grid-cols-2'
                        : 'flex'
                  }
                >
                  {(signatureLayout === 'two' ||
                    signatureLayout === 'three' ||
                    signatureLayout === 'left-only') && (
                    <div
                      className={
                        signatureAlign === 'left'
                          ? 'text-left'
                          : 'text-center sm:text-left'
                      }
                    >
                      <p className="text-slate-600">
                        {cfg.leftSignerHeader?.trim() || 'Disusun / Diperiksa Oleh,'}
                      </p>
                      <p className="font-semibold text-slate-900">
                        {cfg.leftSignerTitle?.trim() || `${currentRoleLabel} Inventaris`}
                      </p>
                      <div className={signatureSpacerClass} />
                      <p className="inline-block min-w-[180px] border-t border-slate-800 pt-1 font-semibold text-slate-900">
                        {cfg.leftSignerName?.trim() || currentDisplayName}
                      </p>
                      {cfg.leftSignerNip?.trim() && (
                        <p className="font-mono text-[10px] text-slate-600 tabular-nums">
                          {cfg.leftSignerNip.trim()}
                        </p>
                      )}
                    </div>
                  )}

                  {signatureLayout === 'three' && (
                    <div className={signatureAlign === 'left' ? 'text-left' : 'text-center'}>
                      <p className="text-slate-600">
                        {cfg.middleSignerHeader?.trim() || 'Diketahui / Diverifikasi Oleh,'}
                      </p>
                      <p className="font-semibold text-slate-900">
                        {cfg.middleSignerTitle?.trim() || 'Kepala Bagian Operasional'}
                      </p>
                      <div className={signatureSpacerClass} />
                      <p className="inline-block min-w-[180px] border-t border-slate-800 pt-1 font-semibold text-slate-900">
                        {cfg.middleSignerName?.trim() || 'Pejabat Pemeriksa'}
                      </p>
                      {cfg.middleSignerNip?.trim() && (
                        <p className="font-mono text-[10px] text-slate-600 tabular-nums">
                          {cfg.middleSignerNip.trim()}
                        </p>
                      )}
                    </div>
                  )}

                  {(signatureLayout === 'two' ||
                    signatureLayout === 'three' ||
                    signatureLayout === 'right-only') && (
                    <div
                      className={
                        signatureLayout === 'three'
                          ? signatureAlign === 'left'
                            ? 'text-left'
                            : 'text-center'
                          : signatureAlign === 'left'
                            ? 'text-left sm:ml-auto'
                            : 'text-center sm:ml-auto sm:text-center'
                      }
                    >
                      {(cfg.signatureLocation?.trim() || showSignatureDate) && (
                        <p className="mb-0.5 text-[11px] text-slate-600">
                          {cfg.signatureLocation?.trim()
                            ? showSignatureDate
                              ? `${cfg.signatureLocation.trim()}, ${generatedMeta.printedDate}`
                              : cfg.signatureLocation.trim()
                            : generatedMeta.printedDate}
                        </p>
                      )}
                      <p className="text-slate-600">
                        {cfg.rightSignerHeader?.trim() || 'Mengetahui & Menyetujui,'}
                      </p>
                      <p className="font-semibold text-slate-900">
                        {cfg.signerTitle || DEFAULT_LETTERHEAD_CONFIG.signerTitle}
                      </p>
                      <div className={signatureSpacerClass} />
                      <p className="inline-block min-w-[180px] border-t border-slate-800 pt-1 font-semibold text-slate-900">
                        {cfg.signerName || currentDisplayName}
                      </p>
                      {cfg.rightSignerNip?.trim() && (
                        <p className="font-mono text-[10px] text-slate-600 tabular-nums">
                          {cfg.rightSignerNip.trim()}
                        </p>
                      )}
                      {showSignerDocRef && (
                        <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                          Ref: {cfg.customDocNumber?.trim() || monthlySummary.docNumberDefault}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {showDocumentFooter && (
                <div
                  className={`${
                    signatureLayout !== 'none' ? 'mt-6 border-t border-slate-200 pt-2.5' : ''
                  } flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 print:text-[8.5px]`}
                >
                  <span>
                    {cfg.footerNoteText?.trim() ||
                      `${cfg.companyName || DEFAULT_LETTERHEAD_CONFIG.companyName} — Laporan Bulanan Inventaris (${monthlySummary.monthLabel})`}
                  </span>
                  <span className="font-mono tabular-nums">
                    Dicetak {generatedMeta.printedDate} · {generatedMeta.printedTime}
                  </span>
                </div>
              )}
            </footer>
          )}
          </article>
        </div>
      )}

      {subMode === 'labels' && (
        /* Lembar Label QR Massal (untuk cetak stiker A4 / Thermal 58mm / 80mm) */
        <div>
          {/* Format View Switcher: QR Code vs Barcode */}
          <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 shadow-2xs">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Format Lembar Label:
              </span>
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setLabelCodeType('qr')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                    labelCodeType === 'qr'
                      ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-sky-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>QR Code</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLabelCodeType('barcode')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                    labelCodeType === 'barcode'
                      ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-sky-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Barcode className="h-3.5 w-3.5" />
                  <span>Barcode</span>
                </button>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {labelCodeType === 'qr'
                ? 'Stiker dicetak dengan matriks 2D QR Code'
                : 'Stiker dicetak dengan kode batang linier 1D (Code 128)'}
            </p>
          </div>

          {showLabelHeader && (
            <div className="print-only mb-3 border-b border-slate-300 pb-2 text-center text-slate-900">
              <p className="font-display text-xs font-bold uppercase">
                {cfg.companyName || DEFAULT_LETTERHEAD_CONFIG.companyName}
              </p>
              <p className="text-[10px] font-semibold uppercase text-slate-700">
                LEMBAR LABEL {labelCodeType === 'barcode' ? 'BARCODE' : 'QR'} INVENTARIS · {scopeSummaryText}
              </p>
              <p className="font-mono text-[9px] text-slate-600 tabular-nums">
                {generatedMeta.printedDate} · {filteredReportItems.length} label
              </p>
            </div>
          )}
          <div
            data-label-cols={labelGridColumns}
            className={`print-label-grid grid grid-cols-1 gap-3.5 ${
              labelGridColumns === 2
                ? '@[520px]/main:grid-cols-2'
                : labelGridColumns === 4
                  ? '@[520px]/main:grid-cols-2 @[820px]/main:grid-cols-3 @[1080px]/main:grid-cols-4'
                  : '@[520px]/main:grid-cols-2 @[920px]/main:grid-cols-3'
            }`}
          >
            {filteredReportItems.map((item) => (
              <div
                key={item.id}
                className={`print-label-card flex items-center gap-3 rounded-xl bg-white p-3.5 shadow-2xs dark:bg-slate-900 ${
                  labelBorderStyle === 'solid'
                    ? 'print-label-border-solid border border-slate-400 dark:border-slate-600'
                    : labelBorderStyle === 'none'
                      ? 'print-label-border-none border border-transparent dark:border-transparent'
                      : 'border border-dashed border-slate-300 dark:border-slate-700'
                }`}
              >
                <div className="shrink-0">
                  {labelCodeType === 'qr' ? (
                    <QrCodeImage value={item.qrcode} size={labelQrSize} />
                  ) : (
                    <div className="flex flex-col items-center">
                      <BarcodeImage
                        value={item.snBarang || item.qrcode}
                        height={Math.max(38, Math.round(labelQrSize * 0.65))}
                        width={1.2}
                        displayValue={true}
                        fontSize={9}
                      />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1 text-xs">
                  {labelShowCompanyName && (
                    <p className="truncate text-[9.5px] font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                      {cfg.companyName || DEFAULT_LETTERHEAD_CONFIG.companyName}
                    </p>
                  )}
                  {labelShowKode && getDisplayKodeBarang(item) && (
                    <p className={`truncate font-mono text-[11px] font-bold ${themePreviewTokens.kodeText} dark:text-sky-300`}>
                      {getDisplayKodeBarang(item)}
                    </p>
                  )}
                  <p className="truncate font-display font-bold text-slate-900 dark:text-white">
                    {item.namaBarang}
                  </p>
                  {labelShowModel && (
                    <p className="truncate text-slate-500 dark:text-slate-400">
                      {item.modelBarang}
                    </p>
                  )}
                  {labelShowSn && (
                    <p className="mt-1 font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                      {item.snBarang}
                    </p>
                  )}
                  {labelShowStatus && (
                    <p
                      className={`mt-0.5 text-[10.5px] font-semibold ${getReportStatusTextClass(
                        item.statusBarang,
                      )}`}
                    >
                      Status: {item.statusBarang}
                    </p>
                  )}
                  {labelShowPicDate && (
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {item.pengguna || '—'} · {item.tanggal}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      </>
    </div>
  );
}
