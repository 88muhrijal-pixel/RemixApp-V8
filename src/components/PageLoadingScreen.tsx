import { useEffect, useId, useState } from 'react';
import { motion } from 'motion/react';
import { BrandLogo } from './BrandLogo';
import {
  getPageLoadingConfig,
  type LoadingSpinnerVariant,
  type PageLoadingConfig,
} from '../utils/pageLoadingConfig';

export interface MintDiskSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: LoadingSpinnerVariant;
  showScanBeam?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<MintDiskSpinnerProps['size']>, string> = {
  sm: 'h-12 w-12',
  md: 'h-16 w-16',
  lg: 'h-24 w-24',
};

const INNER_CLASSES: Record<NonNullable<MintDiskSpinnerProps['size']>, string> = {
  sm: 'h-7 w-7',
  md: 'h-10 w-10',
  lg: 'h-15 w-15',
};

const MATRIX_CELLS: Array<{ x: number; y: number; delay: number; accent?: boolean }> = [
  { x: 35, y: 35, delay: 0.0, accent: true },
  { x: 41, y: 35, delay: 0.14 },
  { x: 47, y: 35, delay: 0.28 },
  { x: 35, y: 41, delay: 0.14 },
  { x: 41, y: 41, delay: 0.28, accent: true },
  { x: 47, y: 41, delay: 0.42 },
  { x: 35, y: 47, delay: 0.28 },
  { x: 41, y: 47, delay: 0.42 },
  { x: 47, y: 47, delay: 0.56, accent: true },
];

export function MintDiskSpinner({
  size = 'lg',
  variant = 'arc',
  showScanBeam = true,
}: MintDiskSpinnerProps) {
  const gradId = useId().replace(/:/g, '_');

  return (
    <div
      className={`relative flex items-center justify-center rounded-2xl border border-slate-200/90 bg-white shadow-[0_14px_30px_-10px_rgba(15,23,42,0.14),0_2px_6px_rgba(15,23,42,0.05)] dark:border-slate-700/80 dark:bg-slate-900 dark:shadow-[0_18px_34px_-12px_rgba(0,0,0,0.65)] ${SIZE_CLASSES[size]}`}
      aria-hidden="true"
    >
      {/* Subtle outer orbital calibration ring */}
      <svg
        viewBox="0 0 80 80"
        className="pointer-events-none absolute inset-0 h-full w-full p-1"
        fill="none"
      >
        {variant === 'arc' && (
          <g className="origin-center animate-spin [animation-duration:3.2s]">
            <circle
              cx="40"
              cy="40"
              r="36"
              stroke={`url(#${gradId}-ring)`}
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeDasharray="48 180"
            />
          </g>
        )}
        {variant === 'dots' && (
          <g className="origin-center animate-spin [animation-duration:4s]">
            {Array.from({ length: 12 }).map((_, idx) => {
              const angle = (idx * 30 * Math.PI) / 180;
              const cx = 40 + 35.5 * Math.sin(angle);
              const cy = 40 - 35.5 * Math.cos(angle);
              return (
                <circle
                  key={idx}
                  cx={cx}
                  cy={cy}
                  r={idx % 3 === 0 ? 1.5 : 1}
                  fill={idx < 4 ? '#0EB983' : '#3C8DBC'}
                  fillOpacity={Math.max(0.18, (idx + 1) / 12)}
                />
              );
            })}
          </g>
        )}
        {variant === 'segments' && (
          <g className="origin-center animate-spin [animation-duration:3.6s]">
            {Array.from({ length: 16 }).map((_, idx) => (
              <rect
                key={idx}
                x="39.25"
                y="2.5"
                width="1.5"
                height={idx % 4 === 0 ? 5 : 3}
                rx="0.75"
                fill={idx % 4 === 0 ? '#0EB983' : '#3C8DBC'}
                fillOpacity={Math.max(0.18, (idx + 1) / 16)}
                transform={`rotate(${idx * 22.5} 40 40)`}
              />
            ))}
          </g>
        )}
        <defs>
          <linearGradient
            id={`${gradId}-ring`}
            x1="4"
            y1="4"
            x2="76"
            y2="76"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#0EB983" />
            <stop offset="100%" stopColor="#3C8DBC" stopOpacity="0.15" />
          </linearGradient>
        </defs>
      </svg>

      {/* Kinetic QR Asset Finder & Wave Matrix Core */}
      <div className={`relative flex items-center justify-center ${INNER_CLASSES[size]}`}>
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full">
          {/* Optical Corner Brackets */}
          <path
            d="M6 15V9.5C6 7.567 7.567 6 9.5 6H15"
            stroke="#3C8DBC"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M49 6H54.5C56.433 6 58 7.567 58 9.5V15"
            stroke="#3C8DBC"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M6 49V54.5C6 56.433 7.567 58 9.5 58H15"
            stroke="#3C8DBC"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M49 58H54.5C56.433 58 58 56.433 58 54.5V49"
            stroke="#0EB983"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {/* Top-Left Finder Square */}
          <rect
            x="13"
            y="13"
            width="16"
            height="16"
            rx="3.2"
            className="stroke-slate-800 dark:stroke-slate-100"
            strokeWidth="3"
          />
          <rect x="18.2" y="18.2" width="5.6" height="5.6" rx="1.2" fill="#0EB983" />

          {/* Top-Right Finder Square */}
          <rect
            x="35"
            y="13"
            width="16"
            height="16"
            rx="3.2"
            className="stroke-slate-800 dark:stroke-slate-100"
            strokeWidth="3"
          />
          <rect x="40.2" y="18.2" width="5.6" height="5.6" rx="1.2" fill="#3C8DBC" />

          {/* Bottom-Left Finder Square */}
          <rect
            x="13"
            y="35"
            width="16"
            height="16"
            rx="3.2"
            className="stroke-slate-800 dark:stroke-slate-100"
            strokeWidth="3"
          />
          <rect x="18.2" y="40.2" width="5.6" height="5.6" rx="1.2" fill="#3C8DBC" />

          {/* Animated Wave Matrix Cells (Bottom-Right Asset Data Grid) */}
          {MATRIX_CELLS.map((cell, idx) => (
            <rect
              key={idx}
              x={cell.x}
              y={cell.y}
              width="4.4"
              height="4.4"
              rx="1.1"
              style={{ animationDelay: `${cell.delay}s` }}
              className={`inventa-qr-cell ${
                cell.accent
                  ? 'fill-[#0EB983]'
                  : 'fill-slate-700 dark:fill-slate-200'
              }`}
            />
          ))}
        </svg>

        {/* Optical Laser Scan Sweep */}
        {showScanBeam && (
          <div
            className="inventa-scan-beam pointer-events-none absolute inset-x-0.5 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-gradient-to-r from-transparent via-[#0EB983] to-transparent shadow-[0_0_8px_rgba(14,185,131,0.65)]"
          />
        )}
      </div>
    </div>
  );
}

