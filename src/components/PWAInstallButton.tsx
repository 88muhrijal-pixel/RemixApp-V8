import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  tone?: 'dark' | 'surface';
}

export function PWAInstallButton({
  compact = false,
  tone = 'dark',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const isSurface = tone === 'surface';
  const installableClass = isSurface
    ? 'border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 hover:text-sky-900 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-200 dark:hover:bg-sky-500/25 dark:hover:text-white'
    : 'border-sky-400/35 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25 hover:text-white';
  const iosClass = isSurface
    ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white'
    : 'border-slate-700 bg-white/10 text-slate-200 hover:bg-white/20 hover:text-white';
  const iconClass = isSurface
    ? 'text-sky-600 dark:text-sky-300'
    : 'text-sky-300';

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Pasang InventaApp ke perangkat agar mudah diakses offline & online"
        className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${installableClass} ${
          compact ? 'h-9 px-2.5 text-xs' : 'px-3.5 py-2 text-xs'
        }`}
      >
        <Download className={`h-3.5 w-3.5 shrink-0 ${iconClass}`} />
        <span className={compact ? 'hidden sm:inline' : ''}>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Panduan pasang aplikasi di iPhone / iPad"
          className={`inline-flex items-center gap-1.5 rounded-lg border font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${iosClass} ${
            compact ? 'h-9 px-2.5 text-xs' : 'px-3 py-2 text-xs'
          }`}
        >
          <Download className={`h-3.5 w-3.5 shrink-0 ${iconClass}`} />
          <span className={compact ? 'hidden sm:inline' : ''}>Install App</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-pwa-title"
          >
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
              <div className="flex items-start justify-between gap-3">
                <h3
                  id="ios-pwa-title"
                  className="font-display text-base font-bold text-slate-900 dark:text-white"
                >
                  Pasang di iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Tutup panduan"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <li className="flex items-center gap-2">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 font-mono text-[11px] font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                    1
                  </span>
                  <span>
                    Ketuk ikon <strong className="inline-flex items-center gap-1"><Share className="h-3 w-3" /> Share</strong> di bilah Safari.
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 font-mono text-[11px] font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                    2
                  </span>
                  <span>
                    Gulir ke bawah lalu pilih <strong>Add to Home Screen</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
