export type NotificationSoundKind =
  | 'create'
  | 'update'
  | 'delete'
  | 'success'
  | 'info'
  | 'warning'
  | 'error';

export const NOTIF_SOUND_ENABLED_STORAGE_KEY = 'inventa_notif_sound_enabled_v1';
export const NOTIF_SOUND_VOLUME_STORAGE_KEY = 'inventa_notif_sound_volume_v1';

interface ToneStep {
  frequency: number;
  startOffsetSec: number;
  durationSec: number;
  gain: number;
  wave?: OscillatorType;
  harmonicFreqMultiplier?: number;
  harmonicGain?: number;
}

const SOUND_PATTERNS: Record<NotificationSoundKind, ToneStep[]> = {
  // Bright ascending 3-note chime when adding new inventory data
  create: [
    {
      frequency: 523.25, // C5
      startOffsetSec: 0,
      durationSec: 0.11,
      gain: 0.24,
      wave: 'sine',
      harmonicFreqMultiplier: 2,
      harmonicGain: 0.05,
    },
    {
      frequency: 659.25, // E5
      startOffsetSec: 0.075,
      durationSec: 0.12,
      gain: 0.26,
      wave: 'sine',
      harmonicFreqMultiplier: 2,
      harmonicGain: 0.05,
    },
    {
      frequency: 783.99, // G5
      startOffsetSec: 0.15,
      durationSec: 0.22,
      gain: 0.28,
      wave: 'sine',
      harmonicFreqMultiplier: 2,
      harmonicGain: 0.06,
    },
  ],
  // Crisp balanced two-note confirmation when editing / updating data
  update: [
    {
      frequency: 587.33, // D5
      startOffsetSec: 0,
      durationSec: 0.1,
      gain: 0.24,
      wave: 'triangle',
      harmonicFreqMultiplier: 2,
      harmonicGain: 0.04,
    },
    {
      frequency: 880, // A5
      startOffsetSec: 0.085,
      durationSec: 0.2,
      gain: 0.26,
      wave: 'sine',
      harmonicFreqMultiplier: 2,
      harmonicGain: 0.05,
    },
  ],
  // Soft descending marimba-like pop when deleting data successfully
  delete: [
    {
      frequency: 659.25, // E5
      startOffsetSec: 0,
      durationSec: 0.1,
      gain: 0.24,
      wave: 'triangle',
    },
    {
      frequency: 440, // A4
      startOffsetSec: 0.085,
      durationSec: 0.2,
      gain: 0.26,
      wave: 'sine',
    },
  ],
  // General success chime (export, sync, copy, save settings, QR scan, etc.)
  success: [
    {
      frequency: 587.33, // D5
      startOffsetSec: 0,
      durationSec: 0.1,
      gain: 0.22,
      wave: 'sine',
      harmonicFreqMultiplier: 2,
      harmonicGain: 0.04,
    },
    {
      frequency: 783.99, // G5
      startOffsetSec: 0.08,
      durationSec: 0.2,
      gain: 0.26,
      wave: 'sine',
      harmonicFreqMultiplier: 2,
      harmonicGain: 0.05,
    },
  ],
  // Gentle single bell ping for informational notices
  info: [
    {
      frequency: 783.99, // G5
      startOffsetSec: 0,
      durationSec: 0.18,
      gain: 0.22,
      wave: 'sine',
      harmonicFreqMultiplier: 2,
      harmonicGain: 0.04,
    },
  ],
  // Double amber-style pulse for warnings
  warning: [
    {
      frequency: 523.25, // C5
      startOffsetSec: 0,
      durationSec: 0.11,
      gain: 0.22,
      wave: 'triangle',
    },
    {
      frequency: 440, // A4
      startOffsetSec: 0.13,
      durationSec: 0.16,
      gain: 0.22,
      wave: 'triangle',
    },
  ],
  // Subtle low double alert tone for errors
  error: [
    {
      frequency: 329.63, // E4
      startOffsetSec: 0,
      durationSec: 0.13,
      gain: 0.24,
      wave: 'triangle',
    },
    {
      frequency: 261.63, // C4
      startOffsetSec: 0.14,
      durationSec: 0.22,
      gain: 0.26,
      wave: 'triangle',
    },
  ],
};

