import { ImageIcon, QrCode } from 'lucide-react';

interface QrCardsSkeletonProps {
  count?: number;
  layout?: 'grid' | 'list';
}

export function QrCardsSkeleton({
  count = 8,
  layout = 'grid',
}: QrCardsSkeletonProps) {
  return (
    <div className="space-y-4">
      {/* Control Bar Skeleton */}
      <div
        aria-hidden="true"
        className="flex flex-col gap-2.5 rounded-xl border border-slate-200/90 bg-white px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center gap-2.5">
          <div className="inventa-shimmer h-4 w-24 rounded-md bg-slate-200/85 dark:bg-slate-700" />
          <div className="inventa-shimmer h-3 w-52 max-w-[55vw] rounded-md bg-slate-100 dark:bg-slate-800" />
        </div>
        <div className="inventa-shimmer h-8 w-56 rounded-lg bg-slate-200/75 dark:bg-slate-700/80" />
      </div>

      {layout === 'list' ? (
        <div
          role="status"
          aria-busy="true"
          aria-label="Memuat data aset dan label QR dalam mode list"
          className="space-y-2.5"
        >
          <span className="sr-only">Memuat daftar aset dan label QR...</span>
          {Array.from({ length: Math.min(count, 8) }).map((_, index) => (
            <article
              key={index}
              aria-hidden="true"
              className="flex flex-col justify-between gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:flex-row sm:items-center sm:gap-4 sm:px-4 sm:py-3.5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3.5">
                <div className="flex shrink-0 items-center gap-2.5">
                  <div className="inventa-shimmer flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-200/75 text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                    <ImageIcon className="h-5 w-5 opacity-60" />
                  </div>

                  <div className="inventa-shimmer flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-xl border border-slate-200/90 bg-slate-50 p-1.5 dark:border-slate-700 dark:bg-slate-800/70">
                    <QrCode className="h-7 w-7 text-slate-300 dark:text-slate-600" />
                  </div>
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="inventa-shimmer h-4 w-48 max-w-[70%] rounded-md bg-slate-200/90 dark:bg-slate-700/90" />
                  <div className="inventa-shimmer h-3 w-32 max-w-[50%] rounded-md bg-slate-100 dark:bg-slate-800" />
                  <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                    <div className="inventa-shimmer h-3.5 w-24 rounded-md bg-slate-200/80 dark:bg-slate-700" />
                    <div className="inventa-shimmer h-3.5 w-28 rounded-md bg-slate-100 dark:bg-slate-800" />
                    <div className="inventa-shimmer h-3.5 w-20 rounded-md bg-slate-100 dark:bg-slate-800" />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 sm:justify-end sm:border-t-0 sm:border-l sm:border-slate-100 sm:pt-0 sm:pl-4 dark:border-slate-800 dark:sm:border-slate-800">
                <div className="inventa-shimmer h-8 w-28 rounded-lg bg-slate-200/75 dark:bg-slate-700/75" />
                <div className="flex items-center gap-1">
                  <div className="inventa-shimmer h-8 w-8 rounded-lg bg-slate-200/70 dark:bg-slate-700/70" />
                  <div className="inventa-shimmer h-8 w-8 rounded-lg bg-slate-200/70 dark:bg-slate-700/70" />
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div
          role="status"
          aria-busy="true"
          aria-label="Memuat data aset dan gambar galeri QR"
          className="grid grid-cols-1 gap-4 @[520px]/main:grid-cols-2 @[840px]/main:grid-cols-3 @[1120px]/main:grid-cols-4 sm:gap-5"
        >
          <span className="sr-only">Memuat galeri aset dan label QR...</span>
          {Array.from({ length: count }).map((_, index) => (
            <article
              key={index}
              aria-hidden="true"
              className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                {/* Asset Image & QR Label Preview Skeleton */}
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/75 px-4 py-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="inventa-shimmer flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-200/75 text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                    <ImageIcon className="h-5 w-5 opacity-60" />
                  </div>

                  <div className="inventa-shimmer flex h-[74px] w-[74px] shrink-0 items-center justify-center rounded-xl border border-slate-200/90 bg-white p-1.5 dark:border-slate-700 dark:bg-slate-800">
                    <QrCode className="h-7 w-7 text-slate-300 dark:text-slate-600" />
                  </div>
                </div>

                {/* Title, Model, Status & 3 Metadata Rows Skeleton */}
                <div className="p-4">
                  <div className="space-y-1.5">
                    <div className="inventa-shimmer h-4 w-4/5 rounded-md bg-slate-200/90 dark:bg-slate-700" />
                    <div className="inventa-shimmer h-3 w-1/2 rounded-md bg-slate-100 dark:bg-slate-800" />
                  </div>

                  <div className="inventa-shimmer mt-2.5 h-5 w-24 rounded-md bg-slate-200/80 dark:bg-slate-700/80" />

                  <div className="mt-3.5 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-3">
                      <div className="inventa-shimmer h-3 w-8 rounded bg-slate-100 dark:bg-slate-800" />
                      <div className="inventa-shimmer h-3 w-28 rounded bg-slate-200/90 dark:bg-slate-700" />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="inventa-shimmer h-3 w-14 rounded bg-slate-100 dark:bg-slate-800" />
                      <div className="inventa-shimmer h-3 w-24 rounded bg-slate-200/70 dark:bg-slate-700/80" />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="inventa-shimmer h-3 w-12 rounded bg-slate-100 dark:bg-slate-800" />
                      <div className="inventa-shimmer h-3 w-20 rounded bg-slate-100 dark:bg-slate-800" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Card Footer Skeleton */}
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-800/30">
                <div className="inventa-shimmer h-8 flex-1 rounded-lg bg-slate-200/75 dark:bg-slate-700/80" />
                <div className="flex items-center gap-1">
                  <div className="inventa-shimmer h-8 w-8 rounded-lg bg-slate-200/70 dark:bg-slate-700/70" />
                  <div className="inventa-shimmer h-8 w-8 rounded-lg bg-slate-200/70 dark:bg-slate-700/70" />
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
