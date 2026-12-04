import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Check,
  ExternalLink,
  Info,
  X,
} from 'lucide-react';
import {
  bindAudioUnlockListeners,
  loadNotificationSoundEnabled,
  loadNotificationSoundVolume,
  NOTIF_SOUND_ENABLED_STORAGE_KEY,
  NOTIF_SOUND_VOLUME_STORAGE_KEY,
  playNotificationSound,
  saveNotificationSoundEnabled,
  saveNotificationSoundVolume,
  type NotificationSoundKind,
} from '../utils/notificationSound';

export type NotificationTone = 'success' | 'info' | 'warning' | 'error';

export interface NotificationAction {
  label: string;
  onClick?: () => void;
  href?: string;
}

export interface NotificationConfirmAction {
  label: string;
  onClick: () => void;
  variant?: 'default' | 'warning' | 'danger';
}

export interface NotificationOptions {
  tone?: NotificationTone;
  title: string;
  message: string;
  detail?: ReactNode;
  confirmLabel?: string;
  confirmAction?: NotificationConfirmAction;
  secondaryAction?: NotificationAction;
  onDismiss?: () => void;
  /** Override notification sound effect, or pass false to mute this specific notification. */
  sound?: NotificationSoundKind | false;
}

interface ActiveNotification extends NotificationOptions {
  id: number;
  tone: NotificationTone;
}

interface NotificationContextValue {
  notify: (options: NotificationOptions) => void;
  notifySuccess: (
    title: string,
    message: string,
    extra?: Omit<NotificationOptions, 'tone' | 'title' | 'message'>,
  ) => void;
  notifyInfo: (
    title: string,
    message: string,
    extra?: Omit<NotificationOptions, 'tone' | 'title' | 'message'>,
  ) => void;
  notifyWarning: (
    title: string,
    message: string,
    extra?: Omit<NotificationOptions, 'tone' | 'title' | 'message'>,
  ) => void;
  notifyError: (
    title: string,
    message: string,
    extra?: Omit<NotificationOptions, 'tone' | 'title' | 'message'>,
  ) => void;
  dismissNotification: () => void;
  soundEnabled: boolean;
  soundVolume: number;
  setSoundEnabled: (enabled: boolean) => void;
  toggleSound: () => void;
  setSoundVolume: (volume: number) => void;
  testSound: (kind?: NotificationSoundKind, volumeOverride?: number) => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

const TONE_THEME: Record<
  NotificationTone,
  {
    waveFillClass: string;
    ringBg: string;
    circleBg: string;
    buttonClass: string;
    detailBoxClass: string;
  }
> = {
  success: {
    waveFillClass: 'fill-[#EEF6FF] dark:fill-sky-950/60',
    ringBg: 'bg-[#2F9BFF]/12 dark:bg-[#2F9BFF]/20',
    circleBg: 'bg-[#2F9BFF]',
    buttonClass:
      'bg-[#2589F5] hover:bg-[#1A78E0] focus-visible:outline-[#2589F5] shadow-[0_8px_20px_rgba(37,137,245,0.32)]',
    detailBoxClass:
      'border-blue-100 bg-blue-50/60 text-slate-700 dark:border-sky-800/70 dark:bg-sky-950/45 dark:text-slate-200',
  },
  info: {
    waveFillClass: 'fill-[#EEF6FF] dark:fill-sky-950/60',
    ringBg: 'bg-[#2F9BFF]/12 dark:bg-[#2F9BFF]/20',
    circleBg: 'bg-[#2F9BFF]',
    buttonClass:
      'bg-[#2589F5] hover:bg-[#1A78E0] focus-visible:outline-[#2589F5] shadow-[0_8px_20px_rgba(37,137,245,0.32)]',
    detailBoxClass:
      'border-blue-100 bg-blue-50/60 text-slate-700 dark:border-sky-800/70 dark:bg-sky-950/45 dark:text-slate-200',
  },
  warning: {
    waveFillClass: 'fill-[#FFF7E6] dark:fill-amber-950/45',
    ringBg: 'bg-amber-500/15 dark:bg-amber-500/20',
    circleBg: 'bg-[#F59E0B]',
    buttonClass:
      'bg-[#D97706] hover:bg-[#B45309] focus-visible:outline-[#D97706] shadow-[0_8px_20px_rgba(217,119,6,0.28)]',
    detailBoxClass:
      'border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/45 dark:text-amber-100',
  },
  error: {
    waveFillClass: 'fill-[#FEF2F2] dark:fill-red-950/45',
    ringBg: 'bg-red-500/14 dark:bg-red-500/20',
    circleBg: 'bg-[#EF4444]',
    buttonClass:
      'bg-[#DC2626] hover:bg-[#B91C1C] focus-visible:outline-[#DC2626] shadow-[0_8px_20px_rgba(220,38,38,0.28)]',
    detailBoxClass:
      'border-red-200 bg-red-50/70 text-red-950 dark:border-red-800/70 dark:bg-red-950/45 dark:text-red-100',
  },
};

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<ActiveNotification[]>([]);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(
    loadNotificationSoundEnabled,
  );
  const [soundVolume, setSoundVolumeState] = useState<number>(
    loadNotificationSoundVolume,
  );
  const nextIdRef = useRef(1);
  const lastPlayedIdRef = useRef<number | null>(null);
  const okButtonRef = useRef<HTMLButtonElement | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const soundVolumeRef = useRef(soundVolume);
  soundVolumeRef.current = soundVolume;

