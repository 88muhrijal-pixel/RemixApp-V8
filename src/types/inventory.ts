import type { Timestamp } from 'firebase/firestore';

export type InventoryStatus = string;

export const DEFAULT_INVENTORY_STATUSES = [
  'Tersedia',
  'Digunakan',
  'Perbaikan',
  'Rusak',
  'Hilang',
  'Pindah',
  'Kembali',
] as const;

export const INVENTORY_STATUSES: string[] = [...DEFAULT_INVENTORY_STATUSES];

export type StatusColorKey =
  | 'emerald'
  | 'blue'
  | 'amber'
  | 'red'
  | 'rose'
  | 'indigo'
  | 'purple'
  | 'cyan'
  | 'teal'
  | 'slate';

export const STATUS_COLOR_KEYS: StatusColorKey[] = [
  'emerald',
  'blue',
  'amber',
  'red',
  'rose',
  'indigo',
  'purple',
  'cyan',
  'teal',
  'slate',
];

export type StatusIconKey =
  | 'CheckCircle2'
  | 'UserCheck'
  | 'Wrench'
  | 'AlertTriangle'
  | 'CircleSlash'
  | 'ArrowRightLeft'
  | 'Clock'
  | 'ShieldCheck'
  | 'PackageCheck'
  | 'Archive'
  | 'Tag';

export const STATUS_ICON_KEYS: StatusIconKey[] = [
  'CheckCircle2',
  'UserCheck',
  'Wrench',
  'AlertTriangle',
  'CircleSlash',
  'ArrowRightLeft',
  'Clock',
  'ShieldCheck',
  'PackageCheck',
  'Archive',
  'Tag',
];

export interface StatusColorStyle {
  label: string;
  hex: string;
  textClass: string;
  iconClass: string;
  surfaceClass: string;
  activeButtonClass: string;
  swatchClass: string;
}

export const STATUS_COLOR_META: Record<StatusColorKey, StatusColorStyle> = {
  emerald: {
    label: 'Hijau Emerald',
    hex: '#10B981',
    textClass: 'text-emerald-700 dark:text-emerald-300',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    surfaceClass:
      'border-emerald-200/90 bg-emerald-50/70 hover:border-emerald-300 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:hover:border-emerald-700',
    activeButtonClass:
      'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-xs ring-1 ring-emerald-500/20 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300',
    swatchClass: 'bg-emerald-500',
  },
  blue: {
    label: 'Biru',
    hex: '#3B82F6',
    textClass: 'text-blue-700 dark:text-blue-300',
    iconClass: 'text-blue-600 dark:text-blue-400',
    surfaceClass:
      'border-blue-200/90 bg-blue-50/70 hover:border-blue-300 dark:border-blue-800/70 dark:bg-blue-950/40 dark:hover:border-blue-700',
    activeButtonClass:
      'border-blue-600 bg-blue-50 text-blue-800 shadow-xs ring-1 ring-blue-500/20 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300',
    swatchClass: 'bg-blue-500',
  },
  amber: {
    label: 'Kuning Amber',
    hex: '#F59E0B',
    textClass: 'text-amber-700 dark:text-amber-300',
    iconClass: 'text-amber-600 dark:text-amber-400',
    surfaceClass:
      'border-amber-200/90 bg-amber-50/70 hover:border-amber-300 dark:border-amber-800/70 dark:bg-amber-950/40 dark:hover:border-amber-700',
    activeButtonClass:
      'border-amber-600 bg-amber-50 text-amber-800 shadow-xs ring-1 ring-amber-500/20 dark:border-amber-500 dark:bg-amber-950/60 dark:text-amber-300',
    swatchClass: 'bg-amber-500',
  },
  red: {
    label: 'Merah',
    hex: '#EF4444',
    textClass: 'text-red-700 dark:text-red-300',
    iconClass: 'text-red-600 dark:text-red-400',
    surfaceClass:
      'border-red-200/90 bg-red-50/70 hover:border-red-300 dark:border-red-800/70 dark:bg-red-950/40 dark:hover:border-red-700',
    activeButtonClass:
      'border-red-600 bg-red-50 text-red-800 shadow-xs ring-1 ring-red-500/20 dark:border-red-500 dark:bg-red-950/60 dark:text-red-300',
    swatchClass: 'bg-red-500',
  },
  rose: {
    label: 'Rose',
    hex: '#F43F5E',
    textClass: 'text-rose-800 dark:text-rose-300',
    iconClass: 'text-rose-700 dark:text-rose-400',
    surfaceClass:
      'border-rose-200/90 bg-rose-50/70 hover:border-rose-300 dark:border-rose-800/70 dark:bg-rose-950/40 dark:hover:border-rose-700',
    activeButtonClass:
      'border-rose-600 bg-rose-50 text-rose-800 shadow-xs ring-1 ring-rose-500/20 dark:border-rose-500 dark:bg-rose-950/60 dark:text-rose-300',
    swatchClass: 'bg-rose-500',
  },
  indigo: {
    label: 'Indigo',
    hex: '#6366F1',
    textClass: 'text-indigo-700 dark:text-indigo-300',
    iconClass: 'text-indigo-600 dark:text-indigo-400',
    surfaceClass:
      'border-indigo-200/90 bg-indigo-50/70 hover:border-indigo-300 dark:border-indigo-800/70 dark:bg-indigo-950/40 dark:hover:border-indigo-700',
    activeButtonClass:
      'border-indigo-600 bg-indigo-50 text-indigo-800 shadow-xs ring-1 ring-indigo-500/20 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300',
    swatchClass: 'bg-indigo-500',
  },
  purple: {
    label: 'Ungu',
    hex: '#A855F7',
    textClass: 'text-purple-700 dark:text-purple-300',
    iconClass: 'text-purple-600 dark:text-purple-400',
    surfaceClass:
      'border-purple-200/90 bg-purple-50/70 hover:border-purple-300 dark:border-purple-800/70 dark:bg-purple-950/40 dark:hover:border-purple-700',
    activeButtonClass:
      'border-purple-600 bg-purple-50 text-purple-800 shadow-xs ring-1 ring-purple-500/20 dark:border-purple-500 dark:bg-purple-950/60 dark:text-purple-300',
    swatchClass: 'bg-purple-500',
  },
  cyan: {
    label: 'Cyan',
    hex: '#06B6D4',
    textClass: 'text-cyan-700 dark:text-cyan-300',
    iconClass: 'text-cyan-600 dark:text-cyan-400',
    surfaceClass:
      'border-cyan-200/90 bg-cyan-50/70 hover:border-cyan-300 dark:border-cyan-800/70 dark:bg-cyan-950/40 dark:hover:border-cyan-700',
    activeButtonClass:
      'border-cyan-600 bg-cyan-50 text-cyan-800 shadow-xs ring-1 ring-cyan-500/20 dark:border-cyan-500 dark:bg-cyan-950/60 dark:text-cyan-300',
    swatchClass: 'bg-cyan-500',
  },
  teal: {
    label: 'Teal',
    hex: '#14B8A6',
    textClass: 'text-teal-700 dark:text-teal-300',
    iconClass: 'text-teal-600 dark:text-teal-400',
    surfaceClass:
      'border-teal-200/90 bg-teal-50/70 hover:border-teal-300 dark:border-teal-800/70 dark:bg-teal-950/40 dark:hover:border-teal-700',
    activeButtonClass:
      'border-teal-600 bg-teal-50 text-teal-800 shadow-xs ring-1 ring-teal-500/20 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-300',
    swatchClass: 'bg-teal-500',
  },
  slate: {
    label: 'Abu-abu Slate',
    hex: '#64748B',
    textClass: 'text-slate-700 dark:text-slate-300',
    iconClass: 'text-slate-600 dark:text-slate-400',
    surfaceClass:
      'border-slate-200/90 bg-slate-50/80 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/60 dark:hover:border-slate-600',
    activeButtonClass:
      'border-slate-600 bg-slate-100 text-slate-900 shadow-xs ring-1 ring-slate-500/20 dark:border-slate-500 dark:bg-slate-800 dark:text-white',
    swatchClass: 'bg-slate-500',
  },
};

