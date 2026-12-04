import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  ChevronDown,
  CircleSlash,
  FileText,
  PackageCheck,
  Save,
  Search,
  Tag,
  Wrench,
  X,
} from 'lucide-react';
import {
  FIELD_LIMITS,
  isStatusWithReplacement,
  type InventoryItem,
  type InventoryStatus,
} from '../types/inventory';
import { AssetImage } from './AssetImage';
import { useNotification } from './NotificationProvider';
import { StatusIndicator } from './StatusIndicator';
import {
  handleTitleCaseCompositionEnd,
  handleTitleCaseInput,
  toTitleCase,
} from '../utils/textCase';

interface StatusDescriptionModalProps {
  item: InventoryItem | null;
  targetStatus?: InventoryStatus;
  existingItems?: InventoryItem[];
  onClose: () => void;
  onConfirm: (
    item: InventoryItem,
    targetStatus: InventoryStatus,
    keterangan: string,
    extra?: {
      penggantiAda?: boolean;
      snPengganti?: string;
    },
  ) => Promise<void>;
}

function getStatusVisualConfig(status: string) {
  const clean = status.trim().toLowerCase();
  if (clean.includes('hilang')) {
    return {
      Icon: CircleSlash,
      badgeBg:
        'bg-rose-50 text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800/70',
      buttonClass:
        'bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-500/30 dark:bg-rose-600 dark:hover:bg-rose-500',
      placeholder:
        'Contoh: Unit dilaporkan hilang di pos jaga lantai 2 pada 19 Nov, sudah dicek di area parkir dan ruang radio...',
      helperText:
        'Jelaskan kronologi kehilangan, lokasi terakhir unit terlihat, atau catatan laporan.',
    };
  }
  if (clean.includes('rusak')) {
    return {
      Icon: AlertTriangle,
      badgeBg:
        'bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-800/70',
      buttonClass:
        'bg-red-600 hover:bg-red-700 focus-visible:ring-red-500/30 dark:bg-red-600 dark:hover:bg-red-500',
      placeholder:
        'Contoh: Layar LCD retak dan tombol PTT macet, baterai tidak bisa mengisi daya (rusak berat)...',
      helperText:
        'Jelaskan bagian komponen yang rusak, tingkat kerusakan, atau kondisi fisik terkini.',
    };
  }
  if (clean.includes('pindah')) {
    return {
      Icon: ArrowRightLeft,
      badgeBg:
        'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-800/70',
      buttonClass:
        'bg-indigo-600 hover:bg-indigo-700 focus-visible:ring-indigo-500/30 dark:bg-indigo-600 dark:hover:bg-indigo-500',
      placeholder:
        'Contoh: Unit dipindahkan ke Gudang Cabang Utama / Ruang Server Lantai 3 untuk penataan ulang...',
      helperText:
        'Jelaskan tujuan pemindahan, unit penanggung jawab baru, atau alasan perpindahan.',
    };
  }
  if (clean.includes('kembali')) {
    return {
      Icon: PackageCheck,
      badgeBg:
        'bg-teal-50 text-teal-700 ring-1 ring-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:ring-teal-800/70',
      buttonClass:
        'bg-teal-600 hover:bg-teal-700 focus-visible:ring-teal-500/30 dark:bg-teal-600 dark:hover:bg-teal-500',
      placeholder:
        'Contoh: Unit dikembalikan ke gudang setelah penugasan lapangan dalam kondisi baik dan aksesori lengkap...',
      helperText:
        'Jelaskan kondisi barang saat dikembalikan, kelengkapan aksesori, atau lokasi penyimpanan.',
    };
  }
  if (
    clean.includes('perbaikan') ||
    clean.includes('servis') ||
    clean.includes('maintenance') ||
    clean.includes('kalibrasi')
  ) {
    return {
      Icon: Wrench,
      badgeBg:
        'bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/70',
      buttonClass:
        'bg-amber-600 hover:bg-amber-700 focus-visible:ring-amber-500/30 dark:bg-amber-600 dark:hover:bg-amber-500',
      placeholder:
        'Contoh: Dikirim ke teknisi / vendor untuk penggantian konektor antena dan kalibrasi audio...',
      helperText:
        'Jelaskan keluhan / kendala perbaikan, tempat servis, atau estimasi selesai.',
    };
  }
  return {
    Icon: Tag,
    badgeBg:
      'bg-blue-50 text-blue-700 ring-1 ring-blue-200 dark:bg-blue-950/60 dark:text-sky-300 dark:ring-blue-800/70',
    buttonClass:
      'bg-blue-600 hover:bg-blue-700 focus-visible:ring-blue-500/30 dark:bg-blue-600 dark:hover:bg-blue-500',
    placeholder:
      `Contoh: Catatan perubahan ke status ${status || 'terkait'}, lokasi terbaru, atau keterangan operasional...`,
    helperText:
      `Jelaskan alasan perubahan status ke "${status || 'status ini'}" atau kondisi terkini unit.`,
  };
}

