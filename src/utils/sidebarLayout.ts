import {
  APP_MENU_DESCRIPTORS,
  APP_MENU_IDS,
  type AppMenuId,
} from '../types/inventory';

export type SidebarLayoutItemKind = 'system' | 'group' | 'custom';
export type SidebarGroupDisplayMode = 'submenu' | 'tabs';

export const SIDEBAR_ICON_OPTIONS = [
  'BarChart3',
  'PackagePlus',
  'Table2',
  'FolderKanban',
  'Tags',
  'QrCode',
  'LayoutGrid',
  'History',
  'FileSpreadsheet',
  'Sheet',
  'Database',
  'UserCircle2',
  'SlidersHorizontal',
  'Layers',
  'PlusCircle',
  'FolderTree',
  'Shield',
  'ArrowLeftRight',
  'MapPin',
  'Building',
  'Boxes',
  'Activity',
  'FileText',
] as const;

export type SidebarIconOption = (typeof SIDEBAR_ICON_OPTIONS)[number];

export interface SidebarLayoutEntry {
  id: string;
  kind: SidebarLayoutItemKind;
  label: string;
  iconName: string;
  visible: boolean;
  parentId: string;
  groupDisplayMode: SidebarGroupDisplayMode;
  targetView?: AppMenuId;
  categorySlug?: string;
  openCreateModal?: boolean;
  badgeText?: string;
}

export interface SidebarLayoutConfig {
  items: SidebarLayoutEntry[];
  updatedBy?: string;
  updatedByEmail?: string;
  updatedAt?: unknown;
}

export const SIDEBAR_LAYOUT_MAX_ITEMS = 40;
export const SIDEBAR_ITEM_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

export function createDefaultSidebarEntries(): SidebarLayoutEntry[] {
  return APP_MENU_DESCRIPTORS.filter((desc) => desc.id !== 'database').map((desc) => ({
    id: desc.id,
    kind: 'system',
    label: desc.label,
    iconName: desc.iconName,
    visible: true,
    parentId: '',
    groupDisplayMode: 'submenu',
  }));
}

export const DEFAULT_SIDEBAR_LAYOUT: SidebarLayoutConfig = {
  items: createDefaultSidebarEntries(),
};

function sanitizeIconName(raw: unknown, fallback = 'SlidersHorizontal'): string {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  if ((SIDEBAR_ICON_OPTIONS as readonly string[]).includes(clean)) {
    return clean;
  }
  return fallback;
}

function sanitizeSafeId(raw: unknown): string {
  const clean = typeof raw === 'string' ? raw.trim().slice(0, 64) : '';
  if (!clean || !SIDEBAR_ITEM_ID_PATTERN.test(clean)) return '';
  return clean;
}

export function slugifySidebarId(prefix: string, label: string): string {
  const base = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  const rand = Math.random().toString(36).slice(2, 6);
  const candidate = `${prefix}_${base || 'menu'}_${rand}`.slice(0, 64);
  return SIDEBAR_ITEM_ID_PATTERN.test(candidate)
    ? candidate
    : `${prefix}_${Date.now().toString(36)}`.slice(0, 64);
}

