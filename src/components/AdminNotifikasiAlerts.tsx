import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  PackagePlus,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { NotifikasiItem } from '../types/notifikasi';
import {
  markNotifikasiAsRead,
  subscribeToNotifikasi,
} from '../lib/notifikasiFirebase';
import { playNotificationSound, type NotificationSoundKind } from '../utils/notificationSound';
import { useNotification } from './NotificationProvider';

interface AdminNotifikasiAlertsProps {
  isAdmin: boolean;
  adminUid: string;
  onOpenItemDetail?: (itemId: string) => void;
  onOpenModal?: () => void;
}

interface ActiveAlertToast {
  id: string;
  item: NotifikasiItem;
}

const MAX_ACTIVE_TOASTS = 2;

export function AdminNotifikasiAlerts({
  isAdmin,
  adminUid,
  onOpenItemDetail,
  onOpenModal,
}: AdminNotifikasiAlertsProps) {
  const { soundEnabled, soundVolume } = useNotification();
  const [toasts, setToasts] = useState<ActiveAlertToast[]>([]);
  const hasHydratedRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const toastTimersRef = useRef<Map<string, number>>(new Map());
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const soundVolumeRef = useRef(soundVolume);
  soundVolumeRef.current = soundVolume;

  const dismissToast = useCallback((toastId: string) => {
    const timerId = toastTimersRef.current.get(toastId);
    if (timerId) {
      window.clearTimeout(timerId);
      toastTimersRef.current.delete(toastId);
    }
    setToasts((prev) => prev.filter((t) => t.id !== toastId));
  }, []);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  // Real-time Firestore subscription to `notifikasi`
  useEffect(() => {
    if (!isAdmin || !adminUid) {
      setToasts([]);
      return;
    }

    hasHydratedRef.current = false;
    seenIdsRef.current = new Set();

    const unsubscribe = subscribeToNotifikasi(
      (incoming) => {
        if (incoming.length === 0) {
          seenIdsRef.current.clear();
        }

        if (incoming.length < 100) {
          const activeIds = new Set(incoming.map((n) => n.id));
          setToasts((prev) => {
            const remaining = prev.filter((t) => activeIds.has(t.id));
            if (remaining.length !== prev.length) {
              prev.forEach((t) => {
                if (!activeIds.has(t.id)) {
                  const timerId = toastTimersRef.current.get(t.id);
                  if (timerId) {
                    window.clearTimeout(timerId);
                    toastTimersRef.current.delete(t.id);
                  }
                }
              });
            }
            return remaining;
          });
        }

        // Initial snapshot hydration: seed seen IDs without alerting old events
        if (!hasHydratedRef.current) {
          hasHydratedRef.current = true;
          incoming.forEach((item) => {
            seenIdsRef.current.add(item.id);
          });
          return;
        }

        // Detect newly arrived notifications
        const newlyArrived = incoming.filter((item) => !seenIdsRef.current.has(item.id));
        if (newlyArrived.length === 0) return;

        newlyArrived.forEach((item) => {
          seenIdsRef.current.add(item.id);
        });

        // Filter only important alerts (penambahan barang or status change)
        const alertsToDisplay = newlyArrived.filter((item) => item.isPenting);
        if (alertsToDisplay.length === 0) return;

        // Play audio alert
        if (soundEnabledRef.current) {
          const first = alertsToDisplay[0];
          const soundKind: NotificationSoundKind =
            first.level === 'kritis'
              ? 'delete'
              : first.tipe === 'penambahan_barang'
                ? 'create'
                : 'info';
          void playNotificationSound(soundKind, {
            volume: soundVolumeRef.current,
          });
        }

        // Add real-time pop-up toasts
        setToasts((prev) => {
          const next = [...prev];
          for (const item of alertsToDisplay.slice(0, MAX_ACTIVE_TOASTS).reverse()) {
            if (next.some((t) => t.id === item.id)) continue;
            next.unshift({ id: item.id, item });

            // Set auto-dismiss timer (9 seconds)
            const timer = window.setTimeout(() => {
              dismissToast(item.id);
            }, 9000);
            toastTimersRef.current.set(item.id, timer);
          }
          return next.slice(0, MAX_ACTIVE_TOASTS);
        });
      },
      () => {
        // Error handling handled by subscribeToNotifikasi
      },
    );

    return () => {
      unsubscribe();
    };
  }, [isAdmin, adminUid, dismissToast]);

  const handleToastAcknowledge = async (toast: ActiveAlertToast) => {
    dismissToast(toast.id);
    try {
      await markNotifikasiAsRead(toast.id, adminUid);
    } catch {
      // ignore
    }
  };

  const handleToastInspect = (toast: ActiveAlertToast) => {
    dismissToast(toast.id);
    void markNotifikasiAsRead(toast.id, adminUid).catch(() => {
      // ignore error when marking notification read
    });
    if (onOpenItemDetail) {
      onOpenItemDetail(toast.item.itemId);
    } else if (onOpenModal) {
      onOpenModal();
    }
  };

  if (!isAdmin) return null;

  return (
    <div
      aria-live="assertive"
      aria-label="Alert Notifikasi Real-Time Admin Utama"
      className="no-print pointer-events-none fixed top-20 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-md max-h-[calc(100vh-6rem)] flex-col gap-3 overflow-y-auto overscroll-contain p-1"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const isCritical = toast.item.level === 'kritis';
          const isAddition = toast.item.tipe === 'penambahan_barang';

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 40, scale: 0.94 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 30, scale: 0.94 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className={`pointer-events-auto overflow-hidden rounded-2xl border bg-white/95 p-4 shadow-2xl backdrop-blur-md dark:bg-slate-900/95 ${
                isCritical
                  ? 'border-rose-500/80 ring-2 ring-rose-500/30 dark:border-rose-600'
                  : isAddition
                    ? 'border-emerald-500/80 ring-2 ring-emerald-500/30 dark:border-emerald-600'
                    : 'border-amber-500/80 ring-2 ring-amber-500/30 dark:border-amber-600'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  {/* Alert Icon */}
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-xs ring-1 ${
                      isCritical
                        ? 'bg-rose-100 text-rose-700 ring-rose-300 dark:bg-rose-950/70 dark:text-rose-300 dark:ring-rose-800'
                        : isAddition
                          ? 'bg-emerald-100 text-emerald-700 ring-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800'
                          : 'bg-amber-100 text-amber-700 ring-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:ring-amber-800'
                    }`}
                  >
                    {isCritical ? (
                      <AlertCircle className="h-5 w-5 animate-pulse" />
                    ) : isAddition ? (
                      <PackagePlus className="h-5 w-5" />
                    ) : (
                      <AlertTriangle className="h-5 w-5" />
                    )}
                  </div>

                  {/* Body Content */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white uppercase tracking-wider dark:bg-sky-600">
                        <ShieldAlert className="h-3 w-3 text-amber-300" />
                        Admin Utama
                      </span>

                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          isCritical
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            : isAddition
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        }`}
                      >
                        {isAddition
                          ? 'Penambahan Barang Baru'
                          : isCritical
                            ? 'Perubahan Status Kritis'
                            : 'Perubahan Status Penting'}
                      </span>
                    </div>

                    <h4 className="mt-1 font-display text-xs font-bold text-slate-900 dark:text-white truncate">
                      {toast.item.judul}
                    </h4>

                    <p className="mt-0.5 text-xs font-medium text-slate-700 dark:text-slate-300 leading-snug line-clamp-2">
                      {toast.item.pesan}
                    </p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {toast.item.namaBarang}
                      </span>
                      <span>·</span>
                      <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1 rounded">
                        SN: {toast.item.snBarang}
                      </span>
                      <span>·</span>
                      <span>Oleh: {toast.item.dibuatOleh}</span>
                    </div>

                    {/* Action Bar */}
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToastInspect(toast)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 active:scale-95 cursor-pointer dark:bg-sky-600 dark:hover:bg-sky-500"
                      >
                        <span>Lihat Unit</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToastAcknowledge(toast)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 cursor-pointer dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-300"
                      >
                        <Check className="h-3 w-3" />
                        <span>Tandai Dibaca</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Dismiss Button */}
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Tutup alert notifikasi"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
