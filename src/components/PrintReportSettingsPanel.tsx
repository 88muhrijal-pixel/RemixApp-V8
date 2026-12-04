import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowUpDown,
  Building2,
  Check,
  Download,
  Eye,
  FileSpreadsheet,
  ImagePlus,
  LayoutTemplate,
  PenTool,
  Printer,
  QrCode,
  RotateCcw,
  Save,
  Shield,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { BrandLogoMark } from './BrandLogo';
import { useNotification } from './NotificationProvider';
import { PortalSelectMenu, PrintPaperMenu } from './TableMenuControls';
import type { PrintPaperSize } from './PrintReportView';
import {
  DEFAULT_LETTERHEAD_CONFIG,
  normalizeLetterheadConfig,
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
import {
  handleUppercaseCompositionEnd,
  handleUppercaseInput,
  toUppercaseText,
} from '../utils/textCase';
import { compressLogoToDataUrl } from '../utils/imageUtils';

type PrintSettingsSubTab =
  | 'tampilan'
  | 'halaman'
  | 'kop'
  | 'label'
  | 'penandatangan';

interface PrintReportSettingsPanelProps {
  letterheadConfig: CompanyLetterheadConfig;
  loadingLetterheadConfig?: boolean;
  onSaveLetterheadConfig: (next: CompanyLetterheadConfig) => Promise<void>;
  printPaperSize: PrintPaperSize;
  onChangePrintPaperSize: (size: PrintPaperSize) => void;
  qrZipStyle: QrZipImageStyle;
  onChangeQrZipStyle: (style: QrZipImageStyle) => void;
  currentDisplayName: string;
}

export function PrintReportSettingsPanel({
  letterheadConfig,
  loadingLetterheadConfig = false,
  onSaveLetterheadConfig,
  printPaperSize,
  onChangePrintPaperSize,
  qrZipStyle,
  onChangeQrZipStyle,
  currentDisplayName,
}: PrintReportSettingsPanelProps) {
  const { notifySuccess, notifyError } = useNotification();
  const [subTab, setSubTab] = useState<PrintSettingsSubTab>('tampilan');
  const [draft, setDraft] = useState<CompanyLetterheadConfig>(() =>
    normalizeLetterheadConfig(letterheadConfig),
  );
  const [saving, setSaving] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const configImportInputRef = useRef<HTMLInputElement | null>(null);

  const normalizedSaved = useMemo(
    () => normalizeLetterheadConfig(letterheadConfig),
    [letterheadConfig],
  );

  useEffect(() => {
    setDraft(normalizedSaved);
  }, [normalizedSaved]);

  const hasChanges = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(normalizedSaved),
    [draft, normalizedSaved],
  );

  const updateDraft = (patch: Partial<CompanyLetterheadConfig>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveLetterheadConfig(normalizeLetterheadConfig(draft));
    } catch (err) {
      if (
        !(
          err &&
          typeof err === 'object' &&
          '_alreadyNotified' in err &&
          (err as { _alreadyNotified?: boolean })._alreadyNotified
        )
      ) {
        notifyError(
          'Gagal Menyimpan Format Cetak',
          err instanceof Error && err.message.trim()
            ? err.message
            : 'Terjadi kendala yang tidak terduga saat menyimpan pengaturan cetak & laporan.',
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDiscardDraft = () => {
    setDraft(normalizedSaved);
    notifySuccess('Draft Direset', 'Perubahan dikembalikan ke pengaturan tersimpan.');
  };

  const handleResetDefaults = () => {
    setDraft({ ...DEFAULT_LETTERHEAD_CONFIG });
    notifySuccess(
      'Setelan Default Dimuat',
      'Klik "Simpan Format Cetak & Laporan" untuk menerapkan secara global.',
    );
  };

  const applyPrintPreset = (preset: 'resmi' | 'hemat' | 'audit' | 'monokrom') => {
    if (preset === 'resmi') {
      updateDraft({
        printMarginPreset: 'normal',
        printColorTheme: 'blue',
        tableBorderStyle: 'grid',
        showZebraStripes: true,
        repeatTableHeader: true,
        reportDensity: 'normal',
        fontScale: 'md',
        showKopSurat: true,
        showDocMetadata: true,
        showExecutiveSummary: true,
        showSummaryMatrix: true,
        showPicDistribution: true,
        showDetailTable: true,
        showExceptionsAppendix: true,
        showDocumentFooter: true,
        signatureLayout: 'two',
        signatureSpaceSize: 'normal',
      });
      notifySuccess('Preset Diterapkan', 'Preset "Laporan Resmi Lengkap" dimuat ke draft.');
    } else if (preset === 'hemat') {
      updateDraft({
        printMarginPreset: 'narrow',
        printColorTheme: 'slate',
        tableBorderStyle: 'horizontal',
        showZebraStripes: false,
        reportDensity: 'compact',
        fontScale: 'sm',
        showExecutiveSummary: false,
        showPicDistribution: false,
        showPhotoColumn: false,
        showQrColumn: false,
        signatureLayout: 'right-only',
        signatureSpaceSize: 'compact',
      });
      notifySuccess('Preset Diterapkan', 'Preset "Ringkas Hemat Kertas" dimuat ke draft.');
    } else if (preset === 'audit') {
      updateDraft({
        printMarginPreset: 'normal',
        printColorTheme: 'blue',
        tableBorderStyle: 'grid',
        showZebraStripes: true,
        repeatTableHeader: true,
        reportDensity: 'normal',
        showKopSurat: true,
        showDocMetadata: true,
        showExecutiveSummary: true,
        showSummaryMatrix: true,
        showPicDistribution: true,
        showDetailTable: true,
        showExceptionsAppendix: true,
        showItemNotesInTable: true,
        showDocumentFooter: true,
        signatureLayout: 'three',
        signatureSpaceSize: 'tall',
        showSignerDocRef: true,
      });
      notifySuccess('Preset Diterapkan', 'Preset "Siap Audit & 3 TTD" dimuat ke draft.');
    } else {
      updateDraft({
        printColorTheme: 'mono',
        tableBorderStyle: 'grid',
        showZebraStripes: false,
      });
      notifySuccess('Preset Diterapkan', 'Preset "Monokrom Hitam-Putih" dimuat ke draft.');
    }
  };

  const handleKopLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notifyError('Format Tidak Valid', 'Pilih file gambar PNG, JPG, WebP, atau SVG.');
      return;
    }
    try {
      const dataUrl = await compressLogoToDataUrl(file, 340000);
      updateDraft({ kopLogoDataUrl: dataUrl, showKopLogo: true, showKopSurat: true });
      notifySuccess(
        'Logo Diperbarui',
        'Logo kop surat otomatis disesuaikan ukurannya (maks 2 MB) ke draft. Klik Simpan untuk menerapkan ke server.',
      );
    } catch (err) {
      notifyError(
        'Gagal Memuat Logo',
        err instanceof Error ? err.message : 'File logo tidak dapat diproses.',
      );
    }
  };

  const handleExportPrintConfigJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const now = new Date();
    const localDateSlug = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    a.download = `pengaturan-print-inventa-${localDateSlug}.json`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
    notifySuccess('Profil Diunduh', 'File JSON pengaturan cetak berhasil diunduh.');
  };

  const handleImportPrintConfigJson = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (parsed && typeof parsed === 'object' && 'companyName' in parsed) {
          setDraft(normalizeLetterheadConfig(parsed));
          notifySuccess(
            'Profil Dimuat',
            'Konfigurasi JSON berhasil dimuat ke draft. Klik Simpan untuk menerbitkan ke semua user.',
          );
        } else {
          notifyError('Format Tidak Valid', 'File JSON bukan profil pengaturan cetak.');
        }
      } catch {
        notifyError('Gagal Membaca File', 'Pastikan file JSON valid.');
      }
    };
    reader.readAsText(file);
  };

  const showKopSurat = draft.showKopSurat !== false;
  const showKopLogo = draft.showKopLogo !== false;
  const kopAlignment: PrintKopAlignment = draft.kopAlignment ?? 'left';
  const showDocMetadata = draft.showDocMetadata !== false;
  const showReportTitleHeader = draft.showReportTitleHeader !== false;
  const showExecutiveSummary = draft.showExecutiveSummary !== false;
  const includeSummaryMatrix = draft.showSummaryMatrix !== false;
  const includePicDistribution = draft.showPicDistribution !== false;
  const showDetailTable = draft.showDetailTable !== false;
  const includeExceptionsAppendix = draft.showExceptionsAppendix !== false;
  const showDocumentFooter = draft.showDocumentFooter !== false;
  const showPdfPageNumbers = draft.showPdfPageNumbers !== false;

  const showNoColumn = draft.showNoColumn !== false;
  const showPhotoColumn = draft.showPhotoColumn !== false;
  const showKodeBarangColumn = draft.showKodeBarangColumn !== false;
  const showModelColumn = draft.showModelColumn !== false;
  const showCategoryColumn = draft.showCategoryColumn !== false;
  const showSnColumn = draft.showSnColumn !== false;
  const showPicColumn = draft.showPicColumn !== false;
  const showDateColumn = draft.showDateColumn !== false;
  const showStatusColumn = draft.showStatusColumn !== false;
  const showItemNotesInTable = draft.showItemNotesInTable !== false;
  const showQrColumn = draft.showQrColumn !== false;

  const printMarginPreset: PrintMarginPreset = draft.printMarginPreset ?? 'normal';
  const printColorTheme: PrintColorTheme = draft.printColorTheme ?? 'blue';
  const tableBorderStyle: PrintTableBorderStyle = draft.tableBorderStyle ?? 'grid';
  const showZebraStripes = draft.showZebraStripes !== false;
  const repeatTableHeader = draft.repeatTableHeader !== false;
  const printSortBy: PrintSortOption = draft.printSortBy ?? 'default';

  const reportDensity: PrintReportDensity = draft.reportDensity ?? 'normal';
  const fontScale: PrintFontScale = draft.fontScale ?? 'md';
  const tableQrSize = draft.tableQrSize ?? 30;
  const labelQrSize = draft.labelQrSize ?? 70;
  const showLabelHeader = draft.showLabelHeader !== false;
  const labelGridColumns: PrintLabelColumns = draft.labelGridColumns ?? 3;
  const labelBorderStyle: PrintLabelBorderStyle = draft.labelBorderStyle ?? 'dashed';
  const labelShowCompanyName = Boolean(draft.labelShowCompanyName);
  const labelShowKode = draft.labelShowKode !== false;
  const labelShowModel = draft.labelShowModel !== false;
  const labelShowSn = draft.labelShowSn !== false;
  const labelShowStatus = Boolean(draft.labelShowStatus);
  const labelShowPicDate = draft.labelShowPicDate !== false;

  const signatureLayout: PrintSignatureLayout = draft.signatureLayout ?? 'two';
  const signatureSpaceSize: PrintSignatureSpace = draft.signatureSpaceSize ?? 'normal';
  const showSignatureDate = draft.showSignatureDate !== false;
  const showSignerDocRef = draft.showSignerDocRef !== false;

  const activeSectionsCount = [
    showKopSurat,
    showDocMetadata,
    showReportTitleHeader,
    showExecutiveSummary,
    includeSummaryMatrix,
    includePicDistribution,
    showDetailTable,
    includeExceptionsAppendix,
    showDocumentFooter,
  ].filter(Boolean).length;

  const activeColumnsCount = [
    showNoColumn,
    showPhotoColumn,
    showKodeBarangColumn,
    showModelColumn,
    showCategoryColumn,
    showSnColumn,
    showPicColumn,
    showDateColumn,
    showStatusColumn,
    showItemNotesInTable,
    showQrColumn,
  ].filter(Boolean).length;

  const previewThemeColors =
    printColorTheme === 'mono'
      ? { accent: '#111827', softBg: '#f8fafc', border: '#111827' }
      : printColorTheme === 'slate'
        ? { accent: '#1e293b', softBg: '#f1f5f9', border: '#334155' }
        : printColorTheme === 'emerald'
          ? { accent: '#047857', softBg: '#ecfdf5', border: '#059669' }
          : { accent: '#367fa9', softBg: '#f0f7fc', border: '#3c8dbc' };

  return (
    <div className="space-y-6">
      <input
        ref={logoInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        onChange={handleKopLogoUpload}
        className="hidden"
      />
      <input
        ref={configImportInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleImportPrintConfigJson}
        className="hidden"
      />

      {/* Top Master Header Bar */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 @[880px]/main:flex-row @[880px]/main:items-center @[880px]/main:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300">
                <Shield className="h-3 w-3" />
                <span>Kontrol Terpusat Admin Utama</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <FileSpreadsheet className="h-3 w-3 text-blue-600 dark:text-sky-400" />
                <span>{activeSectionsCount}/9 bagian · {activeColumnsCount}/11 kolom</span>
              </span>
              {hasChanges && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-sky-300">
                  Perubahan belum disimpan ke server
                </span>
              )}
              {loadingLetterheadConfig && (
                <span className="text-[11px] text-slate-400">Menyinkronkan...</span>
              )}
            </div>
            <h2 className="mt-2 font-display text-base font-semibold text-slate-900 dark:text-white">
              Pengaturan Format Laporan, Kop Surat &amp; View Print Global
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Seluruh tampilan Laporan Resmi, PDF, Label QR, Kop Surat, dan Tanda Tangan disinkronkan otomatis ke semua akun pengguna lain tanpa perlu diatur ulang.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportPrintConfigJson}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Ekspor JSON</span>
            </button>
            <button
              type="button"
              onClick={() => configImportInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Impor JSON</span>
            </button>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Default</span>
            </button>
            {hasChanges && (
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <span>Batal</span>
              </button>
            )}
            <button
              type="button"
              disabled={saving || loadingLetterheadConfig}
              onClick={handleSave}
              className={`inline-flex h-9 items-center gap-2 rounded-xl px-4 text-xs font-semibold shadow-xs transition-colors whitespace-nowrap cursor-pointer ${
                hasChanges
                  ? 'bg-blue-600 text-white hover:bg-blue-700'
                  : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500'
              } disabled:opacity-60`}
            >
              {saving ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  <span>{hasChanges ? 'Simpan Format Global' : 'Simpan / Sinkronkan Global'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Editor Container */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        {/* Sub-Tabs & Presets Row */}
        <div className="mb-4 flex flex-col gap-3 border-b border-slate-200/80 pb-4 xl:flex-row xl:items-center xl:justify-between dark:border-slate-800">
          <div
            role="tablist"
            aria-label="Kategori pengaturan cetak dan laporan"
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 shadow-2xs dark:border-slate-700/80 dark:bg-slate-800/90"
          >
            {[
              { id: 'tampilan' as const, label: 'Tampilan & Kolom', icon: Eye },
              { id: 'halaman' as const, label: 'Kertas, Margin & Gaya', icon: LayoutTemplate },
              { id: 'kop' as const, label: 'Kop, Logo & Catatan', icon: Building2 },
              { id: 'label' as const, label: 'Label QR', icon: QrCode },
              { id: 'penandatangan' as const, label: 'Tanda Tangan', icon: PenTool },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                      : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Sparkles className="h-3 w-3 text-blue-600 dark:text-sky-400" />
              Preset:
            </span>
            {[
              { id: 'resmi' as const, label: 'Resmi Lengkap' },
              { id: 'hemat' as const, label: 'Hemat Kertas' },
              { id: 'audit' as const, label: 'Audit (3 TTD)' },
              { id: 'monokrom' as const, label: 'Monokrom' },
            ].map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPrintPreset(preset.id)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* TAB 1: TAMPILAN & KOLOM */}
        {subTab === 'tampilan' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 lg:col-span-5">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Bagian Dokumen Laporan
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Tentukan bagian halaman yang tampil saat user lain mencetak atau mengunduh PDF.
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {[
                  { key: 'showKopSurat', label: 'Kop Surat Instansi', val: showKopSurat },
                  { key: 'showDocMetadata', label: 'Metadata & No. Dokumen', val: showDocMetadata },
                  { key: 'showReportTitleHeader', label: 'Judul & Subjudul Laporan', val: showReportTitleHeader },
                  { key: 'showExecutiveSummary', label: 'Kartu KPI Ringkasan', val: showExecutiveSummary },
                  { key: 'showSummaryMatrix', label: 'Matriks per Kategori', val: includeSummaryMatrix },
                  { key: 'showPicDistribution', label: 'Distribusi Penanggung Jawab', val: includePicDistribution },
                  { key: 'showDetailTable', label: 'Tabel Rincian Unit Barang', val: showDetailTable },
                  { key: 'showExceptionsAppendix', label: 'Lampiran Kondisi Khusus', val: includeExceptionsAppendix },
                  { key: 'showDocumentFooter', label: 'Footer & Catatan Kaki', val: showDocumentFooter },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition-colors ${
                      opt.val
                        ? 'border-blue-200 bg-white text-slate-800 dark:border-blue-800/60 dark:bg-slate-900 dark:text-slate-100'
                        : 'border-slate-200 bg-slate-100/60 text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <input
                      type="checkbox"
                      checked={opt.val}
                      onChange={(e) => updateDraft({ [opt.key]: e.target.checked })}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 lg:col-span-4">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Kolom Tabel Rincian Aset
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Sesuaikan kolom tabel untuk layar print dan ekspor PDF otomatis.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {[
                  { key: 'showNoColumn', label: 'Nomor (No)', val: showNoColumn },
                  { key: 'showPhotoColumn', label: 'Foto Unit', val: showPhotoColumn },
                  { key: 'showKodeBarangColumn', label: 'Kode Barang', val: showKodeBarangColumn },
                  { key: 'showModelColumn', label: 'Model / Merk', val: showModelColumn },
                  { key: 'showCategoryColumn', label: 'Kategori', val: showCategoryColumn },
                  { key: 'showSnColumn', label: 'Serial Number', val: showSnColumn },
                  { key: 'showPicColumn', label: 'PIC / Pengguna', val: showPicColumn },
                  { key: 'showDateColumn', label: 'Tanggal Input', val: showDateColumn },
                  { key: 'showStatusColumn', label: 'Status Kondisi', val: showStatusColumn },
                  { key: 'showItemNotesInTable', label: 'Catatan Status', val: showItemNotesInTable },
                  { key: 'showQrColumn', label: 'QR Code Unit', val: showQrColumn },
                ].map((col) => (
                  <label
                    key={col.key}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition-colors ${
                      col.val
                        ? 'border-blue-200 bg-white text-slate-800 dark:border-blue-800/60 dark:bg-slate-900 dark:text-slate-100'
                        : 'border-slate-200 bg-slate-100/60 text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400'
                    }`}
                  >
                    <span>{col.label}</span>
                    <input
                      type="checkbox"
                      checked={col.val}
                      onChange={(e) => updateDraft({ [col.key]: e.target.checked })}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 lg:col-span-3 space-y-4">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Kerapatan &amp; Ukuran Huruf
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'normal' as PrintReportDensity, label: 'Standar' },
                    { id: 'compact' as PrintReportDensity, label: 'Padat' },
                  ].map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => updateDraft({ reportDensity: d.id })}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                        reportDensity === d.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Skala Ukuran Teks
                </p>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'sm' as PrintFontScale, label: 'Kecil' },
                    { id: 'md' as PrintFontScale, label: 'Sedang' },
                    { id: 'lg' as PrintFontScale, label: 'Besar' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => updateDraft({ fontScale: f.id })}
                      className={`rounded-lg border px-2 py-1.5 text-xs font-medium cursor-pointer ${
                        fontScale === f.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Ukuran QR Tabel
                  </span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {tableQrSize}px
                  </span>
                </div>
                <input
                  type="range"
                  min={22}
                  max={52}
                  step={2}
                  value={tableQrSize}
                  onChange={(e) => updateDraft({ tableQrSize: Number(e.target.value) })}
                  className="mt-2 w-full accent-blue-600 cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: KERTAS, MARGIN & GAYA */}
        {subTab === 'halaman' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 lg:col-span-4 space-y-4">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Ukuran Kertas &amp; Orientasi Aktif
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Pilih format kertas default untuk pratinjau &amp; pencetakan.
                </p>
                <div className="mt-2.5">
                  <PrintPaperMenu
                    value={printPaperSize}
                    onChange={onChangePrintPaperSize}
                    includeThermal={true}
                    heightClass="h-9"
                  />
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Margin Halaman Cetak (A4)
                </p>
                <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'narrow' as PrintMarginPreset, label: 'Sempit', sub: '6-8mm' },
                    { id: 'normal' as PrintMarginPreset, label: 'Standar', sub: '10-12mm' },
                    { id: 'wide' as PrintMarginPreset, label: 'Lebar', sub: '16-18mm' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => updateDraft({ printMarginPreset: m.id })}
                      className={`rounded-lg border p-2 text-center cursor-pointer ${
                        printMarginPreset === m.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-300'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      <div className="text-xs font-semibold">{m.label}</div>
                      <div className="font-mono text-[10px] opacity-75">{m.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 lg:col-span-4 space-y-4">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Tema Warna Laporan &amp; Header Tabel PDF
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {[
                    { id: 'blue' as PrintColorTheme, label: 'Biru Instansi', swatch: 'bg-[#367fa9]' },
                    { id: 'slate' as PrintColorTheme, label: 'Slate Klasik', swatch: 'bg-slate-800' },
                    { id: 'emerald' as PrintColorTheme, label: 'Hijau Emerald', swatch: 'bg-emerald-700' },
                    { id: 'mono' as PrintColorTheme, label: 'Monokrom B&W', swatch: 'bg-black' },
                  ].map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => updateDraft({ printColorTheme: theme.id })}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium cursor-pointer ${
                        printColorTheme === theme.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-300'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      <span className={`h-3.5 w-3.5 rounded-full shrink-0 ${theme.swatch}`} />
                      <span className="truncate">{theme.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Gaya Garis Tabel
                </p>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'grid' as PrintTableBorderStyle, label: 'Kotak Penuh (Grid)' },
                    { id: 'horizontal' as PrintTableBorderStyle, label: 'Garis Datar Minimal' },
                  ].map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => updateDraft({ tableBorderStyle: b.id })}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                        tableBorderStyle === b.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 lg:col-span-4 space-y-3">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Pengurutan &amp; Keterbacaan Tabel
              </p>

              <PortalSelectMenu
                ariaLabel="Urutkan baris tabel saat cetak"
                headerLabel="Urutan Data Cetak"
                leadingIcon={ArrowUpDown}
                size="sm"
                fullWidth
                value={printSortBy}
                onChange={(val) => updateDraft({ printSortBy: val as PrintSortOption })}
                options={[
                  { value: 'default', label: 'Urutan Default Inventaris' },
                  { value: 'kode_asc', label: 'Kode Barang (A-Z / Terkecil)' },
                  { value: 'name_asc', label: 'Nama Barang (A-Z)' },
                  { value: 'status_asc', label: 'Kelompok Status Kondisi' },
                  { value: 'pic_asc', label: 'Penanggung Jawab / PIC (A-Z)' },
                  { value: 'date_desc', label: 'Tanggal Input (Terbaru)' },
                  { value: 'date_asc', label: 'Tanggal Input (Terlama)' },
                ]}
              />

              <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer">
                <span>Warna baris selang-seling (Zebra)</span>
                <input
                  type="checkbox"
                  checked={showZebraStripes}
                  onChange={(e) => updateDraft({ showZebraStripes: e.target.checked })}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
              </label>

              <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer">
                <span>Ulangi header kolom di halaman baru</span>
                <input
                  type="checkbox"
                  checked={repeatTableHeader}
                  onChange={(e) => updateDraft({ repeatTableHeader: e.target.checked })}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
              </label>
            </div>
          </div>
        )}

        {/* TAB 3: KOP, LOGO & CATATAN */}
        {subTab === 'kop' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 lg:col-span-4 space-y-3">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Logo &amp; Posisi Kop Surat
              </p>

              <div className="flex items-center gap-3">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
                  {draft.kopLogoDataUrl ? (
                    <img
                      src={draft.kopLogoDataUrl}
                      alt="Preview Logo Kop"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <BrandLogoMark className="h-10 w-10" />
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/50 dark:text-sky-300 cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>Unggah Logo</span>
                  </button>
                  {draft.kopLogoDataUrl && (
                    <button
                      type="button"
                      onClick={() => updateDraft({ kopLogoDataUrl: '' })}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              </div>

              <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer">
                <span>Tampilkan Logo pada Kop Surat</span>
                <input
                  type="checkbox"
                  checked={showKopLogo}
                  onChange={(e) => updateDraft({ showKopLogo: e.target.checked })}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
              </label>

              <div>
                <p className="mb-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Perataan Kop Surat
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'left' as PrintKopAlignment, label: 'Rata Kiri' },
                    { id: 'center' as PrintKopAlignment, label: 'Rata Tengah' },
                  ].map((al) => (
                    <button
                      key={al.id}
                      type="button"
                      onClick={() => updateDraft({ kopAlignment: al.id })}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                        kopAlignment === al.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {al.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 lg:col-span-4 space-y-2.5">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Identitas Instansi &amp; Judul Dokumen
              </p>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Nama Instansi / Perusahaan
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={draft.companyName}
                  onChange={(e) =>
                    handleUppercaseInput(e, (val) => updateDraft({ companyName: val }))
                  }
                  onCompositionEnd={(e) =>
                    handleUppercaseCompositionEnd(e, (val) =>
                      updateDraft({ companyName: val }),
                    )
                  }
                  onBlur={() => updateDraft({ companyName: toUppercaseText(draft.companyName) })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Departemen / Divisi
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={draft.department}
                  onChange={(e) =>
                    handleUppercaseInput(e, (val) => updateDraft({ department: val }))
                  }
                  onCompositionEnd={(e) =>
                    handleUppercaseCompositionEnd(e, (val) =>
                      updateDraft({ department: val }),
                    )
                  }
                  onBlur={() => updateDraft({ department: toUppercaseText(draft.department) })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Alamat Instansi
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={draft.address}
                  onChange={(e) =>
                    handleUppercaseInput(e, (val) => updateDraft({ address: val }))
                  }
                  onCompositionEnd={(e) =>
                    handleUppercaseCompositionEnd(e, (val) =>
                      updateDraft({ address: val }),
                    )
                  }
                  onBlur={() => updateDraft({ address: toUppercaseText(draft.address) })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Kontak (Telepon / Email)
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={draft.contact}
                  onChange={(e) =>
                    handleUppercaseInput(e, (val) => updateDraft({ contact: val }))
                  }
                  onCompositionEnd={(e) =>
                    handleUppercaseCompositionEnd(e, (val) =>
                      updateDraft({ contact: val }),
                    )
                  }
                  onBlur={() => updateDraft({ contact: toUppercaseText(draft.contact) })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 lg:col-span-4 space-y-2.5">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Judul, Nomor Dokumen, Catatan &amp; Watermark
              </p>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Judul Utama Laporan
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={draft.reportTitle}
                  onChange={(e) =>
                    handleUppercaseInput(e, (val) => updateDraft({ reportTitle: val }))
                  }
                  onCompositionEnd={(e) =>
                    handleUppercaseCompositionEnd(e, (val) =>
                      updateDraft({ reportTitle: val }),
                    )
                  }
                  onBlur={() => updateDraft({ reportTitle: toUppercaseText(draft.reportTitle) })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Subjudul (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={draft.reportSubtitle ?? ''}
                    placeholder="CONTOH: SEMESTER I"
                    onChange={(e) =>
                      handleUppercaseInput(e, (val) =>
                        updateDraft({ reportSubtitle: val }),
                      )
                    }
                    onCompositionEnd={(e) =>
                      handleUppercaseCompositionEnd(e, (val) =>
                        updateDraft({ reportSubtitle: val }),
                      )
                    }
                    onBlur={() =>
                      updateDraft({
                        reportSubtitle: toUppercaseText(draft.reportSubtitle ?? ''),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    No. Dokumen Kustom
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={draft.customDocNumber ?? ''}
                    placeholder="OTOMATIS JIKA KOSONG"
                    onChange={(e) =>
                      handleUppercaseInput(e, (val) =>
                        updateDraft({ customDocNumber: val }),
                      )
                    }
                    onCompositionEnd={(e) =>
                      handleUppercaseCompositionEnd(e, (val) =>
                        updateDraft({ customDocNumber: val }),
                      )
                    }
                    onBlur={() =>
                      updateDraft({
                        customDocNumber: toUppercaseText(draft.customDocNumber ?? ''),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Catatan Kaki (Footer)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={draft.footerNoteText ?? ''}
                  placeholder="CONTOH: DOKUMEN RESMI INVENTARIS INTERNAL"
                  onChange={(e) =>
                    handleUppercaseInput(e, (val) => updateDraft({ footerNoteText: val }))
                  }
                  onCompositionEnd={(e) =>
                    handleUppercaseCompositionEnd(e, (val) =>
                      updateDraft({ footerNoteText: val }),
                    )
                  }
                  onBlur={() =>
                    updateDraft({
                      footerNoteText: toUppercaseText(draft.footerNoteText ?? ''),
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Teks Watermark
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={draft.watermarkText ?? ''}
                    placeholder="CONTOH: RAHASIA"
                    onChange={(e) =>
                      handleUppercaseInput(e, (val) => updateDraft({ watermarkText: val }))
                    }
                    onCompositionEnd={(e) =>
                      handleUppercaseCompositionEnd(e, (val) =>
                        updateDraft({ watermarkText: val }),
                      )
                    }
                    onBlur={() =>
                      updateDraft({
                        watermarkText: toUppercaseText(draft.watermarkText ?? ''),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <label className="mt-5 flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer">
                  <span>No. Halaman PDF</span>
                  <input
                    type="checkbox"
                    checked={showPdfPageNumbers}
                    onChange={(e) => updateDraft({ showPdfPageNumbers: e.target.checked })}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: LABEL QR */}
        {subTab === 'label' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 lg:col-span-4 space-y-3">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Grid &amp; Bingkai Lembar Label QR (A4)
              </p>

              <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer">
                <span>Tampilkan Header Lembar Label</span>
                <input
                  type="checkbox"
                  checked={showLabelHeader}
                  onChange={(e) => updateDraft({ showLabelHeader: e.target.checked })}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
              </label>

              <div>
                <p className="mb-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Jumlah Kolom per Baris (A4)
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {([2, 3, 4] as PrintLabelColumns[]).map((cols) => (
                    <button
                      key={cols}
                      type="button"
                      onClick={() => updateDraft({ labelGridColumns: cols })}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                        labelGridColumns === cols
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {cols} Kolom
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Gaya Garis Potong Label
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'dashed' as PrintLabelBorderStyle, label: 'Putus-putus' },
                    { id: 'solid' as PrintLabelBorderStyle, label: 'Garis Penuh' },
                    { id: 'none' as PrintLabelBorderStyle, label: 'Tanpa Garis' },
                  ].map((bs) => (
                    <button
                      key={bs.id}
                      type="button"
                      onClick={() => updateDraft({ labelBorderStyle: bs.id })}
                      className={`rounded-lg border px-2 py-1.5 text-xs font-medium cursor-pointer ${
                        labelBorderStyle === bs.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {bs.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 lg:col-span-4 space-y-3">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Informasi yang Dicetak pada Stiker Label QR
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {[
                  { key: 'labelShowCompanyName', label: 'Nama Instansi', val: labelShowCompanyName },
                  { key: 'labelShowKode', label: 'Kode Barang', val: labelShowKode },
                  { key: 'labelShowModel', label: 'Model / Merk', val: labelShowModel },
                  { key: 'labelShowSn', label: 'Serial Number', val: labelShowSn },
                  { key: 'labelShowStatus', label: 'Status Kondisi', val: labelShowStatus },
                  { key: 'labelShowPicDate', label: 'PIC & Tanggal', val: labelShowPicDate },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer ${
                      opt.val
                        ? 'border-blue-200 bg-white text-slate-800 dark:border-blue-800/60 dark:bg-slate-900 dark:text-slate-100'
                        : 'border-slate-200 bg-slate-100/60 text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <input
                      type="checkbox"
                      checked={opt.val}
                      onChange={(e) => updateDraft({ [opt.key]: e.target.checked })}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 lg:col-span-4 space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Ukuran Gambar QR Stiker
                  </span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {labelQrSize}px
                  </span>
                </div>
                <input
                  type="range"
                  min={48}
                  max={110}
                  step={4}
                  value={labelQrSize}
                  onChange={(e) => updateDraft({ labelQrSize: Number(e.target.value) })}
                  className="mt-2 w-full accent-blue-600 cursor-pointer"
                />
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  Format Default Unduh Arsip ZIP QR
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'label' as QrZipImageStyle, label: 'Label + Info (PNG)' },
                    { id: 'qr-only' as QrZipImageStyle, label: 'QR Saja (PNG)' },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onChangeQrZipStyle(st.id)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                        qrZipStyle === st.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: TANDA TANGAN & OTORISASI */}
        {subTab === 'penandatangan' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 lg:col-span-5">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Tata Letak Blok Yang Bertanda Tangan
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {[
                    { id: 'two' as PrintSignatureLayout, label: '2 Kolom (Kiri & Kanan)' },
                    { id: 'three' as PrintSignatureLayout, label: '3 Kolom (Auditor)' },
                    { id: 'right-only' as PrintSignatureLayout, label: '1 Kolom Kanan' },
                    { id: 'left-only' as PrintSignatureLayout, label: '1 Kolom Kiri' },
                    { id: 'none' as PrintSignatureLayout, label: 'Sembunyikan TTD' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateDraft({ signatureLayout: opt.id })}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                        signatureLayout === opt.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 lg:col-span-4 space-y-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Kota / Lokasi Pengesahan
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={draft.signatureLocation ?? ''}
                    placeholder="CONTOH: JAKARTA SELATAN"
                    onChange={(e) =>
                      handleUppercaseInput(e, (val) =>
                        updateDraft({ signatureLocation: val }),
                      )
                    }
                    onCompositionEnd={(e) =>
                      handleUppercaseCompositionEnd(e, (val) =>
                        updateDraft({ signatureLocation: val }),
                      )
                    }
                    onBlur={() =>
                      updateDraft({
                        signatureLocation: toUppercaseText(draft.signatureLocation ?? ''),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex flex-wrap gap-3 pt-1 text-xs text-slate-700 dark:text-slate-200">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showSignatureDate}
                      onChange={(e) => updateDraft({ showSignatureDate: e.target.checked })}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Tampilkan Tanggal TTD</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showSignerDocRef}
                      onChange={(e) => updateDraft({ showSignerDocRef: e.target.checked })}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Ref Dokumen di Area TTD</span>
                  </label>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 lg:col-span-3">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Tinggi Ruang Tanda Tangan / Stempel
                </p>
                <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'compact' as PrintSignatureSpace, label: 'Ringkas' },
                    { id: 'normal' as PrintSignatureSpace, label: 'Standar' },
                    { id: 'tall' as PrintSignatureSpace, label: 'Tinggi' },
                  ].map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => updateDraft({ signatureSpaceSize: sp.id })}
                      className={`rounded-lg border px-2 py-1.5 text-xs font-medium cursor-pointer ${
                        signatureSpaceSize === sp.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {signatureLayout !== 'none' && (
              <div
                className={`grid grid-cols-1 gap-4 ${
                  signatureLayout === 'three'
                    ? 'lg:grid-cols-3'
                    : signatureLayout === 'two'
                      ? 'lg:grid-cols-2'
                      : 'lg:grid-cols-1'
                }`}
              >
                {(signatureLayout === 'two' ||
                  signatureLayout === 'three' ||
                  signatureLayout === 'left-only') && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 space-y-2.5">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Penandatangan 1 (Kiri — Penyusun / Pemeriksa)
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Kalimat Pengantar
                        </label>
                        <input
                          type="text"
                          maxLength={120}
                          value={draft.leftSignerHeader ?? ''}
                          placeholder="DISUSUN / DIPERIKSA OLEH,"
                          onChange={(e) =>
                            handleUppercaseInput(e, (val) =>
                              updateDraft({ leftSignerHeader: val }),
                            )
                          }
                          onCompositionEnd={(e) =>
                            handleUppercaseCompositionEnd(e, (val) =>
                              updateDraft({ leftSignerHeader: val }),
                            )
                          }
                          onBlur={() =>
                            updateDraft({
                              leftSignerHeader: toUppercaseText(draft.leftSignerHeader ?? ''),
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Jabatan
                        </label>
                        <input
                          type="text"
                          maxLength={160}
                          value={draft.leftSignerTitle ?? ''}
                          placeholder="STAF ADMIN INVENTARIS"
                          onChange={(e) =>
                            handleUppercaseInput(e, (val) =>
                              updateDraft({ leftSignerTitle: val }),
                            )
                          }
                          onCompositionEnd={(e) =>
                            handleUppercaseCompositionEnd(e, (val) =>
                              updateDraft({ leftSignerTitle: val }),
                            )
                          }
                          onBlur={() =>
                            updateDraft({
                              leftSignerTitle: toUppercaseText(draft.leftSignerTitle ?? ''),
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Nama Penandatangan
                        </label>
                        <input
                          type="text"
                          maxLength={160}
                          value={draft.leftSignerName ?? ''}
                          placeholder={currentDisplayName.toUpperCase()}
                          onChange={(e) =>
                            handleUppercaseInput(e, (val) =>
                              updateDraft({ leftSignerName: val }),
                            )
                          }
                          onCompositionEnd={(e) =>
                            handleUppercaseCompositionEnd(e, (val) =>
                              updateDraft({ leftSignerName: val }),
                            )
                          }
                          onBlur={() =>
                            updateDraft({
                              leftSignerName: toUppercaseText(draft.leftSignerName ?? ''),
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          NIP / ID (Opsional)
                        </label>
                        <input
                          type="text"
                          maxLength={60}
                          value={draft.leftSignerNip ?? ''}
                          placeholder="NIP. 198801..."
                          onChange={(e) =>
                            handleUppercaseInput(e, (val) =>
                              updateDraft({ leftSignerNip: val }),
                            )
                          }
                          onCompositionEnd={(e) =>
                            handleUppercaseCompositionEnd(e, (val) =>
                              updateDraft({ leftSignerNip: val }),
                            )
                          }
                          onBlur={() =>
                            updateDraft({
                              leftSignerNip: toUppercaseText(draft.leftSignerNip ?? ''),
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {signatureLayout === 'three' && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 space-y-2.5">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Penandatangan 2 (Tengah — Verifikator)
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Kalimat Pengantar
                        </label>
                        <input
                          type="text"
                          maxLength={120}
                          value={draft.middleSignerHeader ?? ''}
                          placeholder="DIKETAHUI / DIVERIFIKASI OLEH,"
                          onChange={(e) =>
                            handleUppercaseInput(e, (val) =>
                              updateDraft({ middleSignerHeader: val }),
                            )
                          }
                          onCompositionEnd={(e) =>
                            handleUppercaseCompositionEnd(e, (val) =>
                              updateDraft({ middleSignerHeader: val }),
                            )
                          }
                          onBlur={() =>
                            updateDraft({
                              middleSignerHeader: toUppercaseText(draft.middleSignerHeader ?? ''),
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Jabatan
                        </label>
                        <input
                          type="text"
                          maxLength={160}
                          value={draft.middleSignerTitle ?? ''}
                          placeholder="KEPALA BAGIAN OPERASIONAL"
                          onChange={(e) =>
                            handleUppercaseInput(e, (val) =>
                              updateDraft({ middleSignerTitle: val }),
                            )
                          }
                          onCompositionEnd={(e) =>
                            handleUppercaseCompositionEnd(e, (val) =>
                              updateDraft({ middleSignerTitle: val }),
                            )
                          }
                          onBlur={() =>
                            updateDraft({
                              middleSignerTitle: toUppercaseText(draft.middleSignerTitle ?? ''),
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Nama Penandatangan
                        </label>
                        <input
                          type="text"
                          maxLength={160}
                          value={draft.middleSignerName ?? ''}
                          placeholder="PEJABAT PEMERIKSA"
                          onChange={(e) =>
                            handleUppercaseInput(e, (val) =>
                              updateDraft({ middleSignerName: val }),
                            )
                          }
                          onCompositionEnd={(e) =>
                            handleUppercaseCompositionEnd(e, (val) =>
                              updateDraft({ middleSignerName: val }),
                            )
                          }
                          onBlur={() =>
                            updateDraft({
                              middleSignerName: toUppercaseText(draft.middleSignerName ?? ''),
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          NIP / ID (Opsional)
                        </label>
                        <input
                          type="text"
                          maxLength={60}
                          value={draft.middleSignerNip ?? ''}
                          placeholder="NIP. 198403..."
                          onChange={(e) =>
                            handleUppercaseInput(e, (val) =>
                              updateDraft({ middleSignerNip: val }),
                            )
                          }
                          onCompositionEnd={(e) =>
                            handleUppercaseCompositionEnd(e, (val) =>
                              updateDraft({ middleSignerNip: val }),
                            )
                          }
                          onBlur={() =>
                            updateDraft({
                              middleSignerNip: toUppercaseText(draft.middleSignerNip ?? ''),
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {(signatureLayout === 'two' ||
                  signatureLayout === 'three' ||
                  signatureLayout === 'right-only') && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 space-y-2.5">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Penandatangan {signatureLayout === 'three' ? '3' : '2'} (Kanan — Menyetujui)
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Kalimat Pengantar
                        </label>
                        <input
                          type="text"
                          maxLength={120}
                          value={draft.rightSignerHeader ?? ''}
                          placeholder="MENGETAHUI & MENYETUJUI,"
                          onChange={(e) =>
                            handleUppercaseInput(e, (val) =>
                              updateDraft({ rightSignerHeader: val }),
                            )
                          }
                          onCompositionEnd={(e) =>
                            handleUppercaseCompositionEnd(e, (val) =>
                              updateDraft({ rightSignerHeader: val }),
                            )
                          }
                          onBlur={() =>
                            updateDraft({
                              rightSignerHeader: toUppercaseText(draft.rightSignerHeader ?? ''),
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Jabatan Penandatangan
                        </label>
                        <input
                          type="text"
                          maxLength={160}
                          value={draft.signerTitle}
                          onChange={(e) =>
                            handleUppercaseInput(e, (val) =>
                              updateDraft({ signerTitle: val }),
                            )
                          }
                          onCompositionEnd={(e) =>
                            handleUppercaseCompositionEnd(e, (val) =>
                              updateDraft({ signerTitle: val }),
                            )
                          }
                          onBlur={() =>
                            updateDraft({ signerTitle: toUppercaseText(draft.signerTitle) })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Nama Penandatangan
                        </label>
                        <input
                          type="text"
                          maxLength={160}
                          value={draft.signerName}
                          placeholder={currentDisplayName.toUpperCase()}
                          onChange={(e) =>
                            handleUppercaseInput(e, (val) =>
                              updateDraft({ signerName: val }),
                            )
                          }
                          onCompositionEnd={(e) =>
                            handleUppercaseCompositionEnd(e, (val) =>
                              updateDraft({ signerName: val }),
                            )
                          }
                          onBlur={() =>
                            updateDraft({ signerName: toUppercaseText(draft.signerName) })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          NIP / ID (Opsional)
                        </label>
                        <input
                          type="text"
                          maxLength={60}
                          value={draft.rightSignerNip ?? ''}
                          placeholder="NIP. 197805..."
                          onChange={(e) =>
                            handleUppercaseInput(e, (val) =>
                              updateDraft({ rightSignerNip: val }),
                            )
                          }
                          onCompositionEnd={(e) =>
                            handleUppercaseCompositionEnd(e, (val) =>
                              updateDraft({ rightSignerNip: val }),
                            )
                          }
                          onBlur={() =>
                            updateDraft({
                              rightSignerNip: toUppercaseText(draft.rightSignerNip ?? ''),
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live Preview Mini Card */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Printer className="h-4 w-4 text-blue-600 dark:text-sky-400" />
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Pratinjau Langsung Format Cetak Global
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Margin: <strong className="uppercase">{printMarginPreset}</strong> · Skala Huruf:{' '}
            <strong className="uppercase">{fontScale}</strong> · Kerapatan:{' '}
            <strong className="uppercase">{reportDensity}</strong>
          </span>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-inner uppercase">
          {draft.watermarkText?.trim() && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="-rotate-25 text-4xl font-black uppercase tracking-widest text-slate-200/70 select-none">
                {draft.watermarkText.trim()}
              </span>
            </div>
          )}

          {showKopSurat && (
            <div
              className={`relative z-10 flex flex-col gap-2 border-b-2 pb-3 sm:flex-row sm:items-center ${
                kopAlignment === 'center' ? 'justify-center text-center' : 'justify-between text-left'
              }`}
              style={{ borderBottomColor: previewThemeColors.border }}
            >
              <div
                className={`flex items-center gap-3 ${
                  kopAlignment === 'center' ? 'flex-col sm:flex-row' : ''
                }`}
              >
                {showKopLogo && (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-1">
                    {draft.kopLogoDataUrl ? (
                      <img
                        src={draft.kopLogoDataUrl}
                        alt="Logo Kop"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <BrandLogoMark className="h-8 w-8" />
                    )}
                  </div>
                )}
                <div>
                  <p className="font-display text-sm font-bold uppercase tracking-tight text-slate-950">
                    {draft.companyName || DEFAULT_LETTERHEAD_CONFIG.companyName}
                  </p>
                  <p
                    className="text-[11px] font-semibold uppercase tracking-wide"
                    style={{ color: previewThemeColors.accent }}
                  >
                    {draft.department || DEFAULT_LETTERHEAD_CONFIG.department}
                  </p>
                  <p className="text-[10px] text-slate-600">
                    {draft.address} · {draft.contact}
                  </p>
                </div>
              </div>
              {showDocMetadata && kopAlignment !== 'center' && (
                <div className="text-right font-mono text-[10px] text-slate-500">
                  <div>NO: {draft.customDocNumber?.trim() || 'INV/LAP/AUTO'}</div>
                  <div>{new Date().toLocaleDateString('id-ID')}</div>
                </div>
              )}
            </div>
          )}

          {showReportTitleHeader && (
            <div className="relative z-10 mt-3 text-center">
              <p className="font-display text-xs font-bold uppercase tracking-wide text-slate-900">
                {draft.reportTitle || DEFAULT_LETTERHEAD_CONFIG.reportTitle}
              </p>
              {draft.reportSubtitle?.trim() && (
                <p className="text-[11px] text-slate-600">{draft.reportSubtitle.trim()}</p>
              )}
            </div>
          )}

          {showDetailTable && (
            <div className="relative z-10 mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr style={{ backgroundColor: previewThemeColors.accent }} className="text-white">
                    {showNoColumn && <th className="border border-white/25 px-2 py-1 text-left">No</th>}
                    {showPhotoColumn && <th className="border border-white/25 px-2 py-1 text-left">Foto</th>}
                    {showKodeBarangColumn && <th className="border border-white/25 px-2 py-1 text-left">Kode</th>}
                    {showModelColumn && <th className="border border-white/25 px-2 py-1 text-left">Model</th>}
                    {showCategoryColumn && <th className="border border-white/25 px-2 py-1 text-left">Kategori</th>}
                    {showSnColumn && <th className="border border-white/25 px-2 py-1 text-left">SN</th>}
                    {showPicColumn && <th className="border border-white/25 px-2 py-1 text-left">PIC</th>}
                    {showDateColumn && <th className="border border-white/25 px-2 py-1 text-left">Tanggal</th>}
                    {showStatusColumn && <th className="border border-white/25 px-2 py-1 text-left">Status</th>}
                    {showItemNotesInTable && <th className="border border-white/25 px-2 py-1 text-left">Catatan</th>}
                    {showQrColumn && <th className="border border-white/25 px-2 py-1 text-center">QR</th>}
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-white">
                    {showNoColumn && <td className="border border-slate-200 px-2 py-1">1</td>}
                    {showPhotoColumn && <td className="border border-slate-200 px-2 py-1">[Foto]</td>}
                    {showKodeBarangColumn && <td className="border border-slate-200 px-2 py-1 font-mono">LPT-001</td>}
                    {showModelColumn && <td className="border border-slate-200 px-2 py-1">ThinkPad X1</td>}
                    {showCategoryColumn && <td className="border border-slate-200 px-2 py-1">Laptop</td>}
                    {showSnColumn && <td className="border border-slate-200 px-2 py-1 font-mono">SN-9901</td>}
                    {showPicColumn && <td className="border border-slate-200 px-2 py-1">Budi</td>}
                    {showDateColumn && <td className="border border-slate-200 px-2 py-1">22/11/2026</td>}
                    {showStatusColumn && <td className="border border-slate-200 px-2 py-1 font-semibold text-emerald-700">Tersedia</td>}
                    {showItemNotesInTable && <td className="border border-slate-200 px-2 py-1">Normal</td>}
                    {showQrColumn && <td className="border border-slate-200 px-2 py-1 text-center">[QR]</td>}
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {signatureLayout !== 'none' && (
            <div
              className={`relative z-10 mt-4 grid gap-4 pt-2 text-center text-[11px] text-slate-700 ${
                signatureLayout === 'three'
                  ? 'grid-cols-3'
                  : signatureLayout === 'two'
                    ? 'grid-cols-2'
                    : 'grid-cols-1'
              }`}
            >
              {(signatureLayout === 'two' ||
                signatureLayout === 'three' ||
                signatureLayout === 'left-only') && (
                <div>
                  <p className="text-slate-500">{draft.leftSignerHeader || 'Disusun / Diperiksa Oleh,'}</p>
                  <p className="font-semibold">{draft.leftSignerTitle || 'Admin Inventaris'}</p>
                  <div className="h-6" />
                  <p className="font-bold underline">{draft.leftSignerName || currentDisplayName}</p>
                </div>
              )}
              {signatureLayout === 'three' && (
                <div>
                  <p className="text-slate-500">{draft.middleSignerHeader || 'Diketahui / Diverifikasi Oleh,'}</p>
                  <p className="font-semibold">{draft.middleSignerTitle || 'Kepala Bagian Operasional'}</p>
                  <div className="h-6" />
                  <p className="font-bold underline">{draft.middleSignerName || 'Pejabat Pemeriksa'}</p>
                </div>
              )}
              {(signatureLayout === 'two' ||
                signatureLayout === 'three' ||
                signatureLayout === 'right-only') && (
                <div>
                  <p className="text-slate-500">{draft.rightSignerHeader || 'Mengetahui & Menyetujui,'}</p>
                  <p className="font-semibold">{draft.signerTitle}</p>
                  <div className="h-6" />
                  <p className="font-bold underline">{draft.signerName || currentDisplayName}</p>
                </div>
              )}
            </div>
          )}

          {showDocumentFooter && (
            <div className="relative z-10 mt-3 flex items-center justify-between border-t border-slate-200 pt-2 text-[10px] text-slate-500">
              <span>{draft.footerNoteText?.trim() || 'Dokumen inventaris aset terintegrasi'}</span>
              {showPdfPageNumbers && <span>Halaman 1 / 1</span>}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={saving || loadingLetterheadConfig}
          onClick={handleSave}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
        >
          <Check className="h-4 w-4" />
          <span>{saving ? 'Menyimpan ke Server...' : 'Simpan Format Cetak & Laporan Global'}</span>
        </button>
      </div>
    </div>
  );
}
