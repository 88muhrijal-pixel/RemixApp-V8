import { createContext, useContext, useMemo, type ReactNode } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRightLeft,
  CheckCircle2,
  CircleSlash,
  Clock,
  PackageCheck,
  ShieldCheck,
  Tag,
  UserCheck,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import {
  DEFAULT_STATUS_DEFINITIONS,
  STATUS_COLOR_META,
  type InventoryStatus,
  type InventoryStatusRecord,
  type StatusColorKey,
  type StatusColorStyle,
  type StatusIconKey,
} from '../types/inventory';

export const STATUS_ICON_COMPONENTS: Record<StatusIconKey, LucideIcon> = {
  CheckCircle2,
  UserCheck,
  Wrench,
  AlertTriangle,
  CircleSlash,
  ArrowRightLeft,
  Clock,
  ShieldCheck,
  PackageCheck,
  Archive,
  Tag,
};

export function getStatusIconComponent(iconKey?: StatusIconKey | string): LucideIcon {
  if (iconKey && iconKey in STATUS_ICON_COMPONENTS) {
    return STATUS_ICON_COMPONENTS[iconKey as StatusIconKey];
  }
  return Tag;
}

export interface ResolvedStatusMeta {
  namaStatus: string;
  colorKey: StatusColorKey;
  iconKey: StatusIconKey;
  style: StatusColorStyle;
  Icon: LucideIcon;
  description: string;
  record?: InventoryStatusRecord;
}

const DEFAULT_BY_NAME = new Map(
  DEFAULT_STATUS_DEFINITIONS.map((d) => [d.namaStatus.toLowerCase(), d]),
);

export function resolveStatusMeta(
  statusName: string,
  records: InventoryStatusRecord[] = [],
  overrideColor?: StatusColorKey,
  overrideIcon?: StatusIconKey,
): ResolvedStatusMeta {
  const key = statusName.trim().toLowerCase();
  const matched = records.find((r) => r.namaStatus.trim().toLowerCase() === key);
  const fallback = DEFAULT_BY_NAME.get(key);

  const colorKey: StatusColorKey =
    overrideColor ?? matched?.warna ?? fallback?.warna ?? 'slate';
  const iconKey: StatusIconKey =
    overrideIcon ?? matched?.ikon ?? fallback?.ikon ?? 'Tag';

  return {
    namaStatus: statusName,
    colorKey,
    iconKey,
    style: STATUS_COLOR_META[colorKey] ?? STATUS_COLOR_META.slate,
    Icon: getStatusIconComponent(iconKey),
    description: matched?.keterangan || fallback?.keterangan || '',
    record: matched,
  };
}

interface StatusDefinitionsContextValue {
  statuses: InventoryStatusRecord[];
  getStatusMeta: (statusName: string) => ResolvedStatusMeta;
}

const StatusDefinitionsContext = createContext<StatusDefinitionsContextValue>({
  statuses: [],
  getStatusMeta: (statusName: string) => resolveStatusMeta(statusName),
});

export function StatusDefinitionsProvider({
  statuses,
  children,
}: {
  statuses: InventoryStatusRecord[];
  children: ReactNode;
}) {
  const value = useMemo<StatusDefinitionsContextValue>(
    () => ({
      statuses,
      getStatusMeta: (statusName: string) =>
        resolveStatusMeta(statusName, statuses),
    }),
    [statuses],
  );

  return (
    <StatusDefinitionsContext.Provider value={value}>
      {children}
    </StatusDefinitionsContext.Provider>
  );
}

export function useStatusDefinitions(): StatusDefinitionsContextValue {
  return useContext(StatusDefinitionsContext);
}

interface StatusIndicatorProps {
  status: InventoryStatus;
  colorKey?: StatusColorKey;
  iconKey?: StatusIconKey;
  variant?: 'inline' | 'badge';
}

export function StatusIndicator({
  status,
  colorKey,
  iconKey,
  variant = 'inline',
}: StatusIndicatorProps) {
  const { statuses } = useStatusDefinitions();
  const meta = resolveStatusMeta(status, statuses, colorKey, iconKey);
  const Icon = meta.Icon;

  if (variant === 'badge') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-semibold whitespace-nowrap shadow-2xs ${meta.style.surfaceClass} ${meta.style.textClass}`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full shrink-0 ${meta.style.swatchClass}`}
          aria-hidden="true"
        />
        <Icon
          className={`h-3.5 w-3.5 shrink-0 ${meta.style.iconClass}`}
          aria-hidden="true"
        />
        <span>{status}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.style.textClass}`}
    >
      <Icon
        className={`h-3.5 w-3.5 shrink-0 ${meta.style.iconClass}`}
        aria-hidden="true"
      />
      <span>{status}</span>
    </span>
  );
}
