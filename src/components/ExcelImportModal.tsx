import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FolderKanban,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  SlidersHorizontal,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { createInventoryItem, updateInventoryItem } from '../lib/firebase';
import {
  type InventoryItem,
  type InventoryStatusRecord,
} from '../types/inventory';
import { getEffectiveCategorySchema } from '../utils/categorySchemaConfig';
import {
  getDeviceCategoryById,
  matchItemToDeviceCategory,
  type DeviceCategoryDefinition,
  type DeviceCategoryId,
} from '../utils/deviceCatalog';
import {
  autoDetectExcelColumnMapping,
  createPhotoUploadRuntimeCache,
  downloadExcelImportTemplate,
  evaluateExcelImportRows,
  EXCEL_IMPORT_FIELDS,
  parseExcelFile,
  resolveCandidatePhotosForImport,
  revokeWorkbookPreviewUrls,
  type AttachedImportImage,
  type DuplicateImportMode,
  type ExcelColumnMapping,
  type ExcelImportFieldKey,
  type ExcelImportRowCandidate,
  type ParsedExcelWorkbook,
} from '../utils/excelImport';
import { useCategoryDefinitions } from './CategoryContext';
import { OperationProgressBar } from './OperationProgressBar';
import { StatusIndicator } from './StatusIndicator';
import { resolveDeviceCategoryVisual } from './TableMenuControls';

export interface ExcelImportCompleteResult {
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  targetCategoryId: 'all' | DeviceCategoryId;
  lastCreatedSn?: string;
}

interface ExcelImportModalProps {
  open: boolean;
  onClose: () => void;
  ownerId: string;
  initialCategoryId: 'all' | DeviceCategoryId;
  existingItems: InventoryItem[];
  activeCategories: DeviceCategoryDefinition[];
  statusRecords: InventoryStatusRecord[];
  isRestrictedCategoryMode: boolean;
  creatableCategoryIds: string[];
  canEdit: boolean;
  canEditItem: (item: InventoryItem) => boolean;
  onImportComplete?: (result: ExcelImportCompleteResult) => void;
  notifySuccess: (title: string, message: string) => void;
  notifyError: (title: string, message: string) => void;
}

type PreviewFilterTab = 'all' | 'ready' | 'issues';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function isExcelFileCandidate(file: File): boolean {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return ['xlsx', 'xls', 'csv', 'ods'].includes(ext);
}

function isImageFileCandidate(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'].includes(ext);
}