export interface InventoryStatusRecord {
  id: string;
  ownerId: string;
  namaStatus: string;
  kodeStatus: string;
  warna: StatusColorKey;
  ikon: StatusIconKey;
  keterangan: string;
  urutan: number;
  aktif: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface InventoryStatusFormInput {
  namaStatus: string;
  kodeStatus: string;
  warna: StatusColorKey;
  ikon: StatusIconKey;
  keterangan: string;
  urutan: number;
  aktif: boolean;
}

export const DEFAULT_STATUS_DEFINITIONS: Array<
  InventoryStatusFormInput & { slug: string }
> = [
  {
    slug: 'tersedia',
    namaStatus: 'Tersedia',
    kodeStatus: 'TRS',
    warna: 'emerald',
    ikon: 'CheckCircle2',
    keterangan: 'Unit dalam kondisi baik dan siap dipakai atau dipinjamkan.',
    urutan: 1,
    aktif: true,
  },
  {
    slug: 'digunakan',
    namaStatus: 'Digunakan',
    kodeStatus: 'DGN',
    warna: 'blue',
    ikon: 'UserCheck',
    keterangan: 'Unit sedang aktif digunakan oleh pengguna atau divisi.',
    urutan: 2,
    aktif: true,
  },
  {
    slug: 'perbaikan',
    namaStatus: 'Perbaikan',
    kodeStatus: 'PRB',
    warna: 'amber',
    ikon: 'Wrench',
    keterangan: 'Unit sedang dalam proses pemeliharaan, servis, atau pengecekan.',
    urutan: 3,
    aktif: true,
  },
  {
    slug: 'rusak',
    namaStatus: 'Rusak',
    kodeStatus: 'RSK',
    warna: 'red',
    ikon: 'AlertTriangle',
    keterangan: 'Unit mengalami kerusakan fisik atau fungsi dan tidak layak pakai.',
    urutan: 4,
    aktif: true,
  },
  {
    slug: 'hilang',
    namaStatus: 'Hilang',
    kodeStatus: 'HLG',
    warna: 'rose',
    ikon: 'CircleSlash',
    keterangan: 'Unit belum ditemukan atau tercatat hilang saat audit inventaris.',
    urutan: 5,
    aktif: true,
  },
  {
    slug: 'pindah',
    namaStatus: 'Pindah',
    kodeStatus: 'PND',
    warna: 'indigo',
    ikon: 'ArrowRightLeft',
    keterangan: 'Unit sedang dipindahkan atau dimutasi ke lokasi, divisi, atau cabang lain.',
    urutan: 6,
    aktif: true,
  },
  {
    slug: 'kembali',
    namaStatus: 'Kembali',
    kodeStatus: 'KMB',
    warna: 'teal',
    ikon: 'PackageCheck',
    keterangan: 'Unit telah dikembalikan dari pemakaian dan siap dicek atau disimpan kembali.',
    urutan: 7,
    aktif: true,
  },
];

export const FIELD_LIMITS = {
  ownerIdMax: 128,
  namaBarangMax: 120,
  modelBarangMax: 120,
  kodeBarangMax: 80,
  ipAddressMax: 60,
  noSimCardMax: 60,
  idRadioMax: 60,
  snBarangMax: 80,
  penggunaMax: 120,
  lokasiBarangMax: 160,
  gambarMax: 350000,
  maxImagesPerItem: 5,
  qrcodeMax: 200,
  changedByMax: 160,
  statusNamaMax: 60,
  statusKodeMax: 24,
  statusKeteranganMax: 240,
  categoryNamaMax: 120,
  categoryKodeMax: 24,
  categoryKeteranganMax: 240,
  categoryModelMax: 80,
  categoryKeywordMax: 60,
  userDisplayNameMax: 120,
  userPhoneMax: 32,
  userDepartmentMax: 80,
  userJobTitleMax: 80,
  userLocationMax: 100,
  userBioMax: 280,
  userPhotoMax: 200000,
  capKeyMax: 48,
  capLabelMax: 48,
  capHintMax: 160,
  capMaxDefinitions: 40,
  capMaxCustomPerRole: 30,
  roleLabelMax: 40,
  roleShortDescMax: 180,
  keteranganMax: 500,
  tanggalPattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}(?:[ T][0-9]{2}:[0-9]{2}(?::[0-9]{2})?)?$/,
} as const;

export function parseLocalDateTimeMs(value?: string | null): number {
  const raw = (value ?? '').trim();
  if (!raw) return 0;
  const match = raw.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/,
  );
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const hour = match[4] ? Number(match[4]) : 0;
    const minute = match[5] ? Number(match[5]) : 0;
    const second = match[6] ? Number(match[6]) : 0;
    const ms = new Date(year, month, day, hour, minute, second).getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function requiresStatusDescription(status: string): boolean {
  const clean = status.trim().toLowerCase();
  if (!clean) return false;
  return (
    clean === 'perbaikan' ||
    clean === 'rusak' ||
    clean === 'hilang' ||
    clean === 'pindah' ||
    clean.includes('perbaikan') ||
    clean.includes('rusak') ||
    clean.includes('hilang') ||
    clean.includes('pindah')
  );
}

export function isDigunakanStatus(status?: string): boolean {
  if (!status) return false;
  const clean = status.trim().toLowerCase();
  return clean === 'digunakan' || clean.includes('digunakan');
}

export function isStatusWithReplacement(status?: string): boolean {
  if (!status) return false;
  const clean = status.trim().toLowerCase();
  return (
    clean === 'perbaikan' ||
    clean === 'rusak' ||
    clean === 'hilang' ||
    clean.includes('perbaikan') ||
    clean.includes('rusak') ||
    clean.includes('hilang')
  );
}

export function shouldClearStatusDescription(status: string): boolean {
  const clean = status.trim().toLowerCase();
  if (!clean) return false;
  return (
    clean === 'tersedia' ||
    clean === 'kembali' ||
    clean.includes('tersedia') ||
    clean.includes('kembali')
  );
}

export function isStatusTersediaOrStandby(status?: string): boolean {
  if (!status) return false;
  const clean = status.trim().toLowerCase();
  return (
    clean === 'tersedia' ||
    clean === 'standby' ||
    clean.includes('tersedia') ||
    clean.includes('standby')
  );
}

export function getDisplayKodeBarang(item?: {
  statusBarang?: string;
  kodeBarang?: string | null;
} | null): string {
  if (!item) return '';
  return (item.kodeBarang || '').trim();
}

export interface CategoryCustomAttribute {
  id: string;
  label: string;
  type: 'text' | 'number';
  required: boolean;
}

export interface CategoryCustomSchema {
  inputFields?: {
    requireSerial?: boolean;
    requireIp?: boolean;
    requireSim?: boolean;
    requireRadioId?: boolean;
    requireLocation?: boolean;
    customAttributes?: CategoryCustomAttribute[];
  };
  tableColumns?: string[];
}