export function StatusDescriptionModal({
  item,
  targetStatus = 'Perbaikan',
  existingItems = [],
  onClose,
  onConfirm,
}: StatusDescriptionModalProps) {
  const { notifyWarning, notifyError } = useNotification();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const snInputRef = useRef<HTMLInputElement>(null);

  const [keterangan, setKeterangan] = useState('');
  const [penggantiAda, setPenggantiAda] = useState(false);
  const [snPengganti, setSnPengganti] = useState('');
  const [snSearchQuery, setSnSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  const [snTouched, setSnTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isReplacementEligible = isStatusWithReplacement(targetStatus);

  useEffect(() => {
    if (!item) return;
    setKeterangan(item.keterangan?.trim() || '');
    setPenggantiAda(Boolean(item.penggantiAda || item.snPengganti));
    setSnPengganti(item.snPengganti?.trim() || '');
    setSnSearchQuery('');
    setIsDropdownOpen(false);
    setTouched(false);
    setSnTouched(false);
    const timer = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [item, targetStatus]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, submitting, onClose]);

  // Close candidate dropdown on outside click
  useEffect(() => {
    if (!isDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isDropdownOpen]);

  // Filter candidates from existing items with status "Tersedia" or "Standby" in the same category/table (namaBarang)
  const availableCandidates = useMemo(() => {
    if (!existingItems || existingItems.length === 0) return [];
    const itemNama = item ? item.namaBarang.trim().toLowerCase() : '';
    const currentItemSnPengganti = item?.snPengganti ? item.snPengganti.trim().toLowerCase() : '';
    const usedReplacementSNs = new Set<string>();
    for (const it of existingItems) {
      if (it.snPengganti && it.snPengganti.trim()) {
        const s = it.snPengganti.trim().toLowerCase();
        if (s !== currentItemSnPengganti) {
          usedReplacementSNs.add(s);
        }
      }
    }

    return existingItems.filter((cand) => {
      if (item && cand.id === item.id) return false;
      const candSn = cand.snBarang.trim().toLowerCase();
      if (item && candSn === item.snBarang.trim().toLowerCase()) {
        return false;
      }
      if (usedReplacementSNs.has(candSn)) {
        return false;
      }
      if (itemNama) {
        const candNama = cand.namaBarang.trim().toLowerCase();
        if (
          candNama !== itemNama &&
          !candNama.includes(itemNama) &&
          !itemNama.includes(candNama)
        ) {
          return false;
        }
      }
      const s = (cand.statusBarang || '').trim().toLowerCase();
      return s.includes('tersedia') || s.includes('standby');
    });
  }, [existingItems, item]);

  // Filtered candidate list based on search term
  const filteredCandidates = useMemo(() => {
    const q = snSearchQuery.trim().toLowerCase();
    if (!q) return availableCandidates;
    return availableCandidates.filter((cand) => {
      return (
        cand.snBarang.toLowerCase().includes(q) ||
        cand.namaBarang.toLowerCase().includes(q) ||
        (cand.modelBarang && cand.modelBarang.toLowerCase().includes(q)) ||
        (cand.lokasiBarang && cand.lokasiBarang.toLowerCase().includes(q))
      );
    });
  }, [availableCandidates, snSearchQuery]);

  // Selected candidate object if snPengganti matches an item in availableCandidates
  const selectedCandidate = useMemo(() => {
    if (!snPengganti.trim()) return null;
    return (
      availableCandidates.find(
        (c) => c.snBarang.trim().toLowerCase() === snPengganti.trim().toLowerCase(),
      ) || null
    );
  }, [availableCandidates, snPengganti]);

  const visual = getStatusVisualConfig(targetStatus);
  const StatusIcon = visual.Icon;
  const trimmedKeterangan = keterangan.trim();
  const trimmedSnPengganti = snPengganti.trim();
  const hasEmptyError = touched && trimmedKeterangan.length === 0;
  const hasSnError = isReplacementEligible && penggantiAda && snTouched && trimmedSnPengganti.length === 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!item) return;
    setTouched(true);

    if (isReplacementEligible && penggantiAda && !trimmedSnPengganti) {
      setSnTouched(true);
      notifyWarning(
        'Nomor SN Pengganti Wajib Diisi',
        'Karena unit pengganti diset "Ada", pilih atau isi No. SN pengganti terlebih dahulu.',
        {
          onDismiss: () => snInputRef.current?.focus(),
        },
      );
      snInputRef.current?.focus();
      return;
    }

    if (!trimmedKeterangan) {
      notifyWarning(
        'Keterangan Barang Wajib Diisi',
        `Masukkan keterangan atau deskripsi kondisi barang untuk status "${targetStatus}".`,
        {
          onDismiss: () => textareaRef.current?.focus(),
        },
      );
      textareaRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await onConfirm(
        item,
        targetStatus,
        toTitleCase(trimmedKeterangan),
        {
          penggantiAda: isReplacementEligible ? penggantiAda : false,
          snPengganti: isReplacementEligible && penggantiAda ? trimmedSnPengganti : '',
        },
      );
      onClose();
    } catch (err) {
      notifyError(
        'Gagal Memperbarui Status',
        err instanceof Error
          ? err.message
          : `Gagal mengubah status barang menjadi ${targetStatus}.`,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const modalContent = (
    <AnimatePresence>
      {item && (
      <motion.div
        key="status-desc-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="status-desc-title"
        onClick={() => {
          if (!submitting) onClose();
        }}
      >
        <motion.div
          key="status-desc-panel"
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 8 }}
          onClick={(e) => e.stopPropagation()}
          className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${visual.badgeBg}`}
              >
                <StatusIcon className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="status-desc-title"
                  className="truncate font-display text-base font-semibold text-slate-900 dark:text-white"
                >
                  Keterangan Barang — Status {targetStatus}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isReplacementEligible
                    ? 'Atur status, opsi unit pengganti, dan keterangan kondisi barang.'
                    : 'Isi keterangan / deskripsi kondisi barang.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Tutup modal keterangan"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Form Body */}
          <form
            noValidate
            onSubmit={handleSubmit}
            className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5 space-y-4"
          >
            {/* Item Summary Card */}
            <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
              <AssetImage
                src={item.gambar}
                alt={item.namaBarang}
                className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {item.namaBarang}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {item.modelBarang || '—'} ·{' '}
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                    SN: {item.snBarang}
                  </span>
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <StatusIndicator status={item.statusBarang} />
                  <span className="text-slate-400">→</span>
                  <StatusIndicator status={targetStatus} />
                </div>
              </div>
            </div>

            {/* Toggle Switch Menu: Pengganti Ada / Tidak Ada (hanya untuk status Perbaikan, Rusak & Hilang) */}
            {isReplacementEligible && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 transition-all dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <ArrowRightLeft className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        Unit Pengganti
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Tersedia unit pengganti untuk barang {targetStatus.toLowerCase()} ini?
                    </p>
                  </div>

                  {/* Toggle Switch */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setPenggantiAda(false);
                        setSnPengganti('');
                        setSnSearchQuery('');
                        setIsDropdownOpen(false);
                        setSnTouched(false);
                      }}
                      className={`text-xs cursor-pointer select-none transition-colors ${
                        !penggantiAda
                          ? 'font-semibold text-slate-900 dark:text-white'
                          : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                      }`}
                    >
                      Tidak Ada
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={penggantiAda}
                      onClick={() => {
                        setPenggantiAda((prev) => {
                          const next = !prev;
                          if (!next) {
                            setSnPengganti('');
                            setSnSearchQuery('');
                            setIsDropdownOpen(false);
                            setSnTouched(false);
                          }
                          return next;
                        });
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 ${
                        penggantiAda
                          ? 'bg-blue-600'
                          : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          penggantiAda ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPenggantiAda(true)}
                      className={`text-xs cursor-pointer select-none transition-colors ${
                        penggantiAda
                          ? 'font-semibold text-blue-600 dark:text-sky-400'
                          : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                      }`}
                    >
                      Ada
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Input SN Pengganti: Hanya muncul jika pengganti diset "Ada" */}
            {isReplacementEligible && penggantiAda && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="space-y-2.5 rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 dark:border-blue-900/50 dark:bg-blue-950/25"
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="status-sn-pengganti-input"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    <Tag className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                    <span>
                      No. SN Pengganti <span className="text-red-600 dark:text-red-400">*</span>
                    </span>
                  </label>
                  <span className="text-[11px] font-medium text-blue-700 dark:text-sky-300">
                    {availableCandidates.length} Unit Tersedia / Standby
                  </span>
                </div>

                {/* Selected Preview Card */}
                {selectedCandidate && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-white p-2.5 shadow-xs dark:border-blue-800 dark:bg-slate-900">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-blue-700 dark:text-sky-400">
                          SN: {selectedCandidate.snBarang}
                        </span>
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                          {selectedCandidate.statusBarang}
                        </span>
                      </div>
                      <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                        {selectedCandidate.namaBarang} · {selectedCandidate.modelBarang}
                      </p>
                      {selectedCandidate.lokasiBarang && (
                        <p className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                          Lokasi: {selectedCandidate.lokasiBarang}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSnPengganti('');
                        setSnSearchQuery('');
                        setIsDropdownOpen(true);
                        snInputRef.current?.focus();
                      }}
                      className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                    >
                      Ganti
                    </button>
                  </div>
                )}

                {/* Selection Trigger (No manual typing allowed) */}
                <div ref={dropdownRef} className="relative">
                  <button
                    ref={snInputRef as unknown as React.RefObject<HTMLButtonElement>}
                    type="button"
                    onClick={() => setIsDropdownOpen((prev) => !prev)}
                    onBlur={() => setSnTouched(true)}
                    aria-invalid={hasSnError}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-white px-3.5 py-2.5 text-left text-xs shadow-xs transition-colors focus:outline-none focus:ring-2 dark:border-slate-700 dark:bg-slate-950/70 ${
                      hasSnError
                        ? 'border-red-500 focus:border-red-600 focus:ring-red-500/25'
                        : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/25 dark:focus:border-sky-400'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Tag className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className={snPengganti ? 'font-mono font-bold text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'}>
                        {snPengganti ? `SN: ${snPengganti}` : 'Pilih unit SN Pengganti dari daftar Tersedia/Standby...'}
                      </span>
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                      {snPengganti && (
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSnPengganti('');
                            setSnSearchQuery('');
                            setIsDropdownOpen(true);
                          }}
                          className="rounded p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                          title="Hapus pilihan"
                        >
                          <X className="h-3.5 w-3.5" />
                        </span>
                      )}
                      <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
                    </span>
                  </button>

                  {/* Dropdown Options from same table */}
                  {isDropdownOpen && (
                    <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                      {/* Search filter inside dropdown */}
                      <div className="mb-1.5 px-2 pt-1">
                        <div className="relative flex items-center">
                          <Search className="absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                          <input
                            type="text"
                            value={snSearchQuery}
                            onChange={(e) => setSnSearchQuery(e.target.value)}
                            placeholder="Cari SN / Nama / Model..."
                            onClick={(e) => e.stopPropagation()}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                          />
                        </div>
                      </div>

                      {filteredCandidates.length > 0 ? (
                        <div className="space-y-1">
                          {filteredCandidates.map((cand) => {
                            const isSelected =
                              snPengganti.trim().toLowerCase() ===
                              cand.snBarang.trim().toLowerCase();
                            return (
                              <button
                                key={cand.id}
                                type="button"
                                onClick={() => {
                                  setSnPengganti(cand.snBarang);
                                  setSnSearchQuery('');
                                  setIsDropdownOpen(false);
                                  setSnTouched(true);
                                }}
                                className={`w-full text-left rounded-lg p-2 transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                                  isSelected
                                    ? 'bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-blue-200'
                                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/80'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                                      {cand.snBarang}
                                    </span>
                                    <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                      {cand.statusBarang}
                                    </span>
                                  </div>
                                  <p className="truncate text-[11px] text-slate-600 dark:text-slate-300">
                                    {cand.namaBarang} · {cand.modelBarang}
                                  </p>
                                  {cand.lokasiBarang && (
                                    <p className="truncate text-[10px] text-slate-400">
                                      Lokasi: {cand.lokasiBarang}
                                    </p>
                                  )}
                                </div>
                                {isSelected && (
                                  <Check className="h-4 w-4 text-blue-600 dark:text-sky-400 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="p-3 text-center text-xs text-slate-500 dark:text-slate-400">
                          {availableCandidates.length === 0
                            ? `Tidak ada barang berstatus "Tersedia" atau "Standby" di tabel "${item?.namaBarang || 'ini'}".`
                            : `Tidak ditemukan unit cocok dengan kata kunci "${snSearchQuery}".`}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {hasSnError ? (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">
                    No. SN Pengganti wajib dipilih atau diisi jika unit pengganti diset "Ada".
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    SN diambil otomatis dari data barang berstatus{' '}
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">Tersedia</span>{' '}
                    atau{' '}
                    <span className="font-semibold text-blue-600 dark:text-sky-400">Standby</span> di tabel yang sama.
                  </p>
                )}
              </motion.div>
            )}

            {/* Keterangan / Deskripsi Barang */}
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="status-desc-textarea"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <FileText className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span>
                    Keterangan / Deskripsi Barang{' '}
                    <span className="text-red-600 dark:text-red-400">*</span>
                  </span>
                </label>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {keterangan.length}/{FIELD_LIMITS.keteranganMax}
                </span>
              </div>
              <textarea
                ref={textareaRef}
                id="status-desc-textarea"
                rows={4}
                required
                maxLength={FIELD_LIMITS.keteranganMax}
                value={keterangan}
                onChange={(e) => handleTitleCaseInput(e, setKeterangan)}
                onCompositionEnd={(e) => handleTitleCaseCompositionEnd(e, setKeterangan)}
                onBlur={() => {
                  setKeterangan((prev) => toTitleCase(prev));
                  setTouched(true);
                }}
                placeholder={visual.placeholder}
                aria-invalid={hasEmptyError}
                className={`w-full resize-y rounded-xl border bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 dark:bg-slate-950/60 dark:text-white dark:placeholder:text-slate-500 ${
                  hasEmptyError
                    ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20 dark:border-red-500/80'
                    : 'border-slate-200 focus:border-blue-600 focus:ring-blue-600/15 dark:border-slate-700 dark:focus:border-sky-400 dark:focus:ring-sky-400/20'
                }`}
              />
              {hasEmptyError ? (
                <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                  Keterangan / deskripsi barang wajib diisi untuk status {targetStatus}.
                </p>
              ) : (
                <p className="mt-1.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  {visual.helperText}
                </p>
              )}
            </div>

            {/* Action Buttons */}
            <div className="mt-2 flex items-center justify-end gap-2.5 border-t border-slate-200 pt-3.5 dark:border-slate-800">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-5 py-2 text-xs font-semibold text-white shadow-md transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 cursor-pointer ${visual.buttonClass}`}
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {submitting
                    ? 'Menyimpan...'
                    : `Simpan Status ${targetStatus}`}
                </span>
              </button>
            </div>
          </form>
        </motion.div>
      </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}