let sharedAudioCtx: AudioContext | null = null;
let unlockBound = false;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & {
    webkitAudioContext?: typeof AudioContext;
  };
  return window.AudioContext ?? win.webkitAudioContext ?? null;
}

function getOrCreateAudioContext(): AudioContext | null {
  const Ctx = getAudioContextConstructor();
  if (!Ctx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

export function bindAudioUnlockListeners(): () => void {
  if (typeof window === 'undefined' || unlockBound) return () => {};
  unlockBound = true;

  const unlock = () => {
    const ctx = getOrCreateAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // ignore autoplay errors until next user gesture
      });
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });

  return () => {
    unlockBound = false;
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
    window.removeEventListener('touchstart', unlock);
  };
}

export function loadNotificationSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(NOTIF_SOUND_ENABLED_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function saveNotificationSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(NOTIF_SOUND_ENABLED_STORAGE_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
}

export function loadNotificationSoundVolume(): number {
  if (typeof window === 'undefined') return 0.7;
  try {
    const raw = localStorage.getItem(NOTIF_SOUND_VOLUME_STORAGE_KEY);
    if (raw === null) return 0.7;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return 0.7;
    return Math.min(1, Math.max(0, parsed));
  } catch {
    return 0.7;
  }
}

export function saveNotificationSoundVolume(volume: number): void {
  if (typeof window === 'undefined') return;
  const clamped = Math.min(1, Math.max(0, volume));
  try {
    localStorage.setItem(NOTIF_SOUND_VOLUME_STORAGE_KEY, String(clamped));
  } catch {
    // ignore storage errors
  }
}

function scheduleTone(
  ctx: AudioContext,
  step: ToneStep,
  baseStart: number,
  masterVolume: number,
): void {
  const start = baseStart + step.startOffsetSec;
  const duration = Math.max(0.05, step.durationSec);
  const peakGain = Math.max(0.001, step.gain * masterVolume);

  const osc = ctx.createOscillator();
  const gainNode = ctx.createGain();

  osc.type = step.wave ?? 'sine';
  osc.frequency.setValueAtTime(step.frequency, start);

  // Smooth attack & exponential decay to eliminate clicking/popping
  gainNode.gain.setValueAtTime(0.0001, start);
  gainNode.gain.linearRampToValueAtTime(peakGain, start + 0.012);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gainNode);
  gainNode.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + duration + 0.02);

  if (step.harmonicFreqMultiplier && step.harmonicGain) {
    const harmOsc = ctx.createOscillator();
    const harmGain = ctx.createGain();
    const harmPeak = Math.max(0.001, step.harmonicGain * masterVolume);

    harmOsc.type = 'sine';
    harmOsc.frequency.setValueAtTime(
      step.frequency * step.harmonicFreqMultiplier,
      start,
    );

    harmGain.gain.setValueAtTime(0.0001, start);
    harmGain.gain.linearRampToValueAtTime(harmPeak, start + 0.01);
    harmGain.gain.exponentialRampToValueAtTime(0.0001, start + duration * 0.8);

    harmOsc.connect(harmGain);
    harmGain.connect(ctx.destination);

    harmOsc.start(start);
    harmOsc.stop(start + duration + 0.02);
  }
}

export async function playNotificationSound(
  kind: NotificationSoundKind = 'success',
  options?: { force?: boolean; volume?: number },
): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!options?.force && !loadNotificationSoundEnabled()) return;

  const volume =
    typeof options?.volume === 'number'
      ? Math.min(1, Math.max(0, options.volume))
      : loadNotificationSoundVolume();
  if (volume <= 0.005) return;

  const ctx = getOrCreateAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (ctx.state !== 'running') return;

    const steps = SOUND_PATTERNS[kind] ?? SOUND_PATTERNS.success;
    const baseStart = ctx.currentTime + 0.01;
    for (const step of steps) {
      scheduleTone(ctx, step, baseStart, volume);
    }
  } catch {
    // Never break UI flows if audio playback is blocked by browser policies
  }
}