export function normalizeSidebarLayoutConfig(
  raw?: unknown,
): SidebarLayoutConfig {
  const defaults = createDefaultSidebarEntries();
  if (!raw || typeof raw !== 'object') {
    return { items: defaults };
  }

  const src = raw as {
    items?: unknown;
    updatedBy?: unknown;
    updatedByEmail?: unknown;
    updatedAt?: unknown;
  };

  if (!Array.isArray(src.items) || src.items.length === 0) {
    return { items: defaults };
  }

  const descriptorMap = new Map(APP_MENU_DESCRIPTORS.map((d) => [d.id, d]));
  const seenIds = new Set<string>();
  const prelim: SidebarLayoutEntry[] = [];

  for (const rawItem of src.items) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const obj = rawItem as Record<string, unknown>;
    const id = sanitizeSafeId(obj.id);
    if (!id || seenIds.has(id)) continue;

    const isSystem = (APP_MENU_IDS as string[]).includes(id);
    const rawKind = obj.kind;
    const kind: SidebarLayoutItemKind = isSystem
      ? 'system'
      : rawKind === 'group' || rawKind === 'custom'
        ? rawKind
        : 'custom';

    const sysDesc = isSystem ? descriptorMap.get(id as AppMenuId) : undefined;
    const rawLabel =
      typeof obj.label === 'string' && obj.label.trim().length > 0
        ? obj.label.trim().slice(0, 60)
        : sysDesc?.label || id;
    const iconName = sanitizeIconName(
      obj.iconName,
      kind === 'group' ? 'Layers' : sysDesc?.iconName || 'FolderKanban',
    );
    const visible = typeof obj.visible === 'boolean' ? obj.visible : true;
    const groupDisplayMode: SidebarGroupDisplayMode =
      obj.groupDisplayMode === 'tabs' ? 'tabs' : 'submenu';

    const parentId =
      kind === 'group' ? '' : sanitizeSafeId(obj.parentId);

    const rawTarget =
      typeof obj.targetView === 'string' &&
      (APP_MENU_IDS as string[]).includes(obj.targetView)
        ? (obj.targetView as AppMenuId)
        : undefined;

    const categorySlug =
      typeof obj.categorySlug === 'string'
        ? obj.categorySlug.trim().slice(0, 40)
        : '';

    const badgeText =
      typeof obj.badgeText === 'string'
        ? obj.badgeText.trim().slice(0, 16)
        : '';

    const openCreateModal = Boolean(obj.openCreateModal);

    seenIds.add(id);
    prelim.push({
      id,
      kind,
      label: rawLabel,
      iconName,
      visible,
      parentId,
      groupDisplayMode,
      ...(kind === 'custom'
        ? {
            targetView: rawTarget ?? 'table',
            ...(categorySlug ? { categorySlug } : {}),
            ...(openCreateModal ? { openCreateModal: true } : {}),
          }
        : {}),
      ...(badgeText ? { badgeText } : {}),
    });

    if (prelim.length >= SIDEBAR_LAYOUT_MAX_ITEMS) break;
  }

  // Ensure every built-in system menu always exists
  for (const def of defaults) {
    if (!seenIds.has(def.id) && prelim.length < SIDEBAR_LAYOUT_MAX_ITEMS) {
      seenIds.add(def.id);
      prelim.push({ ...def });
    }
  }

  // Validate parentId references -> only valid 'group' items may act as parents
  const groupIds = new Set(
    prelim.filter((entry) => entry.kind === 'group').map((entry) => entry.id),
  );

  const normalizedItems = prelim.map((entry) => {
    if (entry.kind === 'group') {
      return { ...entry, parentId: '' };
    }
    const validParent =
      entry.parentId && groupIds.has(entry.parentId) && entry.parentId !== entry.id
        ? entry.parentId
        : '';
    return {
      ...entry,
      parentId: validParent,
    };
  });

  return {
    items: normalizedItems,
    ...(typeof src.updatedBy === 'string' ? { updatedBy: src.updatedBy } : {}),
    ...(typeof src.updatedByEmail === 'string'
      ? { updatedByEmail: src.updatedByEmail }
      : {}),
    ...(src.updatedAt !== undefined ? { updatedAt: src.updatedAt } : {}),
  };
}

export function mergeSidebarEntriesIntoGroup(
  items: SidebarLayoutEntry[],
  memberIds: string[],
  groupOptions: {
    groupId?: string;
    label: string;
    iconName?: string;
    displayMode: SidebarGroupDisplayMode;
    badgeText?: string;
  },
): SidebarLayoutEntry[] {
  const memberSet = new Set(
    memberIds.filter((id) =>
      items.some((item) => item.id === id && item.kind !== 'group'),
    ),
  );
  if (memberSet.size === 0) return items;

  const cleanLabel = groupOptions.label.trim().slice(0, 60) || 'Grup Menu';
  const cleanIcon = sanitizeIconName(groupOptions.iconName, 'Layers');
  const existingGroup = groupOptions.groupId
    ? items.find(
        (item) => item.id === groupOptions.groupId && item.kind === 'group',
      )
    : undefined;

  const targetGroupId =
    existingGroup?.id ?? slugifySidebarId('grp', cleanLabel);

  const next = items.map((item) =>
    memberSet.has(item.id)
      ? { ...item, parentId: targetGroupId }
      : item,
  );

  if (existingGroup) {
    return next.map((item) =>
      item.id === targetGroupId
        ? {
            ...item,
            label: cleanLabel,
            iconName: cleanIcon,
            groupDisplayMode: groupOptions.displayMode,
            ...(groupOptions.badgeText?.trim()
              ? { badgeText: groupOptions.badgeText.trim().slice(0, 16) }
              : {}),
          }
        : item,
    );
  }

  // Insert new group right at the position of the first selected member
  const firstMemberIdx = next.findIndex((item) => memberSet.has(item.id));
  const newGroup: SidebarLayoutEntry = {
    id: targetGroupId,
    kind: 'group',
    label: cleanLabel,
    iconName: cleanIcon,
    visible: true,
    parentId: '',
    groupDisplayMode: groupOptions.displayMode,
    ...(groupOptions.badgeText?.trim()
      ? { badgeText: groupOptions.badgeText.trim().slice(0, 16) }
      : {}),
  };

  if (firstMemberIdx <= 0) {
    return [newGroup, ...next];
  }
  const copy = [...next];
  copy.splice(firstMemberIdx, 0, newGroup);
  return copy;
}

