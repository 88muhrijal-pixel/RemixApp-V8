import { useState, useMemo } from 'react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  Sector,
} from 'recharts';
import {
  PieChart as PieChartIcon,
  CircleDot,
  ArrowUpRight,
  Info,
} from 'lucide-react';
import {
  DEFAULT_STATUS_DEFINITIONS,
  type InventoryItem,
  type InventoryStatus,
} from '../types/inventory';
import { resolveStatusMeta, useStatusDefinitions } from './StatusIndicator';

interface StatusPieChartProps {
  items: InventoryItem[];
  onSelectStatus: (status: InventoryStatus) => void;
  className?: string;
}

interface ChartDataItem {
  name: InventoryStatus;
  value: number;
  color: string;
  percentage: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name: string;
    value: number;
    payload: ChartDataItem;
  }>;
}

function CustomTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || !payload.length) return null;
  const data = payload[0].payload;

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3.5 py-2.5 shadow-xl backdrop-blur-xs text-xs text-slate-800 dark:text-slate-100 transition-all">
      <div className="flex items-center gap-2 mb-1.5">
        <span
          className="h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-slate-900"
          style={{ backgroundColor: data.color }}
        />
        <span className="font-semibold">{data.name}</span>
      </div>
      <div className="space-y-0.5">
        <p className="flex items-center justify-between gap-4 text-slate-600 dark:text-slate-300">
          <span>Jumlah Barang:</span>
          <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
            {data.value} unit
          </span>
        </p>
        <p className="flex items-center justify-between gap-4 text-slate-600 dark:text-slate-300">
          <span>Proporsi:</span>
          <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
            {data.percentage.toFixed(1)}%
          </span>
        </p>
      </div>
      <div className="mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center gap-1 text-[10px] text-blue-600 dark:text-blue-400 font-medium">
        <span>Klik untuk filter data</span>
        <ArrowUpRight className="h-3 w-3" />
      </div>
    </div>
  );
}

// Active Shape component for interactive hover
function renderActiveShape(props: any) {
  const {
    cx,
    cy,
    innerRadius,
    outerRadius,
    startAngle,
    endAngle,
    fill,
  } = props;

  return (
    <g style={{ cursor: 'pointer' }}>
      {/* Main expanded slice with drop shadow */}
      <Sector
        cx={cx}
        cy={cy}
        innerRadius={innerRadius > 0 ? innerRadius - 2 : 0}
        outerRadius={outerRadius + 8}
        startAngle={startAngle}
        endAngle={endAngle}
        fill={fill}
        style={{ filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.2))' }}
      />
      {/* Outer accent ring */}
      <Sector
        cx={cx}
        cy={cy}
        startAngle={startAngle}
        endAngle={endAngle}
        innerRadius={outerRadius + 11}
        outerRadius={outerRadius + 14}
        fill={fill}
        opacity={0.75}
      />
    </g>
  );
}

