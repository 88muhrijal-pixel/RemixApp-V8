import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import {
  ArrowRight,
  Barcode,
  Check,
  Clock,
  CopyPlus,
  Download,
  History,
  Info,
  Lock,
  Printer,
  QrCode,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { BarcodeImage } from './BarcodeImage';
import { subscribeToItemHistory } from '../lib/firebase';
import {
  getDisplayKodeBarang,
  shouldClearStatusDescription,
  type HistoryFieldChanged,
  type InventoryHistoryEntry,
  type InventoryItem,
} from '../types/inventory';
import { getItemImages } from '../utils/imageUtils';
import {
  formatCustomFieldValue,
  getEffectiveCategorySchema,
} from '../utils/categorySchemaConfig';
import { matchItemToDeviceCategory } from '../utils/deviceCatalog';
import { AssetImage } from './AssetImage';
import { useCategoryDefinitions } from './CategoryContext';
import { useNotification } from './NotificationProvider';
import { QrCodeImage } from './QrCodeImage';
import { StatusIndicator } from './StatusIndicator';
import { PortalSelectMenu } from './TableMenuControls';

interface QrDetailModalProps {
  item: InventoryItem | null;
  canEdit?: boolean;
  canCreate?: boolean;
  onClose: () => void;
  onEdit: (item: InventoryItem) => void;
  onAddSameModel?: (item: InventoryItem) => void;
  onOpenHistory?: (item: InventoryItem) => void;
}

function formatEntryTime(entry: InventoryHistoryEntry): string {
  if (!entry.createdAt || typeof entry.createdAt.toDate !== 'function') {
    return '';
  }
  return entry.createdAt.toDate().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

type DetailModalTab = 'detail' | 'riwayat';

function describeHistoryFieldLabel(field: HistoryFieldChanged): string {
  if (field === 'dibuat') return 'Pencatatan Awal';
  if (field === 'dihapus') return 'Penghapusan Barang';
  if (field === 'keduanya') return 'Pengguna & Status';
  if (field === 'pengguna') return 'Perubahan Pengguna';
  if (field === 'dataBarang') return 'Perubahan Data & Stok';
  return 'Perubahan Status';
}

function getHistoryBadgeClasses(field: HistoryFieldChanged): string {
  if (field === 'dibuat') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300';
  }
  if (field === 'dihapus') {
    return 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300';
  }
  if (field === 'keduanya') {
    return 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-sky-300';
  }
  if (field === 'pengguna') {
    return 'border-slate-200 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';
  }
  if (field === 'dataBarang') {
    return 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300';
  }
  return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300';
}

function describeHistoryEntry(entry: InventoryHistoryEntry): string {
  if (entry.changeSummary) return entry.changeSummary;
  if (entry.fieldChanged === 'dibuat') {
    return `Pencatatan awal dengan status ${entry.newStatus}`;
  }
  if (entry.fieldChanged === 'statusBarang') {
    return `Status: ${entry.previousStatus || '—'} → ${entry.newStatus}`;
  }
  if (entry.fieldChanged === 'pengguna') {
    return `Pengguna: ${entry.previousPengguna || 'Kosong'} → ${entry.newPengguna || 'Kosong'}`;
  }
  if (entry.fieldChanged === 'keduanya') {
    return `Status: ${entry.previousStatus || '—'} → ${entry.newStatus} · Pengguna: ${entry.newPengguna || 'Kosong'}`;
  }
  return 'Pembaruan data & stok barang';
}

export function QrDetailModal({
  item,
  canEdit = true,
  canCreate = false,
  onClose,
  onEdit,
  onAddSameModel,
  onOpenHistory,
}: QrDetailModalProps) {
  const { notifySuccess, notifyWarning, notifyError } = useNotification();
  const { activeCategories, records: categoryRecords, categorySchemas } = useCategoryDefinitions();
  const [activeTab, setActiveTab] = useState<DetailModalTab>('detail');
  const [codeFormat, setCodeFormat] = useState<'qr' | 'barcode'>('qr');
  const [copied, setCopied] = useState(false);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [historyEntries, setHistoryEntries] = useState<InventoryHistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [labelPaperSize, setLabelPaperSize] = useState<'a4' | 'thermal-58' | 'thermal-80'>('thermal-80');
  const prevPrintSizeClassRef = useRef<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const cleanupPrintClasses = () => {
      document.body.classList.remove('printing-qr-modal');
      const modalStyle = document.getElementById('inventa-modal-page-css');
      if (modalStyle) modalStyle.remove();
      if (prevPrintSizeClassRef.current) {
        document.body.className = document.body.className.replace(/print-size-\S+/g, '').trim();
        document.body.classList.add(prevPrintSizeClassRef.current);
        prevPrintSizeClassRef.current = null;
      }
    };
    window.addEventListener('afterprint', cleanupPrintClasses);
    return () => {
      window.removeEventListener('afterprint', cleanupPrintClasses);
      cleanupPrintClasses();
    };
  }, []);

  useEffect(() => {
    setSelectedImageIdx(0);
    setActiveTab('detail');
  }, [item?.id]);

  useEffect(() => {
    if (!item) {
      setHistoryEntries([]);
      setLoadingHistory(false);
      return;
    }

    setLoadingHistory(true);
    const unsubscribe = subscribeToItemHistory(
      item.id,
      item.ownerId,
      (entries) => {
        setHistoryEntries(entries);
        setLoadingHistory(false);
      },
      () => {
        setLoadingHistory(false);
      },
    );

    return () => unsubscribe();
  }, [item]);

  const lastStatusAudit = useMemo(() => {
    if (!item) return null;
    const latestStatusEntry = historyEntries.find(
      (e) =>
        e.fieldChanged === 'statusBarang' ||
        e.fieldChanged === 'keduanya' ||
        e.fieldChanged === 'dibuat',
    );
    const name = item.lastStatusChangedBy || latestStatusEntry?.changedBy || '';
    const email =
      item.lastStatusChangedByEmail || latestStatusEntry?.changedByEmail || '';
    const time =
      item.lastStatusChangedAt ||
      (latestStatusEntry
        ? `${latestStatusEntry.tanggal}${
            formatEntryTime(latestStatusEntry)
              ? ` ${formatEntryTime(latestStatusEntry)}`
              : ''
          }`
        : '');

    if (!name && !email) return null;
    return { name: name || email, email, time };
  }, [item, historyEntries]);

  if (!item) return null;

  const handleCopyCode = async () => {
    const textToCopy = codeFormat === 'qr' ? item.qrcode : item.snBarang;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopied(false);
      }, 1800);
      notifySuccess(
        codeFormat === 'qr' ? 'Kode QR Disalin!' : 'Nomor Barcode Disalin!',
        `Nilai ${codeFormat === 'qr' ? 'QR' : 'Barcode'} "${textToCopy}" (${item.namaBarang}) berhasil disalin ke clipboard.`,
      );
    } catch {
      notifyWarning(
        'Clipboard Terbatas',
        `Tidak dapat menyalin otomatis. Salin kode secara manual: ${textToCopy}`,
      );
    }
  };

  const handleDownloadCode = async () => {
    if (codeFormat === 'barcode') {
      try {
        const canvas = document.createElement('canvas');
        const rawText = (item.snBarang || item.qrcode || 'INV-0').replace(/[^\x20-\x7E]/g, '').trim() || 'INV-0';
        try {
          JsBarcode(canvas, rawText, {
            format: 'CODE128',
            width: 2,
            height: 80,
            displayValue: true,
            font: 'monospace',
            fontSize: 14,
            fontOptions: 'bold',
            margin: 10,
            background: '#ffffff',
            lineColor: '#0f172a',
          });
        } catch {
          const fallbackText = rawText.replace(/[^A-Za-z0-9_-]/g, '-') || 'INV-0';
          JsBarcode(canvas, fallbackText, {
            format: 'CODE128',
            width: 2,
            height: 80,
            displayValue: true,
            font: 'monospace',
            fontSize: 14,
            fontOptions: 'bold',
            margin: 10,
            background: '#ffffff',
            lineColor: '#0f172a',
          });
        }
        const url = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = url;
        link.download = `Barcode-${item.snBarang.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        notifySuccess(
          'Barcode Diunduh!',
          `Gambar PNG barcode untuk "${item.namaBarang}" (${item.snBarang}) berhasil diunduh.`,
        );
      } catch {
        notifyError(
          'Gagal Mengunduh Barcode',
          'Terjadi kendala saat membuat file PNG barcode.',
        );
      }
      return;
    }

    try {
      const url = await QRCode.toDataURL(item.qrcode || item.snBarang, {
        width: 640,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      const link = document.createElement('a');
      link.href = url;
      link.download = `QR-${item.snBarang.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      notifySuccess(
        'Label QR Diunduh!',
        `Gambar PNG label QR untuk "${item.namaBarang}" (${item.snBarang}) berhasil diunduh.`,
      );
    } catch {
      notifyError(
        'Gagal Mengunduh QR',
        'Terjadi kendala saat membuat file PNG label QR.',
      );
    }
  };

  const handlePrint = () => {
    const existingSizeMatch = document.body.className.match(/print-size-\S+/);
    if (!prevPrintSizeClassRef.current && existingSizeMatch) {
      prevPrintSizeClassRef.current = existingSizeMatch[0];
    }
    document.body.className = document.body.className.replace(/print-size-\S+/g, '').trim();
    document.body.classList.add(`print-size-${labelPaperSize}`, 'printing-qr-modal');

    let modalStyle = document.getElementById('inventa-modal-page-css') as HTMLStyleElement | null;
    if (!modalStyle) {
      modalStyle = document.createElement('style');
      modalStyle.id = 'inventa-modal-page-css';
      document.head.appendChild(modalStyle);
    }
    const pageRule =
      labelPaperSize === 'thermal-58'
        ? '@page { size: 58mm auto; margin: 2mm; }'
        : labelPaperSize === 'thermal-80'
          ? '@page { size: 80mm auto; margin: 3mm; }'
          : '@page { size: A4 portrait; margin: 10mm 12mm; }';
    modalStyle.textContent = `@media print { ${pageRule} }`;

    // Force style/layout flush before browser snapshots DOM for print preview
    void document.body.offsetHeight;
    window.print();
  };

  const modalContent = (
    <div
      className="qr-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-detail-title"
    >
      <div className="qr-modal-card flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl">
        <div className="no-print flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2
              id="qr-detail-title"
              className="truncate font-display text-base font-semibold text-slate-900 dark:text-white"
            >
              Detail Barang &amp; Label QR
            </h2>
            <p className="truncate font-mono text-xs text-slate-500 dark:text-slate-400">{item.snBarang}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            aria-label="Tutup detail aset"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Tab detail barang"
          className="no-print flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 px-4 pt-2 sm:px-6"
        >
          <button
            id="qr-modal-tab-detail"
            type="button"
            role="tab"
            aria-selected={activeTab === 'detail'}
            aria-controls="qr-modal-panel-detail"
            onClick={() => setActiveTab('detail')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'detail'
                ? 'border-blue-600 text-blue-700 dark:border-sky-400 dark:text-sky-300'
                : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200'
            }`}
          >
            <Info className="h-3.5 w-3.5" />
            <span>Detail Barang</span>
          </button>
          <button
            id="qr-modal-tab-riwayat"
            type="button"
            role="tab"
            aria-selected={activeTab === 'riwayat'}
            aria-controls="qr-modal-panel-riwayat"
            onClick={() => setActiveTab('riwayat')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'riwayat'
                ? 'border-blue-600 text-blue-700 dark:border-sky-400 dark:text-sky-300'
                : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Riwayat</span>
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                activeTab === 'riwayat'
                  ? 'bg-blue-100 text-blue-800 dark:bg-sky-900/60 dark:text-sky-200'
                  : 'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {loadingHistory ? '...' : historyEntries.length}
            </span>
          </button>
        </div>

        {/* Dedicated Print-Only Crisp Sticker Label */}
        <div className="print-only uppercase p-2 text-slate-900">
          <div className="mx-auto w-full max-w-[360px] rounded-lg border-2 border-dashed border-slate-700 bg-white p-3">
            <div className="mb-2 flex items-center justify-between gap-2 border-b border-slate-300 pb-1.5">
              <span className="font-display text-[10px] font-bold tracking-wider uppercase text-slate-800">
                LABEL ASET INVENTARIS ({codeFormat === 'barcode' ? 'BARCODE' : 'QR CODE'})
              </span>
              <span className="shrink-0 font-mono text-[9px] font-semibold text-slate-600 tabular-nums">
                {item.tanggal}
              </span>
            </div>

            {codeFormat === 'qr' ? (
              <div className="qr-sticker-flex flex items-center gap-3">
                <div className="shrink-0 rounded border border-slate-300 bg-white p-1">
                  <QrCodeImage value={item.qrcode} size={92} />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-display text-sm font-bold leading-tight break-words text-slate-900">
                    {item.namaBarang}
                  </p>
                  <p className="text-[11px] font-medium break-words text-slate-600">
                    {item.modelBarang || '—'}
                  </p>
                  <div className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-bold break-all text-slate-900">
                    SN: {item.snBarang}
                  </div>
                  {getDisplayKodeBarang(item) && (
                    <div className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-bold break-all text-slate-900">
                      Kode: {getDisplayKodeBarang(item)}
                    </div>
                  )}
                  <p className="text-[10px] break-words text-slate-700">
                    Pengguna: <strong>{item.pengguna || 'Belum ditugaskan'}</strong>
                  </p>
                  <p className="text-[10px] text-slate-700">
                    Status: <strong>{item.statusBarang}</strong>
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between border-b border-slate-200 pb-1">
                  <p className="font-display text-sm font-bold leading-tight break-words text-slate-900">
                    {item.namaBarang} {item.modelBarang ? `· ${item.modelBarang}` : ''}
                  </p>
                  <span className="text-[10px] font-semibold text-slate-700">{item.statusBarang}</span>
                </div>
                <div className="flex justify-center items-center py-1">
                  <BarcodeImage value={item.snBarang || item.qrcode} height={52} width={1.5} displayValue={true} />
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-700 border-t border-slate-200 pt-1">
                  <span>SN: {item.snBarang}</span>
                  {getDisplayKodeBarang(item) && <span>Kode: {getDisplayKodeBarang(item)}</span>}
                </div>
              </div>
            )}

            <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-200 pt-1 font-mono text-[9px] text-slate-500">
              <span className="min-w-0 break-all">{codeFormat === 'qr' ? `QR: ${item.qrcode}` : `SN: ${item.snBarang}`}</span>
              <span className="shrink-0">InventaApp</span>
            </div>
          </div>
        </div>

        <div className="no-print overflow-y-auto overscroll-contain p-4 sm:p-6">
          {activeTab === 'detail' ? (
            <div
              id="qr-modal-panel-detail"
              role="tabpanel"
              aria-labelledby="qr-modal-tab-detail"
              className="space-y-4"
            >
              {/* Asset & QR/Barcode Overview */}
              <div className="flex flex-col items-center gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 sm:flex-row sm:items-start sm:gap-5 sm:p-5">
                <div className="flex shrink-0 flex-col items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-2xs">
                  {/* Mode switcher tabs: QR Code vs Barcode */}
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800 mb-1">
                    <button
                      type="button"
                      onClick={() => setCodeFormat('qr')}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition-all cursor-pointer ${
                        codeFormat === 'qr'
                          ? 'bg-white text-blue-700 shadow-2xs dark:bg-slate-900 dark:text-sky-300'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <QrCode className="h-3 w-3" />
                      <span>QR Code</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCodeFormat('barcode')}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition-all cursor-pointer ${
                        codeFormat === 'barcode'
                          ? 'bg-white text-blue-700 shadow-2xs dark:bg-slate-900 dark:text-sky-300'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <Barcode className="h-3 w-3" />
                      <span>Barcode</span>
                    </button>
                  </div>

                  {codeFormat === 'qr' ? (
                    <QrCodeImage value={item.qrcode} size={136} />
                  ) : (
                    <div className="py-2 px-1 flex flex-col items-center justify-center">
                      <BarcodeImage
                        value={item.snBarang || item.qrcode}
                        height={60}
                        width={1.4}
                        displayValue={true}
                        fontSize={11}
                      />
                    </div>
                  )}

                  <span className="max-w-[160px] truncate font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    {codeFormat === 'qr' ? item.qrcode : item.snBarang}
                  </span>
                </div>

                <div className="w-full min-w-0 flex-1 space-y-3">
                  {(() => {
                    const images = getItemImages(item);
                    const activeImg = images[selectedImageIdx] ?? item.gambar;
                    return (
                      <div className="space-y-2.5">
                        <div className="flex items-start gap-3">
                          <AssetImage
                            src={activeImg}
                            alt={item.namaBarang}
                            eager
                            className="h-16 w-16 shrink-0 rounded-xl ring-1 ring-slate-200 dark:ring-slate-700"
                          />
                          <div className="min-w-0">
                            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                              {item.namaBarang}
                            </h3>
                            <p className="text-sm text-slate-600 dark:text-slate-400">{item.modelBarang}</p>
                            {images.length > 1 && (
                              <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                Foto {selectedImageIdx + 1} dari {images.length}
                              </p>
                            )}
                          </div>
                        </div>
                        {images.length > 1 && (
                          <div className="flex flex-wrap gap-1.5">
                            {images.map((imgSrc, idx) => (
                              <button
                                key={`${idx}-${imgSrc.slice(0, 24)}`}
                                type="button"
                                onClick={() => setSelectedImageIdx(idx)}
                                aria-label={`Pilih foto ${idx + 1}`}
                                className={`overflow-hidden rounded-lg border p-0.5 transition-all cursor-pointer ${
                                  idx === selectedImageIdx
                                    ? 'border-blue-600 ring-1 ring-blue-500/40'
                                    : 'border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100'
                                }`}
                              >
                                <AssetImage
                                  src={imgSrc}
                                  alt={`${item.namaBarang} ${idx + 1}`}
                                  className="h-9 w-9"
                                />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <dl className="grid grid-cols-1 gap-2 border-t border-slate-200 dark:border-slate-700 pt-3 text-xs">
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-slate-500 dark:text-slate-400">SN Barang</dt>
                      <dd className="font-mono font-medium text-slate-900 dark:text-white">
                        {item.snBarang}
                      </dd>
                    </div>
                    {getDisplayKodeBarang(item) && (
                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-slate-500 dark:text-slate-400">Kode Barang</dt>
                        <dd className="font-mono font-semibold text-blue-700 dark:text-sky-300">
                          {getDisplayKodeBarang(item)}
                        </dd>
                      </div>
                    )}
                    {item.ipAddress && (
                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-slate-500 dark:text-slate-400">IP Address</dt>
                        <dd className="font-mono font-medium text-slate-900 dark:text-white">
                          {item.ipAddress}
                        </dd>
                      </div>
                    )}
                    {item.noSimCard && (
                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-slate-500 dark:text-slate-400">Nomor SIM Card</dt>
                        <dd className="font-mono font-medium text-slate-900 dark:text-white">
                          {item.noSimCard}
                        </dd>
                      </div>
                    )}
                    {item.idRadio && (
                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-slate-500 dark:text-slate-400">ID Radio</dt>
                        <dd className="font-mono font-medium text-slate-900 dark:text-white">
                          {item.idRadio}
                        </dd>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-slate-500 dark:text-slate-400">Pengguna</dt>
                      <dd className="truncate font-medium text-slate-900 dark:text-white">
                        {item.pengguna || 'Belum ditugaskan'}
                      </dd>
                    </div>
                    {item.lokasiBarang?.trim() && (
                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-slate-500 dark:text-slate-400">Lokasi / Penempatan</dt>
                        <dd className="truncate font-medium text-slate-900 dark:text-white">
                          {item.lokasiBarang}
                        </dd>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-slate-500 dark:text-slate-400">Tanggal</dt>
                      <dd className="font-mono text-slate-900 dark:text-white">{item.tanggal}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-slate-500 dark:text-slate-400">Status</dt>
                      <dd>
                        <StatusIndicator status={item.statusBarang} />
                      </dd>
                    </div>
                    {(() => {
                      const rawAttrs = item.customAttributes ?? {};
                      const attrKeys = Object.keys(rawAttrs);
                      if (attrKeys.length === 0) return null;
                      const catId = matchItemToDeviceCategory(item, activeCategories);
                      const catRec = catId
                        ? categoryRecords.find((c) => c.slug.toLowerCase() === catId.toLowerCase()) ?? null
                        : null;
                      const effSchema = catId
                        ? getEffectiveCategorySchema(catId, categorySchemas, catRec)
                        : null;
                      const fieldDefs = effSchema?.customFields ?? [];
                      const orderedKeys = [
                        ...fieldDefs.map((f) => f.id).filter((k) => k in rawAttrs),
                        ...attrKeys.filter((k) => !fieldDefs.some((f) => f.id === k)),
                      ];
                      const rows = orderedKeys
                        .map((key) => {
                          const def = fieldDefs.find((f) => f.id === key);
                          const val = rawAttrs[key];
                          const formatted = formatCustomFieldValue(val, def);
                          if (!formatted || formatted === '—') return null;
                          const label =
                            def?.label ??
                            key
                              .replace(/[_-]+/g, ' ')
                              .replace(/\b\w/g, (m: string) => m.toUpperCase());
                          const isSafeUrl =
                            def?.type === 'url' &&
                            typeof val === 'string' &&
                            /^https?:\/\//i.test(val.trim());
                          return {
                            key,
                            label,
                            formatted,
                            isSafeUrl,
                            rawHref: isSafeUrl ? String(val).trim() : '',
                          };
                        })
                        .filter((r): r is NonNullable<typeof r> => r !== null);
                      if (rows.length === 0) return null;
                      return (
                        <div className="space-y-1.5 border-t border-slate-200/70 pt-2 dark:border-slate-700">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                            Atribut Kustom Kategori
                          </p>
                          {rows.map((r) => (
                            <div key={r.key} className="flex items-start justify-between gap-4">
                              <dt className="shrink-0 text-slate-500 dark:text-slate-400">
                                {r.label}
                              </dt>
                              <dd className="min-w-0 text-right font-medium text-slate-900 dark:text-white break-words">
                                {r.isSafeUrl ? (
                                  <a
                                    href={r.rawHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-blue-600 hover:underline dark:text-sky-400"
                                  >
                                    {r.formatted}
                                  </a>
                                ) : (
                                  r.formatted
                                )}
                              </dd>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                    {item.snPengganti && (
                      <div className="flex items-start justify-between gap-4 border-t border-slate-200/70 dark:border-slate-700 pt-2">
                        <dt className="text-slate-500 dark:text-slate-400 shrink-0">Unit Pengganti</dt>
                        <dd className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/80 px-2.5 py-1 text-xs text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/40 dark:text-sky-300 font-mono font-bold">
                          <span>SN: {item.snPengganti}</span>
                        </dd>
                      </div>
                    )}
                    {!shouldClearStatusDescription(item.statusBarang) &&
                      item.keterangan && (
                      <div className="flex flex-col gap-1 border-t border-slate-200/70 dark:border-slate-700 pt-2">
                        <dt className="text-slate-500 dark:text-slate-400">
                          Keterangan / Deskripsi
                        </dt>
                        <dd className="rounded-lg border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900/70 px-2.5 py-2 text-xs leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words">
                          {item.keterangan}
                        </dd>
                      </div>
                    )}
                    {lastStatusAudit && (
                      <div className="flex items-start justify-between gap-4 border-t border-slate-200/70 dark:border-slate-700 pt-2">
                        <dt className="text-slate-500 dark:text-slate-400 shrink-0">Pengubah Status Terakhir</dt>
                        <dd className="text-right min-w-0">
                          <p className="truncate font-semibold text-slate-900 dark:text-white">
                            {lastStatusAudit.name}
                          </p>
                          {(lastStatusAudit.email || lastStatusAudit.time) && (
                            <p className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {lastStatusAudit.email && lastStatusAudit.email !== lastStatusAudit.name
                                ? `${lastStatusAudit.email} · `
                                : ''}
                              {lastStatusAudit.time}
                            </p>
                          )}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              </div>

              {/* Audit Trail Quick Summary */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-sky-400" />
                    <h4 className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                      Aktivitas Perubahan Terbaru ({historyEntries.length})
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('riwayat')}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <History className="h-3 w-3" />
                    <span>Buka Tab Riwayat</span>
                  </button>
                </div>

                {loadingHistory ? (
                  <div className="px-4 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    Memuat riwayat aksi pengguna...
                  </div>
                ) : historyEntries.length === 0 ? (
                  <div className="px-4 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    Belum ada catatan aksi pengguna untuk barang ini.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {historyEntries.slice(0, 3).map((entry) => {
                      const timeStr = formatEntryTime(entry);
                      return (
                        <div
                          key={entry.id}
                          className="flex flex-col gap-1 px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {describeHistoryEntry(entry)}
                            </p>
                            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              <ShieldCheck className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-300" />
                              <span className="truncate">
                                Oleh <strong className="text-slate-700 dark:text-slate-200">{entry.changedBy || 'Sistem'}</strong>
                                {entry.changedByEmail && entry.changedByEmail !== entry.changedBy
                                  ? ` (${entry.changedByEmail})`
                                  : ''}
                              </span>
                            </p>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {entry.tanggal}
                            {timeStr ? ` · ${timeStr}` : ''}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 sm:flex-initial whitespace-nowrap cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        Tersalin
                      </>
                    ) : (
                      <>
                        {codeFormat === 'qr' ? <QrCode className="h-3.5 w-3.5" /> : <Barcode className="h-3.5 w-3.5" />}
                        {codeFormat === 'qr' ? 'Salin Kode QR' : 'Salin Barcode (SN)'}
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCode}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 sm:flex-initial whitespace-nowrap cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {codeFormat === 'qr' ? 'Unduh QR PNG' : 'Unduh Barcode PNG'}
                  </button>
                  <div className="inline-flex min-h-[38px] w-full items-stretch justify-between overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 sm:w-auto">
                    <PortalSelectMenu
                      ariaLabel="Ukuran kertas label"
                      headerLabel="Ukuran Kertas Label"
                      triggerVariant="embedded"
                      size="sm"
                      minMenuWidth={200}
                      value={labelPaperSize}
                      onChange={(val) =>
                        setLabelPaperSize(val as 'a4' | 'thermal-58' | 'thermal-80')
                      }
                      options={[
                        {
                          value: 'thermal-80',
                          label: 'Thermal 80mm',
                          shortLabel: '80mm',
                          hint: 'Roll stiker lebar 80 mm',
                        },
                        {
                          value: 'thermal-58',
                          label: 'Thermal 58mm',
                          shortLabel: '58mm',
                          hint: 'Roll stiker ringkas 58 mm',
                        },
                        {
                          value: 'a4',
                          label: 'Kertas A4',
                          shortLabel: 'A4',
                          hint: 'Cetak standar ukuran A4',
                        },
                      ]}
                    />
                    <button
                      type="button"
                      onClick={handlePrint}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-white transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Cetak Label</span>
                    </button>
                  </div>
                </div>

                {(canCreate && onAddSameModel) || canEdit ? (
                  <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                    {canCreate && onAddSameModel && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onAddSameModel(item);
                        }}
                        className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 transition-colors hover:bg-emerald-100 dark:hover:bg-emerald-900/60 sm:w-auto whitespace-nowrap cursor-pointer"
                      >
                        <CopyPlus className="h-3.5 w-3.5" />
                        <span>Tambah Unit Sama</span>
                      </button>
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onEdit(item);
                        }}
                        className="min-h-[38px] w-full rounded-xl bg-slate-900 dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:hover:bg-blue-500 sm:w-auto whitespace-nowrap cursor-pointer"
                      >
                        Ubah Semua Data
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <div
              id="qr-modal-panel-riwayat"
              role="tabpanel"
              aria-labelledby="qr-modal-tab-riwayat"
              className="space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 px-4 py-3">
                <div className="min-w-0">
                  <h3 className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                    Log Perubahan Spesifik Barang ({historyEntries.length})
                  </h3>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {getDisplayKodeBarang(item) ? `${getDisplayKodeBarang(item)} · ` : ''}
                    {item.namaBarang} ({item.snBarang})
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[10.5px] font-medium text-slate-600 dark:text-slate-300 shrink-0">
                  <Lock className="h-3 w-3 text-slate-400" />
                  <span>Permanen (Hanya Baca)</span>
                </span>
              </div>

              {loadingHistory ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  Memuat log perubahan dari koleksi history...
                </div>
              ) : historyEntries.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-10 text-center">
                  <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-400">
                    <History className="h-5 w-5" />
                  </div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Belum Ada Riwayat Perubahan
                  </p>
                  <p className="mt-1 max-w-xs text-[11px] text-slate-500 dark:text-slate-400">
                    Setiap perubahan status, pengguna, maupun data barang akan tercatat otomatis di koleksi history.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {historyEntries.map((entry) => {
                    const timeStr = formatEntryTime(entry);
                    const showPenggunaChange =
                      entry.fieldChanged === 'pengguna' ||
                      entry.fieldChanged === 'keduanya';
                    const showStatusChange =
                      entry.fieldChanged === 'statusBarang' ||
                      entry.fieldChanged === 'keduanya';

                    return (
                      <article
                        key={entry.id}
                        className={`rounded-xl border p-3.5 text-xs ${
                          entry.fieldChanged === 'dihapus'
                            ? 'border-rose-200/80 bg-rose-50/40 dark:border-rose-900/50 dark:bg-rose-950/20'
                            : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/80'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-semibold ${getHistoryBadgeClasses(
                              entry.fieldChanged,
                            )}`}
                          >
                            {entry.fieldChanged === 'dihapus' && (
                              <Trash2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                            )}
                            <span>{describeHistoryFieldLabel(entry.fieldChanged)}</span>
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {entry.tanggal}
                            {timeStr ? ` · ${timeStr}` : ''}
                          </span>
                        </div>

                        <div className="mt-2.5 space-y-1.5 text-slate-700 dark:text-slate-300">
                          {entry.fieldChanged === 'dibuat' ? (
                            <>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-slate-500 dark:text-slate-400">Status awal:</span>
                                <StatusIndicator status={entry.newStatus} />
                              </div>
                              <p>
                                <span className="text-slate-500 dark:text-slate-400">Pengguna: </span>
                                <span className="font-medium text-slate-900 dark:text-white">
                                  {entry.newPengguna || 'Belum ditugaskan'}
                                </span>
                              </p>
                              {entry.changeSummary && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {entry.changeSummary}
                                </p>
                              )}
                            </>
                          ) : entry.fieldChanged === 'dataBarang' || entry.fieldChanged === 'dihapus' ? (
                            <p className="font-medium text-slate-800 dark:text-slate-200">
                              {describeHistoryEntry(entry)}
                            </p>
                          ) : (
                            <>
                              {showPenggunaChange && (
                                <p className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-slate-500 dark:text-slate-400">Pengguna:</span>
                                  <span>{entry.previousPengguna || 'Belum ditugaskan'}</span>
                                  <ArrowRight className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                                  <span className="font-semibold text-slate-900 dark:text-white">
                                    {entry.newPengguna || 'Belum ditugaskan'}
                                  </span>
                                </p>
                              )}
                              {showStatusChange && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-slate-500 dark:text-slate-400">Status:</span>
                                  <span>{entry.previousStatus || '—'}</span>
                                  <ArrowRight className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                                  <StatusIndicator status={entry.newStatus} />
                                </div>
                              )}
                              {entry.changeSummary && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {entry.changeSummary}
                                </p>
                              )}
                            </>
                          )}
                        </div>

                        <div className="mt-2.5 flex items-center gap-1.5 border-t border-slate-100 dark:border-slate-800 pt-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-300" />
                          <span className="truncate">
                            Oleh{' '}
                            <strong className="font-semibold text-slate-700 dark:text-slate-200">
                              {entry.changedBy || 'Sistem'}
                            </strong>
                            {entry.changedByEmail && entry.changedByEmail !== entry.changedBy
                              ? ` (${entry.changedByEmail})`
                              : ''}
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Riwayat perubahan dikunci dan tidak dapat diedit atau dihapus.
                </p>
                {onOpenHistory && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenHistory(item);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>Buka Halaman Audit</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}
