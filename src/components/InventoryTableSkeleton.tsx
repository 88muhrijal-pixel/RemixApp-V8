import { ImageIcon, QrCode } from 'lucide-react';

interface InventoryTableSkeletonProps {
  rowCount?: number;
  showKodeBarangColumn?: boolean;
  showBulkActionsBar?: boolean;
  tableDensity?: 'comfortable' | 'compact';
  showActionsColumn?: boolean;
}

export function InventoryTableSkeleton({
  rowCount = 7,
  showKodeBarangColumn = true,
  showBulkActionsBar = true,
  tableDensity = 'comfortable',
  showActionsColumn = true,
}: InventoryTableSkeletonProps) {
  const isCompact = tableDensity === 'compact';
  const cellPy = isCompact ? 'py-2' : 'py-3';

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuat data tabel inventaris barang"
      className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      <span className="sr-only">Memuat data tabel inventaris barang...</span>
      <div className="overflow-x-auto overscroll-x-contain">
        <table className="w-full border-separate border-spacing-0 text-left text-sm">
          <thead>
            <tr className="bg-slate-50/95 text-xs font-semibold text-slate-600 [&>th]:border-b [&>th]:border-slate-200 dark:bg-slate-800/95 dark:text-slate-300 dark:[&>th]:border-slate-700">
              {showBulkActionsBar && (
                <th className="w-10 py-3 pl-4 pr-2">
                  <div className="inventa-shimmer h-4 w-4 rounded border-slate-300 bg-slate-200/80 dark:bg-slate-700" />
                </th>
              )}
              <th className="hidden w-10 px-2 py-3 font-mono text-[11px] font-semibold text-slate-400 md:table-cell">
                No.
              </th>
              <th className="hidden px-3 py-3 whitespace-nowrap sm:table-cell">
                <div className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                  <ImageIcon className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                  <span>Foto</span>
                </div>
              </th>
              {showKodeBarangColumn && (
                <th className="px-3 py-3 whitespace-nowrap">
                  <div className="inventa-shimmer h-4 w-24 rounded-md bg-slate-200/80 dark:bg-slate-700" />
                </th>
              )}
              <th className="px-3 py-3 whitespace-nowrap">
                <div className="inventa-shimmer h-4 w-28 rounded-md bg-slate-200/80 dark:bg-slate-700" />
              </th>
              <th className="px-3 py-3 whitespace-nowrap">
                <div className="inventa-shimmer h-4 w-24 rounded-md bg-slate-200/80 dark:bg-slate-700" />
              </th>
              <th className="px-3 py-3 whitespace-nowrap">
                <div className="inventa-shimmer h-4 w-20 rounded-md bg-slate-200/80 dark:bg-slate-700" />
              </th>
              <th className="px-3 py-3 whitespace-nowrap">QR Code</th>
              <th className="hidden px-3 py-3 whitespace-nowrap md:table-cell">
                <div className="inventa-shimmer h-4 w-20 rounded-md bg-slate-200/80 dark:bg-slate-700" />
              </th>
              <th className="px-3 py-3 whitespace-nowrap">
                <div className="inventa-shimmer h-4 w-24 rounded-md bg-slate-200/80 dark:bg-slate-700" />
              </th>
              {showActionsColumn && (
                <th className="px-3.5 py-3 text-right whitespace-nowrap">
                  <span>Aksi</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="[&>tr:not(:last-child)>td]:border-b [&>tr:not(:last-child)>td]:border-slate-100 dark:[&>tr:not(:last-child)>td]:border-slate-800">
            {Array.from({ length: rowCount }).map((_, idx) => (
              <tr key={idx} aria-hidden="true" className="group bg-white dark:bg-slate-900">
                {showBulkActionsBar && (
                  <td className={`w-10 ${cellPy} pl-4 pr-2`}>
                    <div className="inventa-shimmer h-4 w-4 rounded border-slate-200 bg-slate-200/70 dark:bg-slate-700" />
                  </td>
                )}
                <td className={`hidden ${cellPy} px-2 font-mono text-xs text-slate-400 md:table-cell`}>
                  <div className="inventa-shimmer h-3.5 w-4 rounded bg-slate-200/60 dark:bg-slate-700" />
                </td>
                <td className={`hidden ${cellPy} px-3 sm:table-cell`}>
                  <div className="inventa-shimmer flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-200/70 dark:border-slate-700 dark:bg-slate-800">
                    <ImageIcon className="h-4 w-4 text-slate-400 opacity-60" />
                  </div>
                </td>
                {showKodeBarangColumn && (
                  <td className={`${cellPy} px-3 whitespace-nowrap`}>
                    <div className="inventa-shimmer h-4 w-20 rounded-md bg-slate-200/80 dark:bg-slate-700" />
                  </td>
                )}
                <td className={`${cellPy} px-3 whitespace-nowrap`}>
                  <div className="space-y-1.5">
                    <div className="inventa-shimmer h-4 w-32 rounded-md bg-slate-200/85 dark:bg-slate-700" />
                    <div className="inventa-shimmer h-3 w-20 rounded-md bg-slate-100 dark:bg-slate-800" />
                  </div>
                </td>
                <td className={`${cellPy} px-3 whitespace-nowrap`}>
                  <div className="inventa-shimmer h-4 w-24 rounded-md bg-slate-200/80 dark:bg-slate-700 font-mono text-xs" />
                </td>
                <td className={`${cellPy} px-3 whitespace-nowrap`}>
                  <div className="inventa-shimmer h-4 w-28 rounded-md bg-slate-200/75 dark:bg-slate-700" />
                </td>
                <td className={`${cellPy} px-3 whitespace-nowrap`}>
                  <div className="inventa-shimmer flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                    <QrCode className="h-4 w-4 text-slate-300 dark:text-slate-600" />
                  </div>
                </td>
                <td className={`hidden ${cellPy} px-3 whitespace-nowrap md:table-cell`}>
                  <div className="inventa-shimmer h-3.5 w-20 rounded-md bg-slate-200/70 dark:bg-slate-700 font-mono" />
                </td>
                <td className={`${cellPy} px-3 whitespace-nowrap`}>
                  <div className="inventa-shimmer h-6 w-24 rounded-full bg-slate-200/80 dark:bg-slate-700" />
                </td>
                {showActionsColumn && (
                  <td className={`${cellPy} px-3.5 text-right whitespace-nowrap`}>
                    <div className="inline-flex items-center gap-1.5 justify-end">
                      <div className="inventa-shimmer h-7 w-7 rounded-lg bg-slate-200/70 dark:bg-slate-700" />
                      <div className="inventa-shimmer h-7 w-7 rounded-lg bg-slate-200/70 dark:bg-slate-700" />
                      <div className="inventa-shimmer h-7 w-7 rounded-lg bg-slate-200/70 dark:bg-slate-700" />
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
