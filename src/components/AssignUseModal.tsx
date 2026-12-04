import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Camera,
  Check,
  ImagePlus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { FIELD_LIMITS, type InventoryItem, type InventoryStatus } from '../types/inventory';
import { compressImageToDataUrl, getItemImages } from '../utils/imageUtils';
import { AssetImage } from './AssetImage';
import { CameraCaptureModal } from './CameraCaptureModal';
import { useNotification } from './NotificationProvider';
import {
  handleTitleCaseCompositionEnd,
  handleTitleCaseInput,
  toTitleCase,
} from '../utils/textCase';

interface AssignUseModalProps {
  item: InventoryItem | null;
  targetStatus?: InventoryStatus;
  onClose: () => void;
  onConfirm: (
    item: InventoryItem,
    targetStatus: InventoryStatus,
    pengguna: string,
    gambarList: string[],
  ) => Promise<void>;
}

export function AssignUseModal({
  item,
  targetStatus = 'Digunakan',
  onClose,
  onConfirm,
}: AssignUseModalProps) {
  const { notifyWarning, notifyError, notifySuccess } = useNotification();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [pengguna, setPengguna] = useState('');
  const [gambarList, setGambarList] = useState<string[]>([]);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [processingProgress, setProcessingProgress] = useState<string | null>(null);
  const [isDraggingImages, setIsDraggingImages] = useState(false);
  const processingImage = processingProgress !== null;

  useEffect(() => {
    if (!item) return;
    setPengguna(item.pengguna || '');
    const imgs = getItemImages(item);
    setGambarList(imgs);
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting && !cameraModalOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [item, submitting, cameraModalOpen, onClose]);

  const handleFilesChange = async (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const remainingSlots = Math.max(0, FIELD_LIMITS.maxImagesPerItem - gambarList.length);

    if (remainingSlots === 0) {
      notifyWarning(
        'Batas Foto Tercapai',
        `Maksimal ${FIELD_LIMITS.maxImagesPerItem} gambar per barang. Hapus salah satu foto terlebih dahulu untuk menambah gambar baru.`,
      );
      return;
    }

    const acceptedFiles = files.slice(0, remainingSlots);
    const compressedBatch: string[] = [];

    for (let idx = 0; idx < acceptedFiles.length; idx++) {
      setProcessingProgress(
        acceptedFiles.length > 1
          ? `Memproses (${idx + 1}/${acceptedFiles.length})...`
          : 'Memproses...',
      );
      try {
        const compressed = await compressImageToDataUrl(acceptedFiles[idx]);
        compressedBatch.push(compressed);
      } catch (err) {
        notifyError(
          'Gagal Memproses Gambar',
          err instanceof Error ? err.message : 'Gagal memproses gambar.',
        );
      }
    }

    setProcessingProgress(null);

    if (compressedBatch.length > 0) {
      setGambarList((prev) => {
        const next = [...prev];
        for (const img of compressedBatch) {
          if (!next.includes(img) && next.length < FIELD_LIMITS.maxImagesPerItem) {
            next.push(img);
          }
        }
        return next;
      });
      notifySuccess(
        'Foto Ditambahkan',
        `${compressedBatch.length} foto berhasil ditambahkan ke dokumentasi.`,
      );
    }
  };

  const handleAcceptCameraPhoto = (dataUrl: string) => {
    if (gambarList.length >= FIELD_LIMITS.maxImagesPerItem) {
      notifyWarning(
        'Batas Foto Tercapai',
        `Maksimal ${FIELD_LIMITS.maxImagesPerItem} gambar per barang. Hapus salah satu foto terlebih dahulu untuk menambah gambar baru.`,
      );
      return;
    }
    setGambarList((prev) => {
      if (prev.length < FIELD_LIMITS.maxImagesPerItem && !prev.includes(dataUrl)) {
        return [...prev, dataUrl];
      }
      return prev;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!item) return;
    const trimmedPengguna = toTitleCase(pengguna.trim());
    if (!trimmedPengguna) {
      notifyWarning(
        'Nama Pengguna Diperlukan',
        'Nama pengguna / penanggung jawab wajib diisi sebelum menyimpan status barang.',
      );
      return;
    }
    // Photo is optional for status Digunakan; only username input is required.

    setSubmitting(true);
    try {
      await onConfirm(item, targetStatus, trimmedPengguna, gambarList);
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
    <>
      <AnimatePresence>
        {item && (
        <motion.div
          key="assign-use-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="assign-use-title"
          onClick={() => {
            if (!submitting) onClose();
          }}
        >
          <motion.div
            key="assign-use-panel"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-sky-400">
                  <UserCheck className="h-4 w-4" />
                </div>
                <div>
                  <h2
                    id="assign-use-title"
                    className="font-display text-base font-semibold text-slate-900 dark:text-white"
                  >
                    Tandai Barang {targetStatus}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Masukkan nama pengguna penanggung jawab aset.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Tutup modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Form Body */}
            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5 space-y-4">
              {/* Item Summary Card */}
              <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                <AssetImage
                  src={gambarList[0] || item.gambar}
                  alt={item.namaBarang}
                  className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                />
                <div className="min-w-0">
                  <p className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {item.namaBarang}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {item.modelBarang}
                  </p>
                  <p className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                    SN: {item.snBarang}
                  </p>
                </div>
              </div>

              {/* Nama Pengguna */}
              <div>
                <label
                  htmlFor="assign-pengguna-input"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Nama Pengguna / Penanggung Jawab <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <input
                  id="assign-pengguna-input"
                  type="text"
                  required
                  autoFocus
                  maxLength={FIELD_LIMITS.penggunaMax}
                  value={pengguna}
                  onChange={(e) => handleTitleCaseInput(e, setPengguna)}
                  onCompositionEnd={(e) => handleTitleCaseCompositionEnd(e, setPengguna)}
                  onBlur={() => setPengguna((prev) => toTitleCase(prev))}
                  placeholder="Contoh: Budi Santoso (Divisi IT)"
                  className="h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
                />
              </div>

              {/* Input Gambar / Foto Dokumentasi */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Foto Dokumentasi Barang <span className="text-xs text-slate-400 font-normal">(Opsional)</span>
                  </label>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {gambarList.length}/{FIELD_LIMITS.maxImagesPerItem} foto · Auto-resize maks 2 MB
                  </span>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void handleFilesChange(e.target.files);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    void handleFilesChange(e.target.files);
                    e.target.value = '';
                  }}
                />

                {/* Upload action buttons */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCameraModalOpen(true)}
                    className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <Camera className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                    <span>Kamera Live</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <ImagePlus className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                    <span>Unggah Galeri</span>
                  </button>
                </div>

                {/* Image thumbnails list */}
                {gambarList.length > 0 ? (
                  <div className="grid grid-cols-4 gap-2 pt-1">
                    {gambarList.map((img, idx) => (
                      <div
                        key={`${idx}-${img.slice(0, 32)}`}
                        className={`relative group aspect-square overflow-hidden rounded-xl border bg-slate-100 dark:bg-slate-800 ${
                          idx === 0
                            ? 'border-blue-500 ring-2 ring-blue-500/20'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <AssetImage
                          src={img}
                          alt={`Dokumentasi ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        {idx === 0 && (
                          <span className="absolute top-1 left-1 rounded bg-blue-600 px-1 py-0.5 font-mono text-[9px] font-bold text-white">
                            Utama
                          </span>
                        )}
                        <div className="absolute inset-0 flex items-center justify-center gap-1 bg-slate-950/60 opacity-0 backdrop-blur-xs transition-opacity group-hover:opacity-100">
                          {idx !== 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setGambarList((prev) => {
                                  const target = prev[idx];
                                  return [target, ...prev.filter((_, i) => i !== idx)];
                                });
                              }}
                              className="rounded-lg bg-white/20 p-1 text-white hover:bg-white/40"
                              title="Jadikan foto utama"
                            >
                              <Check className="h-3 w-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setGambarList((prev) => prev.filter((_, i) => i !== idx));
                            }}
                            className="rounded-lg bg-red-600/80 p-1 text-white hover:bg-red-600"
                            title="Hapus foto"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingImages(true);
                    }}
                    onDragLeave={() => setIsDraggingImages(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingImages(false);
                      void handleFilesChange(e.dataTransfer.files);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`flex flex-col items-center justify-center rounded-xl border border-dashed p-4 text-center cursor-pointer transition-colors ${
                      isDraggingImages
                        ? 'border-blue-600 bg-blue-50/50 dark:bg-sky-950/30'
                        : 'border-slate-300 bg-slate-50/50 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/40'
                    }`}
                  >
                    <ImagePlus className="h-6 w-6 text-slate-400" />
                    <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                      Seret foto ke sini atau klik untuk unggah
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      Minimal 1 foto dokumentasi fisik aset wajib ada.
                    </p>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="mt-4 flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting || processingImage}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer shadow-md"
                >
                  <UserCheck className="h-4 w-4" />
                  <span>{submitting ? 'Menyimpan...' : `Simpan Status ${targetStatus}`}</span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
        )}
      </AnimatePresence>

      <CameraCaptureModal
        open={cameraModalOpen}
        remainingSlots={Math.max(0, FIELD_LIMITS.maxImagesPerItem - gambarList.length)}
        onClose={() => setCameraModalOpen(false)}
        onPhotoAccepted={handleAcceptCameraPhoto}
        onTriggerNativeCamera={() => cameraInputRef.current?.click()}
      />
    </>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