export function StatusPieChart({
  items,
  onSelectStatus,
  className = '',
}: StatusPieChartProps) {
  const { statuses: statusRecords } = useStatusDefinitions();
  const [hoveredStatus, setHoveredStatus] = useState<InventoryStatus | null>(null);
  const [chartMode, setChartMode] = useState<'donut' | 'pie'>('donut');

  const orderedStatusNames = useMemo(() => {
    const base =
      statusRecords.length > 0
        ? [...statusRecords]
            .sort((a, b) => a.urutan - b.urutan || a.namaStatus.localeCompare(b.namaStatus, 'id'))
            .map((s) => s.namaStatus)
        : DEFAULT_STATUS_DEFINITIONS.map((d) => d.namaStatus);

    const unique: string[] = [];
    const seen = new Set<string>();
    for (const name of base) {
      const trimmed = name.trim();
      const key = trimmed.toLowerCase();
      if (trimmed && !seen.has(key)) {
        seen.add(key);
        unique.push(trimmed);
      }
    }
    for (const item of items) {
      const trimmed = item.statusBarang.trim();
      const key = trimmed.toLowerCase();
      if (trimmed && !seen.has(key)) {
        seen.add(key);
        unique.push(trimmed);
      }
    }
    return unique;
  }, [statusRecords, items]);

  // Compute status distributions
  const { chartData, totalItems, countByNormalizedStatus } = useMemo(() => {
    const counts = new Map<string, number>();
    for (const status of orderedStatusNames) {
      counts.set(status.trim().toLowerCase(), 0);
    }

    for (const item of items) {
      const key = item.statusBarang.trim().toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    const total = items.length;
    const data: ChartDataItem[] = orderedStatusNames
      .map((status) => {
        const val = counts.get(status.trim().toLowerCase()) ?? 0;
        const meta = resolveStatusMeta(status, statusRecords);
        return {
          name: status,
          value: val,
          color: meta.style.hex,
          percentage: total > 0 ? (val / total) * 100 : 0,
        };
      })
      .filter((d) => d.value > 0);

    return {
      chartData: data,
      totalItems: total,
      countByNormalizedStatus: counts,
    };
  }, [items, orderedStatusNames, statusRecords]);

  const handlePieClick = (data: any) => {
    if (data && data.name) {
      onSelectStatus(data.name as InventoryStatus);
    }
  };

  return (
    <div
      className={`flex h-full flex-col rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden ${className}`}
    >
      {/* Card Header with Segmented Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 dark:border-slate-800/80 px-5 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <PieChartIcon className="h-4 w-4 shrink-0 text-blue-600 dark:text-sky-400" aria-hidden="true" />
            <h3 className="font-display text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white truncate">
              Komposisi Status Barang
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Proporsi dan jumlah unit inventaris per status operasional
          </p>
        </div>

        {/* Chart View Toggle (Donut / Pie) */}
        <div className="flex items-center self-start sm:self-auto gap-0.5 rounded-lg border border-slate-200/90 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 text-xs shrink-0">
          <button
            type="button"
            onClick={() => setChartMode('donut')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              chartMode === 'donut'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <CircleDot className="h-3.5 w-3.5" />
            <span>Donat</span>
          </button>
          <button
            type="button"
            onClick={() => setChartMode('pie')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              chartMode === 'pie'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <PieChartIcon className="h-3.5 w-3.5" />
            <span>Penuh</span>
          </button>
        </div>
      </div>

      {totalItems === 0 || chartData.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-5 py-12 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-300 mb-3">
            <Info className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Belum ada data status barang
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs">
            Tambahkan barang baru ke inventaris untuk melihat distribusi status.
          </p>
        </div>
      ) : (
        <div className="flex-1 grid grid-cols-1 items-center gap-6 p-5 @[680px]/main:grid-cols-12">
          {/* Chart Section */}
          <div className="flex flex-col items-center justify-center @[680px]/main:col-span-5">
            <div className="relative h-[228px] w-full max-w-[270px] sm:h-[244px] sm:max-w-[290px]">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                <PieChart>
                  <Tooltip content={<CustomTooltip />} />
                  <Pie
                    data={chartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={chartMode === 'donut' ? 62 : 0}
                    outerRadius={88}
                    paddingAngle={chartMode === 'donut' ? 2.5 : 1}
                    dataKey="value"
                    animationBegin={60}
                    animationDuration={650}
                    animationEasing="ease-out"
                    activeShape={renderActiveShape}
                    onClick={handlePieClick}
                  >
                    {chartData.map((entry) => (
                      <Cell
                        key={`cell-${entry.name}`}
                        fill={entry.color}
                        className="transition-opacity duration-150 hover:opacity-90 cursor-pointer"
                        stroke="transparent"
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>

              {/* Center info overlay in donut mode */}
              {chartMode === 'donut' && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  {hoveredStatus ? (
                    <>
                      <span
                        className="font-display text-2xl font-bold tracking-tight tabular-nums"
                        style={{
                          color: resolveStatusMeta(hoveredStatus, statusRecords).style.hex,
                        }}
                      >
                        {countByNormalizedStatus.get(hoveredStatus.trim().toLowerCase()) ?? 0}
                      </span>
                      <span className="max-w-[110px] truncate text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        {hoveredStatus}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {(
                          ((countByNormalizedStatus.get(hoveredStatus.trim().toLowerCase()) ?? 0) /
                            (totalItems || 1)) *
                          100
                        ).toFixed(0)}%
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                        {totalItems}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Total Unit
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Interactive Ledger Breakdown List (Hairline Dividers, Zero Nested Cards) */}
          <div className="@[680px]/main:col-span-7 flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              <span>Kategori Status</span>
              <span>Jumlah · Porsi</span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {orderedStatusNames.map((status) => {
                const count = countByNormalizedStatus.get(status.trim().toLowerCase()) ?? 0;
                const percentage = totalItems > 0 ? (count / totalItems) * 100 : 0;
                const hex = resolveStatusMeta(status, statusRecords).style.hex;
                const isHovered = hoveredStatus === status;

                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => onSelectStatus(status)}
                    onMouseEnter={() => setHoveredStatus(status)}
                    onMouseLeave={() => setHoveredStatus(null)}
                    className={`group flex w-full items-center justify-between gap-3 px-2 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                      isHovered
                        ? 'bg-slate-50 dark:bg-slate-800/70'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-xs"
                        style={{ backgroundColor: hex }}
                        aria-hidden="true"
                      />
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {status}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="w-20 hidden sm:block bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${percentage}%`,
                            backgroundColor: hex,
                          }}
                        />
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums min-w-[28px] text-right">
                        {count}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums min-w-[38px] text-right">
                        {percentage.toFixed(0)}%
                      </span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-600 group-hover:opacity-100 dark:group-hover:text-sky-400" />
                    </div>
                  </button>
                );
              })}
            </div>

            <p className="mt-2.5 text-[11px] text-slate-400 dark:text-slate-500">
              Klik baris status atau segmen grafik untuk memfilter tabel inventaris.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