export interface InventoryCategoryRecord {
  id: string;
  ownerId: string;
  slug: string;
  namaKategori: string;
  kodeKategori: string;
  warna: StatusColorKey;
  ikon: StatusIconKey;
  keterangan: string;
  modelSaran: string[];
  kataKunci: string[];
  urutan: number;
  aktif: boolean;
  customSchema?: CategoryCustomSchema;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface InventoryCategoryFormInput {
  slug?: string;
  namaKategori: string;
  kodeKategori: string;
  warna: StatusColorKey;
  ikon: StatusIconKey;
  keterangan: string;
  modelSaran: string[];
  kataKunci: string[];
  urutan: number;
  aktif: boolean;
  customSchema?: CategoryCustomSchema;
}

export const DEFAULT_CATEGORY_DEFINITIONS: Array<
  InventoryCategoryFormInput & { slug: string }
> = [
  {
    slug: 'ht',
    namaKategori: 'Radio Handy Talky (HT)',
    kodeKategori: 'HT',
    warna: 'blue',
    ikon: 'PackageCheck',
    keterangan:
      'Perangkat radio komunikasi genggam portabel VHF/UHF untuk patroli, keamanan, dan koordinasi operasional lapangan.',
    modelSaran: [
      'Motorola XiR P3688',
      'Motorola XiR P6600i',
      'Motorola GP338',
      'Icom IC-V80',
      'Hytera PD405',
      'Kenwood TK-3000',
    ],
    kataKunci: [
      'handy talky',
      'radio ht',
      'walkie talkie',
      '(ht)',
      'xir p',
      'gp338',
      'ic-v80',
      'pd405',
    ],
    urutan: 1,
    aktif: true,
  },
  {
    slug: 'rig',
    namaKategori: 'Radio RIG',
    kodeKategori: 'RIG',
    warna: 'indigo',
    ikon: 'ShieldCheck',
    keterangan:
      'Transceiver radio berdaya tinggi yang dipasang pada kendaraan operasional maupun meja ruang kontrol (base station).',
    modelSaran: [
      'Motorola XiR M3688',
      'Motorola GM338',
      'Icom IC-2300H',
      'Alinco DR-135MKIII',
      'Kenwood TM-281A',
    ],
    kataKunci: [
      'radio rig',
      'transceiver',
      'xir m',
      'gm338',
      'ic-2300',
      'dr-135',
      'tm-281',
      'rig',
    ],
    urutan: 2,
    aktif: true,
  },
  {
    slug: 'hht',
    namaKategori: 'HHT (Handheld Terminal)',
    kodeKategori: 'HHT',
    warna: 'emerald',
    ikon: 'Tag',
    keterangan:
      'Terminal komputer genggam industri (PDA / Barcode & RFID Scanner) untuk gudang, logistik, dan pencatatan lapangan.',
    modelSaran: [
      'Zebra TC21',
      'Zebra MC3300x',
      'Honeywell ScanPal EDA51',
      'Urovo DT50',
      'Datalogic Memor 10',
    ],
    kataKunci: [
      'hht',
      'handheld terminal',
      'pda',
      'zebra tc',
      'mc3300',
      'eda51',
      'urovo',
      'memor',
    ],
    urutan: 3,
    aktif: true,
  },
  {
    slug: 'pager',
    namaKategori: 'Pager',
    kodeKategori: 'PGR',
    warna: 'amber',
    ikon: 'Clock',
    keterangan:
      'Perangkat penerima pesan panggil nirkabel (Pageer / Pager) untuk peringatan cepat tim siaga, teknis, maupun medis.',
    modelSaran: [
      'Motorola Advisor TPG2200',
      'Motorola Minitor VI',
      'Apollo Gold AL-A24',
      'Unication Alpha Elegant',
    ],
    kataKunci: [
      'pager',
      'pageer',
      'tpg2200',
      'minitor',
      'apollo gold',
      'unication',
      'pocsag',
    ],
    urutan: 4,
    aktif: true,
  },
  {
    slug: 'vmt',
    namaKategori: 'VMT (Vehicle Mount Terminal)',
    kodeKategori: 'VMT',
    warna: 'teal',
    ikon: 'Archive',
    keterangan:
      'Komputer terminal industri tahan getaran yang terpasang permanen di kabin forklift, truk tambang, crane, atau alat berat.',
    modelSaran: [
      'Zebra VC8300',
      'Honeywell Thor VM1A',
      'Advantech DLT-V72',
      'Winmate FM10Q',
      'Datalogic Rhino II',
    ],
    kataKunci: [
      'vmt',
      'vehicle mount',
      'vc8300',
      'thor vm1a',
      'dlt-v72',
      'fm10q',
      'rhino ii',
    ],
    urutan: 5,
    aktif: true,
  },
];

export type HistoryFieldChanged =
  | 'pengguna'
  | 'statusBarang'
  | 'keduanya'
  | 'dibuat'
  | 'dataBarang'
  | 'dihapus';

export interface InventoryHistoryEntry {
  id: string;
  itemId: string;
  ownerId: string;
  changedBy: string;
  changedByEmail: string;
  changedByUid?: string;
  tanggal: string;
  fieldChanged: HistoryFieldChanged;
  previousPengguna: string;
  newPengguna: string;
  previousStatus: '' | InventoryStatus;
  newStatus: InventoryStatus;
  changeSummary?: string;
  itemName?: string;
  itemModel?: string;
  itemSn?: string;
  isDeletedItem?: boolean;
  createdAt?: Timestamp | null;
}

export interface AdvancedSearchFilters {
  namaBarang: string;
  modelBarang: string;
  snBarang: string;
  pengguna: string;
  statusBarang: '' | InventoryStatus;
}

export * from './categoryConfig';

export interface InventoryItem {
  id: string;
  ownerId: string;
  namaBarang: string;
  modelBarang: string;
  kodeBarang?: string;
  ipAddress?: string;
  noSimCard?: string;
  idRadio?: string;
  snBarang: string;
  pengguna: string;
  lokasiBarang?: string;
  gambar: string;
  gambarList?: string[];
  qrcode: string;
  tanggal: string;
  statusBarang: InventoryStatus;
  keterangan?: string;
  penggantiAda?: boolean;
  snPengganti?: string;
  jumlahBarang: number;
  minStok: number;
  allowedForUserMovement?: boolean;
  customAttributes?: Record<string, any>;
  lastStatusChangedBy?: string;
  lastStatusChangedByEmail?: string;
  lastStatusChangedByUid?: string;
  lastStatusChangedAt?: string;
  lastActionBy?: string;
  lastActionByEmail?: string;
  lastActionLabel?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface InventoryFormInput {
  namaBarang: string;
  modelBarang: string;
  kodeBarang?: string;
  ipAddress?: string;
  noSimCard?: string;
  idRadio?: string;
  snBarang: string;
  pengguna: string;
  lokasiBarang?: string;
  gambar: string;
  gambarList?: string[];
  qrcode: string;
  tanggal: string;
  statusBarang: InventoryStatus;
  keterangan?: string;
  penggantiAda?: boolean;
  snPengganti?: string;
  jumlahBarang: number;
  minStok: number;
  allowedForUserMovement?: boolean;
  customAttributes?: Record<string, any>;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export type CoreUserRole = 'admin' | 'operator' | 'viewer';

export type UserRole = CoreUserRole | (string & {});

export const CORE_USER_ROLES: CoreUserRole[] = ['admin', 'operator', 'viewer'];

export const USER_ROLES: CoreUserRole[] = CORE_USER_ROLES;

export const ROLE_MAX_COUNT = 15;

export const ROLE_SLUG_PATTERN = /^[a-zA-Z0-9_-]{2,40}$/;

export function isCoreUserRole(role: string): role is CoreUserRole {
  return role === 'admin' || role === 'operator' || role === 'viewer';
}

export function isValidRoleSlug(role: unknown): role is UserRole {
  return typeof role === 'string' && ROLE_SLUG_PATTERN.test(role.trim());
}

export function previewRoleSlug(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

export function slugifyRoleKey(label: string): string {
  const cleaned = previewRoleSlug(label).slice(0, 36);
  if (cleaned.length >= 2 && ROLE_SLUG_PATTERN.test(cleaned)) {
    return cleaned;
  }
  return `level_${Date.now().toString(36)}`.slice(0, 40);
}

export type CategoryAccessMode = 'all' | 'restricted';

export type CategoryPermissionCapabilityKey =
  | 'canView'
  | 'canCreate'
  | 'canEdit'
  | 'canChangeStatus'
  | 'canDelete'
  | 'canExport';

export interface CategoryCapabilityFlags {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canChangeStatus: boolean;
  canDelete: boolean;
  canExport: boolean;
}

export type UserCategoryPermissionsMap = Record<string, CategoryCapabilityFlags>;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  categoryAccessMode?: CategoryAccessMode;
  categoryPermissions?: UserCategoryPermissionsMap;
  qrCardsOrder?: string[];
  phone?: string;
  department?: string;
  jobTitle?: string;
  location?: string;
  bio?: string;
  photoDataUrl?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserProfileUpdateInput {
  displayName: string;
  phone: string;
  department: string;
  jobTitle: string;
  location: string;
  bio: string;
  photoDataUrl: string;
}

export interface UserInvite {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  categoryAccessMode?: CategoryAccessMode;
  categoryPermissions?: UserCategoryPermissionsMap;
  department?: string;
  jobTitle?: string;
  createdBy?: string;
  createdByEmail?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserInviteInput {
  email: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  categoryAccessMode?: CategoryAccessMode;
  categoryPermissions?: UserCategoryPermissionsMap;
  department?: string;
  jobTitle?: string;
}

export type AppMenuId =
  | 'dashboard'
  | 'input-barang'
  | 'table'
  | 'categories'
  | 'statuses'
  | 'scan-qr'
  | 'qr-cards'
  | 'history'
  | 'export'
  | 'google-sheets'
  | 'database'
  | 'profile'
  | 'settings'
  | 'movement';

export const APP_MENU_IDS: AppMenuId[] = [
  'dashboard',
  'input-barang',
  'table',
  'categories',
  'statuses',
  'scan-qr',
  'qr-cards',
  'history',
  'export',
  'google-sheets',
  'database',
  'profile',
  'settings',
  'movement',
];

export interface AppMenuDescriptor {
  id: AppMenuId;
  label: string;
  description: string;
  iconName: string;
}

export const APP_MENU_DESCRIPTORS: AppMenuDescriptor[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    description: 'Ringkasan metrik, grafik tren, dan log aktivitas terkini.',
    iconName: 'BarChart3',
  },
  {
    id: 'input-barang',
    label: 'Input Barang',
    description: 'Menu input perangkat Radio HT, Radio RIG, HHT, Pager, VMT, dan kategori aktif.',
    iconName: 'PackagePlus',
  },
  {
    id: 'table',
    label: 'Data Barang',
    description: 'Tabel inventaris lengkap, pencarian lanjutan, tambah & edit unit.',
    iconName: 'Table2',
  },

  {
    id: 'categories',
    label: 'Kategori Barang',
    description: 'Master CRUD kategori barang, kode prefix QR, kata kunci & model saran.',
    iconName: 'FolderKanban',
  },
  {
    id: 'statuses',
    label: 'Status Barang',
    description: 'Master kategori status operasional, warna, dan ikon aset.',
    iconName: 'Tags',
  },
  {
    id: 'scan-qr',
    label: 'Scan QR Code',
    description: 'Pemindai kamera QR code & pengecekan riwayat unit.',
    iconName: 'QrCode',
  },
  {
    id: 'qr-cards',
    label: 'Galeri & Label QR',
    description: 'Katalog kartu visual barang, foto, dan label QR siap cetak.',
    iconName: 'LayoutGrid',
  },
  {
    id: 'history',
    label: 'Riwayat Perubahan',
    description: 'Audit trail mutasi pengguna dan perubahan status aset.',
    iconName: 'History',
  },
  {
    id: 'export',
    label: 'Laporan & Ekspor',
    description: 'Unduh laporan PDF resmi, CSV spreadsheet, dan cetak label massal.',
    iconName: 'FileSpreadsheet',
  },
  {
    id: 'google-sheets',
    label: 'Google Sheets',
    description: 'Sinkronisasi dua arah dengan Google Sheets & Google Drive.',
    iconName: 'Sheet',
  },
  {
    id: 'movement',
    label: 'Pergerakan Barang',
    description: 'Update pergerakan barang (Siapa, Dimana, Kapan, Foto Bukti) dan tabel histori.',
    iconName: 'ArrowLeftRight',
  },
  {
    id: 'database',
    label: 'Backup & Database',
    description: 'Cadangkan, pulihkan (restore), dan reset data database.',
    iconName: 'Database',
  },
  {
    id: 'profile',
    label: 'Profil Pengguna',
    description: 'Identitas pribadi, foto profil, jabatan, kontak, dan ringkasan akun.',
    iconName: 'UserCircle2',
  },
  {
    id: 'settings',
    label: 'Pengaturan Aplikasi',
    description: 'Tampilan, urutan menu sidebar, ubah sandi, dan manajemen level.',
    iconName: 'SlidersHorizontal',
  },
];

export type RoleCapabilityKey =
  | 'canView'
  | 'canCreate'
  | 'canEdit'
  | 'canChangeStatus'
  | 'canDelete'
  | 'canManageUsers'
  | 'canExport';

export const CORE_CAPABILITY_KEYS: RoleCapabilityKey[] = [
  'canView',
  'canCreate',
  'canEdit',
  'canChangeStatus',
  'canDelete',
  'canExport',
  'canManageUsers',
];

export interface CapabilityDefinition {
  key: string;
  label: string;
  hint: string;
  isSystem: boolean;
}

export const DEFAULT_CAPABILITY_DEFINITIONS: CapabilityDefinition[] = [
  {
    key: 'canView',
    label: 'Lihat',
    hint: 'Melihat daftar barang & detail aset',
    isSystem: true,
  },
  {
    key: 'canCreate',
    label: 'Tambah',
    hint: 'Menambah barang baru & status',
    isSystem: true,
  },
  {
    key: 'canEdit',
    label: 'Ubah Data',
    hint: 'Mengedit detail barang & status',
    isSystem: true,
  },
  {
    key: 'canChangeStatus',
    label: 'Ubah Status',
    hint: 'Mengubah status cepat aset',
    isSystem: true,
  },
  {
    key: 'canDelete',
    label: 'Hapus',
    hint: 'Menghapus barang, riwayat & status',
    isSystem: true,
  },
  {
    key: 'canExport',
    label: 'Ekspor',
    hint: 'Cetak label, unduh PDF & CSV',
    isSystem: true,
  },
  {
    key: 'canManageUsers',
    label: 'Kelola Level',
    hint: 'Mengatur akun & otorisasi level',
    isSystem: true,
  },
];

export interface RoleCapabilityFlags {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canChangeStatus: boolean;
  canDelete: boolean;
  canManageUsers: boolean;
  canExport: boolean;
}

export interface RoleCapabilities extends RoleCapabilityFlags {
  label: string;
  shortDesc: string;
}

export type RoleMenuVisibilityMap = Record<AppMenuId, boolean>;

export interface RoleAuthorizationPolicy {
  capabilities: RoleCapabilityFlags;
  menus: RoleMenuVisibilityMap;
  enabledCustomCapabilities?: string[];
}

export interface RoleLevelMeta {
  label: string;
  shortDesc: string;
}

export interface RolePermissionsConfig {
  roles: Record<string, RoleAuthorizationPolicy>;
  roleOrder?: string[];
  capabilityDefinitions?: CapabilityDefinition[];
  roleMeta?: Record<string, RoleLevelMeta>;
  updatedBy?: string;
  updatedByEmail?: string;
  updatedAt?: Timestamp | null;
}

export type RoleMenuTemplateKey = 'viewer' | 'operator' | 'all_except_db';

export interface CreateCustomRoleInput {
  label: string;
  roleKey?: string;
  shortDesc?: string;
  capabilities?: Partial<RoleCapabilityFlags>;
  menus?: Partial<RoleMenuVisibilityMap>;
  menuTemplate?: RoleMenuTemplateKey;
  enabledCustomCapabilities?: string[];
}

export interface UpdateRoleAuthorizationInput {
  label?: string;
  shortDesc?: string;
  capabilities?: Partial<RoleCapabilityFlags>;
  menus?: Partial<RoleMenuVisibilityMap>;
  enabledCustomCapabilities?: string[];
}

export const ROLE_METADATA: Record<CoreUserRole, RoleCapabilities> = {
  admin: {
    label: 'Admin',
    shortDesc: 'Kontrol penuh inventaris, hapus aset, dan kelola level akun.',
    canView: true,
    canCreate: true,
    canEdit: true,
    canChangeStatus: true,
    canDelete: true,
    canManageUsers: true,
    canExport: true,
  },
  operator: {
    label: 'Operator',
    shortDesc: 'Tambah barang, perbarui data, ubah status, dan ekspor laporan.',
    canView: true,
    canCreate: true,
    canEdit: true,
    canChangeStatus: true,
    canDelete: false,
    canManageUsers: false,
    canExport: true,
  },
  viewer: {
    label: 'Viewer',
    shortDesc: 'Akses lihat dashboard, daftar, riwayat, dan ekspor/cetak saja.',
    canView: true,
    canCreate: false,
    canEdit: false,
    canChangeStatus: false,
    canDelete: false,
    canManageUsers: false,
    canExport: true,
  },
};

export const DEFAULT_ROLE_MENUS: Record<CoreUserRole, RoleMenuVisibilityMap> = {
  admin: {
    dashboard: true,
    'input-barang': true,
    table: true,
    categories: true,
    statuses: true,
    'scan-qr': true,
    'qr-cards': true,
    history: true,
    export: true,
    'google-sheets': true,
    database: true,
    profile: true,
    settings: true,
    movement: true,
  },
  operator: {
    dashboard: true,
    'input-barang': true,
    table: true,
    categories: true,
    statuses: true,
    'scan-qr': true,
    'qr-cards': true,
    history: true,
    export: true,
    'google-sheets': true,
    database: false,
    profile: true,
    settings: true,
    movement: true,
  },
  viewer: {
    dashboard: true,
    'input-barang': false,
    table: true,
    categories: true,
    statuses: true,
    'scan-qr': true,
    'qr-cards': true,
    history: true,
    export: true,
    'google-sheets': true,
    database: false,
    profile: true,
    settings: true,
    movement: true,
  },
};

export interface ItemMovementRecord {
  id: string;
  itemId: string;
  kodeBarang?: string;
  namaBarang: string;
  siapa: string;
  dimana: string;
  kapan: string;
  fotoBukti: string;
  keterangan?: string;
  createdByEmail?: string;
  createdAt?: any;
  tipeMutasi?: string;
  lokasiAsal?: string;
  nomorReferensi?: string;
  penerima?: string;
  kondisiBarang?: string;
  penggunaBarang?: string;
  syncMasterPengguna?: boolean;
}

export function createDefaultRoleMeta(): Record<string, RoleLevelMeta> {
  return {
    admin: {
      label: ROLE_METADATA.admin.label,
      shortDesc: ROLE_METADATA.admin.shortDesc,
    },
    operator: {
      label: ROLE_METADATA.operator.label,
      shortDesc: ROLE_METADATA.operator.shortDesc,
    },
    viewer: {
      label: ROLE_METADATA.viewer.label,
      shortDesc: ROLE_METADATA.viewer.shortDesc,
    },
  };
}

export function createDefaultRolePermissionsConfig(): RolePermissionsConfig {
  return {
    roleOrder: [...CORE_USER_ROLES],
    capabilityDefinitions: DEFAULT_CAPABILITY_DEFINITIONS.map((d) => ({ ...d })),
    roleMeta: createDefaultRoleMeta(),
    roles: {
      admin: {
        capabilities: {
          canView: ROLE_METADATA.admin.canView,
          canCreate: ROLE_METADATA.admin.canCreate,
          canEdit: ROLE_METADATA.admin.canEdit,
          canChangeStatus: ROLE_METADATA.admin.canChangeStatus,
          canDelete: ROLE_METADATA.admin.canDelete,
          canManageUsers: ROLE_METADATA.admin.canManageUsers,
          canExport: ROLE_METADATA.admin.canExport,
        },
        menus: { ...DEFAULT_ROLE_MENUS.admin },
        enabledCustomCapabilities: [],
      },
      operator: {
        capabilities: {
          canView: ROLE_METADATA.operator.canView,
          canCreate: ROLE_METADATA.operator.canCreate,
          canEdit: ROLE_METADATA.operator.canEdit,
          canChangeStatus: ROLE_METADATA.operator.canChangeStatus,
          canDelete: ROLE_METADATA.operator.canDelete,
          canManageUsers: ROLE_METADATA.operator.canManageUsers,
          canExport: ROLE_METADATA.operator.canExport,
        },
        menus: { ...DEFAULT_ROLE_MENUS.operator },
        enabledCustomCapabilities: [],
      },
      viewer: {
        capabilities: {
          canView: ROLE_METADATA.viewer.canView,
          canCreate: ROLE_METADATA.viewer.canCreate,
          canEdit: ROLE_METADATA.viewer.canEdit,
          canChangeStatus: ROLE_METADATA.viewer.canChangeStatus,
          canDelete: ROLE_METADATA.viewer.canDelete,
          canManageUsers: ROLE_METADATA.viewer.canManageUsers,
          canExport: ROLE_METADATA.viewer.canExport,
        },
        menus: { ...DEFAULT_ROLE_MENUS.viewer },
        enabledCustomCapabilities: [],
      },
    },
  };
}

export const DEFAULT_ROLE_PERMISSIONS: RolePermissionsConfig =
  createDefaultRolePermissionsConfig();

export function resetCoreRolesToDefault(
  currentConfig?: RolePermissionsConfig | null,
): RolePermissionsConfig {
  const defaults = createDefaultRolePermissionsConfig();
  if (!currentConfig) return defaults;

  const normalized = normalizeRolePermissionsConfig(currentConfig);
  const customRolesOrder = getOrderedRoleIds(normalized).filter(
    (roleId) => !isCoreUserRole(roleId),
  );

  const nextRoles: Record<string, RoleAuthorizationPolicy> = {
    ...defaults.roles,
  };
  const nextRoleMeta: Record<string, RoleLevelMeta> = {
    ...(defaults.roleMeta ?? createDefaultRoleMeta()),
  };

  for (const customRole of customRolesOrder) {
    if (normalized.roles[customRole]) {
      nextRoles[customRole] = {
        capabilities: { ...normalized.roles[customRole].capabilities },
        menus: { ...normalized.roles[customRole].menus },
        enabledCustomCapabilities: [
          ...(normalized.roles[customRole].enabledCustomCapabilities ?? []),
        ],
      };
    }
    if (normalized.roleMeta?.[customRole]) {
      nextRoleMeta[customRole] = { ...normalized.roleMeta[customRole] };
    }
  }

  return normalizeRolePermissionsConfig({
    ...normalized,
    roleOrder: [...CORE_USER_ROLES, ...customRolesOrder],
    roles: nextRoles,
    roleMeta: nextRoleMeta,
  });
}

export function getOrderedRoleIds(
  config?: RolePermissionsConfig | null,
): UserRole[] {
  const ordered: UserRole[] = [...CORE_USER_ROLES];
  const seen = new Set<string>(CORE_USER_ROLES);

  if (Array.isArray(config?.roleOrder)) {
    for (const rawId of config.roleOrder) {
      const clean = typeof rawId === 'string' ? rawId.trim() : '';
      if (!clean || !isValidRoleSlug(clean) || seen.has(clean)) continue;
      if (config?.roles && !(clean in config.roles)) continue;
      seen.add(clean);
      ordered.push(clean);
      if (ordered.length >= ROLE_MAX_COUNT) return ordered;
    }
  }

  if (config?.roles && typeof config.roles === 'object') {
    for (const key of Object.keys(config.roles)) {
      const clean = key.trim();
      if (!clean || !isValidRoleSlug(clean) || seen.has(clean)) continue;
      seen.add(clean);
      ordered.push(clean);
      if (ordered.length >= ROLE_MAX_COUNT) break;
    }
  }

  return ordered;
}

const CAPABILITY_KEY_PATTERN = /^[a-zA-Z0-9_-]+$/;

export function isCoreCapabilityKey(key: string): key is RoleCapabilityKey {
  return (CORE_CAPABILITY_KEYS as string[]).includes(key);
}

export function isCapabilityEnabledForPolicy(
  policy: RoleAuthorizationPolicy | undefined,
  key: string,
): boolean {
  if (!policy) return false;
  if (isCoreCapabilityKey(key)) {
    return Boolean(policy.capabilities[key]);
  }
  return Array.isArray(policy.enabledCustomCapabilities)
    ? policy.enabledCustomCapabilities.includes(key)
    : false;
}

export function normalizeRolePermissionsConfig(
  raw?: unknown,
): RolePermissionsConfig {
  const defaults = createDefaultRolePermissionsConfig();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }
  const source = raw as {
    roles?: Record<
      string,
      {
        capabilities?: Record<string, unknown>;
        menus?: Record<string, unknown>;
        enabledCustomCapabilities?: unknown;
      }
    >;
    roleOrder?: unknown;
    capabilityDefinitions?: unknown;
    roleMeta?: Record<string, unknown>;
    updatedBy?: unknown;
    updatedByEmail?: unknown;
    updatedAt?: Timestamp | null;
  };

  let capabilityDefinitions: CapabilityDefinition[];
  if (Array.isArray(source.capabilityDefinitions)) {
    const seen = new Set<string>();
    const cleaned: CapabilityDefinition[] = [];
    for (const item of source.capabilityDefinitions) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const rawKey = typeof obj.key === 'string' ? obj.key.trim().slice(0, FIELD_LIMITS.capKeyMax) : '';
      if (!rawKey || !CAPABILITY_KEY_PATTERN.test(rawKey) || seen.has(rawKey)) continue;
      const fallbackDef = DEFAULT_CAPABILITY_DEFINITIONS.find((d) => d.key === rawKey);
      const rawLabel =
        typeof obj.label === 'string' && obj.label.trim().length > 0
          ? obj.label.trim().slice(0, FIELD_LIMITS.capLabelMax)
          : fallbackDef?.label || rawKey;
      const rawHint =
        typeof obj.hint === 'string'
          ? obj.hint.trim().slice(0, FIELD_LIMITS.capHintMax)
          : fallbackDef?.hint || '';
      seen.add(rawKey);
      cleaned.push({
        key: rawKey,
        label: rawLabel,
        hint: rawHint,
        isSystem: isCoreCapabilityKey(rawKey),
      });
      if (cleaned.length >= FIELD_LIMITS.capMaxDefinitions) break;
    }

    for (const lockedKey of ['canView', 'canManageUsers'] as const) {
      if (!seen.has(lockedKey)) {
        const defItem = DEFAULT_CAPABILITY_DEFINITIONS.find((d) => d.key === lockedKey);
        if (defItem && cleaned.length < FIELD_LIMITS.capMaxDefinitions) {
          seen.add(lockedKey);
          if (lockedKey === 'canView') {
            cleaned.unshift({ ...defItem });
          } else {
            cleaned.push({ ...defItem });
          }
        }
      }
    }

    capabilityDefinitions = cleaned;
  } else {
    capabilityDefinitions = DEFAULT_CAPABILITY_DEFINITIONS.map((d) => ({ ...d }));
  }

  const validCustomKeys = new Set(
    capabilityDefinitions.filter((d) => !d.isSystem).map((d) => d.key),
  );

  const rolesObj = source.roles && typeof source.roles === 'object' ? source.roles : {};
  const roleOrder: string[] = [...CORE_USER_ROLES];
  const seenRoles = new Set<string>(CORE_USER_ROLES);

  if (Array.isArray(source.roleOrder)) {
    for (const rawRoleId of source.roleOrder) {
      const cleanId = typeof rawRoleId === 'string' ? rawRoleId.trim() : '';
      if (!cleanId || !isValidRoleSlug(cleanId) || seenRoles.has(cleanId)) continue;
      if (!(cleanId in rolesObj)) continue;
      seenRoles.add(cleanId);
      roleOrder.push(cleanId);
      if (roleOrder.length >= ROLE_MAX_COUNT) break;
    }
  }

  for (const rawKey of Object.keys(rolesObj)) {
    const cleanId = rawKey.trim();
    if (!cleanId || !isValidRoleSlug(cleanId) || seenRoles.has(cleanId)) continue;
    seenRoles.add(cleanId);
    roleOrder.push(cleanId);
    if (roleOrder.length >= ROLE_MAX_COUNT) break;
  }

  const nextRoles: Record<string, RoleAuthorizationPolicy> = {};
  const rawMetaObj =
    source.roleMeta && typeof source.roleMeta === 'object' ? source.roleMeta : {};
  const roleMeta: Record<string, RoleLevelMeta> = createDefaultRoleMeta();

  for (const role of roleOrder) {
    const fallbackCore: CoreUserRole = isCoreUserRole(role) ? role : 'viewer';
    const defRole = defaults.roles[fallbackCore];
    const incomingRole = rolesObj[role];
    const incCaps =
      incomingRole && typeof incomingRole.capabilities === 'object' && incomingRole.capabilities
        ? incomingRole.capabilities
        : {};
    const incMenus =
      incomingRole && typeof incomingRole.menus === 'object' && incomingRole.menus
        ? incomingRole.menus
        : {};

    const capabilities: RoleCapabilityFlags = {
      canView:
        role === 'admin'
          ? true
          : typeof incCaps.canView === 'boolean'
            ? incCaps.canView
            : defRole.capabilities.canView,
      canCreate: typeof incCaps.canCreate === 'boolean' ? incCaps.canCreate : defRole.capabilities.canCreate,
      canEdit: typeof incCaps.canEdit === 'boolean' ? incCaps.canEdit : defRole.capabilities.canEdit,
      canChangeStatus:
        typeof incCaps.canChangeStatus === 'boolean'
          ? incCaps.canChangeStatus
          : defRole.capabilities.canChangeStatus,
      canDelete: typeof incCaps.canDelete === 'boolean' ? incCaps.canDelete : defRole.capabilities.canDelete,
      canManageUsers:
        role === 'admin'
          ? true
          : typeof incCaps.canManageUsers === 'boolean'
            ? incCaps.canManageUsers
            : defRole.capabilities.canManageUsers,
      canExport: typeof incCaps.canExport === 'boolean' ? incCaps.canExport : defRole.capabilities.canExport,
    };

    const menus = { ...defRole.menus };
    for (const menuId of APP_MENU_IDS) {
      if (typeof incMenus[menuId] === 'boolean') {
        menus[menuId] = incMenus[menuId] as boolean;
      }
    }
    if (role === 'admin') {
      menus.settings = true;
    }

    const customSet = new Set<string>();
    const rawCustom = incomingRole?.enabledCustomCapabilities;
    if (Array.isArray(rawCustom)) {
      for (const rawK of rawCustom) {
        if (typeof rawK !== 'string') continue;
        const cleanK = rawK.trim().slice(0, FIELD_LIMITS.capKeyMax);
        if (
          cleanK &&
          CAPABILITY_KEY_PATTERN.test(cleanK) &&
          !isCoreCapabilityKey(cleanK) &&
          validCustomKeys.has(cleanK)
        ) {
          customSet.add(cleanK);
          if (customSet.size >= FIELD_LIMITS.capMaxCustomPerRole) break;
        }
      }
    }

    nextRoles[role] = {
      capabilities,
      menus,
      enabledCustomCapabilities: Array.from(customSet),
    };

    const incomingMeta = rawMetaObj[role];
    const fallbackLabel = isCoreUserRole(role)
      ? ROLE_METADATA[role].label
      : role
          .replace(/[_-]+/g, ' ')
          .replace(/\b\w/g, (ch) => ch.toUpperCase())
          .trim()
          .slice(0, FIELD_LIMITS.roleLabelMax) ||
        role.slice(0, FIELD_LIMITS.roleLabelMax);
    const fallbackDesc = isCoreUserRole(role)
      ? ROLE_METADATA[role].shortDesc
      : `Level akses kustom untuk peran ${fallbackLabel}.`.slice(0, FIELD_LIMITS.roleShortDescMax);

    if (incomingMeta && typeof incomingMeta === 'object') {
      const m = incomingMeta as Record<string, unknown>;
      const rawLabel =
        typeof m.label === 'string' && m.label.trim().length > 0
          ? m.label.trim().slice(0, FIELD_LIMITS.roleLabelMax)
          : fallbackLabel;
      const rawDesc =
        typeof m.shortDesc === 'string' && m.shortDesc.trim().length > 0
          ? m.shortDesc.trim().slice(0, FIELD_LIMITS.roleShortDescMax)
          : fallbackDesc;
      roleMeta[role] = { label: rawLabel, shortDesc: rawDesc };
    } else {
      roleMeta[role] = { label: fallbackLabel, shortDesc: fallbackDesc };
    }
  }

  return {
    roles: nextRoles,
    roleOrder,
    capabilityDefinitions,
    roleMeta,
    ...(typeof source.updatedBy === 'string' ? { updatedBy: source.updatedBy } : {}),
    ...(typeof source.updatedByEmail === 'string' ? { updatedByEmail: source.updatedByEmail } : {}),
    ...(source.updatedAt !== undefined ? { updatedAt: source.updatedAt } : {}),
  };
}

export function getRoleMeta(
  role: UserRole,
  config?: RolePermissionsConfig | null,
): RoleLevelMeta {
  const custom = config?.roleMeta?.[role];
  const fallback = isCoreUserRole(role)
    ? ROLE_METADATA[role]
    : {
        label:
          String(role || 'Viewer')
            .replace(/[_-]+/g, ' ')
            .replace(/\b\w/g, (ch) => ch.toUpperCase())
            .slice(0, FIELD_LIMITS.roleLabelMax) || 'Level Kustom',
        shortDesc: 'Level akses kustom dengan otorisasi yang dikonfigurasi Admin Utama.',
      };
  return {
    label: custom?.label?.trim() || fallback.label,
    shortDesc: custom?.shortDesc?.trim() || fallback.shortDesc,
  };
}

export function resolveEffectivePermissions(
  role: UserRole,
  config: RolePermissionsConfig,
  isPrimaryAdminActive = false,
): RoleCapabilities {
  const meta = getRoleMeta(role, config);
  const base = isCoreUserRole(role) ? ROLE_METADATA[role] : ROLE_METADATA.viewer;
  if (isPrimaryAdminActive && role === 'admin') {
    return {
      ...ROLE_METADATA.admin,
      label: meta.label,
      shortDesc: meta.shortDesc,
    };
  }
  const policy = config.roles[role];
  if (!policy) {
    return {
      ...base,
      label: meta.label,
      shortDesc: meta.shortDesc,
    };
  }
  return {
    label: meta.label,
    shortDesc: meta.shortDesc,
    ...policy.capabilities,
  };
}

export function resolveEffectiveMenus(
  role: UserRole,
  config: RolePermissionsConfig,
  isPrimaryAdminActive = false,
): RoleMenuVisibilityMap {
  if (isPrimaryAdminActive && role === 'admin') {
    return { ...DEFAULT_ROLE_MENUS.admin };
  }
  const policy = config.roles[role];
  const menus = policy
    ? { ...policy.menus }
    : { ...(isCoreUserRole(role) ? DEFAULT_ROLE_MENUS[role] : DEFAULT_ROLE_MENUS.viewer) };

  return menus;
}

export const MAX_USER_CATEGORY_PERMISSIONS = 50;

export const CATEGORY_SLUG_PATTERN = /^[a-z0-9_-]{1,40}$/;

export const CATEGORY_CAPABILITY_KEYS: CategoryPermissionCapabilityKey[] = [
  'canView',
  'canCreate',
  'canEdit',
  'canChangeStatus',
  'canDelete',
  'canExport',
];

export const CATEGORY_CAPABILITY_META: Array<{
  key: CategoryPermissionCapabilityKey;
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  {
    key: 'canView',
    label: 'Lihat Barang',
    shortLabel: 'Lihat',
    hint: 'Menampilkan kategori & data barang terkait',
  },
  {
    key: 'canCreate',
    label: 'Tambah Barang',
    shortLabel: 'Tambah',
    hint: 'Membuat aset baru di kategori ini',
  },
  {
    key: 'canEdit',
    label: 'Ubah Data',
    shortLabel: 'Ubah Data',
    hint: 'Menyunting detail barang pada kategori ini',
  },
  {
    key: 'canChangeStatus',
    label: 'Ubah Status',
    shortLabel: 'Ubah Status',
    hint: 'Mengganti status kondisi barang di kategori ini',
  },
  {
    key: 'canDelete',
    label: 'Hapus Barang',
    shortLabel: 'Hapus',
    hint: 'Menghapus barang pada kategori ini',
  },
  {
    key: 'canExport',
    label: 'Ekspor & Cetak',
    shortLabel: 'Ekspor',
    hint: 'Cetak QR, PDF, & ekspor data kategori ini',
  },
];

export function createEmptyCategoryCapabilityFlags(): CategoryCapabilityFlags {
  return {
    canView: false,
    canCreate: false,
    canEdit: false,
    canChangeStatus: false,
    canDelete: false,
    canExport: false,
  };
}

export function createFullCategoryCapabilityFlags(): CategoryCapabilityFlags {
  return {
    canView: true,
    canCreate: true,
    canEdit: true,
    canChangeStatus: true,
    canDelete: true,
    canExport: true,
  };
}

export function createCategoryCapabilityFlagsFromRole(
  caps: RoleCapabilityFlags,
): CategoryCapabilityFlags {
  const canView = Boolean(caps.canView);
  if (!canView) {
    return createEmptyCategoryCapabilityFlags();
  }
  return {
    canView: true,
    canCreate: Boolean(caps.canCreate),
    canEdit: Boolean(caps.canEdit),
    canChangeStatus: Boolean(caps.canChangeStatus),
    canDelete: Boolean(caps.canDelete),
    canExport: Boolean(caps.canExport),
  };
}

export function normalizeUserCategoryAccessMode(raw: unknown): CategoryAccessMode {
  return raw === 'restricted' ? 'restricted' : 'all';
}

export function normalizeCategoryCapabilityFlags(raw: unknown): CategoryCapabilityFlags {
  if (!raw || typeof raw !== 'object') {
    return createEmptyCategoryCapabilityFlags();
  }
  const source = raw as Partial<Record<CategoryPermissionCapabilityKey, unknown>>;
  const canView = source.canView === true;
  if (!canView) {
    return createEmptyCategoryCapabilityFlags();
  }
  return {
    canView: true,
    canCreate: source.canCreate === true,
    canEdit: source.canEdit === true,
    canChangeStatus: source.canChangeStatus === true,
    canDelete: source.canDelete === true,
    canExport: source.canExport === true,
  };
}

export function normalizeUserCategoryPermissions(
  raw: unknown,
): UserCategoryPermissionsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: UserCategoryPermissionsMap = {};
  const entries = Object.entries(raw as Record<string, unknown>);
  for (const [rawKey, rawVal] of entries) {
    if (Object.keys(result).length >= MAX_USER_CATEGORY_PERMISSIONS) break;
    const cleanKey = String(rawKey || '').trim().toLowerCase();
    if (!CATEGORY_SLUG_PATTERN.test(cleanKey)) continue;
    result[cleanKey] = normalizeCategoryCapabilityFlags(rawVal);
  }
  return result;
}

export function resolveEffectiveCategoryPermissions(params: {
  role: UserRole;
  rolePermissions: RolePermissionsConfig;
  userProfile?: Pick<UserProfile, 'categoryAccessMode' | 'categoryPermissions'> | null;
  categorySlug: string | null | undefined;
  isPrimaryAdminActive?: boolean;
}): CategoryCapabilityFlags {
  const {
    role,
    rolePermissions,
    userProfile,
    categorySlug,
    isPrimaryAdminActive = false,
  } = params;

  if (isPrimaryAdminActive && role === 'admin') {
    return createFullCategoryCapabilityFlags();
  }

  const roleCaps = resolveEffectivePermissions(role, rolePermissions, false);
  const baseFromRole = createCategoryCapabilityFlagsFromRole(roleCaps);

  const accessMode = normalizeUserCategoryAccessMode(userProfile?.categoryAccessMode);
  if (accessMode !== 'restricted') {
    return baseFromRole;
  }

  const normalizedSlug = String(categorySlug || '').trim().toLowerCase();
  if (!normalizedSlug) {
    return createEmptyCategoryCapabilityFlags();
  }

  const entry = userProfile?.categoryPermissions?.[normalizedSlug];
  if (!entry || entry.canView !== true || !baseFromRole.canView) {
    return createEmptyCategoryCapabilityFlags();
  }

  return {
    canView: true,
    canCreate: baseFromRole.canCreate && entry.canCreate === true,
    canEdit: baseFromRole.canEdit && entry.canEdit === true,
    canChangeStatus: baseFromRole.canChangeStatus && entry.canChangeStatus === true,
    canDelete: baseFromRole.canDelete && entry.canDelete === true,
    canExport: baseFromRole.canExport && entry.canExport === true,
  };
}

export function getAccessibleCategoryIds(params: {
  activeCategoryIds: string[];
  capability: CategoryPermissionCapabilityKey;
  role: UserRole;
  rolePermissions: RolePermissionsConfig;
  userProfile?: Pick<UserProfile, 'categoryAccessMode' | 'categoryPermissions'> | null;
  isPrimaryAdminActive?: boolean;
}): string[] {
  const { activeCategoryIds, capability, ...rest } = params;
  return activeCategoryIds.filter((catId) => {
    const flags = resolveEffectiveCategoryPermissions({
      ...rest,
      categorySlug: catId,
    });
    return flags[capability];
  });
}

export interface InventoryBackupItem {
  id?: string;
  ownerId?: string;
  namaBarang: string;
  modelBarang: string;
  kodeBarang?: string;
  ipAddress?: string;
  noSimCard?: string;
  idRadio?: string;
  snBarang: string;
  pengguna: string;
  lokasiBarang?: string;
  gambar: string;
  gambarList?: string[];
  qrcode: string;
  tanggal: string;
  statusBarang: InventoryStatus;
  keterangan?: string;
  penggantiAda?: boolean;
  snPengganti?: string;
  jumlahBarang?: number;
  minStok?: number;
  allowedForUserMovement?: boolean;
  customAttributes?: Record<string, unknown>;
  lastStatusChangedBy?: string;
  lastStatusChangedByEmail?: string;
  lastStatusChangedByUid?: string;
  lastStatusChangedAt?: string;
  lastActionBy?: string;
  lastActionByEmail?: string;
  lastActionLabel?: string;
}

export interface InventoryBackupHistory {
  id?: string;
  itemId: string;
  changedBy: string;
  changedByEmail: string;
  changedByUid?: string;
  tanggal: string;
  fieldChanged: HistoryFieldChanged;
  previousPengguna: string;
  newPengguna: string;
  previousStatus: '' | InventoryStatus;
  newStatus: InventoryStatus;
  changeSummary?: string;
}

export interface InventoryBackupPayload {
  format: 'inventa-backup-v1';
  exportedAt: string;
  exportedBy: {
    uid: string;
    email: string;
    displayName: string;
  };
  stats: {
    totalItems: number;
    totalHistory: number;
  };
  items: InventoryBackupItem[];
  history: InventoryBackupHistory[];
}

export type RestoreMode = 'merge' | 'replace';

export interface RestoreDatabaseResult {
  restoredItems: number;
  restoredHistory: number;
  skippedDuplicates: number;
  deletedOldItems: number;
}

export type PrimaryAdminProvisionMethod = 'google' | 'email_password';

export interface PrimaryAdminAccount {
  id: string;
  email: string;
  displayName: string;
  isActive: boolean;
  department?: string;
  jobTitle?: string;
  grantedBy?: string;
  grantedByEmail?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CreatePrimaryAdminInput {
  email: string;
  displayName: string;
  isActive: boolean;
  department?: string;
  jobTitle?: string;
  method: PrimaryAdminProvisionMethod;
  password?: string;
}



