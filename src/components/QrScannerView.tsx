import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import jsQR from 'jsqr';
import {
  QrCode,
  Search,
  Camera,
  Check,
  Copy,
  AlertTriangle,
  Clock,
  Shield,
  RefreshCcw,
  SwitchCamera,
  Flashlight,
  ImageUp,
  X,
} from 'lucide-react';
import {
  type InventoryItem,
  type InventoryHistoryEntry,
} from '../types/inventory';
import { subscribeToItemHistory } from '../lib/firebase';
import { getItemImages } from '../utils/imageUtils';
import { AssetImage } from './AssetImage';
import { StatusIndicator } from './StatusIndicator';
import { QrCodeImage } from './QrCodeImage';
import { useNotification } from './NotificationProvider';
import { PortalSelectMenu } from './TableMenuControls';

interface QrScannerViewProps {
  items: InventoryItem[];
  onOpenItem?: (item: InventoryItem) => void;
  onEditItem?: (item: InventoryItem) => void;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

function findMatchingInventoryItem(
  rawCode: string,
  items: InventoryItem[],
): InventoryItem | null {
  const normalized = rawCode.trim().toLowerCase();
  if (!normalized) return null;

  // 1. Exact QR code or SN match
  const exactMatch = items.find(
    (item) =>
      item.qrcode.trim().toLowerCase() === normalized ||
      item.snBarang.trim().toLowerCase() === normalized,
  );
  if (exactMatch) return exactMatch;

  // 2. Structured QR code segments (e.g. "INV|SN-AUR-2026-0041|AURORA-14")
  const segments = normalized
    .split(/[|\n,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3 && s !== 'inv');

  for (const seg of segments) {
    const segmentMatch = items.find(
      (item) =>
        item.snBarang.trim().toLowerCase() === seg ||
        item.qrcode.trim().toLowerCase() === seg,
    );
    if (segmentMatch) return segmentMatch;
  }

  // 3. Partial containment fallback
  return (
    items.find(
      (item) =>
        item.qrcode.toLowerCase().includes(normalized) ||
        normalized.includes(item.qrcode.trim().toLowerCase()) ||
        (item.snBarang.trim().length >= 3 &&
          normalized.includes(item.snBarang.trim().toLowerCase())),
    ) ?? null
  );
}

function getCameraErrorMessage(err: unknown): string {
  if (err instanceof DOMException) {
    switch (err.name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
        return 'Izin akses kamera ditolak. Silakan izinkan akses kamera pada pengaturan browser Anda lalu coba lagi.';
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return 'Perangkat kamera tidak ditemukan. Pastikan kamera terhubung atau gunakan fitur pindai dari file gambar QR.';
      case 'NotReadableError':
      case 'TrackStartError':
        return 'Kamera sedang digunakan oleh aplikasi lain. Tutup aplikasi lain yang memakai kamera lalu coba lagi.';
      case 'OverconstrainedError':
        return 'Kamera tidak mendukung resolusi atau mode yang diminta. Coba ganti ke kamera lain.';
      case 'SecurityError':
        return 'Akses kamera memerlukan koneksi aman (HTTPS) atau localhost.';
      default:
        return err.message || 'Gagal mengakses kamera perangkat.';
    }
  }
  return err instanceof Error
    ? err.message
    : 'Terjadi kesalahan saat mengaktifkan kamera.';
}

export function QrScannerView({
  items,
  onOpenItem: _onOpenItem,
  onEditItem,
}: QrScannerViewProps) {
  const { notifySuccess, notifyInfo, notifyWarning, notifyError } = useNotification();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [historyEntries, setHistoryEntries] = useState<InventoryHistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [copiedSnId, setCopiedSnId] = useState<string | null>(null);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  // Web MediaDevices API camera scanner state
  const [scanningCamera, setScanningCamera] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<
    'idle' | 'starting' | 'active' | 'error'
  >('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [unmatchedQrText, setUnmatchedQrText] = useState<string | null>(null);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [requestedDeviceId, setRequestedDeviceId] = useState<string>('');
  const [activeDeviceId, setActiveDeviceId] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScanTimeRef = useRef<number>(0);
  const lastDecodedRef = useRef<{ value: string; time: number }>({
    value: '',
    time: 0,
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const itemsRef = useRef<InventoryItem[]>(items);
  const retryTimerRef = useRef<number | null>(null);
  const copiedSnTimerRef = useRef<number | null>(null);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
      if (copiedSnTimerRef.current !== null) {
        window.clearTimeout(copiedSnTimerRef.current);
      }
    };
  }, []);

  const activeItem = useMemo(() => {
    if (!selectedItemId) return null;
    return items.find((i) => i.id === selectedItemId) ?? null;
  }, [items, selectedItemId]);

  // Match items by QR code, SN, name, or model when searching
  const matchedItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items.slice(0, 10);
    return items.filter(
      (item) =>
        item.qrcode.toLowerCase().includes(q) ||
        item.snBarang.toLowerCase().includes(q) ||
        item.namaBarang.toLowerCase().includes(q) ||
        (item.modelBarang ?? '').toLowerCase().includes(q) ||
        (item.pengguna ?? '').toLowerCase().includes(q),
    );
  }, [items, searchQuery]);