export function splitSidebarEntryFromGroup(
  items: SidebarLayoutEntry[],
  entryId: string,
): SidebarLayoutEntry[] {
  return items.map((item) =>
    item.id === entryId ? { ...item, parentId: '' } : item,
  );
}

export function splitAllSidebarGroups(
  items: SidebarLayoutEntry[],
): SidebarLayoutEntry[] {
  return items
    .filter((item) => item.kind !== 'group')
    .map((item) => ({ ...item, parentId: '' }));
}

export function deleteSidebarGroupOrCustom(
  items: SidebarLayoutEntry[],
  targetId: string,
): SidebarLayoutEntry[] {
  const target = items.find((i) => i.id === targetId);
  if (!target || target.kind === 'system') return items;

  if (target.kind === 'group') {
    // Detach children back to top-level standalone items before removing group
    return items
      .filter((i) => i.id !== targetId)
      .map((i) => (i.parentId === targetId ? { ...i, parentId: '' } : i));
  }

  return items.filter((i) => i.id !== targetId);
}

export interface SidebarLayoutPreset {
  id: string;
  label: string;
  description: string;
  buildItems: () => SidebarLayoutEntry[];
}

export const SIDEBAR_LAYOUT_PRESETS: SidebarLayoutPreset[] = [
  {
    id: 'standar',
    label: 'Standar (Semua Terpisah)',
    description: 'Semua menu tampil terpisah secara mandiri di tingkat utama sidebar.',
    buildItems: () => createDefaultSidebarEntries(),
  },
  {
    id: 'crud-tabs-merged',
    label: 'Gabung Menu CRUD (1 Halaman Tab)',
    description:
      'Menggabungkan Input Barang, Data Barang, Kategori Barang & Status Barang menjadi satu menu terpadu bertab.',
    buildItems: () => {
      let base = createDefaultSidebarEntries();
      base = mergeSidebarEntriesIntoGroup(
        base,
        ['input-barang', 'table', 'categories', 'statuses'],
        {
          groupId: 'grp_master_crud',
          label: 'Kelola Barang (CRUD)',
          iconName: 'FolderKanban',
          displayMode: 'tabs',
          badgeText: 'CRUD',
        },
      );
      return base;
    },
  },
  {
    id: 'grouped-compact',
    label: 'Sidebar Ringkas (Grup Submenu)',
    description:
      'Mengelompokkan menu ke dalam 3 grup dropdown bersih: CRUD Barang, QR, Pergerakan & Audit, dan Laporan & Ekspor.',
    buildItems: () => {
      let base = createDefaultSidebarEntries();
      base = mergeSidebarEntriesIntoGroup(
        base,
        ['input-barang', 'table', 'categories', 'statuses'],
        {
          groupId: 'grp_crud_barang',
          label: 'Menu CRUD Barang',
          iconName: 'FolderTree',
          displayMode: 'submenu',
          badgeText: 'CRUD',
        },
      );
      base = mergeSidebarEntriesIntoGroup(
        base,
        ['scan-qr', 'qr-cards', 'movement', 'history'],
        {
          groupId: 'grp_qr_audit',
          label: 'QR, Pergerakan & Audit',
          iconName: 'QrCode',
          displayMode: 'submenu',
        },
      );
      base = mergeSidebarEntriesIntoGroup(
        base,
        ['export', 'google-sheets'],
        {
          groupId: 'grp_laporan_sistem',
          label: 'Laporan & Ekspor',
          iconName: 'FileSpreadsheet',
          displayMode: 'submenu',
        },
      );
      return base;
    },
  },
];
