import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Camera,
  Check,
  Flashlight,
  Plus,
  RotateCcw,
  Smartphone,
  SwitchCamera,
  X,
} from 'lucide-react';
import { compressImageToDataUrl } from '../utils/imageUtils';
import { useNotification } from './NotificationProvider';

interface CameraCaptureModalProps {
  open: boolean;
  remainingSlots: number;
  onClose: () => void;
  onPhotoAccepted: (dataUrl: string) => void;
  onTriggerNativeCamera: () => void;
  processImage?: (blob: Blob) => Promise<string>;
}

export function CameraCaptureModal({
  open,
  remainingSlots,
  onClose,
  onPhotoAccepted,
  onTriggerNativeCamera,
  processImage,
}: CameraCaptureModalProps) {
  const { notifyError, notifySuccess } = useNotification();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraAttemptRef = useRef(0);
  const flashTimeoutRef = useRef<number | null>(null);
  const isOpenRef = useRef(open);
  isOpenRef.current = open;

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraStatus, setCameraStatus] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);

  const [capturedDataUrl, setCapturedDataUrl] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [flashActive, setFlashActive] = useState(false);

  const stopStream = useCallback(() => {
    cameraAttemptRef.current += 1;
    if (flashTimeoutRef.current !== null) {
      window.clearTimeout(flashTimeoutRef.current);
      flashTimeoutRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore track stop errors
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchOn(false);
  }, []);

  const startCamera = useCallback(async (targetFacing: 'environment' | 'user') => {
    stopStream();
    const attemptId = ++cameraAttemptRef.current;
    setCameraStatus('starting');
    setErrorMessage(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraStatus('error');
      setErrorMessage(
        'Fitur Live Camera tidak didukung oleh browser ini atau konteks keamanan (HTTPS) belum aktif. Silakan gunakan tombol Kamera Bawaan HP di bawah.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: targetFacing },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });

      if (!isOpenRef.current || cameraAttemptRef.current !== attemptId) {
        stream.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {
            // ignore track stop errors
          }
        });
        return;
      }

      streamRef.current = stream;

      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        const capabilities =
          typeof videoTrack.getCapabilities === 'function'
            ? (videoTrack.getCapabilities() as MediaTrackCapabilities & { torch?: boolean })
            : null;
        setTorchSupported(Boolean(capabilities?.torch));
      }

      if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          if (!isOpenRef.current || cameraAttemptRef.current !== attemptId) {
            return;
          }
          const videoInputs = devices.filter((d) => d.kind === 'videoinput');
          setHasMultipleCameras(videoInputs.length > 1);
        } catch {
          // ignore enumeration error
        }
      }

      const videoEl = videoRef.current;
      if (!videoEl || !isOpenRef.current || cameraAttemptRef.current !== attemptId) {
        return;
      }

      videoEl.srcObject = stream;
      await videoEl.play();
      if (!isOpenRef.current || cameraAttemptRef.current !== attemptId) {
        return;
      }
      setCameraStatus('active');
    } catch (err) {
      if (!isOpenRef.current || cameraAttemptRef.current !== attemptId) {
        return;
      }
      setCameraStatus('error');
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setErrorMessage(
          'Izin kamera belum diberikan. Aktifkan izin kamera di pengaturan browser Anda, atau gunakan Kamera Bawaan HP langsung.',
        );
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setErrorMessage('Tidak ada sensor kamera yang terdeteksi pada perangkat ini.');
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Gagal mengakses kamera. Silakan coba kamera bawaan smartphone.',
        );
      }
    }
  }, [stopStream]);

  useEffect(() => {
    if (open) {
      setCapturedDataUrl(null);
      void startCamera(facingMode);
    } else {
      stopStream();
      setCameraStatus('idle');
      setCapturedDataUrl(null);
    }
    return () => {
      stopStream();
    };
  }, [open, facingMode, startCamera, stopStream]);

  const toggleCameraFacing = () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
  };

  const toggleTorch = async () => {
    const stream = streamRef.current;
    if (!stream) return;
    const [track] = stream.getVideoTracks();
    if (!track) return;
    try {
      const nextTorch = !torchOn;
      type TorchConstraintSet = MediaTrackConstraintSet & { torch?: boolean };
      const advanced: TorchConstraintSet[] = [{ torch: nextTorch }];
      await track.applyConstraints({
        advanced,
      });
      setTorchOn(nextTorch);
    } catch {
      // ignore torch failure
    }
  };

  const handleSnapPhoto = () => {
    const video = videoRef.current;
    if (!video || cameraStatus !== 'active') return;

    if (flashTimeoutRef.current !== null) {
      window.clearTimeout(flashTimeoutRef.current);
    }
    setFlashActive(true);
    flashTimeoutRef.current = window.setTimeout(() => {
      flashTimeoutRef.current = null;
      setFlashActive(false);
    }, 140);

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, video.videoWidth || 1280);
    canvas.height = Math.max(1, video.videoHeight || 720);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const rawDataUrl = canvas.toDataURL('image/jpeg', 0.92);
    setCapturedDataUrl(rawDataUrl);
  };

  const handleRetake = () => {
    setCapturedDataUrl(null);
    if (cameraStatus !== 'active') {
      void startCamera(facingMode);
    }
  };

  const handleAcceptPhoto = async (andContinue = false) => {
    if (!capturedDataUrl) return;
    setProcessing(true);
    try {
      // Compress frame through app standard auto-resize compressor (max 2 MB)
      const blob = await (await fetch(capturedDataUrl)).blob();
      const compressed = processImage
        ? await processImage(blob)
        : await compressImageToDataUrl(blob);
      onPhotoAccepted(compressed);
      notifySuccess('Foto Ditambahkan', 'Hasil jepretan kamera berhasil disimpan ke dokumentasi.');

      if (andContinue && remainingSlots > 1) {
        setCapturedDataUrl(null);
        setProcessing(false);
      } else {
        onClose();
      }
    } catch (err) {
      notifyError('Gagal Memproses Foto', err instanceof Error ? err.message : 'Gagal memproses gambar.');
      setProcessing(false);
    }
  };

  if (!open) return null;

  return (
    <AnimatePresence>
      <motion.div
        key="camera-modal-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-md sm:p-5"
        role="dialog"
        aria-modal="true"
        aria-labelledby="camera-modal-title"
      >
        <motion.div
          key="camera-modal-panel"
          initial={{ opacity: 0, scale: 0.95, y: 14 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="relative flex max-h-[94dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-white shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/80 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/20 text-blue-400">
                <Camera className="h-4 w-4" />
              </div>
              <div>
                <h3 id="camera-modal-title" className="font-display text-sm font-semibold text-white">
                  Kamera Dokumentasi Aset
                </h3>
                <p className="text-[11px] text-slate-400">
                  {capturedDataUrl ? 'Periksa hasil foto sebelum disimpan' : 'Arahkan kamera ke barang atau nomor seri'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300">
                Sisa: {remainingSlots} foto
              </span>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
                aria-label="Tutup kamera"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Viewfinder / Preview Stage */}
          <div className="relative flex min-h-[320px] flex-1 items-center justify-center overflow-hidden bg-black sm:min-h-[400px]">
            {flashActive && (
              <div className="pointer-events-none absolute inset-0 z-30 bg-white opacity-85 transition-opacity duration-150" />
            )}

            {capturedDataUrl ? (
              <div className="relative flex h-full w-full items-center justify-center p-2">
                <img
                  src={capturedDataUrl}
                  alt="Hasil jepretan kamera"
                  className="max-h-[60vh] w-auto max-w-full rounded-lg object-contain shadow-lg"
                />
                <span className="absolute top-4 left-4 rounded-full bg-slate-950/80 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-400 backdrop-blur-xs">
                  Pratinjau Foto
                </span>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={`h-full w-full object-cover transition-opacity duration-300 ${
                    cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'
                  }`}
                />

                {/* Viewfinder Target Guidelines */}
                {cameraStatus === 'active' && (
                  <div className="pointer-events-none absolute inset-6 flex items-center justify-center border-2 border-dashed border-white/35 rounded-2xl">
                    <div className="absolute top-2 left-3 rounded-md bg-black/50 px-2 py-0.5 font-mono text-[10px] text-white/80 backdrop-blur-xs">
                      {facingMode === 'environment' ? 'Kamera Belakang' : 'Kamera Depan'}
                    </div>
                    <div className="h-10 w-10 border-t-2 border-l-2 border-blue-400 absolute top-0 left-0 rounded-tl-xl" />
                    <div className="h-10 w-10 border-t-2 border-r-2 border-blue-400 absolute top-0 right-0 rounded-tr-xl" />
                    <div className="h-10 w-10 border-b-2 border-l-2 border-blue-400 absolute bottom-0 left-0 rounded-bl-xl" />
                    <div className="h-10 w-10 border-b-2 border-r-2 border-blue-400 absolute bottom-0 right-0 rounded-br-xl" />
                  </div>
                )}

                {/* Camera Starting Spinner */}
                {cameraStatus === 'starting' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/80 text-center p-4">
                    <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
                    <p className="text-xs font-medium text-slate-300">Menghubungkan ke sensor kamera...</p>
                  </div>
                )}

                {/* Error Banner */}
                {cameraStatus === 'error' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950 p-6 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/20 text-red-400">
                      <AlertCircle className="h-6 w-6" />
                    </div>
                    <div className="max-w-sm">
                      <h4 className="font-semibold text-white">Live Viewfinder Tidak Aktif</h4>
                      <p className="mt-1 text-xs text-slate-400 leading-relaxed">{errorMessage}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onTriggerNativeCamera();
                      }}
                      className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md transition-transform hover:bg-blue-500 active:scale-95 cursor-pointer"
                    >
                      <Smartphone className="h-4 w-4" />
                      <span>Buka Kamera Bawaan HP</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Bottom Toolbar & Action Bar */}
          <div className="border-t border-slate-800 bg-slate-950/90 px-4 py-3.5 sm:px-6">
            {capturedDataUrl ? (
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={handleRetake}
                  disabled={processing}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Ambil Ulang</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  {remainingSlots > 1 && (
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => handleAcceptPhoto(true)}
                      className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl border border-blue-600/60 bg-blue-950/60 px-3.5 py-2.5 text-xs font-semibold text-blue-300 hover:bg-blue-900/60 disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Simpan &amp; Foto Lagi</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => handleAcceptPhoto(false)}
                    className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-md transition-all hover:bg-emerald-500 active:scale-95 disabled:opacity-50 cursor-pointer"
                  >
                    <Check className="h-4 w-4" />
                    <span>{processing ? 'Memproses...' : 'Gunakan Foto Ini'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                {/* Secondary: Native Camera Shortcut */}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onTriggerNativeCamera();
                  }}
                  title="Gunakan aplikasi kamera sistem smartphone Anda"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700 hover:text-white transition-colors cursor-pointer"
                >
                  <Smartphone className="h-4 w-4 text-slate-400" />
                  <span className="hidden sm:inline">Kamera Sistem HP</span>
                  <span className="sm:hidden">Kamera HP</span>
                </button>

                {/* Central Big Shutter Button */}
                <div className="flex items-center justify-center">
                  <button
                    type="button"
                    disabled={cameraStatus !== 'active'}
                    onClick={handleSnapPhoto}
                    title="Jepret Foto"
                    aria-label="Ambil foto"
                    className="group relative flex h-14 w-14 items-center justify-center rounded-full border-4 border-white bg-red-600 shadow-xl transition-all duration-150 hover:scale-105 active:scale-90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <div className="h-10 w-10 rounded-full bg-white transition-transform group-hover:scale-95 group-active:scale-80" />
                  </button>
                </div>

                {/* Camera controls: Flip camera & Torch */}
                <div className="flex items-center gap-1.5">
                  {torchSupported && cameraStatus === 'active' && (
                    <button
                      type="button"
                      onClick={toggleTorch}
                      title={torchOn ? 'Matikan Senter' : 'Nyalakan Senter'}
                      aria-label="Toggle senter flash"
                      className={`rounded-xl border p-2 transition-colors cursor-pointer ${
                        torchOn
                          ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                          : 'border-slate-700 bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      <Flashlight className="h-4 w-4" />
                    </button>
                  )}

                  {hasMultipleCameras && (
                    <button
                      type="button"
                      disabled={cameraStatus !== 'active'}
                      onClick={toggleCameraFacing}
                      title="Ganti Kamera Depan / Belakang"
                      aria-label="Ganti kamera"
                      className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <SwitchCamera className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