function revokeAttachedImageUrls(images: AttachedImportImage[]): void {
  for (const img of images) {
    try {
      URL.revokeObjectURL(img.previewUrl);
    } catch {
      // ignore
    }
  }
}

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  open,
  onClose,
  ownerId,
  initialCategoryId,
  existingItems,
  activeCategories,
  statusRecords,
  isRestrictedCategoryMode,
  creatableCategoryIds,
  canEdit,
  canEditItem,
  onImportComplete,
  notifySuccess,
  notifyError,
}) => {
  const { records: categoryRecords, categorySchemas } = useCategoryDefinitions();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const workbookRef = useRef<ParsedExcelWorkbook | null>(null);
  const attachedImagesRef = useRef<AttachedImportImage[]>([]);

  const [targetCategoryId, setTargetCategoryId] = useState<'all' | DeviceCategoryId>(
    initialCategoryId,
  );
  const [forceTargetCategory, setForceTargetCategory] = useState<boolean>(
    initialCategoryId !== 'all',
  );
  const [hasHeaderRow, setHasHeaderRow] = useState(true);
  const [duplicateMode, setDuplicateMode] = useState<DuplicateImportMode>('skip');
  const [autoUploadImagesOnImport, setAutoUploadImagesOnImport] = useState(true);

  const [workbook, setWorkbook] = useState<ParsedExcelWorkbook | null>(null);
  const [attachedImages, setAttachedImages] = useState<AttachedImportImage[]>([]);
  const [selectedSheetIndex, setSelectedSheetIndex] = useState(0);
  const [columnMapping, setColumnMapping] = useState<ExcelColumnMapping | null>(null);
  const [mappingOpen, setMappingOpen] = useState(false);
  const [previewFilter, setPreviewFilter] = useState<PreviewFilterTab>('all');

  const [parsingFile, setParsingFile] = useState(false);
  const [parseError, setParseError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importLabel, setImportLabel] = useState('');
  const [importSummary, setImportSummary] = useState<{
    created: number;
    updated: number;
    skipped: number;
    failed: number;
    errors: Array<{ rowNumber: number; sn: string; message: string }>;
  } | null>(null);

  useEffect(() => {
    workbookRef.current = workbook;
  }, [workbook]);

  useEffect(() => {
    attachedImagesRef.current = attachedImages;
  }, [attachedImages]);

  useEffect(() => {
    return () => {
      revokeWorkbookPreviewUrls(workbookRef.current);
      revokeAttachedImageUrls(attachedImagesRef.current);
    };
  }, []);

  const creatableCategories = useMemo(() => {
    if (!isRestrictedCategoryMode) return activeCategories;
    const allowed = new Set(creatableCategoryIds);
    return activeCategories.filter((c) => allowed.has(c.id));
  }, [activeCategories, isRestrictedCategoryMode, creatableCategoryIds]);

  const activeTargetCategory = useMemo(
    () =>
      targetCategoryId === 'all'
        ? null
        : getDeviceCategoryById(targetCategoryId, activeCategories),
    [targetCategoryId, activeCategories],
  );

  useEffect(() => {
    if (!open) return;
    const validInitial =
      initialCategoryId === 'all'
        ? isRestrictedCategoryMode && creatableCategories.length === 1
          ? creatableCategories[0].id
          : 'all'
        : creatableCategories.some((c) => c.id === initialCategoryId)
          ? initialCategoryId
          : isRestrictedCategoryMode && creatableCategories.length > 0
            ? creatableCategories[0].id
            : initialCategoryId;

    setTargetCategoryId(validInitial);
    setForceTargetCategory(validInitial !== 'all');
    setImportSummary(null);
    setParseError('');
  }, [open, initialCategoryId, isRestrictedCategoryMode, creatableCategories]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !importing) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, importing, onClose]);

  const activeSheet = useMemo(() => {
    if (!workbook || workbook.sheets.length === 0) return null;
    return workbook.sheets[selectedSheetIndex] ?? workbook.sheets[0];
  }, [workbook, selectedSheetIndex]);

  const headerLabels = useMemo(() => {
    if (!activeSheet || activeSheet.rows.length === 0) return [];
    const colCount = activeSheet.rows[0].length;
    if (hasHeaderRow) {
      return activeSheet.rows[0].map((val, idx) => val.trim() || `Kolom ${idx + 1}`);
    }
    return Array.from({ length: colCount }, (_, idx) => `Kolom ${idx + 1}`);
  }, [activeSheet, hasHeaderRow]);

  useEffect(() => {
    if (!activeSheet || activeSheet.rows.length === 0) {
      setColumnMapping(null);
      return;
    }
    if (hasHeaderRow) {
      setColumnMapping(autoDetectExcelColumnMapping(activeSheet.rows[0]));
    } else {
      setColumnMapping(autoDetectExcelColumnMapping(headerLabels));
    }
  }, [activeSheet, hasHeaderRow, headerLabels]);

  const effectiveMapping = useMemo(() => {
    if (columnMapping) return columnMapping;
    return autoDetectExcelColumnMapping(headerLabels);
  }, [columnMapping, headerLabels]);

  const candidates = useMemo<ExcelImportRowCandidate[]>(() => {
    if (!activeSheet || !workbook) return [];
    return evaluateExcelImportRows({
      rows: activeSheet.rows,
      rowSourceIndices: activeSheet.rowSourceIndices,
      embeddedRowImages: activeSheet.embeddedRowImages,
      dispimgById: workbook.dispimgById,
      attachedImages,
      hasHeaderRow,
      mapping: effectiveMapping,
      targetCategoryId,
      forceTargetCategory,
      autoUploadImagesOnImport,
      existingItems,
      activeCategories,
      statusRecords,
      isRestrictedCategoryMode,
      creatableCategoryIds,
      canEditItem,
    });
  }, [
    activeSheet,
    workbook,
    attachedImages,
    hasHeaderRow,
    effectiveMapping,
    targetCategoryId,
    forceTargetCategory,
    autoUploadImagesOnImport,
    existingItems,
    activeCategories,
    statusRecords,
    isRestrictedCategoryMode,
    creatableCategoryIds,
    canEditItem,
  ]);

  const stats = useMemo(() => {
    let createCount = 0;
    let duplicateCount = 0;
    let invalidCount = 0;
    let autoPhotoCount = 0;
    for (const c of candidates) {
      if (c.status === 'create') createCount += 1;
      else if (c.status === 'duplicate') duplicateCount += 1;
      else if (c.status === 'invalid') invalidCount += 1;
      if (c.photoSource !== 'none') autoPhotoCount += 1;
    }
    const updateCount = duplicateMode === 'update' && canEdit ? duplicateCount : 0;
    const skippedCount = duplicateMode === 'skip' || !canEdit ? duplicateCount : 0;
    const readyTotal = createCount + updateCount;
    return {
      total: candidates.length,
      createCount,
      duplicateCount,
      updateCount,
      skippedCount,
      invalidCount,
      readyTotal,
      autoPhotoCount,
    };
  }, [candidates, duplicateMode, canEdit]);

  const filteredCandidates = useMemo(() => {
    if (previewFilter === 'ready') {
      return candidates.filter(
        (c) =>
          c.status === 'create' ||
          (c.status === 'duplicate' && duplicateMode === 'update' && canEdit),
      );
    }
    if (previewFilter === 'issues') {
      return candidates.filter(
        (c) =>
          c.status === 'invalid' ||
          (c.status === 'duplicate' && (duplicateMode === 'skip' || !canEdit)),
      );
    }
    return candidates;
  }, [candidates, previewFilter, duplicateMode, canEdit]);

  const appendAttachedImages = useCallback((files: File[]) => {
    const validImages = files.filter(isImageFileCandidate);
    if (validImages.length === 0) return 0;

    setAttachedImages((prev) => {
      const seenNames = new Set(prev.map((p) => p.fileNameLower));
      const next = [...prev];
      for (const file of validImages) {
        const nameLower = file.name.trim().toLowerCase();
        if (seenNames.has(nameLower)) continue;
        seenNames.add(nameLower);
        const dotIdx = nameLower.lastIndexOf('.');
        const stemLower = dotIdx > 0 ? nameLower.slice(0, dotIdx) : nameLower;
        next.push({
          id: `${nameLower}-${file.size}-${file.lastModified}`,
          file,
          fileNameLower: nameLower,
          stemLower,
          previewUrl: URL.createObjectURL(file),
        });
      }
      return next;
    });
    return validImages.length;
  }, []);

  const handleLoadMixedFiles = useCallback(
    async (fileList: File[]) => {
      if (fileList.length === 0) return;
      const excelFile = fileList.find(isExcelFileCandidate);
      const imageFiles = fileList.filter(isImageFileCandidate);

      if (imageFiles.length > 0) {
        appendAttachedImages(imageFiles);
      }

      if (excelFile) {
        setParsingFile(true);
        setParseError('');
        setImportSummary(null);
        try {
          const parsed = await parseExcelFile(excelFile);
          revokeWorkbookPreviewUrls(workbookRef.current);
          setWorkbook(parsed);
          setSelectedSheetIndex(0);
          setPreviewFilter('all');
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : 'Gagal membaca file Excel.';
          setParseError(msg);
          revokeWorkbookPreviewUrls(workbookRef.current);
          setWorkbook(null);
        } finally {
          setParsingFile(false);
        }
      } else if (imageFiles.length === 0) {
        setParseError(
          'Format file tidak dikenali. Pilih file Excel (.xlsx, .xls, .csv) atau gambar (.jpg, .png, .webp).',
        );
      }
    },
    [appendAttachedImages],
  );

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length > 0) {
      void handleLoadMixedFiles(files);
    }
  };

  const handleImageInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length > 0) {
      const added = appendAttachedImages(files);
      if (added > 0) {
        notifySuccess(
          'Foto Lampiran Siap',
          `${added} file gambar ditambahkan dan akan otomatis diunggah saat impor Excel dijalankan.`,
        );
      }
    }
  };

  const handleClearAttachedImages = () => {
    revokeAttachedImageUrls(attachedImages);
    setAttachedImages([]);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (importing) return;
    const files = e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
    if (files.length > 0) {
      void handleLoadMixedFiles(files);
    }
  };

  const handleDownloadTemplate = () => {
    try {
      const fileName = downloadExcelImportTemplate({
        targetCategoryId,
        activeCategories,
        statusRecords,
      });
      notifySuccess(
        'Template Excel Diunduh',
        `File "${fileName}" siap diisi dan diimpor kembali.`,
      );
    } catch (err) {
      notifyError(
        'Gagal Membuat Template',
        err instanceof Error ? err.message : 'Tidak dapat membuat file template Excel.',
      );
    }
  };

  const handleUpdateFieldMapping = (
    field: ExcelImportFieldKey,
    colVal: string,
  ) => {
    const parsedCol = colVal === '' ? null : Number(colVal);
    setColumnMapping((prev) => ({
      ...(prev ?? effectiveMapping),
      [field]: Number.isInteger(parsedCol) ? parsedCol : null,
    }));
  };

  const handleStartImport = async () => {
    if (importing || stats.readyTotal === 0) return;

    const toProcess = candidates.filter(
      (c) =>
        c.status === 'create' ||
        (c.status === 'duplicate' && duplicateMode === 'update' && canEdit),
    );
    if (toProcess.length === 0) return;

    setImporting(true);
    setImportProgress(4);
    setImportLabel(`Menyiapkan impor & upload gambar otomatis (${toProcess.length} baris)...`);
    setImportSummary(null);

    const photoCache = createPhotoUploadRuntimeCache();
    let created = 0;
    let updated = 0;
    let failed = 0;
    let lastCreatedSn: string | undefined;
    const errors: Array<{ rowNumber: number; sn: string; message: string }> = [];

    for (let i = 0; i < toProcess.length; i++) {
      const row = toProcess[i];
      const pct = Math.max(5, Math.round(((i + 1) / toProcess.length) * 100));
      setImportProgress(pct);
      setImportLabel(
        `Mengimpor & mengunggah gambar baris ${row.rowNumber} (${i + 1}/${toProcess.length}): ${row.payload.modelBarang || row.payload.namaBarang}...`,
      );

      try {
        const resolvedPhotos = await resolveCandidatePhotosForImport(
          row,
          photoCache,
        );

        const rowCatId = matchItemToDeviceCategory(row.payload, activeCategories);
        const rowCatRecord = rowCatId
          ? categoryRecords.find(
              (c) => c.slug.toLowerCase() === rowCatId.toLowerCase(),
            ) ?? null
          : null;
        const rowCategorySchema =
          rowCatId &&
          (categorySchemas[rowCatId.toLowerCase()] || rowCatRecord?.customSchema)
            ? getEffectiveCategorySchema(rowCatId, categorySchemas, rowCatRecord)
            : null;

        if (row.status === 'duplicate' && row.existingItem) {
          const prev = row.existingItem;
          const prevImages =
            prev.gambarList && prev.gambarList.length > 0
              ? prev.gambarList
              : prev.gambar
                ? [prev.gambar]
                : [];
          const finalImages =
            resolvedPhotos.gambarList.length > 0
              ? resolvedPhotos.gambarList
              : prevImages;

          const mergedPayload = {
            ...row.payload,
            kodeBarang: row.payload.kodeBarang || prev.kodeBarang || '',
            idRadio: row.payload.idRadio || prev.idRadio || '',
            ipAddress: row.payload.ipAddress || prev.ipAddress || '',
            noSimCard: row.payload.noSimCard || prev.noSimCard || '',
            lokasiBarang: row.payload.lokasiBarang || prev.lokasiBarang || '',
            keterangan: row.payload.keterangan || prev.keterangan || '',
            gambar: finalImages[0] ?? '',
            gambarList: finalImages,
          };
          await updateInventoryItem(prev, mergedPayload, {
            categories: activeCategories,
            categorySchema: rowCategorySchema,
          });
          updated += 1;
        } else {
          await createInventoryItem(
            ownerId,
            {
              ...row.payload,
              gambar: resolvedPhotos.gambar,
              gambarList: resolvedPhotos.gambarList,
            },
            {
              categories: activeCategories,
              categorySchema: rowCategorySchema,
            },
          );
          created += 1;
          lastCreatedSn = row.payload.snBarang;
        }
      } catch (err) {
        failed += 1;
        errors.push({
          rowNumber: row.rowNumber,
          sn: row.payload.snBarang || '-',
          message:
            err instanceof Error ? err.message : 'Gagal menyimpan baris ke database.',
        });
      }
    }

    const skipped = stats.skippedCount;
    setImporting(false);
    setImportProgress(100);
    setImportLabel('');
    setImportSummary({
      created,
      updated,
      skipped,
      failed,
      errors,
    });

    if (created + updated > 0) {
      notifySuccess(
        'Impor Excel Selesai',
        `${created} data baru ditambahkan${updated > 0 ? `, ${updated} data diperbarui` : ''}${failed > 0 ? `, ${failed} gagal` : ''}. Gambar diproses otomatis.`,
      );
      onImportComplete?.({
        created,
        updated,
        skipped,
        failed,
        targetCategoryId,
        lastCreatedSn,
      });
    } else if (failed > 0) {
      notifyError(
        'Impor Excel Gagal',
        `Seluruh ${failed} baris yang diproses gagal disimpan. Periksa detail pesan error.`,
      );
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="excel-import-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !importing) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="excel-import-modal-title"
                className="font-display text-base font-bold text-slate-900 dark:text-white"
              >
                Impor Data Barang dari Excel
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Mendukung <span className="font-mono font-semibold">.xlsx</span>,{' '}
                <span className="font-mono font-semibold">.xls</span>,{' '}
                <span className="font-mono font-semibold">.csv</span> beserta{' '}
                <strong className="font-semibold text-slate-700 dark:text-slate-200">
                  upload gambar otomatis
                </strong>{' '}
                (dari file Excel, lampiran foto, URL, atau foto kategori) saat impor berjalan.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            aria-label="Tutup dialog impor Excel"
            className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 cursor-pointer dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live Progress */}
        <OperationProgressBar
          active={importing}
          label={importLabel}
          progress={importProgress}
          tone="mint"
          variant="inline"
        />

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Target Table & Template Row */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-1.5">
              <label
                htmlFor="excel-target-category"
                className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300"
              >
                <Table2 className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                <span>Tabel Tujuan Impor</span>
              </label>
              <select
                id="excel-target-category"
                disabled={importing}
                value={targetCategoryId}
                onChange={(e) => {
                  const next = e.target.value as 'all' | DeviceCategoryId;
                  setTargetCategoryId(next);
                  setForceTargetCategory(next !== 'all');
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {(!isRestrictedCategoryMode || creatableCategories.length > 1) && (
                  <option value="all">
                    Semua Tabel (Deteksi Kategori Otomatis dari Kolom Nama Barang)
                  </option>
                )}
                {creatableCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    Tabel {cat.qrPrefix} · {cat.shortTitle}
                  </option>
                ))}
              </select>

              {activeTargetCategory && (
                <label className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    disabled={importing}
                    checked={forceTargetCategory}
                    onChange={(e) => setForceTargetCategory(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                  />
                  <span>
                    Tetapkan semua baris Excel ke tabel{' '}
                    <strong>{activeTargetCategory.shortTitle}</strong> (kolom Nama Barang opsional)
                  </span>
                </label>
              )}
            </div>

            <div className="flex flex-col justify-between gap-2 lg:col-span-5 lg:items-end">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 lg:text-right">
                Belum punya format file? Unduh template Excel yang sudah disesuaikan kolomnya.
              </p>
              <button
                type="button"
                disabled={importing}
                onClick={handleDownloadTemplate}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap cursor-pointer dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950/80"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {activeTargetCategory
                    ? `Unduh Template ${activeTargetCategory.qrPrefix} (.xlsx)`
                    : 'Unduh Template Semua Tabel (.xlsx)'}
                </span>
              </button>
            </div>
          </div>

          {/* File Dropzone (supports Excel + optional batch images) */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!importing) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`relative rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
              isDragging
                ? 'border-emerald-500 bg-emerald-50/60 dark:border-emerald-400 dark:bg-emerald-950/30'
                : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/30 dark:hover:border-slate-600'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".xlsx,.xls,.csv,.ods,image/*"
              onChange={handleFileInputChange}
              className="hidden"
            />
            <input
              ref={imageInputRef}
              type="file"
              multiple
              accept="image/*"
              onChange={handleImageInputChange}
              className="hidden"
            />

            {!workbook ? (
              <div className="flex flex-col items-center gap-2">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <Upload className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {parsingFile
                      ? 'Membaca file Excel & mengekstrak gambar...'
                      : 'Tarik & lepas file Excel ke sini, atau pilih file'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Maksimal 10 MB · hingga 2.000 baris (.xlsx, .xls, .csv) · Gambar di dalam Excel atau lampiran otomatis diunggah saat impor
                  </p>
                </div>
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={parsingFile || importing}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>Pilih File Excel</span>
                  </button>
                  <button
                    type="button"
                    disabled={parsingFile || importing}
                    onClick={() => imageInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>
                      Lampirkan Foto Opsional
                      {attachedImages.length > 0 ? ` (${attachedImages.length})` : ''}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-left">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <FileSpreadsheet className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                      {workbook.fileName}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      {formatBytes(workbook.fileSizeBytes)} · {workbook.sheets.length} sheet ·{' '}
                      {stats.total} baris data
                      {workbook.embeddedImageCount > 0
                        ? ` · ${workbook.embeddedImageCount} gambar tertanam`
                        : ''}
                      {attachedImages.length > 0
                        ? ` · ${attachedImages.length} file foto dilampirkan`
                        : ''}
                      {activeSheet?.truncatedRows ? ' (dibatasi 2.000 baris)' : ''}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={importing || parsingFile}
                    onClick={() => imageInputRef.current?.click()}
                    title="Lampirkan file foto (cocokkan otomatis via nama file / SN / Kode, atau biarkan foto kategori otomatis)"
                    className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>
                      Foto Lampiran
                      {attachedImages.length > 0 ? ` (${attachedImages.length})` : ''}
                    </span>
                  </button>
                  {attachedImages.length > 0 && (
                    <button
                      type="button"
                      disabled={importing}
                      onClick={handleClearAttachedImages}
                      title="Hapus file foto lampiran"
                      className="inline-flex h-8 items-center gap-1 rounded-xl border border-rose-200 bg-white px-2.5 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50 cursor-pointer dark:border-rose-900/60 dark:bg-slate-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={importing || parsingFile}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Ganti File</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {parseError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Import Completion Summary */}
          {importSummary && (
            <div
              className={`rounded-xl border px-4 py-3.5 text-xs ${
                importSummary.failed > 0 && importSummary.created + importSummary.updated === 0
                  ? 'border-rose-200 bg-rose-50/80 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-100'
                  : 'border-emerald-200 bg-emerald-50/80 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-100'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Ringkasan Hasil Impor Excel</span>
                </div>
                <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] font-semibold tabular-nums">
                  <span>Ditambah: {importSummary.created}</span>
                  <span>Diperbarui: {importSummary.updated}</span>
                  <span>Dilewati: {importSummary.skipped}</span>
                  <span className={importSummary.failed > 0 ? 'text-rose-600 dark:text-rose-400' : ''}>
                    Gagal: {importSummary.failed}
                  </span>
                </div>
              </div>
              {importSummary.errors.length > 0 && (
                <div className="mt-2.5 max-h-32 overflow-y-auto rounded-lg border border-rose-200/80 bg-white/80 p-2.5 text-[11px] text-rose-700 dark:border-rose-900/50 dark:bg-slate-900/70 dark:text-rose-300 space-y-1">
                  {importSummary.errors.map((err) => (
                    <p key={`${err.rowNumber}-${err.sn}`}>
                      <span className="font-mono font-semibold">Baris {err.rowNumber}</span>{' '}
                      (SN: <span className="font-mono">{err.sn}</span>): {err.message}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Sheet & Options + Mapping + Preview */}
          {workbook && activeSheet && (
            <>
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-4">
                {workbook.sheets.length > 1 && (
                  <div className="space-y-1">
                    <label
                      htmlFor="excel-sheet-select"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                    >
                      Pilih Sheet Excel
                    </label>
                    <select
                      id="excel-sheet-select"
                      disabled={importing}
                      value={selectedSheetIndex}
                      onChange={(e) => setSelectedSheetIndex(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      {workbook.sheets.map((sh, idx) => (
                        <option key={sh.name} value={idx}>
                          {sh.name} ({Math.max(0, sh.rows.length - (hasHeaderRow ? 1 : 0))} baris)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-1">
                  <label
                    htmlFor="excel-duplicate-mode"
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Jika SN Sudah Terdaftar
                  </label>
                  <select
                    id="excel-duplicate-mode"
                    disabled={importing || !canEdit}
                    value={canEdit ? duplicateMode : 'skip'}
                    onChange={(e) =>
                      setDuplicateMode(e.target.value as DuplicateImportMode)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="skip">Lewati Data Duplikat</option>
                    {canEdit && (
                      <option value="update">Perbarui Data Lama</option>
                    )}
                  </select>
                </div>

                <div className="flex flex-col justify-center gap-2 sm:col-span-2 lg:col-span-2">
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      disabled={importing}
                      checked={hasHeaderRow}
                      onChange={(e) => setHasHeaderRow(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                    />
                    <span>Baris pertama sheet adalah nama kolom (Header)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      disabled={importing}
                      checked={autoUploadImagesOnImport}
                      onChange={(e) => setAutoUploadImagesOnImport(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600"
                    />
                    <span>
                      Upload gambar otomatis saat impor data (terima foto Excel, lampiran, atau foto kategori)
                    </span>
                  </label>
                </div>
              </div>

              {/* Column Mapping Collapsible */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setMappingOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800/50 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                    <span>Pemetaan Kolom Excel ke Kolom Aplikasi</span>
                    <span className="font-mono text-[11px] font-normal text-slate-500 tabular-nums dark:text-slate-400">
                      (
                      {
                        Object.values(effectiveMapping).filter((v) => v !== null)
                          .length
                      }
                      /{EXCEL_IMPORT_FIELDS.length} terpetakan)
                    </span>
                  </span>
                  {mappingOpen ? (
                    <ChevronUp className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  )}
                </button>

                {mappingOpen && (
                  <div className="grid grid-cols-1 gap-2.5 border-t border-slate-100 p-3.5 dark:border-slate-800 sm:grid-cols-2 lg:grid-cols-3">
                    {EXCEL_IMPORT_FIELDS.map((field) => {
                      const mappedCol = effectiveMapping[field.key];
                      return (
                        <div
                          key={field.key}
                          className="rounded-lg border border-slate-200/80 bg-slate-50/50 p-2.5 dark:border-slate-800 dark:bg-slate-800/40"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                              {field.label}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {field.requiredHint}
                            </span>
                          </div>
                          <select
                            disabled={importing}
                            value={mappedCol === null ? '' : String(mappedCol)}
                            onChange={(e) =>
                              handleUpdateFieldMapping(field.key, e.target.value)
                            }
                            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          >
                            <option value="">-- Tidak Dipetakan --</option>
                            {headerLabels.map((h, idx) => (
                              <option key={`${h}-${idx}`} value={idx}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Validation Stats & Filter Tabs */}
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-800 dark:bg-slate-800/50">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      Total Baris
                    </span>
                    <p className="font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                      {stats.total}
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3 py-1.5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-300">
                      Siap Ditambah
                    </span>
                    <p className="font-mono text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-300">
                      {stats.createCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-sky-200/80 bg-sky-50/60 px-3 py-1.5 dark:border-sky-900/50 dark:bg-sky-950/30">
                    <span className="text-[10px] text-sky-700 dark:text-sky-300">
                      Foto Otomatis
                    </span>
                    <p className="font-mono text-sm font-bold text-sky-700 tabular-nums dark:text-sky-300">
                      {stats.autoPhotoCount}
                    </p>
                  </div>
                  {stats.duplicateCount > 0 && (
                    <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 px-3 py-1.5 dark:border-amber-900/50 dark:bg-amber-950/30">
                      <span className="text-[10px] text-amber-700 dark:text-amber-300">
                        {duplicateMode === 'update' && canEdit
                          ? 'Siap Diperbarui'
                          : 'Duplikat Dilewati'}
                      </span>
                      <p className="font-mono text-sm font-bold text-amber-700 tabular-nums dark:text-amber-300">
                        {stats.duplicateCount}
                      </p>
                    </div>
                  )}
                  {stats.invalidCount > 0 && (
                    <div className="rounded-xl border border-rose-200/80 bg-rose-50/60 px-3 py-1.5 dark:border-rose-900/50 dark:bg-rose-950/30">
                      <span className="text-[10px] text-rose-700 dark:text-rose-300">
                        Tidak Valid
                      </span>
                      <p className="font-mono text-sm font-bold text-rose-700 tabular-nums dark:text-rose-300">
                        {stats.invalidCount}
                      </p>
                    </div>
                  )}
                </div>

                <div
                  role="tablist"
                  aria-label="Filter baris pratinjau Excel"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {(
                    [
                      { id: 'all', label: `Semua (${stats.total})` },
                      { id: 'ready', label: `Siap Impor (${stats.readyTotal})` },
                      {
                        id: 'issues',
                        label: `Catatan (${stats.invalidCount + stats.skippedCount})`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={previewFilter === tab.id}
                      onClick={() => setPreviewFilter(tab.id)}
                      className={`rounded-lg px-2.5 py-1 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        previewFilter === tab.id
                          ? 'bg-white text-blue-700 shadow-2xs dark:bg-slate-900 dark:text-sky-300'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Preview Table */}
              <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="max-h-72 overflow-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                      <tr>
                        <th className="px-3 py-2.5 w-14">Baris</th>
                        <th className="px-3 py-2.5 w-36">Validasi</th>
                        <th className="px-3 py-2.5 w-36">Foto Otomatis</th>
                        <th className="px-3 py-2.5">Tabel Kategori</th>
                        <th className="px-3 py-2.5">Nama &amp; Model</th>
                        <th className="px-3 py-2.5">SN &amp; Kode / ID / Net</th>
                        <th className="px-3 py-2.5">Status &amp; Pengguna</th>
                        <th className="px-3 py-2.5">Tanggal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredCandidates.length === 0 ? (
                        <tr>
                          <td
                            colSpan={8}
                            className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                          >
                            Tidak ada baris yang cocok dengan filter ini.
                          </td>
                        </tr>
                      ) : (
                        filteredCandidates.slice(0, 300).map((row) => {
                          const visual = row.matchedCategoryId
                            ? resolveDeviceCategoryVisual(
                                row.matchedCategoryId,
                                categoryRecords,
                              )
                            : null;
                          const CategoryIcon = visual?.Icon ?? FolderKanban;

                          return (
                            <tr
                              key={row.rowNumber}
                              className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                            >
                              <td className="px-3 py-2 font-mono text-[11px] text-slate-500 tabular-nums">
                                #{row.rowNumber}
                              </td>
                              <td className="px-3 py-2">
                                {row.status === 'create' ? (
                                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                                    <Check className="h-3.5 w-3.5" />
                                    <span>Tambah Baru</span>
                                  </span>
                                ) : row.status === 'duplicate' ? (
                                  <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                                    <Layers className="h-3.5 w-3.5" />
                                    <span>
                                      {duplicateMode === 'update' && canEdit
                                        ? 'Perbarui'
                                        : 'Duplikat'}
                                    </span>
                                  </span>
                                ) : (
                                  <div>
                                    <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                                      <AlertCircle className="h-3.5 w-3.5" />
                                      <span>Tidak Valid</span>
                                    </span>
                                    {row.reasons.length > 0 && (
                                      <p className="mt-0.5 text-[10px] leading-snug text-rose-600 dark:text-rose-400">
                                        {row.reasons.join(' · ')}
                                      </p>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                <div className="flex items-center gap-2">
                                  {row.photoPreviewUrl ? (
                                    <img
                                      src={row.photoPreviewUrl}
                                      alt={row.payload.namaBarang || 'Foto barang'}
                                      className="h-8 w-8 shrink-0 rounded-md border border-slate-200 object-cover dark:border-slate-700"
                                    />
                                  ) : (
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800">
                                      <ImageIcon className="h-3.5 w-3.5" />
                                    </span>
                                  )}
                                  <span className="truncate text-[10px] font-medium text-slate-600 dark:text-slate-300 max-w-[92px]">
                                    {row.photoSourceLabel}
                                  </span>
                                </div>
                              </td>
                              <td className="px-3 py-2">
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200">
                                  <CategoryIcon className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                                  <span>{row.matchedCategoryLabel}</span>
                                </span>
                              </td>
                              <td className="px-3 py-2">
                                <p className="font-medium text-slate-900 dark:text-white">
                                  {row.payload.namaBarang || '—'}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {row.payload.modelBarang || '—'}
                                </p>
                              </td>
                              <td className="px-3 py-2 font-mono text-[11px]">
                                <p className="font-semibold text-slate-800 dark:text-slate-200">
                                  {row.payload.snBarang || '—'}
                                </p>
                                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                  {[
                                    row.payload.kodeBarang &&
                                      `Kode: ${row.payload.kodeBarang}`,
                                    row.payload.idRadio &&
                                      `ID: ${row.payload.idRadio}`,
                                    row.payload.ipAddress &&
                                      `IP: ${row.payload.ipAddress}`,
                                    row.payload.noSimCard &&
                                      `SIM: ${row.payload.noSimCard}`,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ') || '—'}
                                </p>
                              </td>
                              <td className="px-3 py-2">
                                <StatusIndicator status={row.payload.statusBarang} />
                                {(row.payload.pengguna || row.payload.lokasiBarang) && (
                                  <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                                    {[row.payload.pengguna, row.payload.lokasiBarang]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </p>
                                )}
                              </td>
                              <td className="px-3 py-2 font-mono text-[11px] text-slate-600 tabular-nums dark:text-slate-300">
                                {row.payload.tanggal}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                {filteredCandidates.length > 300 && (
                  <div className="border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                    Menampilkan 300 dari {filteredCandidates.length} baris pada pratinjau (seluruh baris valid tetap akan diimpor).
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-200/80 bg-slate-50/70 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900/80">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {workbook
              ? `${stats.readyTotal} baris siap masuk ke database Inventa (gambar otomatis diunggah saat impor)${
                  stats.invalidCount > 0
                    ? ` · ${stats.invalidCount} baris bermasalah dilewati`
                    : ''
                }.`
              : 'Pilih file Excel untuk memvalidasi baris sebelum masuk ke tabel Data Barang.'}
          </p>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={importing}
              onClick={onClose}
              className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {importSummary ? 'Tutup' : 'Batal'}
            </button>

            <button
              type="button"
              disabled={importing || !workbook || stats.readyTotal === 0}
              onClick={() => void handleStartImport()}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>
                {importing
                  ? `Mengimpor (${importProgress}%)...`
                  : `Impor ${stats.readyTotal} Baris ke Tabel`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
