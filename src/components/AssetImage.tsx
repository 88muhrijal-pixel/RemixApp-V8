import { useEffect, useRef, useState } from 'react';
import { ImageIcon, Package } from 'lucide-react';

interface AssetImageProps {
  src?: string;
  alt: string;
  className?: string;
  onClick?: () => void;
  /** Skip viewport lazy loading (e.g. inside an already-opened detail/zoom modal). */
  eager?: boolean;
  /** IntersectionObserver rootMargin for preloading slightly before entering viewport. */
  rootMargin?: string;
}

const MAX_LOADED_CACHE_SIZE = 500;
const loadedSrcCache = new Set<string>();

function rememberLoadedSrc(src: string): void {
  if (!src || loadedSrcCache.has(src)) return;
  if (loadedSrcCache.size >= MAX_LOADED_CACHE_SIZE) {
    const oldest = loadedSrcCache.values().next().value;
    if (oldest !== undefined) {
      loadedSrcCache.delete(oldest);
    }
  }
  loadedSrcCache.add(src);
}

// Shared IntersectionObserver pool keyed by rootMargin so hundreds of table rows
// share a single browser observer instance instead of allocating one per row.
const observerPool = new Map<
  string,
  {
    observer: IntersectionObserver;
    callbacks: WeakMap<Element, () => void>;
  }
>();

function observeElementVisibility(
  element: Element,
  rootMargin: string,
  onVisible: () => void,
): () => void {
  if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
    onVisible();
    return () => {};
  }

  let entry = observerPool.get(rootMargin);
  if (!entry) {
    const callbacks = new WeakMap<Element, () => void>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const ioEntry of entries) {
          if (ioEntry.isIntersecting || ioEntry.intersectionRatio > 0) {
            const cb = callbacks.get(ioEntry.target);
            if (cb) {
              callbacks.delete(ioEntry.target);
              observer.unobserve(ioEntry.target);
              cb();
            }
          }
        }
      },
      {
        rootMargin,
        threshold: 0.01,
      },
    );
    entry = { observer, callbacks };
    observerPool.set(rootMargin, entry);
  }

  entry.callbacks.set(element, onVisible);
  entry.observer.observe(element);

  return () => {
    const current = observerPool.get(rootMargin);
    if (!current) return;
    current.callbacks.delete(element);
    current.observer.unobserve(element);
  };
}

function isPrintMediaActive(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('print').matches;
}

export function AssetImage({
  src,
  alt,
  className = 'h-11 w-11',
  onClick,
  eager = false,
  rootMargin = '240px 0px',
}: AssetImageProps) {
  const trimmedSrc = src?.trim() ?? '';
  const wasCached = Boolean(trimmedSrc && loadedSrcCache.has(trimmedSrc));

  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(() => wasCached);
  const [shouldLoad, setShouldLoad] = useState(
    () => eager || wasCached || isPrintMediaActive(),
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const validSrc = Boolean(trimmedSrc.length > 0 && !failed);

  // Reset state cleanly whenever src changes
  useEffect(() => {
    setFailed(false);
    if (!trimmedSrc) {
      setLoaded(false);
      setShouldLoad(false);
      return;
    }

    const cached = loadedSrcCache.has(trimmedSrc);
    if (eager || cached || isPrintMediaActive()) {
      setShouldLoad(true);
      setLoaded(cached);
    } else {
      setShouldLoad(false);
      setLoaded(false);
    }
  }, [trimmedSrc, eager]);

  // Observe container visibility using shared IntersectionObserver
  useEffect(() => {
    if (!validSrc || shouldLoad) return;
    const node = containerRef.current;
    if (!node) return;

    return observeElementVisibility(node, rootMargin, () => {
      setShouldLoad(true);
    });
  }, [validSrc, shouldLoad, rootMargin]);

  // Ensure offscreen images still load before printing
  useEffect(() => {
    if (!validSrc || shouldLoad || typeof window === 'undefined') return;

    const handleBeforePrint = () => setShouldLoad(true);
    window.addEventListener('beforeprint', handleBeforePrint);

    let mediaQueryList: MediaQueryList | null = null;
    const handleMediaChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setShouldLoad(true);
      }
    };
    if (typeof window.matchMedia === 'function') {
      mediaQueryList = window.matchMedia('print');
      mediaQueryList.addEventListener?.('change', handleMediaChange);
    }

    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint);
      mediaQueryList?.removeEventListener?.('change', handleMediaChange);
    };
  }, [validSrc, shouldLoad]);

  // Handle already-complete browser-cached images immediately once <img> mounts
  useEffect(() => {
    if (!shouldLoad || !trimmedSrc) return;
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      rememberLoadedSrc(trimmedSrc);
      setLoaded(true);
    }
  }, [shouldLoad, trimmedSrc]);

  if (!validSrc) {
    return (
      <div
        onClick={onClick}
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onKeyDown={
          onClick
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onClick();
                }
              }
            : undefined
        }
        title={alt}
        className={`flex shrink-0 items-center justify-center rounded-md border border-slate-200 bg-gradient-to-br from-slate-100 to-slate-200/70 text-slate-400 dark:border-slate-700 dark:from-slate-800 dark:to-slate-900 dark:text-slate-500 ${
          onClick ? 'cursor-pointer hover:border-slate-300 dark:hover:border-slate-600' : ''
        } ${className}`}
      >
        <Package className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      title={onClick ? `Perbesar foto ${alt}` : alt}
      className={`relative shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800 ${
        onClick ? 'cursor-pointer transition-opacity hover:opacity-90' : ''
      } ${className}`}
    >
      {(!shouldLoad || !loaded) && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 flex items-center justify-center bg-gradient-to-br from-slate-200 via-slate-100 to-slate-200 text-slate-400 dark:from-slate-800 dark:via-slate-700 dark:to-slate-800 dark:text-slate-500 ${
            shouldLoad ? 'animate-pulse' : ''
          }`}
        >
          <ImageIcon className="h-4 w-4 opacity-60" />
        </div>
      )}
      {shouldLoad && (
        <img
          ref={imgRef}
          src={trimmedSrc}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={eager ? 'high' : 'low'}
          referrerPolicy="no-referrer"
          onLoad={() => {
            rememberLoadedSrc(trimmedSrc);
            setLoaded(true);
          }}
          onError={() => {
            setFailed(true);
            setLoaded(true);
          }}
          className={`h-full w-full object-cover transition-opacity duration-200 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