  // Auto-select first matched item if exact SN or QR matches
  useEffect(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    const exact = items.find(
      (i) =>
        i.qrcode.toLowerCase() === q ||
        i.snBarang.toLowerCase() === q ||
        i.qrcode.toLowerCase().includes(q),
    );
    if (exact && exact.id !== selectedItemId) {
      setSelectedItemId(exact.id);
    }
  }, [searchQuery, items, selectedItemId]);

  useEffect(() => {
    setActivePhotoIndex(0);
  }, [activeItem?.id]);

  // Subscribe to history of active item
  useEffect(() => {
    if (!activeItem) {
      setHistoryEntries([]);
      setLoadingHistory(false);
      return;
    }

    setLoadingHistory(true);
    const unsubscribe = subscribeToItemHistory(
      activeItem.id,
      activeItem.ownerId,
      (entries) => {
        setHistoryEntries(entries);
        setLoadingHistory(false);
      },
      () => {
        setLoadingHistory(false);
      },
    );

    return () => unsubscribe();
  }, [activeItem]);

  const stopCameraStream = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        track.stop();
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchSupported(false);
    setTorchOn(false);
  }, []);

  const handleCloseScanner = useCallback(() => {
    stopCameraStream();
    setScanningCamera(false);
    setCameraStatus('idle');
    setCameraError(null);
    setUnmatchedQrText(null);
  }, [stopCameraStream]);

  const handleDecodedPayload = useCallback(
    (rawValue: string) => {
      const cleaned = rawValue.trim();
      if (!cleaned) return;

      const now = Date.now();
      if (
        lastDecodedRef.current.value === cleaned &&
        now - lastDecodedRef.current.time < 1800
      ) {
        return;
      }
      lastDecodedRef.current = { value: cleaned, time: now };

      const matched = findMatchingInventoryItem(cleaned, itemsRef.current);
      if (matched) {
        setSelectedItemId(matched.id);
        setSearchQuery(matched.snBarang);
        setUnmatchedQrText(null);
        notifySuccess(
          'QR Code Terdeteksi',
          `Aset ${matched.namaBarang} (${matched.snBarang}) berhasil dipindai.`,
        );
        stopCameraStream();
        setScanningCamera(false);
        setCameraStatus('idle');
      } else {
        setUnmatchedQrText(cleaned);
        setSearchQuery(cleaned);
        notifyWarning(
          'QR Code Tidak Terdaftar',
          `Kode "${cleaned}" terbaca, namun tidak ditemukan aset yang cocok.`,
        );
      }
    },
    [notifySuccess, notifyWarning, stopCameraStream],
  );

  // Start Web MediaDevices camera stream & QR frame decoding loop when modal is open
  useEffect(() => {
    if (!scanningCamera) {
      stopCameraStream();
      return;
    }

    let cancelled = false;

    const startCameraAndScanner = async () => {
      stopCameraStream();
      setCameraStatus('starting');
      setCameraError(null);
      setUnmatchedQrText(null);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraStatus('error');
        setCameraError(
          'Browser atau konteks saat ini tidak mendukung Web MediaDevices API. Gunakan HTTPS atau unggah foto QR Code.',
        );
        return;
      }

      try {
        const videoConstraints: MediaTrackConstraints = requestedDeviceId
          ? {
              deviceId: { exact: requestedDeviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }
          : {
              facingMode: { ideal: facingMode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;

        // Check torch capability on active video track
        const [videoTrack] = stream.getVideoTracks();
        if (videoTrack) {
          const settings = videoTrack.getSettings?.();
          if (settings?.deviceId) {
            setActiveDeviceId(settings.deviceId);
          }
          const capabilities =
            typeof videoTrack.getCapabilities === 'function'
              ? (videoTrack.getCapabilities() as MediaTrackCapabilities & {
                  torch?: boolean;
                })
              : null;
          setTorchSupported(Boolean(capabilities?.torch));
        }

        // Enumerate available video input devices once permission is granted
        if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
          try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            if (!cancelled) {
              setVideoDevices(devices.filter((d) => d.kind === 'videoinput'));
            }
          } catch {
            // ignore enumeration failures
          }
        }

        const videoEl = videoRef.current;
        if (!videoEl) return;

        videoEl.srcObject = stream;
        await videoEl.play();

        if (cancelled) return;
        setCameraStatus('active');

        const barcodeDetector =
          typeof window !== 'undefined' && window.BarcodeDetector
            ? new window.BarcodeDetector({ formats: ['qr_code'] })
            : null;

        const scanFrame = async (timestamp: number) => {
          if (cancelled || !streamRef.current) return;

          if (
            timestamp - lastScanTimeRef.current >= 90 &&
            videoEl.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA &&
            videoEl.videoWidth > 0 &&
            videoEl.videoHeight > 0
          ) {
            lastScanTimeRef.current = timestamp;

            if (!canvasRef.current) {
              canvasRef.current = document.createElement('canvas');
            }
            const canvas = canvasRef.current;
            const maxDim = 720;
            const scale = Math.min(
              1,
              maxDim / Math.max(videoEl.videoWidth, videoEl.videoHeight),
            );
            const targetW = Math.max(1, Math.floor(videoEl.videoWidth * scale));
            const targetH = Math.max(1, Math.floor(videoEl.videoHeight * scale));

            if (canvas.width !== targetW || canvas.height !== targetH) {
              canvas.width = targetW;
              canvas.height = targetH;
            }

            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(videoEl, 0, 0, targetW, targetH);

              let decodedValue = '';

              if (barcodeDetector) {
                try {
                  const detected = await barcodeDetector.detect(canvas);
                  if (detected.length > 0 && detected[0]?.rawValue) {
                    decodedValue = detected[0].rawValue;
                  }
                } catch {
                  // fallback to jsQR below
                }
              }

              if (!decodedValue) {
                const imageData = ctx.getImageData(0, 0, targetW, targetH);
                const code = jsQR(imageData.data, targetW, targetH, {
                  inversionAttempts: 'attemptBoth',
                });
                if (code?.data) {
                  decodedValue = code.data;
                }
              }

              if (decodedValue && !cancelled) {
                handleDecodedPayload(decodedValue);
                if (!streamRef.current) return;
              }
            }
          }

          if (!cancelled && streamRef.current) {
            rafRef.current = requestAnimationFrame((ts) => {
              void scanFrame(ts);
            });
          }
        };

        rafRef.current = requestAnimationFrame((ts) => {
          void scanFrame(ts);
        });
      } catch (err) {
        if (!cancelled) {
          setCameraStatus('error');
          setCameraError(getCameraErrorMessage(err));
        }
      }
    };

    void startCameraAndScanner();

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [
    scanningCamera,
    requestedDeviceId,
    facingMode,
    handleDecodedPayload,
    stopCameraStream,
  ]);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const nextTorch = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: nextTorch } as MediaTrackConstraintSet],
      });
      setTorchOn(nextTorch);
    } catch {
      notifyError('Senter Tidak Tersedia', 'Perangkat kamera gagal menyalakan lampu flash.');
    }
  };

  const handleSwitchCamera = () => {
    if (videoDevices.length > 1) {
      const currentId = requestedDeviceId || activeDeviceId;
      const currentIdx = videoDevices.findIndex(
        (d) => d.deviceId === currentId,
      );
      const nextDevice = videoDevices[(currentIdx + 1) % videoDevices.length];
      if (nextDevice) {
        setRequestedDeviceId(nextDevice.deviceId);
        return;
      }
    }
    setRequestedDeviceId('');
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handleScanImageFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const imageUrl = URL.createObjectURL(file);
      try {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('File gambar tidak dapat dimuat.'));
          img.src = imageUrl;
        });

        const maxDim = 1024;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.floor(img.width * scale));
        const h = Math.max(1, Math.floor(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('Kanvas tidak tersedia.');
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const decoded = jsQR(imageData.data, w, h, {
          inversionAttempts: 'attemptBoth',
        });

        if (decoded?.data) {
          handleDecodedPayload(decoded.data);
        } else {
          notifyWarning(
            'QR Tidak Terbaca',
            'Tidak ditemukan QR code yang jelas pada gambar tersebut.',
          );
        }
      } finally {
        URL.revokeObjectURL(imageUrl);
      }
    } catch (err) {
      notifyError(
        'Gagal Memindai Gambar',
        err instanceof Error ? err.message : 'Gagal membaca file gambar QR.',
      );
    }
  };

  const handleCopySn = async (item: InventoryItem) => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard tidak tersedia di konteks browser ini.');
      }
      await navigator.clipboard.writeText(item.snBarang);
      setCopiedSnId(item.id);
      notifySuccess('SN Disalin', `Nomor seri ${item.snBarang} berhasil disalin ke clipboard.`);
      if (copiedSnTimerRef.current !== null) {
        window.clearTimeout(copiedSnTimerRef.current);
      }
      copiedSnTimerRef.current = window.setTimeout(() => {
        copiedSnTimerRef.current = null;
        setCopiedSnId(null);
      }, 2500);
    } catch {
      notifyError('Gagal Menyalin SN', 'Browser membatasi akses clipboard otomatis.');
    }
  };

  const handleSelectCode = (item: InventoryItem) => {
    setSelectedItemId(item.id);
    setSearchQuery(item.snBarang);
    notifyInfo('Aset Dipilih', `Menampilkan detail & riwayat untuk ${item.namaBarang}.`);
  };

  return (
    <div className="space-y-6">
      {/* Clean Search & Quick Scan Toolbar (no duplicate h1 heading) */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-2.5 @[680px]/main:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Ketik SN barang, nama, atau isi kode QR (Contoh: INV|SN-AUR-2026-0041)..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScanningCamera(true)}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 sm:flex-initial whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>Scan via Kamera</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 sm:flex-initial whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ImageUp className="h-4 w-4" aria-hidden="true" />
              <span>Upload Foto QR</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleScanImageFile}
              className="sr-only"
              aria-label="Unggah gambar QR code untuk dipindai"
            />
          </div>
        </div>
      </div>

      {/* Live Web MediaDevices Camera QR Scanner Modal */}
      <AnimatePresence>
        {scanningCamera && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="Pemindai Kamera QR Code"
            onClick={handleCloseScanner}
          >
            <motion.div
              initial={{ scale: 0.96, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.96, y: 12 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Camera className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Pemindai Kamera QR Code
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleCloseScanner}
                  aria-label="Tutup kamera scanner"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-5">
                {/* Live Camera Viewport */}
                <div className="relative mx-auto aspect-4/3 w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`h-full w-full object-cover transition-opacity duration-200 ${
                      cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'
                    }`}
                  />

                  {/* Viewfinder reticle when camera is active */}
                  {cameraStatus === 'active' && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="relative h-44 w-44 sm:h-52 sm:w-52">
                        <span className="absolute top-0 left-0 h-6 w-6 rounded-tl-md border-t-3 border-l-3 border-emerald-400" />
                        <span className="absolute top-0 right-0 h-6 w-6 rounded-tr-md border-t-3 border-r-3 border-emerald-400" />
                        <span className="absolute bottom-0 left-0 h-6 w-6 rounded-bl-md border-b-3 border-l-3 border-emerald-400" />
                        <span className="absolute right-0 bottom-0 h-6 w-6 rounded-br-md border-r-3 border-b-3 border-emerald-400" />
                      </div>
                    </div>
                  )}

                  {cameraStatus === 'starting' && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 px-6 text-center text-white">
                      <RefreshCcw className="h-6 w-6 animate-spin text-sky-400" />
                      <p className="text-xs font-medium">
                        Meminta izin & mengaktifkan kamera perangkat...
                      </p>
                    </div>
                  )}

                  {cameraStatus === 'error' && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/95 px-6 text-center text-white">
                      <AlertTriangle className="h-7 w-7 text-amber-400" />
                      <p className="max-w-xs text-xs leading-relaxed text-slate-200">
                        {cameraError}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setRequestedDeviceId('');
                            setActiveDeviceId('');
                            setScanningCamera(false);
                            if (retryTimerRef.current !== null) {
                              window.clearTimeout(retryTimerRef.current);
                            }
                            retryTimerRef.current = window.setTimeout(() => {
                              retryTimerRef.current = null;
                              setScanningCamera(true);
                            }, 60);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                        >
                          <RefreshCcw className="h-3.5 w-3.5" />
                          <span>Coba Lagi</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 cursor-pointer"
                        >
                          <ImageUp className="h-3.5 w-3.5" />
                          <span>Upload Foto QR</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Live Controls Row */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {cameraStatus === 'active'
                      ? 'Arahkan label QR code aset ke dalam bingkai pemindai.'
                      : 'Pastikan izin kamera diaktifkan pada browser Anda.'}
                  </p>

                  <div className="flex items-center gap-2">
                    {torchSupported && cameraStatus === 'active' && (
                      <button
                        type="button"
                        onClick={handleToggleTorch}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          torchOn
                            ? 'border-amber-400 bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <Flashlight className="h-3.5 w-3.5" />
                        <span>{torchOn ? 'Senter Hidup' : 'Senter'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleSwitchCamera}
                      disabled={cameraStatus === 'starting'}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <SwitchCamera className="h-3.5 w-3.5" />
                      <span>Ganti Kamera</span>
                    </button>
                  </div>
                </div>

                {videoDevices.length > 1 && (
                  <div className="mt-2.5">
                    <PortalSelectMenu
                      ariaLabel="Pilih perangkat kamera"
                      headerLabel="Pilih Perangkat Kamera"
                      leadingIcon={Camera}
                      fullWidth
                      value={requestedDeviceId || activeDeviceId}
                      onChange={setRequestedDeviceId}
                      options={videoDevices.map((dev, index) => ({
                        value: dev.deviceId,
                        label: dev.label || `Kamera ${index + 1}`,
                        Icon: Camera,
                      }))}
                    />
                  </div>
                )}

                {unmatchedQrText && (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                    <p className="font-semibold">QR Code terbaca, aset belum cocok:</p>
                    <p className="mt-0.5 break-all font-mono text-[11px]">
                      {unmatchedQrText}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/70">
                {cameraStatus !== 'error' ? (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline cursor-pointer dark:text-sky-400"
                  >
                    <ImageUp className="h-3.5 w-3.5" />
                    <span>Pindai dari File Gambar</span>
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Gunakan tombol unggah foto QR di atas
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleCloseScanner}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Tutup
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Layout: Search Results List + Active Item Details & History */}
      <div className="grid grid-cols-1 gap-6 @[880px]/main:grid-cols-12">
        {/* Left column: Quick Selector / Match List */}
        <div className="@[880px]/main:col-span-5 space-y-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Hasil Pencarian Aset ({matchedItems.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Klik pada aset untuk melihat rincian dan riwayat lengkap.
            </p>

            <div className="mt-3.5 divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[520px] overflow-y-auto pr-1">
              {matchedItems.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Tidak ditemukan barang yang sesuai dengan kata kunci.
                </div>
              ) : (
                matchedItems.map((item) => {
                  const isSelected = item.id === selectedItemId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectCode(item)}
                      className={`flex w-full items-center gap-3 px-3.5 py-3 text-left transition-all cursor-pointer rounded-xl my-1.5 ${
                        isSelected
                          ? 'border border-blue-600 bg-blue-50/70 shadow-xs dark:bg-blue-950/40 dark:border-blue-500'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 border border-transparent'
                      }`}
                    >
                      <AssetImage
                        src={item.gambar}
                        alt={item.namaBarang}
                        className="h-11 w-11 shrink-0 rounded-lg border border-slate-200/80 dark:border-slate-700 object-cover shadow-xs"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                            {item.namaBarang}
                          </p>
                          <StatusIndicator status={item.statusBarang} />
                        </div>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {item.modelBarang}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-blue-700 dark:text-sky-400">
                          {item.snBarang}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right column: Active Item Detailed View & History Audit Trail */}
        <div className="@[880px]/main:col-span-7 space-y-6">
          {!activeItem ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center shadow-xs">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-sky-500/10 dark:text-sky-400">
                <QrCode className="h-6 w-6" />
              </div>
              <h3 className="font-display text-base font-bold text-slate-800 dark:text-white">
                Belum Ada Aset yang Dipilih
              </h3>
              <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                Pilih salah satu barang dari daftar pencarian di sebelah kiri atau pindai kode QR untuk menampilkan detail aset dan riwayat audit perubahannya.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Active Item Card */}
              <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-col gap-2.5 border-b border-slate-100 bg-slate-50/80 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="min-w-0">
                    <span className="font-mono text-xs font-semibold text-blue-700 dark:text-sky-400">
                      ID Aset: {activeItem.id}
                    </span>
                    <h2 className="truncate font-display text-lg font-bold text-slate-900 dark:text-white">
                      {activeItem.namaBarang}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <StatusIndicator status={activeItem.statusBarang} />
                    {onEditItem && (
                      <button
                        type="button"
                        onClick={() => onEditItem(activeItem)}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer shadow-xs"
                      >
                        Ubah Aset
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-5 p-4 @[560px]/main:grid-cols-2 sm:p-6">
                  <div className="space-y-4">
                    {(() => {
                      const activeImages = getItemImages(activeItem);
                      const safeIdx =
                        activePhotoIndex < activeImages.length ? activePhotoIndex : 0;
                      const currentImg = activeImages[safeIdx] ?? activeItem.gambar;
                      return (
                        <div className="space-y-2.5">
                          <div className="flex items-center gap-4">
                            <AssetImage
                              src={currentImg}
                              alt={activeItem.namaBarang}
                              className="h-20 w-20 rounded-xl border border-slate-200 dark:border-slate-700 object-cover shadow-xs"
                            />
                            <div>
                              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Model / Tipe</p>
                              <p className="text-sm font-semibold text-slate-900 dark:text-white">{activeItem.modelBarang}</p>
                              <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">Nomor Seri (SN)</p>
                              <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                                <span>{activeItem.snBarang}</span>
                                <button
                                  type="button"
                                  onClick={() => handleCopySn(activeItem)}
                                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                                  title="Salin SN"
                                >
                                  {copiedSnId === activeItem.id ? (
                                    <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>
                          {activeImages.length > 1 && (
                            <div className="flex flex-wrap gap-1.5">
                              {activeImages.map((imgSrc, idx) => (
                                <button
                                  key={`${idx}-${imgSrc.slice(0, 24)}`}
                                  type="button"
                                  onClick={() => setActivePhotoIndex(idx)}
                                  className={`overflow-hidden rounded-lg border p-0.5 transition-all cursor-pointer ${
                                    idx === safeIdx
                                      ? 'border-blue-600 ring-2 ring-blue-500/40'
                                      : 'border-slate-200 opacity-75 hover:opacity-100 dark:border-slate-700'
                                  }`}
                                >
                                  <AssetImage
                                    src={imgSrc}
                                    alt={`${activeItem.namaBarang} ${idx + 1}`}
                                    className="h-10 w-10 rounded-md object-cover"
                                  />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    <div className="space-y-1.5 text-xs">
                      <p className="flex justify-between border-b border-slate-100 py-1.5 dark:border-slate-800">
                        <span className="text-slate-500 dark:text-slate-400">Pengguna / Penanggung Jawab:</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{activeItem.pengguna || '— Belum ditugaskan'}</span>
                      </p>
                      <p className="flex justify-between border-b border-slate-100 py-1.5 dark:border-slate-800">
                        <span className="text-slate-500 dark:text-slate-400">Tanggal Pencatatan:</span>
                        <span className="font-mono text-slate-800 dark:text-slate-200">{activeItem.tanggal}</span>
                      </p>
                      {(() => {
                        const latestStatusEntry = historyEntries.find(
                          (e) =>
                            e.fieldChanged === 'statusBarang' ||
                            e.fieldChanged === 'keduanya' ||
                            e.fieldChanged === 'dibuat',
                        );
                        const actorName =
                          activeItem.lastStatusChangedBy ||
                          latestStatusEntry?.changedBy ||
                          '';
                        const actorAt =
                          activeItem.lastStatusChangedAt ||
                          latestStatusEntry?.tanggal ||
                          '';
                        if (!actorName) return null;
                        return (
                          <p className="flex justify-between gap-2 border-b border-slate-100 py-1.5 dark:border-slate-800">
                            <span className="text-slate-500 dark:text-slate-400">Pengubah Status Terakhir:</span>
                            <span className="text-right font-semibold text-blue-700 dark:text-sky-400">
                              {actorName}
                              {actorAt ? (
                                <span className="ml-1 font-mono text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                  ({actorAt})
                                </span>
                              ) : null}
                            </span>
                          </p>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-100 bg-slate-50/60 p-4 text-center dark:border-slate-800 dark:bg-slate-800/40">
                    <QrCodeImage value={activeItem.qrcode} size={120} />
                    <p className="mt-2 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      {activeItem.qrcode}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                      QR Code valid & terdaftar dalam sistem
                    </p>
                  </div>
                </div>
              </div>

              {/* Change History Audit Trail Card */}
              <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                    <h3 className="font-display font-bold text-slate-900 dark:text-white">
                      Riwayat Perubahan & Audit Trail ({historyEntries.length})
                    </h3>
                  </div>
                </div>

                <div className="p-5">
                  {loadingHistory ? (
                    <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      Memuat riwayat perubahan...
                    </div>
                  ) : historyEntries.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      Belum ada catatan riwayat perubahan untuk aset ini.
                    </div>
                  ) : (
                    <div className="relative space-y-4 pl-4 before:absolute before:left-1.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
                      {historyEntries.map((entry, index) => (
                        <div key={entry.id || index} className="relative pl-6">
                          <div className="absolute -left-[21px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-white bg-blue-600 shadow-xs dark:border-slate-900" />
                          <div className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center rounded-md bg-blue-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-blue-800 dark:bg-blue-950/70 dark:text-sky-300 uppercase">
                                {entry.fieldChanged}
                              </span>
                              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                {entry.tanggal}
                              </span>
                            </div>

                            <div className="mt-2 text-xs text-slate-700 dark:text-slate-300 space-y-1">
                              {entry.fieldChanged === 'dibuat' ? (
                                <p>Aset pertama kali dicatat dalam inventaris oleh <strong className="text-slate-900 dark:text-white">{entry.changedBy}</strong>.</p>
                              ) : entry.fieldChanged === 'pengguna' ? (
                                <p>
                                  Pengguna diubah dari <span className="font-semibold text-slate-900 dark:text-white">{entry.previousPengguna || '—'}</span> menjadi <span className="font-semibold text-blue-700 dark:text-sky-400">{entry.newPengguna || '—'}</span>.
                                </p>
                              ) : entry.fieldChanged === 'statusBarang' ? (
                                <p>
                                  Status diubah dari <span className="font-semibold text-slate-900 dark:text-white">{entry.previousStatus || '—'}</span> menjadi <span className="font-semibold text-blue-700 dark:text-sky-400">{entry.newStatus}</span>.
                                </p>
                              ) : entry.fieldChanged === 'dataBarang' ? (
                                <p>
                                  {entry.changeSummary || 'Data atau jumlah stok barang diperbarui.'}
                                </p>
                              ) : entry.fieldChanged === 'dihapus' ? (
                                <p>
                                  {entry.changeSummary || 'Data barang dihapus dari inventaris.'}
                                </p>
                              ) : (
                                <p>
                                  Perubahan pengguna & status. Status baru: <strong className="text-slate-900 dark:text-white">{entry.newStatus}</strong>, Pengguna baru: <strong className="text-blue-700 dark:text-sky-400">{entry.newPengguna || '—'}</strong>.
                                </p>
                              )}
                            </div>

                            <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200/60 dark:border-slate-800 pt-2">
                              <Shield className="h-3 w-3 text-slate-400 dark:text-slate-300" />
                              <span>
                                Petugas: <strong className="text-slate-700 dark:text-slate-200">{entry.changedBy}</strong>
                                {entry.changedByEmail ? ` (${entry.changedByEmail})` : ''}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