export interface PageLoadingScreenProps {
  message?: string;
  submessage?: string;
  inline?: boolean;
  variant?: LoadingSpinnerVariant;
  showScanBeam?: boolean;
  showBlueprintGrid?: boolean;
  showProgressBar?: boolean;
  phasesOverride?: string[];
}

export function PageLoadingScreen({
  message,
  submessage,
  inline = false,
  variant,
  showScanBeam,
  showBlueprintGrid,
  showProgressBar,
  phasesOverride,
}: PageLoadingScreenProps) {
  const [config, setConfig] = useState<PageLoadingConfig>(getPageLoadingConfig);
  const [phaseIndex, setPhaseIndex] = useState(0);

  useEffect(() => {
    const handleUpdate = () => {
      setConfig(getPageLoadingConfig());
    };

    window.addEventListener('storage', handleUpdate);
    window.addEventListener('inventa_page_loading_change', handleUpdate);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('inventa_workspace_sync');
        channel.onmessage = (event) => {
          if (event.data?.type === 'page_loading_updated' && event.data?.payload) {
            setConfig(event.data.payload);
          }
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      window.removeEventListener('storage', handleUpdate);
      window.removeEventListener('inventa_page_loading_change', handleUpdate);
      channel?.close();
    };
  }, []);

  const activeVariant: LoadingSpinnerVariant = variant ?? config.spinnerVariant ?? 'arc';
  const activeMessage = message ?? config.defaultMessage ?? 'Memuat sistem inventaris...';
  const effectiveShowScanBeam = showScanBeam ?? config.showScanBeam ?? true;
  const effectiveShowGrid = showBlueprintGrid ?? config.showBlueprintGrid ?? true;
  const effectiveShowProgressBar = showProgressBar ?? config.showProgressBar ?? true;

  const phases =
    phasesOverride && phasesOverride.length > 0
      ? phasesOverride
      : config.bootPhases && config.bootPhases.length > 0
      ? config.bootPhases
      : ['Memuat data sistem inventaris...'];

  const isDefaultSubmessage = !submessage || submessage === 'InventaApp' || submessage === config.submessage;
  const showRotatingPhase = !inline && config.enableRotatingPhases && isDefaultSubmessage;

  useEffect(() => {
    if (!showRotatingPhase || phases.length === 0) return;
    const interval = Math.max(800, config.phaseDurationMs || 1800);
    const timer = window.setInterval(() => {
      setPhaseIndex((prev) => (prev + 1) % phases.length);
    }, interval);
    return () => window.clearInterval(timer);
  }, [showRotatingPhase, phases.length, config.phaseDurationMs]);

  const currentSubText = showRotatingPhase
    ? phases[phaseIndex % phases.length]
    : submessage ?? config.submessage;

  if (inline) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="relative flex min-h-[300px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-slate-200/90 bg-white px-6 py-12 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        {effectiveShowGrid && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-45 [background-image:radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:20px_20px] [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_75%)] dark:opacity-25 dark:[background-image:radial-gradient(#475569_1px,transparent_1px)]"
          />
        )}
        <div className="relative z-10 flex flex-col items-center">
          <MintDiskSpinner
            size="lg"
            variant={activeVariant}
            showScanBeam={effectiveShowScanBeam}
          />
          <p className="mt-5 font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
            {activeMessage}
          </p>
          {currentSubText && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {currentSubText}
            </p>
          )}
          {effectiveShowProgressBar && (
            <div className="mt-4 h-1 w-40 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <motion.div
                className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#3C8DBC] via-[#0EB983] to-[#3C8DBC]"
                initial={{ x: '-100%' }}
                animate={{ x: ['-100%', '220%'] }}
                transition={{ duration: 1.45, repeat: Infinity, ease: 'easeInOut' }}
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-[#F8FAFC] px-6 py-12 text-center dark:bg-slate-950"
    >
      {/* Subtle Blueprint Ledger Grid Masked Toward Center */}
      {effectiveShowGrid && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-60 [background-image:linear-gradient(to_right,rgba(148,163,184,0.12)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,0.12)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(circle_at_center,black_20%,transparent_72%)] dark:opacity-35 dark:[background-image:linear-gradient(to_right,rgba(71,85,105,0.22)_1px,transparent_1px),linear-gradient(to_bottom,rgba(71,85,105,0.22)_1px,transparent_1px)]"
        />
      )}

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 flex w-full max-w-sm flex-col items-center"
      >
        <div className="mb-8">
          <BrandLogo />
        </div>

        {/* Centerpiece Kinetic QR Matrix & Optical Viewfinder */}
        <div className="relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-4 rounded-3xl border border-slate-200/80 dark:border-slate-800/90"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-8 rounded-[28px] border border-dashed border-slate-200/70 dark:border-slate-800/60"
          />
          <MintDiskSpinner
            size="lg"
            variant={activeVariant}
            showScanBeam={effectiveShowScanBeam}
          />
        </div>

        <h1 className="mt-9 font-display text-base font-semibold tracking-tight text-slate-900 dark:text-white">
          {activeMessage}
        </h1>

        <p className="mt-1.5 min-h-[1.25rem] text-xs font-medium text-slate-500 transition-opacity duration-200 dark:text-slate-400">
          {currentSubText}
        </p>

        {/* Precision Indeterminate Progress Rail */}
        {effectiveShowProgressBar && (
          <div className="mt-5 h-1 w-48 overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-800">
            <motion.div
              className="h-full w-2/5 rounded-full bg-gradient-to-r from-[#3C8DBC] via-[#0EB983] to-[#3C8DBC]"
              initial={{ x: '-100%' }}
              animate={{ x: ['-100%', '260%'] }}
              transition={{ duration: 1.35, repeat: Infinity, ease: 'easeInOut' }}
            />
          </div>
        )}
      </motion.div>
    </div>
  );
}