  const current = queue[0] ?? null;

  useEffect(() => {
    return bindAudioUnlockListeners();
  }, []);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === NOTIF_SOUND_ENABLED_STORAGE_KEY && e.newValue !== null) {
        setSoundEnabledState(e.newValue !== 'false');
      } else if (e.key === NOTIF_SOUND_VOLUME_STORAGE_KEY && e.newValue !== null) {
        const parsed = Number(e.newValue);
        if (Number.isFinite(parsed)) {
          setSoundVolumeState(Math.min(1, Math.max(0, parsed)));
        }
      }
    };
    window.addEventListener('storage', handleStorage);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('inventa_workspace_sync');
        channel.onmessage = (event) => {
          if (event.data?.type === 'notif_sound_updated' && event.data?.payload) {
            if (typeof event.data.payload.enabled === 'boolean') {
              setSoundEnabledState(event.data.payload.enabled);
            }
            if (typeof event.data.payload.volume === 'number') {
              setSoundVolumeState(
                Math.min(1, Math.max(0, event.data.payload.volume)),
              );
            }
          }
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      window.removeEventListener('storage', handleStorage);
      channel?.close();
    };
  }, []);

  const broadcastSoundSettings = useCallback(
    (enabled: boolean, volume: number) => {
      if (typeof BroadcastChannel === 'undefined') return;
      try {
        const channel = new BroadcastChannel('inventa_workspace_sync');
        channel.postMessage({
          type: 'notif_sound_updated',
          payload: { enabled, volume },
        });
        channel.close();
      } catch {
        // ignore BroadcastChannel failures
      }
    },
    [],
  );

  const setSoundEnabled = useCallback(
    (enabled: boolean) => {
      setSoundEnabledState(enabled);
      saveNotificationSoundEnabled(enabled);
      broadcastSoundSettings(enabled, soundVolumeRef.current);
      if (enabled) {
        void playNotificationSound('info', {
          force: true,
          volume: soundVolumeRef.current,
        });
      }
    },
    [broadcastSoundSettings],
  );

  const toggleSound = useCallback(() => {
    setSoundEnabled(!soundEnabledRef.current);
  }, [setSoundEnabled]);

  const setSoundVolume = useCallback(
    (volume: number) => {
      const clamped = Math.min(1, Math.max(0, volume));
      setSoundVolumeState(clamped);
      saveNotificationSoundVolume(clamped);
      broadcastSoundSettings(soundEnabledRef.current, clamped);
    },
    [broadcastSoundSettings],
  );

  const testSound = useCallback(
    (kind: NotificationSoundKind = 'success', volumeOverride?: number) => {
      void playNotificationSound(kind, {
        force: true,
        volume: volumeOverride ?? soundVolumeRef.current,
      });
    },
    [],
  );

  const queueRef = useRef<ActiveNotification[]>([]);
  queueRef.current = queue;

  const dismissNotification = useCallback(() => {
    const dismissed = queueRef.current[0];
    setQueue((prev) => prev.slice(1));
    if (dismissed?.onDismiss) {
      queueMicrotask(dismissed.onDismiss);
    }
  }, []);

  const notify = useCallback((options: NotificationOptions) => {
    let cleanTitle = options.title;
    let cleanMessage = options.message;
    let cleanDetail = options.detail;

    if (
      typeof cleanMessage === 'string' &&
      cleanMessage.trim().startsWith('{') &&
      cleanMessage.includes('"error"')
    ) {
      try {
        const parsed = JSON.parse(cleanMessage);
        if (parsed && typeof parsed === 'object') {
          const errText = String(parsed.error || '');
          if (
            errText.includes('Missing or insufficient permissions') ||
            errText.includes('permission-denied')
          ) {
            cleanMessage =
              'Izin akses ke database Firestore ditolak oleh server. Pastikan akun Anda telah terdaftar sebagai Admin atau memiliki hak akses yang sesuai.';
          } else if (errText) {
            cleanMessage = errText;
          }
          if (!cleanDetail) {
            cleanDetail = (
              <details className="mt-1">
                <summary className="cursor-pointer text-[11px] font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400">
                  Lihat Detail Teknis
                </summary>
                <pre className="mt-1.5 max-h-28 overflow-auto rounded bg-slate-950 p-2 font-mono text-[10px] text-slate-300">
                  {JSON.stringify(parsed, null, 2)}
                </pre>
              </details>
            );
          }
        }
      } catch {
        // Not valid JSON, keep as is
      }
    }

    const id = nextIdRef.current++;
    const nextItem: ActiveNotification = {
      ...options,
      title: cleanTitle,
      message: cleanMessage,
      detail: cleanDetail,
      id,
      tone: options.tone ?? 'success',
    };
    setQueue((prev) => [...prev, nextItem]);
  }, []);

  const notifySuccess = useCallback(
    (
      title: string,
      message: string,
      extra?: Omit<NotificationOptions, 'tone' | 'title' | 'message'>,
    ) => notify({ ...extra, tone: 'success', title, message }),
    [notify],
  );

  const notifyInfo = useCallback(
    (
      title: string,
      message: string,
      extra?: Omit<NotificationOptions, 'tone' | 'title' | 'message'>,
    ) => notify({ ...extra, tone: 'info', title, message }),
    [notify],
  );

  const notifyWarning = useCallback(
    (
      title: string,
      message: string,
      extra?: Omit<NotificationOptions, 'tone' | 'title' | 'message'>,
    ) => notify({ ...extra, tone: 'warning', title, message }),
    [notify],
  );

  const notifyError = useCallback(
    (
      title: string,
      message: string,
      extra?: Omit<NotificationOptions, 'tone' | 'title' | 'message'>,
    ) => notify({ ...extra, tone: 'error', title, message }),
    [notify],
  );

  useEffect(() => {
    if (!current) return;

    if (lastPlayedIdRef.current !== current.id) {
      lastPlayedIdRef.current = current.id;
      if (current.sound !== false && soundEnabledRef.current) {
        const soundKind: NotificationSoundKind = current.sound ?? current.tone;
        void playNotificationSound(soundKind, {
          volume: soundVolumeRef.current,
        });
      }
    }

    const focusTimer = window.setTimeout(() => {
      okButtonRef.current?.focus();
    }, 30);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        dismissNotification();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [current, dismissNotification]);

  const value = useMemo<NotificationContextValue>(
    () => ({
      notify,
      notifySuccess,
      notifyInfo,
      notifyWarning,
      notifyError,
      dismissNotification,
      soundEnabled,
      soundVolume,
      setSoundEnabled,
      toggleSound,
      setSoundVolume,
      testSound,
    }),
    [
      notify,
      notifySuccess,
      notifyInfo,
      notifyWarning,
      notifyError,
      dismissNotification,
      soundEnabled,
      soundVolume,
      setSoundEnabled,
      toggleSound,
      setSoundVolume,
      testSound,
    ],
  );

  const theme = current ? TONE_THEME[current.tone] : TONE_THEME.success;

  return (
    <NotificationContext.Provider value={value}>
      {children}

      <AnimatePresence>
        {current && (
          <motion.div
            key="app-notification-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1.5px]"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="app-notif-title"
            aria-describedby="app-notif-message"
          >
            <motion.div
              key={current.id}
              initial={{ opacity: 0, scale: 0.9, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              transition={{
                type: 'spring',
                stiffness: 400,
                damping: 28,
                mass: 0.75,
              }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-h-[92dvh] w-full max-w-[440px] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200/80 bg-white shadow-[0_24px_60px_rgba(15,23,42,0.22)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
            >
              {/* Soft curved wave surface matching the notification card motif */}
              <svg
                viewBox="0 0 440 128"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-32 w-full"
              >
                <path
                  d="M0,0 L440,0 L440,56 C355,112 185,126 0,88 Z"
                  className={theme.waveFillClass}
                />
                <circle
                  cx="36"
                  cy="24"
                  r="48"
                  className="fill-white/45 dark:fill-white/5"
                />
              </svg>

              <div className="relative px-6 pt-9 pb-7 text-center sm:px-8 sm:pt-10 sm:pb-8">
                {/* Centered Circular Status Icon */}
                <div className="mx-auto mb-5 flex items-center justify-center">
                  <div className={`rounded-full p-2.5 ${theme.ringBg}`}>
                    <div
                      className={`flex h-16 w-16 items-center justify-center rounded-full text-white shadow-sm ${theme.circleBg}`}
                    >
                      {current.tone === 'success' && (
                        <Check
                          className="h-8 w-8"
                          strokeWidth={3.2}
                          aria-hidden="true"
                        />
                      )}
                      {current.tone === 'info' && (
                        <Info
                          className="h-8 w-8"
                          strokeWidth={2.5}
                          aria-hidden="true"
                        />
                      )}
                      {current.tone === 'warning' && (
                        <AlertTriangle
                          className="h-8 w-8"
                          strokeWidth={2.4}
                          aria-hidden="true"
                        />
                      )}
                      {current.tone === 'error' && (
                        <X
                          className="h-8 w-8"
                          strokeWidth={3.1}
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </div>
                </div>

                <h2
                  id="app-notif-title"
                  className="font-display text-xl font-bold tracking-tight text-slate-800 dark:text-white sm:text-[22px]"
                >
                  {current.title}
                </h2>

                <p
                  id="app-notif-message"
                  className="mx-auto mt-2 max-w-[340px] text-sm leading-relaxed text-slate-600 dark:text-slate-300"
                >
                  {current.message}
                </p>

                {current.detail && (
                  <div
                    className={`mt-4 rounded-xl border px-3.5 py-3 text-left text-xs leading-relaxed ${theme.detailBoxClass}`}
                  >
                    {current.detail}
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                  {current.secondaryAction &&
                    (current.secondaryAction.href ? (
                      <a
                        href={current.secondaryAction.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <span>{current.secondaryAction.label}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          current.secondaryAction?.onClick?.();
                          dismissNotification();
                        }}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        {current.secondaryAction.label}
                      </button>
                    ))}

                  {current.confirmAction ? (
                    <>
                      <button
                        ref={okButtonRef}
                        type="button"
                        onClick={dismissNotification}
                        className="inline-flex min-w-[108px] items-center justify-center rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        {current.confirmLabel ?? 'Batal'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const action = current.confirmAction?.onClick;
                          dismissNotification();
                          action?.();
                        }}
                        className={`inline-flex min-w-[136px] items-center justify-center rounded-lg px-6 py-2.5 text-sm font-semibold text-white transition-all active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer ${
                          current.confirmAction.variant === 'danger'
                            ? 'bg-[#DC2626] hover:bg-[#B91C1C] focus-visible:outline-[#DC2626] shadow-[0_8px_20px_rgba(220,38,38,0.3)]'
                            : current.confirmAction.variant === 'warning'
                              ? 'bg-[#D97706] hover:bg-[#B45309] focus-visible:outline-[#D97706] shadow-[0_8px_20px_rgba(217,119,6,0.28)]'
                              : theme.buttonClass
                        }`}
                      >
                        {current.confirmAction.label}
                      </button>
                    </>
                  ) : (
                    <button
                      ref={okButtonRef}
                      type="button"
                      onClick={dismissNotification}
                      className={`inline-flex min-w-[116px] items-center justify-center rounded-lg px-7 py-2.5 text-sm font-semibold text-white transition-all active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer ${theme.buttonClass}`}
                    >
                      {current.confirmLabel ?? 'Ok'}
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </NotificationContext.Provider>
  );
}

export function useNotification(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error(
      'useNotification must be used within a NotificationProvider',
    );
  }
  return ctx;
}
