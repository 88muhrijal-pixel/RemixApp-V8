export type LoadingSpinnerVariant = 'arc' | 'dots' | 'segments';

export interface PageLoadingConfig {
  /** Visual style of the outer orbital spinner ring */
  spinnerVariant: LoadingSpinnerVariant;
  /** Primary loading header message */
  defaultMessage: string;
  /** Subtitle or brand tagline */
  submessage: string;
  /** Sequence of rotating operational phases during initial boot */
  bootPhases: string[];
  /** Whether to rotate through the boot phases or show static submessage */
  enableRotatingPhases: boolean;
  /** Duration in milliseconds for each rotating phase */
  phaseDurationMs: number;
  /** Whether to display the subtle architectural blueprint grid background */
  showBlueprintGrid: boolean;
  /** Whether to show the optical laser scan sweep beam */
  showScanBeam: boolean;
  /** Whether to show the indeterminate progress bar rail */
  showProgressBar: boolean;
}

export const DEFAULT_PAGE_LOADING_CONFIG: PageLoadingConfig = {
  spinnerVariant: 'arc',
  defaultMessage: 'Memuat sistem inventaris...',
  submessage: 'InventaApp',
  bootPhases: [
    'Menyiapkan katalog aset & serial',
    'Menyinkronkan label QR & histori',
    'Memverifikasi sesi ruang kerja',
  ],
  enableRotatingPhases: true,
  phaseDurationMs: 1800,
  showBlueprintGrid: true,
  showScanBeam: true,
  showProgressBar: true,
};

export const PAGE_LOADING_STORAGE_KEY = 'inventa_page_loading_config_v1';

export function getPageLoadingConfig(): PageLoadingConfig {
  if (typeof window === 'undefined') return DEFAULT_PAGE_LOADING_CONFIG;
  try {
    const raw = localStorage.getItem(PAGE_LOADING_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_PAGE_LOADING_CONFIG,
        ...parsed,
        bootPhases:
          Array.isArray(parsed.bootPhases) && parsed.bootPhases.length > 0
            ? parsed.bootPhases.map((p: unknown) => String(p).trim()).filter(Boolean)
            : DEFAULT_PAGE_LOADING_CONFIG.bootPhases,
      };
    }
  } catch {
    // ignore parse error and fall back to default
  }
  return DEFAULT_PAGE_LOADING_CONFIG;
}

export function savePageLoadingConfig(config: PageLoadingConfig): void {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(config);
    localStorage.setItem(PAGE_LOADING_STORAGE_KEY, serialized);

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const channel = new BroadcastChannel('inventa_workspace_sync');
        channel.postMessage({
          type: 'page_loading_updated',
          payload: config,
        });
        channel.close();
      } catch {
        // ignore BroadcastChannel failure
      }
    }

    // Dispatch custom local window event so the current tab updates immediately
    window.dispatchEvent(new CustomEvent('inventa_page_loading_change', { detail: config }));
  } catch {
    // ignore storage error
  }
}

export function resetPageLoadingConfig(): PageLoadingConfig {
  savePageLoadingConfig(DEFAULT_PAGE_LOADING_CONFIG);
  return DEFAULT_PAGE_LOADING_CONFIG;
}
