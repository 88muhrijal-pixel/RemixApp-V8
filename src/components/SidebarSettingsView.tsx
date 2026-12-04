import { useState, useEffect, useMemo, useRef, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BarChart3,
  Bell,
  Boxes,
  Building,
  Check,
  CheckCheck,
  ChevronDown,
  Clock,
  Columns2,
  Database,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  FolderTree,
  GitMerge,
  GripVertical,
  History,
  Image as ImageIcon,
  KeyRound,
  Layers,
  LayoutGrid,
  Loader2,
  MapPin,
  Maximize2,
  PackagePlus,
  Plus,
  PlusCircle,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sheet,
  Shield,
  ShieldAlert,
  ShieldPlus,
  SlidersHorizontal,
  Table2,
  Tags,
  Trash2,
  Unlink,
  UserCheck,
  UserCircle2,
  Volume2,
  X,
  AlertTriangle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { NotifikasiItem, NotifikasiFilter } from '../types/notifikasi';
import {
  createTestNotifikasi,
  deleteNotifikasi,
  deleteNotifikasiBatch,
  markAllNotifikasiAsRead,
  markNotifikasiAsRead,
  resetAllNotifikasiHistory,
} from '../lib/notifikasiFirebase';
import {
  BOOTSTRAPPED_ADMIN_EMAILS,
  isBootstrappedAdminEmail,
  resetAllInventoryHistory,
} from '../lib/firebase';
import { BrandLogo, type BrandingConfig, DEFAULT_BRANDING, BRANDING_STORAGE_KEY } from './BrandLogo';
import { PageLoadingSettingsView } from './PageLoadingSettingsView';
import { ChangePasswordView } from './ChangePasswordView';
import { DatabaseMaintenanceView } from './DatabaseMaintenanceView';
import { useNotification } from './NotificationProvider';
import { compressLogoToDataUrl } from '../utils/imageUtils';
import { PrimaryAdminPanel } from './PrimaryAdminPanel';
import { UserManagementPanel } from './UserManagementPanel';
import { PortalSelectMenu } from './TableMenuControls';
import {
  DASHBOARD_KPI_META,
  DEFAULT_DASHBOARD_LAYOUT,
  getDashboardPresets,
  getDashboardWidgetMeta,
  getNewlyDiscoveredDashboardWidgetIds,
  isDeprecatedDashboardWidget,
  normalizeDashboardLayoutConfig,
  subscribeDashboardWidgetRegistry,
  subscribePersistedDashboardWidgetIds,
  type DashboardKpiId,
  type DashboardLayoutConfig,
  type DashboardWidgetCategory,
  type DashboardWidgetId,
} from '../utils/dashboardLayout';
import {
  DEFAULT_SIDEBAR_LAYOUT,
  deleteSidebarGroupOrCustom,
  mergeSidebarEntriesIntoGroup,
  normalizeSidebarLayoutConfig,
  SIDEBAR_ICON_OPTIONS,
  SIDEBAR_LAYOUT_PRESETS,
  slugifySidebarId,
  splitAllSidebarGroups,
  splitSidebarEntryFromGroup,
  type SidebarGroupDisplayMode,
  type SidebarLayoutConfig,
  type SidebarLayoutEntry,
} from '../utils/sidebarLayout';
import {
  DEFAULT_TABLE_ACTION_ITEMS,
  saveTableActionsConfig,
  type TableActionId,
  type TableActionMenuItemConfig,
} from '../utils/tableActionsConfig';
import {
  DEFAULT_APP_MENU_CONTROLS,
  normalizeAppMenuControlsConfig,
  type AppMenuControlsConfig,
} from '../utils/appMenuControls';
import {
  handleTitleCaseCompositionEnd,
  handleTitleCaseInput,
  toTitleCase,
} from '../utils/textCase';
import { PrintReportSettingsPanel } from './PrintReportSettingsPanel';
import { MasterLokasiSettingsPanel } from './MasterLokasiSettingsPanel';
import type { PrintPaperSize } from './PrintReportView';
import {
  DEFAULT_LETTERHEAD_CONFIG,
  type CompanyLetterheadConfig,
} from '../utils/pdfExport';
import type { QrZipImageStyle } from '../utils/qrZipExport';
import type { BackupScheduleConfig } from '../utils/backupSchedule';
import {
  DEFAULT_SESSION_SECURITY_CONFIG,
  type SessionSecurityConfig,
} from '../utils/sessionSecurityConfig';
import { SessionSecuritySettingsPanel } from './SessionSecuritySettingsPanel';
import {
  APP_MENU_DESCRIPTORS,
  type AppMenuId,
  type InventoryCategoryRecord,
  type InventoryItem,
  type PrimaryAdminAccount,
  type RoleMenuVisibilityMap,
  type RolePermissionsConfig,
  type UserInvite,
  type UserProfile,
  type UserRole,
} from '../types/inventory';

interface SidebarSettingsViewProps {
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  user: User;
  displayName: string;
  roleLabel: string;
  currentUserId: string;
  users: UserProfile[];
  loadingUsers: boolean;
  invites?: UserInvite[];
  loadingInvites?: boolean;
  primaryAdmins?: PrimaryAdminAccount[];
  loadingPrimaryAdmins?: boolean;
  openPrimaryAdminRequest?: { tick: number } | null;
  onConsumePrimaryAdminRequest?: () => void;
  previewRole: UserRole | null;
  onChangePreviewRole: (role: UserRole | null) => void;
  rolePermissions: RolePermissionsConfig;
  loadingRolePermissions?: boolean;
  allowedMenus: RoleMenuVisibilityMap;
  onSaveRolePermissions: (next: RolePermissionsConfig) => Promise<void>;
  dashboardLayout?: DashboardLayoutConfig;
  loadingDashboardLayout?: boolean;
  onSaveDashboardLayout?: (next: DashboardLayoutConfig) => Promise<void>;
  sidebarLayout?: SidebarLayoutConfig;
  loadingSidebarLayout?: boolean;
  onSaveSidebarLayout?: (next: SidebarLayoutConfig) => Promise<void>;
  appMenuControls?: AppMenuControlsConfig;
  loadingAppMenuControls?: boolean;
  onSaveAppMenuControls?: (next: AppMenuControlsConfig) => Promise<void>;
  tableActionItems?: TableActionMenuItemConfig[];
  categories?: InventoryCategoryRecord[];
  items?: InventoryItem[];
  onRefreshDone?: () => void;
  onNavigateToDashboard?: () => void;
  backupSchedule?: BackupScheduleConfig;
  loadingBackupSchedule?: boolean;
  onSaveBackupSchedule?: (next: BackupScheduleConfig) => Promise<void>;
  onRecordBackupComplete?: (meta: {
    fileName: string;
    totalItems: number;
    totalHistory: number;
  }) => Promise<void>;
  letterheadConfig?: CompanyLetterheadConfig;
  loadingLetterheadConfig?: boolean;
  onSaveLetterheadConfig?: (next: CompanyLetterheadConfig) => Promise<void>;
  printPaperSize?: PrintPaperSize;
  onChangePrintPaperSize?: (size: PrintPaperSize) => void;
  qrZipStyle?: QrZipImageStyle;
  onChangeQrZipStyle?: (style: QrZipImageStyle) => void;
  requestedTab?: { tab: SettingsTab; tick: number } | null;
  onActiveTabChange?: (tab: SettingsTab) => void;
  requestedCategorySlug?: { slug: string; tick: number } | null;
  onOpenMovementView?: () => void;
  notifications?: NotifikasiItem[];
  adminUid?: string;
  onOpenItemDetail?: (itemId: string) => void;
  sessionSecurityConfig?: SessionSecurityConfig;
  loadingSessionSecurityConfig?: boolean;
  onSaveSessionSecurityConfig?: (next: SessionSecurityConfig) => Promise<void>;
  currentDeviceFormFactor?: 'mobile' | 'tablet' | 'desktop';
  sidebarCollapsed?: boolean;
  settingsSubmenuExpandedInSidebar?: boolean;
}

export type SettingsTab =
  | 'appearance'
  | 'page_loading'
  | 'menu_controls'
  | 'locations'
  | 'print_report'
  | 'dashboard'
  | 'database'
  | 'password'
  | 'levels'
  | 'primary_admins'
  | 'session_security'
  | 'approvals'
  | 'admin_notifications';

export type Icon3DVariant = 'blue' | 'indigo' | 'emerald' | 'amber' | 'purple' | 'rose' | 'slate' | 'sky';

export function render3DIcon(
  icon: React.ReactNode,
  variant: Icon3DVariant = 'blue',
  _className = 'h-4 w-4',
  containerClass = 'w-7 h-7',
) {
  const gradientMap: Record<Icon3DVariant, string> = {
    blue: 'bg-gradient-to-br from-blue-400/30 via-sky-500/20 to-blue-600/40 text-sky-200 border-blue-400/35',
    indigo: 'bg-gradient-to-br from-indigo-400/30 via-purple-500/20 to-indigo-600/40 text-indigo-200 border-indigo-400/35',
    emerald: 'bg-gradient-to-br from-emerald-400/30 via-teal-500/20 to-emerald-600/40 text-emerald-200 border-emerald-400/35',
    amber: 'bg-gradient-to-br from-amber-400/30 via-orange-500/20 to-amber-600/40 text-amber-200 border-amber-400/35',
    purple: 'bg-gradient-to-br from-purple-400/30 via-fuchsia-500/20 to-purple-600/40 text-purple-200 border-purple-400/35',
    rose: 'bg-gradient-to-br from-rose-400/30 via-pink-500/20 to-rose-600/40 text-rose-200 border-rose-400/35',
    sky: 'bg-gradient-to-br from-sky-400/30 via-blue-500/20 to-sky-600/40 text-sky-200 border-sky-400/35',
    slate: 'bg-gradient-to-br from-slate-600/40 via-slate-700/30 to-slate-800/50 text-slate-200 border-slate-500/35',
  };

  return (
    <span
      className={`relative inline-flex items-center justify-center ${containerClass} rounded-xl border shadow-[inset_0_1px_0_0_rgba(255,255,255,0.4),inset_0_-1px_0_0_rgba(0,0,0,0.45),0_4px_14px_rgba(0,0,0,0.25)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.2),inset_0_-1px_0_0_rgba(0,0,0,0.65),0_4px_18px_rgba(0,0,0,0.55)] transition-all duration-200 group-hover:-translate-y-0.5 group-hover:scale-105 ${gradientMap[variant] || gradientMap.blue}`}
    >
      <span className="filter drop-shadow-[0_2px_3px_rgba(0,0,0,0.4)]">
        {icon}
      </span>
    </span>
  );
}

export function renderSidebarMenuIconByName(
  iconName: string,
  className = 'h-4 w-4',
) {
  let iconNode = <SlidersHorizontal className={className} />;
  let variant: Icon3DVariant = 'slate';

  switch (iconName) {
    case 'BarChart3':
      iconNode = <BarChart3 className={className} />;
      variant = 'indigo';
      break;
    case 'PackagePlus':
      iconNode = <PackagePlus className={className} />;
      variant = 'emerald';
      break;
    case 'Table2':
      iconNode = <Table2 className={className} />;
      variant = 'sky';
      break;
    case 'FolderKanban':
      iconNode = <FolderKanban className={className} />;
      variant = 'purple';
      break;
    case 'Tags':
      iconNode = <Tags className={className} />;
      variant = 'amber';
      break;
    case 'LayoutGrid':
      iconNode = <LayoutGrid className={className} />;
      variant = 'blue';
      break;
    case 'QrCode':
      iconNode = <QrCode className={className} />;
      variant = 'indigo';
      break;
    case 'History':
      iconNode = <History className={className} />;
      variant = 'amber';
      break;
    case 'FileSpreadsheet':
      iconNode = <FileSpreadsheet className={className} />;
      variant = 'emerald';
      break;
    case 'Sheet':
      iconNode = <Sheet className={className} />;
      variant = 'emerald';
      break;
    case 'Shield':
      iconNode = <Shield className={className} />;
      variant = 'rose';
      break;
    case 'Database':
      iconNode = <Database className={className} />;
      variant = 'slate';
      break;
    case 'KeyRound':
      iconNode = <KeyRound className={className} />;
      variant = 'amber';
      break;
    case 'UserCircle2':
      iconNode = <UserCircle2 className={className} />;
      variant = 'sky';
      break;
    case 'Layers':
      iconNode = <Layers className={className} />;
      variant = 'purple';
      break;
    case 'PlusCircle':
      iconNode = <PlusCircle className={className} />;
      variant = 'emerald';
      break;
    case 'FolderTree':
      iconNode = <FolderTree className={className} />;
      variant = 'purple';
      break;
    case 'ArrowLeftRight':
      iconNode = <ArrowLeftRight className={className} />;
      variant = 'sky';
      break;
    case 'MapPin':
      iconNode = <MapPin className={className} />;
      variant = 'rose';
      break;
    case 'Building':
      iconNode = <Building className={className} />;
      variant = 'purple';
      break;
    case 'Boxes':
      iconNode = <Boxes className={className} />;
      variant = 'indigo';
      break;
    case 'Activity':
      iconNode = <Activity className={className} />;
      variant = 'amber';
      break;
    case 'FileText':
      iconNode = <FileText className={className} />;
      variant = 'blue';
      break;
    case 'Bell':
      iconNode = <Bell className={className} />;
      variant = 'amber';
      break;
    case 'UserCheck':
      iconNode = <UserCheck className={className} />;
      variant = 'emerald';
      break;
    case 'ShieldPlus':
      iconNode = <ShieldPlus className={className} />;
      variant = 'rose';
      break;
    case 'Check':
      iconNode = <Check className={className} />;
      variant = 'emerald';
      break;
    case 'Loader2':
      iconNode = <Loader2 className={className} />;
      variant = 'blue';
      break;
    case 'Clock':
      iconNode = <Clock className={className} />;
      variant = 'amber';
      break;
    case 'SlidersHorizontal':
    default:
      iconNode = <SlidersHorizontal className={className} />;
      variant = 'slate';
      break;
  }

  const containerSize = className.includes('3.5') ? 'w-6 h-6' : 'w-7 h-7';
  return render3DIcon(iconNode, variant, className, containerSize);
}

export function SidebarSettingsView({
  isAdmin,
  isPrimaryAdmin,
  user,
  displayName,
  roleLabel,
  currentUserId,
  users,
  loadingUsers,
  invites = [],
  loadingInvites = false,
  primaryAdmins = [],
  loadingPrimaryAdmins = false,
  openPrimaryAdminRequest = null,
  onConsumePrimaryAdminRequest,
  previewRole,
  onChangePreviewRole,
  rolePermissions,
  loadingRolePermissions,
  allowedMenus: _allowedMenus,
  onSaveRolePermissions,
  dashboardLayout = DEFAULT_DASHBOARD_LAYOUT,
  loadingDashboardLayout = false,
  onSaveDashboardLayout,
  sidebarLayout = DEFAULT_SIDEBAR_LAYOUT,
  loadingSidebarLayout = false,
  onSaveSidebarLayout,
  appMenuControls,
  loadingAppMenuControls = false,
  onSaveAppMenuControls,
  tableActionItems: propTableActionItems,
  categories = [],
  items = [],
  onRefreshDone,
  onNavigateToDashboard,
  backupSchedule,
  loadingBackupSchedule,
  onSaveBackupSchedule,
  onRecordBackupComplete,
  letterheadConfig = DEFAULT_LETTERHEAD_CONFIG,
  loadingLetterheadConfig = false,
  onSaveLetterheadConfig,
  printPaperSize = 'a4',
  onChangePrintPaperSize,
  qrZipStyle = 'label',
  onChangeQrZipStyle,
  requestedTab,
  onActiveTabChange,
  requestedCategorySlug = null,
  onOpenMovementView,
  notifications = [],
  adminUid = '',
  onOpenItemDetail,
  sessionSecurityConfig = DEFAULT_SESSION_SECURITY_CONFIG,
  loadingSessionSecurityConfig = false,
  onSaveSessionSecurityConfig,
  currentDeviceFormFactor = 'desktop',
}: SidebarSettingsViewProps) {
  const {
    notifySuccess,
    notifyWarning,
    notifyError,
    soundEnabled,
    soundVolume,
    setSoundEnabled,
    setSoundVolume,
    testSound,
  } = useNotification();
  const [activeTab, setActiveTab] = useState<SettingsTab>(() =>
    requestedTab?.tab === 'approvals' ? 'levels' : (requestedTab?.tab ?? 'appearance'),
  );
  const [branding, setBranding] = useState<BrandingConfig>(DEFAULT_BRANDING);
  const [saving, setSaving] = useState(false);
  const [settingsSearchQuery, setSettingsSearchQuery] = useState('');

  const pendingApprovalsCount = useMemo(() => {
    return users.filter(
      (u) => !u.isActive && !isBootstrappedAdminEmail(u.email),
    ).length;
  }, [users]);

  // Global Primary Admin Sidebar CRUD & Merge/Split draft state
  const [draftSidebarLayout, setDraftSidebarLayout] = useState<SidebarLayoutConfig>(() =>
    normalizeSidebarLayoutConfig(sidebarLayout),
  );
  const [savingGlobalSidebar, setSavingGlobalSidebar] = useState(false);
  const [selectedForMerge, setSelectedForMerge] = useState<string[]>([]);
  const [mergePanelOpen, setMergePanelOpen] = useState(false);
  const [mergeTargetGroupId, setMergeTargetGroupId] = useState<string>('__new__');
  const [mergeGroupLabel, setMergeGroupLabel] = useState('Kelola Barang (CRUD)');
  const [mergeGroupIcon, setMergeGroupIcon] = useState('FolderKanban');
  const [mergeGroupMode, setMergeGroupMode] = useState<SidebarGroupDisplayMode>('tabs');
  const [mergeGroupBadge, setMergeGroupBadge] = useState('CRUD');

  const [sidebarFormOpen, setSidebarFormOpen] = useState(false);
  const [editingSidebarEntryId, setEditingSidebarEntryId] = useState<string | null>(null);
  const [entryFormKind, setEntryFormKind] = useState<'custom' | 'group'>('custom');
  const [entryFormLabel, setEntryFormLabel] = useState('');
  const [entryFormIcon, setEntryFormIcon] = useState('FolderKanban');
  const [entryFormBadge, setEntryFormBadge] = useState('');
  const [entryFormParentId, setEntryFormParentId] = useState('');
  const [entryFormGroupMode, setEntryFormGroupMode] =
    useState<SidebarGroupDisplayMode>('submenu');
  const [entryFormTargetView, setEntryFormTargetView] =
    useState<AppMenuId>('table');
  const [entryFormCategorySlug, setEntryFormCategorySlug] = useState('');
  const [entryFormOpenCreateModal, setEntryFormOpenCreateModal] = useState(false);
  const [entryFormVisible, setEntryFormVisible] = useState(true);

  const [dashboardRegistryTick, setDashboardRegistryTick] = useState(0);
  const [newlyDiscoveredWidgetIds, setNewlyDiscoveredWidgetIds] = useState<
    Set<DashboardWidgetId>
  >(() => getNewlyDiscoveredDashboardWidgetIds());
  const [draftDashboardLayout, setDraftDashboardLayout] = useState<DashboardLayoutConfig>(() =>
    normalizeDashboardLayoutConfig(dashboardLayout),
  );
  const [savingDashboard, setSavingDashboard] = useState(false);
  const [draggedDashboardWidgetId, setDraggedDashboardWidgetId] =
    useState<DashboardWidgetId | null>(null);
  const [dragOverDashboardWidgetId, setDragOverDashboardWidgetId] =
    useState<DashboardWidgetId | null>(null);

  const [draftAppMenuControls, setDraftAppMenuControls] = useState<AppMenuControlsConfig>(() =>
    normalizeAppMenuControlsConfig(appMenuControls ?? DEFAULT_APP_MENU_CONTROLS),
  );
  const [savingAppMenuControlsState, setSavingAppMenuControlsState] = useState(false);
  const [menuControlsSearch, setMenuControlsSearch] = useState('');

  useEffect(() => {
    const normalizedControls = normalizeAppMenuControlsConfig(
      appMenuControls ?? DEFAULT_APP_MENU_CONTROLS,
    );
    setDraftAppMenuControls(normalizedControls);
  }, [appMenuControls]);

  const effectiveTableActionItems = useMemo(
    () =>
      propTableActionItems ??
      draftAppMenuControls.tableActionItems ??
      DEFAULT_TABLE_ACTION_ITEMS,
    [propTableActionItems, draftAppMenuControls.tableActionItems],
  );

  const normalizedSavedAppMenuControls = normalizeAppMenuControlsConfig(
    appMenuControls ?? DEFAULT_APP_MENU_CONTROLS,
  );
  const hasAppMenuControlsChanges =
    JSON.stringify(draftAppMenuControls) !==
    JSON.stringify(normalizedSavedAppMenuControls);

  const handleToggleAppMenuControlKey = (key: keyof AppMenuControlsConfig) => {
    if (key === 'tableActionItems') return;
    setDraftAppMenuControls((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleToggleDraftTableAction = (id: TableActionId) => {
    setDraftAppMenuControls((prev) => ({
      ...prev,
      tableActionItems: prev.tableActionItems.map((act) =>
        act.id === id ? { ...act, visible: !act.visible } : act,
      ),
    }));
  };

  const handleMoveDraftTableAction = (index: number, direction: -1 | 1) => {
    setDraftAppMenuControls((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.tableActionItems.length) return prev;
      const next = [...prev.tableActionItems];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return { ...prev, tableActionItems: next };
    });
  };

  const handleSaveAppMenuSettings = async () => {
    if (!onSaveAppMenuControls) return;
    setSavingAppMenuControlsState(true);
    try {
      await onSaveAppMenuControls(draftAppMenuControls);
      saveTableActionsConfig(draftAppMenuControls.tableActionItems);
    } catch {
      // handled in parent
    } finally {
      setSavingAppMenuControlsState(false);
    }
  };

  useEffect(() => {
    if (!sidebarFormOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarFormOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarFormOpen]);

  useEffect(() => {
    setDraftSidebarLayout(normalizeSidebarLayoutConfig(sidebarLayout));
  }, [sidebarLayout]);

  useEffect(() => {
    const unsubRegistry = subscribeDashboardWidgetRegistry(() => {
      setDashboardRegistryTick((t) => t + 1);
      setNewlyDiscoveredWidgetIds(getNewlyDiscoveredDashboardWidgetIds());
      setDraftDashboardLayout((prev) => normalizeDashboardLayoutConfig(prev));
    });
    const unsubPersisted = subscribePersistedDashboardWidgetIds(() => {
      setNewlyDiscoveredWidgetIds(getNewlyDiscoveredDashboardWidgetIds());
    });
    return () => {
      unsubRegistry();
      unsubPersisted();
    };
  }, []);

  useEffect(() => {
    setDraftDashboardLayout(normalizeDashboardLayoutConfig(dashboardLayout));
  }, [dashboardLayout, dashboardRegistryTick]);

  useEffect(() => {
    if (!requestedTab) return;
    const normalizedRequestedTab: SettingsTab =
      requestedTab.tab === 'approvals' ? 'levels' : requestedTab.tab;
    if (
      (normalizedRequestedTab === 'levels' ||
        normalizedRequestedTab === 'database' ||
        normalizedRequestedTab === 'locations') &&
      !isAdmin
    ) {
      setActiveTab('appearance');
      return;
    }
    if (
      normalizedRequestedTab === 'admin_notifications' &&
      !isAdmin
    ) {
      setActiveTab('appearance');
      return;
    }
    if (
      (normalizedRequestedTab === 'primary_admins' ||
        normalizedRequestedTab === 'session_security' ||
        normalizedRequestedTab === 'dashboard' ||
        normalizedRequestedTab === 'menu_controls' ||
        normalizedRequestedTab === 'print_report') &&
      (!isAdmin || !isPrimaryAdmin)
    ) {
      setActiveTab('appearance');
      return;
    }
    setActiveTab(normalizedRequestedTab);
  }, [requestedTab, isAdmin, isPrimaryAdmin]);

  useEffect(() => {
    if (openPrimaryAdminRequest?.tick && isAdmin && isPrimaryAdmin) {
      setActiveTab('primary_admins');
    }
  }, [openPrimaryAdminRequest?.tick, isAdmin, isPrimaryAdmin]);

  useEffect(() => {
    try {
      const rawBrand = localStorage.getItem(BRANDING_STORAGE_KEY);
      if (rawBrand) {
        setBranding({ ...DEFAULT_BRANDING, ...JSON.parse(rawBrand) });
      }
    } catch {
      // ignore
    }
  }, []);

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressedDataUrl = await compressLogoToDataUrl(file);
      setBranding((prev) => ({
        ...prev,
        logoType: 'custom',
        customLogoUrl: compressedDataUrl,
      }));
      notifySuccess('Logo Dimuat', 'Ukuran logo otomatis disesuaikan (maks 2 MB) dan dimuat.');
    } catch (err) {
      notifyError(
        'Gagal Memuat Logo',
        err instanceof Error ? err.message : 'File logo tidak dapat diproses.',
      );
    }
  };

  const normalizedSavedSidebar = normalizeSidebarLayoutConfig(sidebarLayout);
  const hasSidebarDraftChanges =
    JSON.stringify(draftSidebarLayout.items) !==
    JSON.stringify(normalizedSavedSidebar.items);
  const draftGroups = draftSidebarLayout.items.filter((i) => i.kind === 'group');
  const draftTopLevel = draftSidebarLayout.items.filter((i) => !i.parentId);

  const handleSaveGlobalSidebar = async (
    layoutToSave: SidebarLayoutConfig = draftSidebarLayout,
  ) => {
    if (!onSaveSidebarLayout || !isPrimaryAdmin) return;
    setSavingGlobalSidebar(true);
    try {
      const normalized = normalizeSidebarLayoutConfig(layoutToSave);
      await onSaveSidebarLayout(normalized);
      notifySuccess(
        'Menu Sidebar Global Disimpan!',
        'Susunan menu CRUD, penggabungan grup, dan visibilitas sidebar telah diterapkan untuk seluruh pengguna.',
      );
    } catch (err) {
      if (
        !(
          err &&
          typeof err === 'object' &&
          '_alreadyNotified' in err &&
          (err as { _alreadyNotified?: boolean })._alreadyNotified
        )
      ) {
        notifyError(
          'Gagal Menyimpan Menu Sidebar',
          err instanceof Error
            ? err.message
            : 'Terjadi kendala saat menyimpan konfigurasi menu sidebar.',
        );
      }
    } finally {
      setSavingGlobalSidebar(false);
    }
  };

  const handleSaveAll = async () => {
    setSaving(true);
    let brandingStorageWarning = false;
    try {
      const normalizedBranding: BrandingConfig = {
        ...branding,
        appNamePrefix: toTitleCase(branding.appNamePrefix).trim() || DEFAULT_BRANDING.appNamePrefix,
        appNameSuffix: toTitleCase(branding.appNameSuffix).trim(),
      };
      setBranding(normalizedBranding);
      const serializedBranding = JSON.stringify(normalizedBranding);
      try {
        localStorage.setItem(BRANDING_STORAGE_KEY, serializedBranding);
        try {
          window.dispatchEvent(
            new StorageEvent('storage', {
              key: BRANDING_STORAGE_KEY,
              newValue: serializedBranding,
            }),
          );
        } catch {
          // Ignore environments where synthetic StorageEvent construction is restricted
        }
        if (typeof BroadcastChannel !== 'undefined') {
          const channel = new BroadcastChannel('inventa_workspace_sync');
          channel.postMessage({ type: 'branding_updated', payload: normalizedBranding });
          channel.close();
        }
      } catch {
        brandingStorageWarning = true;
      }

      if (isAdmin && isPrimaryAdmin && onSaveSidebarLayout && hasSidebarDraftChanges) {
        await onSaveSidebarLayout(normalizeSidebarLayoutConfig(draftSidebarLayout));
      }

      if (brandingStorageWarning) {
        notifyWarning(
          'Perubahan Branding Terlalu Besar di Cache',
          'Cache branding lokal melebihi batas penyimpanan browser. Gunakan gambar logo yang lebih kecil.',
        );
      } else {
        notifySuccess(
          'Pengaturan Disimpan!',
          isAdmin && isPrimaryAdmin
            ? 'Branding aplikasi dan konfigurasi sidebar global berhasil diperbarui.'
            : 'Branding nama dan logo aplikasi berhasil diperbarui.',
        );
      }
    } catch (err) {
      if (
        !(
          err &&
          typeof err === 'object' &&
          '_alreadyNotified' in err &&
          (err as { _alreadyNotified?: boolean })._alreadyNotified
        )
      ) {
        notifyError(
          'Gagal Menyimpan',
          err instanceof Error ? err.message : 'Terjadi kendala saat menyimpan pengaturan.',
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDraftSidebarVisible = (id: string) => {
    setDraftSidebarLayout((prev) => ({
      ...prev,
      items: prev.items.map((entry) =>
        entry.id === id ? { ...entry, visible: !entry.visible } : entry,
      ),
    }));
  };

  const handleMoveDraftSidebarSibling = (
    entryId: string,
    parentId: string,
    direction: -1 | 1,
  ) => {
    setDraftSidebarLayout((prev) => {
      const siblings = prev.items.filter((i) => i.parentId === parentId);
      const pos = siblings.findIndex((s) => s.id === entryId);
      const targetPos = pos + direction;
      if (pos === -1 || targetPos < 0 || targetPos >= siblings.length) return prev;
      const aId = siblings[pos].id;
      const bId = siblings[targetPos].id;
      const idxA = prev.items.findIndex((i) => i.id === aId);
      const idxB = prev.items.findIndex((i) => i.id === bId);
      if (idxA === -1 || idxB === -1) return prev;
      const copy = [...prev.items];
      const temp = copy[idxA];
      copy[idxA] = copy[idxB];
      copy[idxB] = temp;
      return { ...prev, items: copy };
    });
  };

  const handleSplitSingleEntry = (entryId: string) => {
    setDraftSidebarLayout((prev) => ({
      ...prev,
      items: splitSidebarEntryFromGroup(prev.items, entryId),
    }));
  };

  const handleSplitAllGroupsDraft = () => {
    setDraftSidebarLayout((prev) => ({
      ...prev,
      items: splitAllSidebarGroups(prev.items),
    }));
    setSelectedForMerge([]);
  };

  const handleDeleteGroupOrCustomDraft = (targetId: string) => {
    setDraftSidebarLayout((prev) => ({
      ...prev,
      items: deleteSidebarGroupOrCustom(prev.items, targetId),
    }));
    setSelectedForMerge((prev) => prev.filter((id) => id !== targetId));
  };

  const handleOpenCreateSidebarEntry = (kind: 'custom' | 'group') => {
    setEditingSidebarEntryId(null);
    setEntryFormKind(kind);
    setEntryFormLabel(kind === 'group' ? 'Grup Menu Baru' : '');
    setEntryFormIcon(kind === 'group' ? 'Layers' : 'PlusCircle');
    setEntryFormBadge(kind === 'group' ? 'CRUD' : '');
    setEntryFormParentId('');
    setEntryFormGroupMode('tabs');
    setEntryFormTargetView('table');
    setEntryFormCategorySlug('');
    setEntryFormOpenCreateModal(false);
    setEntryFormVisible(true);
    setSidebarFormOpen(true);
  };

  const handleOpenEditSidebarEntry = (entry: SidebarLayoutEntry) => {
    setEditingSidebarEntryId(entry.id);
    setEntryFormKind(entry.kind === 'group' ? 'group' : 'custom');
    setEntryFormLabel(entry.label);
    setEntryFormIcon(entry.iconName);
    setEntryFormBadge(entry.badgeText ?? '');
    setEntryFormParentId(entry.parentId ?? '');
    setEntryFormGroupMode(entry.groupDisplayMode ?? 'submenu');
    setEntryFormTargetView(entry.targetView ?? 'table');
    setEntryFormCategorySlug(entry.categorySlug ?? '');
    setEntryFormOpenCreateModal(Boolean(entry.openCreateModal));
    setEntryFormVisible(entry.visible);
    setSidebarFormOpen(true);
  };

  const handleSubmitSidebarEntryForm = (e: FormEvent) => {
    e.preventDefault();
    const cleanLabel = toTitleCase(entryFormLabel).trim().slice(0, 60);
    const cleanBadge = toTitleCase(entryFormBadge).trim().slice(0, 16);
    if (!cleanLabel) {
      notifyError('Validasi Gagal', 'Nama label menu wajib diisi.');
      return;
    }

    if (editingSidebarEntryId) {
      setDraftSidebarLayout((prev) => ({
        ...prev,
        items: prev.items.map((item) => {
          if (item.id !== editingSidebarEntryId) return item;
          if (item.kind === 'group') {
            return {
              ...item,
              label: cleanLabel,
              iconName: entryFormIcon,
              visible: entryFormVisible,
              groupDisplayMode: entryFormGroupMode,
              badgeText: cleanBadge || undefined,
            };
          }
          if (item.kind === 'system') {
            return {
              ...item,
              label: cleanLabel,
              iconName: entryFormIcon,
              visible: entryFormVisible,
              parentId: entryFormParentId,
              badgeText: cleanBadge || undefined,
            };
          }
          return {
            ...item,
            label: cleanLabel,
            iconName: entryFormIcon,
            visible: entryFormVisible,
            parentId: entryFormParentId,
            targetView: entryFormTargetView,
            categorySlug: entryFormCategorySlug.trim() || undefined,
            openCreateModal: entryFormOpenCreateModal || undefined,
            badgeText: cleanBadge || undefined,
          };
        }),
      }));
      setSidebarFormOpen(false);
      return;
    }

    if (draftSidebarLayout.items.length >= 40) {
      notifyError('Batas Maksimal', 'Jumlah item sidebar maksimal 40 entri.');
      return;
    }

    const newId = slugifySidebarId(
      entryFormKind === 'group' ? 'grp' : 'cst',
      cleanLabel,
    );
    const newEntry: SidebarLayoutEntry =
      entryFormKind === 'group'
        ? {
            id: newId,
            kind: 'group',
            label: cleanLabel,
            iconName: entryFormIcon,
            visible: entryFormVisible,
            parentId: '',
            groupDisplayMode: entryFormGroupMode,
            ...(cleanBadge ? { badgeText: cleanBadge } : {}),
          }
        : {
            id: newId,
            kind: 'custom',
            label: cleanLabel,
            iconName: entryFormIcon,
            visible: entryFormVisible,
            parentId: entryFormParentId,
            groupDisplayMode: 'submenu',
            targetView: entryFormTargetView,
            ...(entryFormCategorySlug.trim()
              ? { categorySlug: entryFormCategorySlug.trim().slice(0, 40) }
              : {}),
            ...(entryFormOpenCreateModal ? { openCreateModal: true } : {}),
            ...(cleanBadge ? { badgeText: cleanBadge } : {}),
          };

    setDraftSidebarLayout((prev) => ({
      ...prev,
      items: [...prev.items, newEntry],
    }));
    setSidebarFormOpen(false);
  };

  const handleConfirmMergeSelected = (e: FormEvent) => {
    e.preventDefault();
    if (selectedForMerge.length === 0) return;

    const existingTarget =
      mergeTargetGroupId !== '__new__'
        ? draftGroups.find((g) => g.id === mergeTargetGroupId)
        : undefined;

    const nextItems = mergeSidebarEntriesIntoGroup(
      draftSidebarLayout.items,
      selectedForMerge,
      existingTarget
        ? {
            groupId: existingTarget.id,
            label: existingTarget.label,
            iconName: existingTarget.iconName,
            displayMode: existingTarget.groupDisplayMode,
            badgeText: existingTarget.badgeText,
          }
        : {
            label: toTitleCase(mergeGroupLabel).trim() || 'Grup Menu',
            iconName: mergeGroupIcon,
            displayMode: mergeGroupMode,
            badgeText: toTitleCase(mergeGroupBadge).trim() || undefined,
          },
    );

    setDraftSidebarLayout((prev) => ({ ...prev, items: nextItems }));
    setSelectedForMerge([]);
    setMergePanelOpen(false);
  };

  const handleToggleSelectForMerge = (entryId: string) => {
    setSelectedForMerge((prev) =>
      prev.includes(entryId)
        ? prev.filter((id) => id !== entryId)
        : [...prev, entryId],
    );
  };

  const handleResetBranding = () => {
    setBranding(DEFAULT_BRANDING);
    try {
      localStorage.removeItem(BRANDING_STORAGE_KEY);
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: BRANDING_STORAGE_KEY,
          newValue: JSON.stringify(DEFAULT_BRANDING),
        }),
      );
    } catch {
      // ignore
    }
    notifySuccess('Reset Branding', 'Logo dan nama aplikasi dikembalikan ke default.');
  };

  const normalizedSavedDashboard = normalizeDashboardLayoutConfig(dashboardLayout);
  const hasDashboardDraftChanges =
    JSON.stringify(draftDashboardLayout) !== JSON.stringify(normalizedSavedDashboard);
  const dashboardWidgetsForUi = draftDashboardLayout.widgets.filter(
    (w) => !isDeprecatedDashboardWidget(w.id),
  );
  const activeDashboardWidgetCount = dashboardWidgetsForUi.filter((w) => w.visible).length;
  const dashboardPresets = getDashboardPresets();
  const dashboardCategoryLabels: Record<DashboardWidgetCategory, string> = {
    ringkasan: 'Ringkasan',
    analitik: 'Analitik',
    aktivitas: 'Aktivitas',
    laporan: 'Laporan',
    lainnya: 'Tambahan',
  };
  const newlyDiscoveredWidgetTitles = dashboardWidgetsForUi
    .filter((w) => newlyDiscoveredWidgetIds.has(w.id))
    .map((w) => getDashboardWidgetMeta(w.id).title);

  const handleToggleDashboardWidgetVisible = (widgetId: DashboardWidgetId) => {
    setDraftDashboardLayout((prev) => ({
      ...prev,
      widgets: prev.widgets.map((w) =>
        w.id === widgetId ? { ...w, visible: !w.visible } : w,
      ),
    }));
  };

  const handleSetDashboardWidgetSpan = (
    widgetId: DashboardWidgetId,
    span: 'full' | 'half',
  ) => {
    setDraftDashboardLayout((prev) => ({
      ...prev,
      widgets: prev.widgets.map((w) =>
        w.id === widgetId ? { ...w, span } : w,
      ),
    }));
  };

  const handleDropDashboardWidget = (
    sourceId: DashboardWidgetId,
    targetId: DashboardWidgetId,
  ) => {
    if (sourceId === targetId) return;
    setDraftDashboardLayout((prev) => {
      const sourceIdx = prev.widgets.findIndex((w) => w.id === sourceId);
      const targetIdx = prev.widgets.findIndex((w) => w.id === targetId);
      if (sourceIdx === -1 || targetIdx === -1) return prev;
      const next = [...prev.widgets];
      const [moved] = next.splice(sourceIdx, 1);
      next.splice(targetIdx, 0, moved);
      return { ...prev, widgets: next };
    });
  };

  const handleToggleDashboardKpi = (kpiId: DashboardKpiId) => {
    setDraftDashboardLayout((prev) => {
      const exists = prev.visibleKpis.includes(kpiId);
      const nextKpis = exists
        ? prev.visibleKpis.filter((id) => id !== kpiId)
        : [...prev.visibleKpis, kpiId];
      return { ...prev, visibleKpis: nextKpis };
    });
  };

  const handleMoveDashboardKpi = (kpiId: DashboardKpiId, direction: -1 | 1) => {
    setDraftDashboardLayout((prev) => {
      const idx = prev.visibleKpis.indexOf(kpiId);
      if (idx === -1) return prev;
      const target = idx + direction;
      if (target < 0 || target >= prev.visibleKpis.length) return prev;
      const next = [...prev.visibleKpis];
      const temp = next[idx];
      next[idx] = next[target];
      next[target] = temp;
      return { ...prev, visibleKpis: next };
    });
  };

  const handleSaveDashboardSettings = async () => {
    if (!onSaveDashboardLayout) return;
    setSavingDashboard(true);
    try {
      const normalized = normalizeDashboardLayoutConfig(draftDashboardLayout);
      await onSaveDashboardLayout(normalized);
      notifySuccess(
        'Tata Letak Dashboard Disimpan',
        'Visibilitas data, lebar kolom, dan urutan seluruh card dashboard telah diterapkan secara global.',
      );
    } catch (err) {
      if (
        !(
          err &&
          typeof err === 'object' &&
          '_alreadyNotified' in err &&
          (err as { _alreadyNotified?: boolean })._alreadyNotified
        )
      ) {
        notifyError(
          'Gagal Menyimpan Tata Letak',
          err instanceof Error
            ? err.message
            : 'Terjadi kendala saat menyimpan tata letak dashboard.',
        );
      }
    } finally {
      setSavingDashboard(false);
    }
  };

  useEffect(() => {
    if (
      !isAdmin &&
      (activeTab === 'levels' ||
        activeTab === 'approvals' ||
        activeTab === 'database' ||
        activeTab === 'locations' ||
        activeTab === 'admin_notifications')
    ) {
      setActiveTab('appearance');
    } else if (
      (!isAdmin || !isPrimaryAdmin) &&
      (activeTab === 'primary_admins' ||
        activeTab === 'session_security' ||
        activeTab === 'dashboard' ||
        activeTab === 'menu_controls' ||
        activeTab === 'print_report')
    ) {
      setActiveTab('appearance');
    }
  }, [isAdmin, isPrimaryAdmin, activeTab]);

  useEffect(() => {
    onActiveTabChange?.(activeTab);
  }, [activeTab, onActiveTabChange]);

  const primaryAdminCount =
    BOOTSTRAPPED_ADMIN_EMAILS.length +
    primaryAdmins.filter((a) => !isBootstrappedAdminEmail(a.email)).length;

  const unreadNotificationsCount = (notifications ?? []).filter((n) => !n.dibaca).length;

  const settingsNavGroups = useMemo(() => {
    type NavItem = {
      id: SettingsTab;
      label: string;
      description: string;
      Icon: typeof SlidersHorizontal;
      count?: string | number;
      highlightCount?: boolean;
    };
    type NavGroup = {
      id: string;
      title: string;
      items: NavItem[];
    };

    const appearanceItems: NavItem[] = [
      {
        id: 'appearance',
        label: 'Tampilan & Sidebar',
        description: 'Sesuaikan nama aplikasi, logo navbar, suara notifikasi, dan susunan menu navigasi.',
        Icon: SlidersHorizontal,
      },
      {
        id: 'page_loading' as const,
        label: 'Layar Pemuatan (Loading)',
        description: 'Sesuaikan variasi animasi spinner, pesan loading, fase proses, dan efek grafis layar pembuka.',
        Icon: Loader2,
      },
      ...(isAdmin && isPrimaryAdmin
        ? [
            {
              id: 'dashboard' as const,
              label: 'Tata Letak Dashboard',
              description: `Atur visibilitas, lebar kolom, dan urutan ${dashboardWidgetsForUi.length} panel dashboard global.`,
              Icon: LayoutGrid,
              count: `${activeDashboardWidgetCount}/${dashboardWidgetsForUi.length}`,
            },
            {
              id: 'menu_controls' as const,
              label: 'Otoritas Menu & Fitur',
              description: 'Kendalikan visibilitas menu utama, tombol aksi tabel, formulir, dan fitur modul secara global.',
              Icon: Check,
            },
          ]
        : []),
    ];

    const operationsItems: NavItem[] = [
      ...(isAdmin && isPrimaryAdmin
        ? [
            {
              id: 'print_report' as const,
              label: 'Laporan & Cetak',
              description: 'Kelola kop surat, ukuran kertas, format tabel PDF, dan gaya label QR.',
              Icon: FileSpreadsheet,
            },
          ]
        : []),
      ...(isAdmin
        ? [
            {
              id: 'locations' as const,
              label: 'Master Lokasi',
              description: 'Kelola daftar gedung, ruangan, zona penempatan, dan PIC lokasi barang.',
              Icon: MapPin,
            },
            {
              id: 'database' as const,
              label: 'Backup & Database',
              description: 'Unduh cadangan JSON, jadwalkan backup otomatis, atau pulihkan data inventaris.',
              Icon: Database,
            },
          ]
        : []),
    ];

    const securityItems: NavItem[] = [
      {
        id: 'password',
        label: 'Edit Kata Sandi',
        description: 'Perbarui kata sandi akun dan kelola metode masuk yang terhubung.',
        Icon: KeyRound,
      },
      ...(isAdmin
        ? [
            {
              id: 'levels' as const,
              label: 'Pengguna & Level',
              description: 'Konfirmasi akun baru, kelola pengguna aktif, peran akses, serta izin kategori.',
              Icon: Shield,
              count: pendingApprovalsCount > 0 ? pendingApprovalsCount : users.length,
              highlightCount: pendingApprovalsCount > 0,
            },
          ]
        : []),
      ...(isAdmin && isPrimaryAdmin
        ? [
            {
              id: 'primary_admins' as const,
              label: 'Admin Utama',
              description: 'Tetapkan atau kelola daftar akun dengan otoritas penuh Admin Utama.',
              Icon: ShieldPlus,
              count: primaryAdminCount,
            },
            {
              id: 'session_security' as const,
              label: 'Auto-Logout & Sesi',
              description: 'Atur batas waktu logout otomatis saat mobile atau tablet tidak ada aktivitas.',
              Icon: Clock,
            },
          ]
        : []),
      ...(isAdmin
        ? [
            {
              id: 'admin_notifications' as const,
              label: 'Notifikasi & Log',
              description: 'Pantau riwayat notifikasi aset real-time dan kelola pembersihan log aktivitas.',
              Icon: Bell,
              count: unreadNotificationsCount,
              highlightCount: unreadNotificationsCount > 0,
            },
          ]
        : []),
    ];

    const groups: NavGroup[] = [
      { id: 'appearance-group', title: 'Tampilan & Navigasi', items: appearanceItems },
      ...(operationsItems.length > 0
        ? [{ id: 'operations-group', title: 'Operasional & Laporan', items: operationsItems }]
        : []),
      { id: 'security-group', title: 'Akun & Keamanan', items: securityItems },
    ];
    return groups;
  }, [
    isAdmin,
    isPrimaryAdmin,
    activeDashboardWidgetCount,
    dashboardWidgetsForUi.length,
    pendingApprovalsCount,
    users.length,
    primaryAdminCount,
    unreadNotificationsCount,
  ]);

  const flatSettingsNavItems = useMemo(
    () => settingsNavGroups.flatMap((g) => g.items.map((item) => ({ ...item, groupTitle: g.title }))),
    [settingsNavGroups],
  );

  const filteredFlatSettingsNavItems = useMemo(() => {
    const q = settingsSearchQuery.trim().toLowerCase();
    if (!q) return flatSettingsNavItems;
    return flatSettingsNavItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.groupTitle.toLowerCase().includes(q),
    );
  }, [flatSettingsNavItems, settingsSearchQuery]);

  const activeNavMeta =
    flatSettingsNavItems.find((item) => item.id === activeTab) ?? flatSettingsNavItems[0];

  return (
    <div className="space-y-5">
      {/* Workspace Settings Header */}
      <header className="flex flex-col gap-4 border-b border-slate-200/95 pb-5 @[760px]/main:flex-row @[760px]/main:items-center @[760px]/main:justify-between dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span>Pengaturan Aplikasi</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {activeNavMeta?.groupTitle ?? 'Umum'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {displayName} ({roleLabel})
            </span>
          </div>
          <h1 className="mt-1 font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-white sm:text-xl">
            {activeNavMeta?.label ?? 'Pengaturan Aplikasi'}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
            {activeNavMeta?.description ?? 'Kelola konfigurasi tampilan, operasional, dan keamanan aplikasi.'}
          </p>
        </div>

        <div className="relative w-full @[760px]/main:w-72 shrink-0">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" aria-hidden="true" />
          <input
            type="text"
            value={settingsSearchQuery}
            onChange={(e) => setSettingsSearchQuery(e.target.value)}
            placeholder="Cari menu pengaturan..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
          />
          {settingsSearchQuery && (
            <button
              type="button"
              onClick={() => setSettingsSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </header>

      {settingsSearchQuery.trim().length > 0 && (
        <div className="rounded-2xl border border-blue-200/80 bg-blue-50/55 dark:border-blue-900/50 dark:bg-blue-950/20 p-4">
          <p className="text-xs font-semibold text-blue-900 dark:text-blue-200 mb-3">
            Hasil Pencarian Pengaturan ({filteredFlatSettingsNavItems.length} menu cocok untuk &quot;{settingsSearchQuery}&quot;):
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredFlatSettingsNavItems.map((item) => {
              const ItemIcon = item.Icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setSettingsSearchQuery('');
                  }}
                  className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                    isActive
                      ? 'border-blue-500 bg-blue-600 text-white shadow-sm'
                      : 'border-slate-200/80 bg-white text-slate-800 hover:border-blue-400 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                    <ItemIcon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={`text-xs font-semibold truncate ${isActive ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
                      {item.label}
                    </p>
                    <p className={`mt-0.5 text-[11px] line-clamp-2 ${isActive ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>
                      {item.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Settings Content Viewport */}
      <div className="min-w-0 space-y-6">
      {isAdmin && activeTab === 'admin_notifications' ? (
        <AdminNotificationsAndLogResetTab
          notifications={notifications}
          adminUid={adminUid}
          items={items}
          isPrimaryAdmin={isPrimaryAdmin}
          onOpenItemDetail={onOpenItemDetail}
        />
      ) : isAdmin && isPrimaryAdmin && activeTab === 'primary_admins' ? (
        <PrimaryAdminPanel
          users={users}
          primaryAdmins={primaryAdmins}
          loadingPrimaryAdmins={loadingPrimaryAdmins}
          openPrimaryAdminRequest={openPrimaryAdminRequest}
          onConsumePrimaryAdminRequest={onConsumePrimaryAdminRequest}
        />
      ) : isAdmin && isPrimaryAdmin && activeTab === 'session_security' ? (
        <SessionSecuritySettingsPanel
          config={sessionSecurityConfig}
          loading={loadingSessionSecurityConfig}
          currentDeviceFormFactor={currentDeviceFormFactor}
          onSave={onSaveSessionSecurityConfig ?? (async () => {})}
        />
      ) : isAdmin && isPrimaryAdmin && activeTab === 'dashboard' ? (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200/90 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-4 @[860px]/main:flex-row @[860px]/main:items-center @[860px]/main:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                  <span>Otoritas Admin Utama</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {activeDashboardWidgetCount}/{dashboardWidgetsForUi.length} panel aktif
                  </span>
                  {hasDashboardDraftChanges && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-blue-600 dark:text-sky-400">
                        Perubahan belum disimpan
                      </span>
                    </>
                  )}
                </div>
                <h2 className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-white">
                  Kontrol Data, Posisi &amp; Urutan Card Dashboard (Global)
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Setiap tampilan dashboard baru otomatis ditambahkan ke daftar ini. Atur bagian data yang tampil, ubah lebar (Penuh / 1/2 Kolom), dan susun urutan seluruh {dashboardWidgetsForUi.length} panel Dashboard untuk semua pengguna.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {hasDashboardDraftChanges && (
                  <button
                    type="button"
                    disabled={savingDashboard}
                    onClick={() => setDraftDashboardLayout(normalizedSavedDashboard)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                  >
                    <span>Batalkan</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={savingDashboard}
                  onClick={() =>
                    setDraftDashboardLayout(
                      normalizeDashboardLayoutConfig(DEFAULT_DASHBOARD_LAYOUT),
                    )
                  }
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Standar</span>
                </button>
                <button
                  type="button"
                  disabled={savingDashboard || loadingDashboardLayout || !onSaveDashboardLayout}
                  onClick={() => void handleSaveDashboardSettings()}
                  className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>
                    {savingDashboard ? 'Menyimpan...' : 'Simpan Tata Letak'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Preset Cepat */}
          <div className="rounded-xl border border-slate-200/90 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-3 @[760px]/main:flex-row @[760px]/main:items-center @[760px]/main:justify-between">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Preset Tata Letak Cepat
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Terapkan pola susunan awal lalu sesuaikan detail panel sesuai kebutuhan organisasi.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {dashboardPresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setDraftDashboardLayout(normalizeDashboardLayoutConfig(preset.config))
                    }
                    title={preset.description}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-500 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:bg-blue-950/50 dark:hover:text-sky-300 whitespace-nowrap cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {newlyDiscoveredWidgetTitles.length > 0 && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-blue-200 bg-blue-50/75 px-4 py-3.5 sm:px-5 @[760px]/main:flex-row @[760px]/main:items-center @[760px]/main:justify-between dark:border-blue-900/70 dark:bg-blue-950/35">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-blue-900 dark:text-sky-200">
                  {newlyDiscoveredWidgetTitles.length} Tampilan Baru Dashboard Ditambahkan Otomatis
                </p>
                <p className="mt-0.5 text-xs text-blue-800/90 dark:text-sky-300/90">
                  Panel baru terdeteksi: <strong className="font-semibold">{newlyDiscoveredWidgetTitles.join(', ')}</strong>. Atur posisi atau ukurannya di bawah, lalu klik Simpan Tata Letak Dashboard agar tersimpan permanen.
                </p>
              </div>
              <button
                type="button"
                disabled={savingDashboard || loadingDashboardLayout || !onSaveDashboardLayout}
                onClick={() => void handleSaveDashboardSettings()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Simpan Panel Baru</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 @[960px]/main:grid-cols-12">
            {/* Daftar Seluruh Panel Dashboard (Otomatis Sinkron) */}
            <div className="@[960px]/main:col-span-8 space-y-6">
              <div className="rounded-xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      Urutan, Lebar &amp; Visibilitas Seluruh Card Dashboard ({dashboardWidgetsForUi.length} Panel)
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Seret baris atau gunakan tombol panah naik/turun untuk mengatur urutan persis posisi setiap card dari atas ke bawah.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setDraftDashboardLayout((prev) => ({
                          ...prev,
                          widgets: prev.widgets.map((w) => ({
                            ...w,
                            visible: !isDeprecatedDashboardWidget(w.id),
                          })),
                        }))
                      }
                      className="rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300 cursor-pointer whitespace-nowrap"
                    >
                      Tampilkan Semua
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftDashboardLayout((prev) => ({
                          ...prev,
                          widgets: prev.widgets.map((w) => ({ ...w, visible: false })),
                        }))
                      }
                      className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer whitespace-nowrap"
                    >
                      Sembunyikan Semua
                    </button>
                  </div>
                </div>

                <div className="mt-4 space-y-2">
                  {dashboardWidgetsForUi.map((widget, idx) => {
                    const meta = getDashboardWidgetMeta(widget.id);
                    const isNewPanel = newlyDiscoveredWidgetIds.has(widget.id);
                    const categoryLabel =
                      dashboardCategoryLabels[meta.category ?? 'lainnya'];
                    const isDragged = draggedDashboardWidgetId === widget.id;
                    const isDragTarget =
                      dragOverDashboardWidgetId === widget.id &&
                      draggedDashboardWidgetId !== widget.id;

                    const onDragStart = (e: DragEvent<HTMLDivElement>) => {
                      setDraggedDashboardWidgetId(widget.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', widget.id);
                    };

                    const onDragOver = (e: DragEvent<HTMLDivElement>) => {
                      if (!draggedDashboardWidgetId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverDashboardWidgetId !== widget.id) {
                        setDragOverDashboardWidgetId(widget.id);
                      }
                    };

                    const onDrop = (e: DragEvent<HTMLDivElement>) => {
                      e.preventDefault();
                      const sourceId =
                        draggedDashboardWidgetId ||
                        (e.dataTransfer.getData('text/plain') as DashboardWidgetId);
                      if (sourceId) {
                        handleDropDashboardWidget(sourceId, widget.id);
                      }
                      setDraggedDashboardWidgetId(null);
                      setDragOverDashboardWidgetId(null);
                    };

                    const onDragEnd = () => {
                      setDraggedDashboardWidgetId(null);
                      setDragOverDashboardWidgetId(null);
                    };

                    return (
                      <div
                        key={widget.id}
                        draggable
                        onDragStart={onDragStart}
                        onDragOver={onDragOver}
                        onDrop={onDrop}
                        onDragEnd={onDragEnd}
                        className={`flex flex-col gap-3 rounded-xl border px-3.5 py-3 transition-all @[640px]/main:flex-row @[640px]/main:items-center @[640px]/main:justify-between ${
                          isDragTarget
                            ? 'border-blue-500 bg-sky-50/70 ring-2 ring-blue-500/20 dark:bg-sky-950/35'
                            : isDragged
                              ? 'border-slate-300 opacity-50 dark:border-slate-700'
                              : widget.visible
                                ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/80'
                                : 'border-slate-200/70 bg-slate-50/70 opacity-70 dark:border-slate-800 dark:bg-slate-900/50'
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <span
                            className="mt-1 cursor-grab text-slate-400 active:cursor-grabbing"
                            title="Seret untuk memindahkan posisi"
                          >
                            <GripVertical className="h-4 w-4 shrink-0" />
                          </span>
                          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 font-mono text-[11px] font-bold text-slate-700 tabular-nums dark:bg-slate-700 dark:text-slate-200">
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                              <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                {meta.title}
                              </p>
                              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                · {categoryLabel}
                              </span>
                              {isNewPanel && (
                                <span className="text-[11px] font-semibold text-blue-600 dark:text-sky-400">
                                  · Panel Baru
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {meta.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                          <div
                            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-900"
                            role="group"
                            aria-label={`Lebar kolom ${meta.title}`}
                          >
                            <button
                              type="button"
                              onClick={() => handleSetDashboardWidgetSpan(widget.id, 'full')}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                                widget.span === 'full'
                                  ? 'bg-white text-blue-700 shadow-2xs dark:bg-slate-700 dark:text-sky-300'
                                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                              }`}
                            >
                              <Maximize2 className="h-3 w-3" />
                              <span>Penuh</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSetDashboardWidgetSpan(widget.id, 'half')}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                                widget.span === 'half'
                                  ? 'bg-white text-blue-700 shadow-2xs dark:bg-slate-700 dark:text-sky-300'
                                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                              }`}
                            >
                              <Columns2 className="h-3 w-3" />
                              <span>1/2</span>
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleToggleDashboardWidgetVisible(widget.id)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                              widget.visible
                                ? 'border border-emerald-500/30 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-600/40 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'border border-slate-300/70 bg-white text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {widget.visible ? (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                <span>Tampil</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3.5 w-3.5" />
                                <span>Sembunyi</span>
                              </>
                            )}
                          </button>

                          <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-900">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => {
                                const prevWidget = dashboardWidgetsForUi[idx - 1];
                                if (prevWidget) {
                                  handleDropDashboardWidget(widget.id, prevWidget.id);
                                }
                              }}
                              aria-label={`Naikkan ${meta.title}`}
                              title="Pindahkan ke atas"
                              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-white hover:text-blue-600 disabled:pointer-events-none disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === dashboardWidgetsForUi.length - 1}
                              onClick={() => {
                                const nextWidget = dashboardWidgetsForUi[idx + 1];
                                if (nextWidget) {
                                  handleDropDashboardWidget(widget.id, nextWidget.id);
                                }
                              }}
                              aria-label={`Turunkan ${meta.title}`}
                              title="Pindahkan ke bawah"
                              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-white hover:text-blue-600 disabled:pointer-events-none disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Kontrol Data KPI & Pratinjau Susunan */}
            <div className="@[960px]/main:col-span-4 space-y-6">
              <div className="rounded-xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      Data Statistik KPI
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Pilih &amp; urutkan metrik KPI yang muncul di card Statistik KPI.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftDashboardLayout((prev) => ({
                        ...prev,
                        visibleKpis: DASHBOARD_KPI_META.map((k) => k.id),
                      }))
                    }
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                  >
                    Pilih Semua
                  </button>
                </div>

                <div className="mt-4 space-y-2">
                  {DASHBOARD_KPI_META.map((kpi) => {
                    const orderIdx = draftDashboardLayout.visibleKpis.indexOf(kpi.id);
                    const checked = orderIdx !== -1;
                    return (
                      <div
                        key={kpi.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                          checked
                            ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/80'
                            : 'border-slate-200/70 bg-slate-50/70 opacity-70 dark:border-slate-800 dark:bg-slate-900/50'
                        }`}
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleDashboardKpi(kpi.id)}
                            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500/25"
                          />
                          <span className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
                            {kpi.label}
                          </span>
                        </label>
                        {checked && (
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-700 tabular-nums dark:bg-blue-950/60 dark:text-sky-300">
                              #{orderIdx + 1}
                            </span>
                            <button
                              type="button"
                              disabled={orderIdx === 0}
                              onClick={() => handleMoveDashboardKpi(kpi.id, -1)}
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-700 cursor-pointer"
                              title="Geser KPI lebih awal"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={orderIdx === draftDashboardLayout.visibleKpis.length - 1}
                              onClick={() => handleMoveDashboardKpi(kpi.id, 1)}
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-700 cursor-pointer"
                              title="Geser KPI lebih akhir"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Pratinjau Grid 12 Kolom */}
              <div className="rounded-xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Pratinjau Susunan Card (12 Kolom)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Simulasi posisi card yang akan dilihat semua pengguna pada Dashboard.
                </p>

                {activeDashboardWidgetCount === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    Semua card dashboard sedang disembunyikan.
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    {dashboardWidgetsForUi
                      .filter((w) => w.visible)
                      .map((w, i) => {
                        const meta = getDashboardWidgetMeta(w.id);
                        return (
                          <div
                            key={w.id}
                            className={`rounded-xl border border-blue-200/80 bg-blue-50/60 px-2.5 py-2 dark:border-blue-800/60 dark:bg-blue-950/35 ${
                              w.span === 'full' ? 'col-span-2' : 'col-span-1'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono text-[10px] font-bold text-blue-700 dark:text-sky-300 tabular-nums">
                                #{i + 1}
                              </span>
                              <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {w.span === 'full' ? 'Penuh' : '1/2'}
                              </span>
                            </div>
                            <p className="mt-1 truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                              {meta.title}
                            </p>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : isAdmin && activeTab === 'database' ? (
        <DatabaseMaintenanceView
          currentUserId={currentUserId}
          items={items}
          appMenuControls={appMenuControls}
          onRefreshDone={onRefreshDone}
          onNavigateToDashboard={onNavigateToDashboard}
          backupSchedule={backupSchedule}
          loadingBackupSchedule={loadingBackupSchedule}
          onSaveBackupSchedule={onSaveBackupSchedule}
          onRecordBackupComplete={onRecordBackupComplete}
        />
      ) : isAdmin && activeTab === 'locations' ? (
        <MasterLokasiSettingsPanel
          ownerId={currentUserId}
          canCreate={isAdmin}
          canEdit={isAdmin}
          canDelete={isAdmin}
          allowCrud={appMenuControls?.movementAllowLocationCrud ?? true}
          onOpenMovementView={onOpenMovementView}
        />
      ) : isAdmin && isPrimaryAdmin && activeTab === 'print_report' ? (
        <PrintReportSettingsPanel
          letterheadConfig={letterheadConfig}
          loadingLetterheadConfig={loadingLetterheadConfig}
          onSaveLetterheadConfig={
            onSaveLetterheadConfig ?? (async () => {})
          }
          printPaperSize={printPaperSize}
          onChangePrintPaperSize={onChangePrintPaperSize ?? (() => {})}
          qrZipStyle={qrZipStyle}
          onChangeQrZipStyle={onChangeQrZipStyle ?? (() => {})}
          currentDisplayName={displayName}
        />
      ) : isAdmin && isPrimaryAdmin && activeTab === 'menu_controls' ? (
        <div className="rounded-xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-6">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 @[760px]/main:flex-row @[760px]/main:items-center @[760px]/main:justify-between dark:border-slate-800">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Otoritas Eksklusif Admin Utama</span>
                <span aria-hidden="true">·</span>
                <span>Sinkronisasi Global Firestore</span>
              </div>
              <h2 className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-white">
                Otoritas Pengaturan Semua Menu &amp; Fitur Aplikasi
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Atur visibilitas seluruh menu utama, menu baru (Pergerakan Barang &amp; Master Lokasi), tombol aksi tabel, ekspor, dan komponen aplikasi.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={!hasAppMenuControlsChanges}
                onClick={() => {
                  setDraftAppMenuControls(normalizeAppMenuControlsConfig(DEFAULT_APP_MENU_CONTROLS));
                }}
                className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Reset Default
              </button>
              <button
                type="button"
                disabled={
                  savingAppMenuControlsState ||
                  loadingAppMenuControls ||
                  !onSaveAppMenuControls
                }
                onClick={() => void handleSaveAppMenuSettings()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Save className="h-4 w-4" />
                <span>{savingAppMenuControlsState ? 'Menyimpan...' : 'Simpan Perubahan Menu'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={menuControlsSearch}
                onChange={(e) => setMenuControlsSearch(e.target.value)}
                placeholder="Cari pengaturan menu, tombol, atau fitur..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 pl-9 pr-8 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:focus:bg-slate-900"
              />
              {menuControlsSearch && (
                <button
                  type="button"
                  onClick={() => setMenuControlsSearch('')}
                  aria-label="Bersihkan pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {hasAppMenuControlsChanges && (
              <div className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                <span>Ada perubahan belum disimpan ke server.</span>
                <button
                  type="button"
                  disabled={savingAppMenuControlsState}
                  onClick={() => void handleSaveAppMenuSettings()}
                  className="font-semibold text-blue-700 hover:underline dark:text-sky-300 cursor-pointer whitespace-nowrap"
                >
                  Simpan Sekarang
                </button>
              </div>
            )}
          </div>

          {(() => {
            const q = menuControlsSearch.trim().toLowerCase();
            const matchesQuery = (text: string) => !q || text.toLowerCase().includes(q);

            const navbarControls = [
              { key: 'showNotifications', label: 'Pusat Notifikasi & Lonceng' },
              { key: 'showSoundToggle', label: 'Tombol Bisukan / Suara Notifikasi' },
              { key: 'showThemeToggle', label: 'Tombol Mode Gelap / Terang' },
              { key: 'showProfilePill', label: 'Tombol Profil Pengguna (Kanan)' },
              { key: 'showQuickAddDropdown', label: 'Dropdown Cepat "Input Perangkat"' },
              { key: 'showQuickAddButton', label: 'Tombol Utama "+ Tambah Barang"' },
              { key: 'showBreadcrumb', label: 'Breadcrumb Ruang Kerja' },
            ].filter((item) => matchesQuery(item.label));
            const sidebarSubmenuControls = [
              { key: 'showInputSubmenus', label: 'Submenu Input Perangkat (HT, RIG, dll)' },
              { key: 'showInputQuickAddButton', label: 'Tombol "+ Tambah" di Submenu Input' },
              { key: 'showTableSubmenus', label: 'Submenu Filter Kategori di Data Barang' },
              { key: 'showManageSidebarShortcut', label: 'Shortcut "Atur Menu Sidebar" di Bawah' },
            ].filter((item) => matchesQuery(item.label));
            const toolbarControls = [
              { key: 'showCategoryTabs', label: 'Strip Tab Kategori di Atas Tabel' },
              { key: 'showCategoryQuickAddButton', label: 'Tombol "Tambah [Kategori]" di Tab Strip' },
              { key: 'showViewModeSwitcher', label: 'Pemilih Tampilan (Tabel / Galeri)' },
              { key: 'showQrLayoutSwitcher', label: 'Pemilih Tata Letak Galeri (Grid / List)' },
              { key: 'showDensityToggle', label: 'Pemilih Kerapatan Baris (Nyaman / Ringkas)' },
              { key: 'showActionsCustomizeButton', label: 'Tombol "Tombol Aksi" Tabel' },
              { key: 'showAdvancedSearch', label: 'Tombol "Lanjutan" Pencarian Multi-Kolom' },
              { key: 'showSortDropdown', label: 'Dropdown Urutkan' },
              { key: 'showStatusFilterTabs', label: 'Strip Tab Filter Status (Semua, Tersedia, dll)' },
              { key: 'showBulkActionsBar', label: 'Bar Aksi Massal (Ekspor & ZIP Terpilih)' },
              { key: 'showToolbarExport', label: 'Tombol Ekspor CSV & ZIP QR di Toolbar' },
              { key: 'showSeedSamplesButton', label: 'Tombol "Muat 4 Data Contoh" saat Kosong' },
            ].filter((item) => matchesQuery(item.label));
            const rowActionControls = draftAppMenuControls.tableActionItems.filter((act) =>
              matchesQuery(`${act.label} ${act.description}`),
            );
            const exportControls = [
              { key: 'showPdfButton', label: 'Tombol Ekspor PDF Laporan' },
              { key: 'showCsvButton', label: 'Tombol Unduh CSV' },
              { key: 'showQrZipButton', label: 'Tombol Unduh ZIP QR PNG' },
              { key: 'showPrintButton', label: 'Tombol Cetak Laporan & Label' },
              { key: 'showGoogleSheetsShortcut', label: 'Shortcut Sinkron Google Sheets' },
            ].filter((item) => matchesQuery(item.label));
            const inputControls = [
              { key: 'inputShowCategoryCards', label: 'Kartu Grid 5-Kategori Perangkat' },
              { key: 'inputShowViewTableLink', label: 'Tombol "Lihat Tabel [Kategori]"' },
              { key: 'inputShowRecentItems', label: 'Daftar Aset Terbaru Kategori Terpilih' },
              { key: 'inputAllowCamera', label: 'Fitur Kamera Langsung (HP / Webcam)' },
              { key: 'inputAllowTemplateReuse', label: 'Tab Pilihan "Model Sama / Katalog"' },
              { key: 'inputAllowKeepAdding', label: 'Checkbox "Simpan & Lanjut Tambah Unit"' },
              { key: 'inputShowQrPreview', label: 'Panel Pratinjau Label & Edit Manual QR' },
            ].filter((item) => matchesQuery(item.label));
            const moduleControls = [
              { key: 'categoriesShowRestoreDefaults', label: 'Tombol "Muat Default" di Kategori' },
              { key: 'categoriesShowQuickAdd', label: 'Tombol Shortcut Tambah di Kategori' },
              { key: 'statusesShowRestoreDefaults', label: 'Tombol "Muat Default" di Status' },
              { key: 'qrShowReorderReset', label: 'Tombol "Reset Urutan" Galeri QR' },
              { key: 'sheetsShowPreviewTab', label: 'Tab Pratinjau Google Sheets' },
              { key: 'sheetsShowExportTab', label: 'Tab Ekspor Google Sheets' },
              { key: 'sheetsShowImportTab', label: 'Tab Impor Google Sheets' },
              { key: 'sheetsAllowAutoSync', label: 'Fitur Auto-Sync Google Sheets' },
              { key: 'dbAllowBackup', label: 'Fitur Backup Database JSON' },
              { key: 'dbAllowRestore', label: 'Fitur Pemulihan (Restore) Database' },
              { key: 'dbAllowFormat', label: 'Fitur Format / Reset Bersih Database' },
            ].filter((item) => matchesQuery(item.label));
            const movementControls = [
              { key: 'movementShowRecordButton', label: 'Tombol Utama "+ Catat Mutasi Baru"' },
              { key: 'movementShowCategoryTab', label: 'Tab "Barang per Kategori"' },
              { key: 'movementShowHistoryTab', label: 'Tab "Riwayat Mutasi"' },
              { key: 'movementShowTimelineTab', label: 'Tab "Kronologi"' },
              { key: 'movementShowLocationsTab', label: 'Tab "Master Lokasi"' },
              { key: 'movementShowUserPermissionsTab', label: 'Tab "Kelola Izin User" (Admin Utama)' },
              { key: 'movementAllowBastPrint', label: 'Fitur Cetak Berita Acara (BAST)' },
              { key: 'movementAllowCsvExport', label: 'Tombol Ekspor CSV Riwayat Mutasi' },
              { key: 'movementAllowDeleteHistory', label: 'Tombol Hapus Catatan Riwayat (Admin)' },
            ].filter((item) => matchesQuery(item.label));
            const locationControls = [
              { key: 'movementShowLocationQuickPicker', label: 'Panel "Pilih Cepat Lokasi Tujuan" di Form Mutasi' },
              { key: 'movementAllowLocationCrud', label: 'Izinkan Tambah, Edit & Hapus Master Lokasi (CRUD)' },
            ].filter((item) => matchesQuery(item.label));

            const totalMatches =
              navbarControls.length +
              sidebarSubmenuControls.length +
              toolbarControls.length +
              rowActionControls.length +
              exportControls.length +
              inputControls.length +
              moduleControls.length +
              movementControls.length +
              locationControls.length;

            if (totalMatches === 0) {
              return (
                <div className="rounded-xl border border-dashed border-slate-300 px-6 py-10 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  Tidak ada pengaturan yang cocok dengan kata kunci &ldquo;{menuControlsSearch}&rdquo;.
                </div>
              );
            }

            return (
              <div className="space-y-6 [&>*:not(:first-child)]:border-t [&>*:not(:first-child)]:border-slate-100 [&>*:not(:first-child)]:pt-5 dark:[&>*:not(:first-child)]:border-slate-800">
                {navbarControls.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      01. Menu &amp; Kontrol Navigasi Atas (Navbar)
                    </h3>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {navbarControls.map((item) => {
                        const isChecked = Boolean((draftAppMenuControls as unknown as Record<string, unknown>)[item.key]);
                        return (
                          <div
                            key={item.key}
                            className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                              isChecked
                                ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/80'
                                : 'border-slate-200/70 bg-slate-50/70 opacity-75 dark:border-slate-800 dark:bg-slate-900/50'
                            }`}
                          >
                            <span className="text-xs font-medium text-slate-800 dark:text-slate-100">
                              {item.label}
                            </span>
                            <SettingsSwitch
                              checked={isChecked}
                              onChange={() => handleToggleAppMenuControlKey(item.key as keyof AppMenuControlsConfig)}
                              ariaLabel={item.label}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {sidebarSubmenuControls.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      02. Sidebar &amp; Submenu Kategori
                    </h3>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {sidebarSubmenuControls.map((item) => {
                        const isChecked = Boolean((draftAppMenuControls as unknown as Record<string, unknown>)[item.key]);
                        return (
                          <div
                            key={item.key}
                            className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                              isChecked
                                ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/80'
                                : 'border-slate-200/70 bg-slate-50/70 opacity-75 dark:border-slate-800 dark:bg-slate-900/50'
                            }`}
                          >
                            <span className="text-xs font-medium text-slate-800 dark:text-slate-100">
                              {item.label}
                            </span>
                            <SettingsSwitch
                              checked={isChecked}
                              onChange={() => handleToggleAppMenuControlKey(item.key as keyof AppMenuControlsConfig)}
                              ariaLabel={item.label}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {toolbarControls.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      03. Toolbar Tabel Data Barang &amp; Galeri QR
                    </h3>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {toolbarControls.map((item) => {
                        const isChecked = Boolean((draftAppMenuControls as unknown as Record<string, unknown>)[item.key]);
                        return (
                          <div
                            key={item.key}
                            className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                              isChecked
                                ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/80'
                                : 'border-slate-200/70 bg-slate-50/70 opacity-75 dark:border-slate-800 dark:bg-slate-900/50'
                            }`}
                          >
                            <span className="text-xs font-medium text-slate-800 dark:text-slate-100">
                              {item.label}
                            </span>
                            <SettingsSwitch
                              checked={isChecked}
                              onChange={() => handleToggleAppMenuControlKey(item.key as keyof AppMenuControlsConfig)}
                              ariaLabel={item.label}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {rowActionControls.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      04. Tombol Aksi Baris Tabel (Sinkron Global)
                    </h3>
                    <div className="space-y-2">
                      {draftAppMenuControls.tableActionItems.map((act, idx) => {
                        if (!matchesQuery(`${act.label} ${act.description}`)) return null;
                        return (
                          <div
                            key={act.id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-800/70"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
                                #{idx + 1}
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                                  {act.label}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {act.description}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveDraftTableAction(idx, -1)}
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-blue-600 disabled:opacity-30 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === draftAppMenuControls.tableActionItems.length - 1}
                                onClick={() => handleMoveDraftTableAction(idx, 1)}
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-blue-600 disabled:opacity-30 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <SettingsSwitch
                                checked={act.visible}
                                onChange={() => handleToggleDraftTableAction(act.id as TableActionId)}
                                ariaLabel={`Tampilkan tombol aksi ${act.label}`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {exportControls.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      05. Laporan, Ekspor, Kop Surat &amp; Cetak
                    </h3>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {exportControls.map((item) => {
                        const isChecked = Boolean((draftAppMenuControls as unknown as Record<string, unknown>)[item.key]);
                        return (
                          <div
                            key={item.key}
                            className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                              isChecked
                                ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/80'
                                : 'border-slate-200/70 bg-slate-50/70 opacity-75 dark:border-slate-800 dark:bg-slate-900/50'
                            }`}
                          >
                            <span className="text-xs font-medium text-slate-800 dark:text-slate-100">
                              {item.label}
                            </span>
                            <SettingsSwitch
                              checked={isChecked}
                              onChange={() => handleToggleAppMenuControlKey(item.key as keyof AppMenuControlsConfig)}
                              ariaLabel={item.label}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {inputControls.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      06. Formulir Input Barang (Modal &amp; Halaman Input Perangkat)
                    </h3>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {inputControls.map((item) => {
                        const isChecked = Boolean((draftAppMenuControls as unknown as Record<string, unknown>)[item.key]);
                        return (
                          <div
                            key={item.key}
                            className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                              isChecked
                                ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/80'
                                : 'border-slate-200/70 bg-slate-50/70 opacity-75 dark:border-slate-800 dark:bg-slate-900/50'
                            }`}
                          >
                            <span className="text-xs font-medium text-slate-800 dark:text-slate-100">
                              {item.label}
                            </span>
                            <SettingsSwitch
                              checked={isChecked}
                              onChange={() => handleToggleAppMenuControlKey(item.key as keyof AppMenuControlsConfig)}
                              ariaLabel={item.label}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {moduleControls.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      07. Modul Kategori, Status, Google Sheets &amp; Database
                    </h3>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {moduleControls.map((item) => {
                        const isChecked = Boolean((draftAppMenuControls as unknown as Record<string, unknown>)[item.key]);
                        return (
                          <div
                            key={item.key}
                            className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                              isChecked
                                ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/80'
                                : 'border-slate-200/70 bg-slate-50/70 opacity-75 dark:border-slate-800 dark:bg-slate-900/50'
                            }`}
                          >
                            <span className="text-xs font-medium text-slate-800 dark:text-slate-100">
                              {item.label}
                            </span>
                            <SettingsSwitch
                              checked={isChecked}
                              onChange={() => handleToggleAppMenuControlKey(item.key as keyof AppMenuControlsConfig)}
                              ariaLabel={item.label}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {movementControls.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      08. Modul Pergerakan &amp; Distribusi Barang
                    </h3>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {movementControls.map((item) => {
                        const isChecked = Boolean((draftAppMenuControls as unknown as Record<string, unknown>)[item.key]);
                        return (
                          <div
                            key={item.key}
                            className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                              isChecked
                                ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/80'
                                : 'border-slate-200/70 bg-slate-50/70 opacity-75 dark:border-slate-800 dark:bg-slate-900/50'
                            }`}
                          >
                            <span className="text-xs font-medium text-slate-800 dark:text-slate-100">
                              {item.label}
                            </span>
                            <SettingsSwitch
                              checked={isChecked}
                              onChange={() => handleToggleAppMenuControlKey(item.key as keyof AppMenuControlsConfig)}
                              ariaLabel={item.label}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {locationControls.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      09. Kontrol Master Lokasi Tujuan (CRUD)
                    </h3>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {locationControls.map((item) => {
                        const isChecked = Boolean((draftAppMenuControls as unknown as Record<string, unknown>)[item.key]);
                        return (
                          <div
                            key={item.key}
                            className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                              isChecked
                                ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/80'
                                : 'border-slate-200/70 bg-slate-50/70 opacity-75 dark:border-slate-800 dark:bg-slate-900/50'
                            }`}
                          >
                            <span className="text-xs font-medium text-slate-800 dark:text-slate-100">
                              {item.label}
                            </span>
                            <SettingsSwitch
                              checked={isChecked}
                              onChange={() => handleToggleAppMenuControlKey(item.key as keyof AppMenuControlsConfig)}
                              ariaLabel={item.label}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      ) : isAdmin && (activeTab === 'levels' || activeTab === 'approvals') ? (
        <UserManagementPanel
          currentUserId={currentUserId}
          users={users}
          loading={loadingUsers}
          invites={invites}
          loadingInvites={loadingInvites}
          primaryAdmins={primaryAdmins}
          previewRole={previewRole}
          onChangePreviewRole={onChangePreviewRole}
          isPrimaryAdmin={isPrimaryAdmin}
          rolePermissions={rolePermissions}
          loadingRolePermissions={loadingRolePermissions}
          onSaveRolePermissions={onSaveRolePermissions}
          tableActions={effectiveTableActionItems}
          onlyApprovalsView={false}
          categories={categories}
          requestedCategorySlug={requestedCategorySlug}
        />
      ) : activeTab === 'password' ? (
        <ChangePasswordView
          user={user}
          displayName={displayName}
          roleLabel={roleLabel}
        />
      ) : activeTab === 'page_loading' ? (
        <PageLoadingSettingsView />
      ) : (
        <>
          <div className="rounded-xl border border-slate-200/90 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-4 @[760px]/main:flex-row @[760px]/main:items-center @[760px]/main:justify-between">
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {isAdmin && isPrimaryAdmin
                    ? 'Pengaturan Tampilan, Nama, Logo & Posisi Menu Sidebar'
                    : 'Pengaturan Tampilan, Nama, Logo & Suara Notifikasi'}
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {isAdmin && isPrimaryAdmin
                    ? 'Sesuaikan nama aplikasi, unggah logo khusus, atur suara notifikasi, dan kelola posisi serta visibilitas menu navigasi.'
                    : 'Sesuaikan nama aplikasi, unggah logo khusus, dan atur preferensi suara notifikasi aplikasi.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveAll}
                  className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>{saving ? 'Menyimpan...' : 'Simpan Semua Perubahan'}</span>
                </button>
              </div>
            </div>
          </div>

          <div
            className={
              isAdmin && isPrimaryAdmin
                ? 'grid grid-cols-1 gap-6 @[900px]/main:grid-cols-12'
                : 'grid grid-cols-1 gap-6'
            }
          >
            <div
              className={
                isAdmin && isPrimaryAdmin
                  ? 'space-y-6 @[900px]/main:col-span-5'
                  : 'grid grid-cols-1 gap-6 @[900px]/main:grid-cols-2'
              }
            >
              <div className="rounded-xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Edit Logo &amp; Nama Aplikasi
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Perubahan nama dan logo akan langsung tampil di navbar, halaman login, layar muat, dan kop laporan.
                </p>

                <div className="mt-5 space-y-4">
                  <div className="grid grid-cols-1 @[420px]/main:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="app-prefix"
                        className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Nama Utama (Prefix)
                      </label>
                      <input
                        id="app-prefix"
                        type="text"
                        value={branding.appNamePrefix}
                        onChange={(e) =>
                          handleTitleCaseInput(e, (val) =>
                            setBranding((prev) => ({ ...prev, appNamePrefix: val })),
                          )
                        }
                        onCompositionEnd={(e) =>
                          handleTitleCaseCompositionEnd(e, (val) =>
                            setBranding((prev) => ({ ...prev, appNamePrefix: val })),
                          )
                        }
                        onBlur={() =>
                          setBranding((prev) => ({
                            ...prev,
                            appNamePrefix: toTitleCase(prev.appNamePrefix),
                          }))
                        }
                        placeholder="Inventa"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="app-suffix"
                        className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Label Keterangan (Suffix)
                      </label>
                      <input
                        id="app-suffix"
                        type="text"
                        value={branding.appNameSuffix}
                        onChange={(e) =>
                          handleTitleCaseInput(e, (val) =>
                            setBranding((prev) => ({ ...prev, appNameSuffix: val })),
                          )
                        }
                        onCompositionEnd={(e) =>
                          handleTitleCaseCompositionEnd(e, (val) =>
                            setBranding((prev) => ({ ...prev, appNameSuffix: val })),
                          )
                        }
                        onBlur={() =>
                          setBranding((prev) => ({
                            ...prev,
                            appNameSuffix: toTitleCase(prev.appNameSuffix),
                          }))
                        }
                        placeholder="App"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Jenis Logo
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setBranding((prev) => ({ ...prev, logoType: 'default' }))}
                        className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                          branding.logoType === 'default'
                            ? 'border-blue-600 bg-blue-50 text-blue-900 shadow-xs dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                        }`}
                      >
                        Emblem Inventa Default
                      </button>
                      <button
                        type="button"
                        onClick={() => setBranding((prev) => ({ ...prev, logoType: 'custom' }))}
                        className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                          branding.logoType === 'custom'
                            ? 'border-blue-600 bg-blue-50 text-blue-900 shadow-xs dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                        }`}
                      >
                        Unggah Logo Khusus
                      </button>
                    </div>
                  </div>

                  {branding.logoType === 'custom' && (
                    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/70">
                      <label
                        htmlFor="custom-logo-upload"
                        className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white p-4 text-center transition-colors hover:border-blue-500 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-blue-500 dark:hover:bg-slate-700/80"
                      >
                        <ImageIcon className="h-6 w-6 text-slate-400 dark:text-slate-300" />
                        <span className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                          Klik untuk unggah gambar logo (PNG/JPG/WebP, auto-resize maks 2 MB)
                        </span>
                        <input
                          id="custom-logo-upload"
                          type="file"
                          accept="image/*"
                          onChange={handleLogoUpload}
                          className="hidden"
                        />
                      </label>

                      {branding.customLogoUrl && (
                        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800">
                          <div className="flex items-center gap-3">
                            <img
                              src={branding.customLogoUrl}
                              alt="Custom Logo Preview"
                              className="h-10 w-10 rounded-lg object-contain bg-slate-100 p-0.5 dark:bg-slate-700"
                            />
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              Logo kustom aktif
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setBranding((prev) => ({ ...prev, customLogoUrl: '' }))
                            }
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer dark:hover:bg-red-950/60 dark:hover:text-red-400"
                            title="Hapus Logo"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="rounded-xl border border-slate-200 bg-slate-900 p-4 text-white dark:border-slate-700">
                    <span className="mb-2 block text-[11px] font-medium text-slate-300">
                      Pratinjau Tampilan Navbar
                    </span>
                    <div className="flex items-center justify-between rounded-lg bg-[#3C8DBC] px-4 py-2.5">
                      <BrandLogo tone="navbar" />
                      <span className="rounded bg-black/20 px-2 py-0.5 font-mono text-[10px]">
                        Live Preview
                      </span>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={handleResetBranding}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      Reset Default Branding
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      Suara Notifikasi
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Putar efek suara otomatis saat data berhasil ditambah, diedit, dihapus, diekspor, atau disinkronkan.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {soundEnabled ? 'Aktif' : 'Nonaktif'}
                    </span>
                    <SettingsSwitch
                      checked={soundEnabled}
                      onChange={() => setSoundEnabled(!soundEnabled)}
                      ariaLabel="Aktifkan suara notifikasi"
                    />
                  </div>
                </div>

                <div className="mt-4 space-y-4">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <label
                        htmlFor="notif-sound-volume"
                        className="font-medium text-slate-700 dark:text-slate-300"
                      >
                        Volume Suara
                      </label>
                      <span className="font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                        {Math.round(soundVolume * 100)}%
                      </span>
                    </div>
                    <input
                      id="notif-sound-volume"
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={Math.round(soundVolume * 100)}
                      disabled={!soundEnabled}
                      onChange={(e) => setSoundVolume(Number(e.target.value) / 100)}
                      className="h-2 w-full cursor-pointer accent-blue-600 disabled:cursor-not-allowed disabled:opacity-45"
                    />
                  </div>

                  <div>
                    <span className="mb-2 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Uji Nada Notifikasi
                    </span>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {(
                        [
                          { kind: 'create', label: 'Tambah Data' },
                          { kind: 'update', label: 'Edit / Update' },
                          { kind: 'delete', label: 'Hapus Data' },
                          { kind: 'success', label: 'Sukses / Ekspor' },
                          { kind: 'warning', label: 'Peringatan' },
                          { kind: 'error', label: 'Gagal / Error' },
                        ] as const
                      ).map((preset) => (
                        <button
                          key={preset.kind}
                          type="button"
                          onClick={() => testSound(preset.kind)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 active:scale-[0.98] cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-600 dark:hover:bg-blue-950/50 dark:hover:text-blue-300"
                        >
                          <Volume2 className="h-3 w-3 shrink-0" />
                          <span>{preset.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {isAdmin && isPrimaryAdmin && (
              <div className="space-y-6 @[900px]/main:col-span-7">
                <div className="rounded-xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4">
                  {/* Primary Admin Global Sidebar CRUD & Merge/Split Header */}
                  <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start sm:justify-between dark:border-slate-800">
                    <div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span>Otoritas Admin Utama</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {draftSidebarLayout.items.filter((i) => i.visible).length}/{draftSidebarLayout.items.length} Item
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {draftGroups.length} Grup
                        </span>
                      </div>
                      <h3 className="mt-1 font-display text-sm font-semibold text-slate-900 dark:text-white">
                        Kelola Menu Sidebar (CRUD, Gabung &amp; Pisah — Global)
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Tambah atau edit menu CRUD/shortcut kustom, gabungkan beberapa menu menjadi dropdown atau satu halaman bertab, atau pisahkan kembali kapan saja.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenCreateSidebarEntry('custom')}
                        className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer whitespace-nowrap dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-sky-300"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Tambah Menu</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenCreateSidebarEntry('group')}
                        className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer whitespace-nowrap dark:border-indigo-800/60 dark:bg-indigo-950/50 dark:text-indigo-300"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        <span>Buat Grup</span>
                      </button>
                      <button
                        type="button"
                        disabled={savingGlobalSidebar || loadingSidebarLayout || !onSaveSidebarLayout}
                        onClick={() => void handleSaveGlobalSidebar(draftSidebarLayout)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>{savingGlobalSidebar ? 'Menyimpan...' : 'Simpan Sidebar'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Quick Presets & Split All */}
                  <div className="flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Preset Susunan Menu Cepat:
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {draftGroups.length > 0 && (
                          <button
                            type="button"
                            onClick={handleSplitAllGroupsDraft}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer whitespace-nowrap dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300"
                          >
                            <Unlink className="h-3 w-3" />
                            <span>Pisahkan Semua Grup</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setDraftSidebarLayout(
                              normalizeSidebarLayoutConfig(DEFAULT_SIDEBAR_LAYOUT),
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>Reset Bawaan</span>
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {SIDEBAR_LAYOUT_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.description}
                          onClick={() => {
                            setDraftSidebarLayout({
                              ...draftSidebarLayout,
                              items: preset.buildItems(),
                            });
                            setSelectedForMerge([]);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:bg-blue-950/40"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Multi-select Merge Toolbar */}
                  {selectedForMerge.length > 0 && (
                    <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3 dark:border-sky-800/70 dark:bg-sky-950/40 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-blue-900 dark:text-sky-200">
                          {selectedForMerge.length} menu dipilih untuk digabungkan
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setMergePanelOpen((prev) => !prev)}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700 cursor-pointer whitespace-nowrap"
                          >
                            <GitMerge className="h-3.5 w-3.5" />
                            <span>Gabungkan Menu Terpilih</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedForMerge([]);
                              setMergePanelOpen(false);
                            }}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          >
                            Batal
                          </button>
                        </div>
                      </div>

                      {mergePanelOpen && (
                        <form
                          onSubmit={handleConfirmMergeSelected}
                          className="grid grid-cols-1 gap-2.5 border-t border-blue-200/80 pt-3 sm:grid-cols-2 dark:border-sky-800/50"
                        >
                          <div className="sm:col-span-2">
                            <label className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              Gabungkan ke Grup
                            </label>
                            <PortalSelectMenu
                              ariaLabel="Gabungkan ke grup"
                              headerLabel="Pilih Grup Tujuan"
                              leadingIcon={GitMerge}
                              fullWidth
                              value={mergeTargetGroupId}
                              onChange={setMergeTargetGroupId}
                              options={[
                                {
                                  value: '__new__',
                                  label: '+ Buat Grup Gabungan Baru',
                                  hint: 'Buat grup baru untuk menampung menu terpilih',
                                  Icon: PlusCircle,
                                },
                                ...draftGroups.map((g) => ({
                                  value: g.id,
                                  label: g.label,
                                  hint:
                                    g.groupDisplayMode === 'tabs'
                                      ? 'Tab Terpadu'
                                      : 'Submenu Dropdown',
                                  Icon: FolderTree,
                                })),
                              ]}
                            />
                          </div>

                          {mergeTargetGroupId === '__new__' && (
                            <>
                              <div>
                                <label className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                  Nama Grup Baru
                                </label>
                                <input
                                  type="text"
                                  required
                                  maxLength={60}
                                  value={mergeGroupLabel}
                                  onChange={(e) =>
                                    handleTitleCaseInput(e, setMergeGroupLabel)
                                  }
                                  onCompositionEnd={(e) =>
                                    handleTitleCaseCompositionEnd(e, setMergeGroupLabel)
                                  }
                                  onBlur={() =>
                                    setMergeGroupLabel((prev) => toTitleCase(prev))
                                  }
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                  Mode Penggabungan
                                </label>
                                <PortalSelectMenu
                                  ariaLabel="Mode penggabungan grup"
                                  headerLabel="Mode Grup"
                                  leadingIcon={Layers}
                                  fullWidth
                                  value={mergeGroupMode}
                                  onChange={(val) =>
                                    setMergeGroupMode(
                                      val as SidebarGroupDisplayMode,
                                    )
                                  }
                                  options={[
                                    {
                                      value: 'tabs',
                                      label: '1 Menu Sidebar (Multi-Tab Terpadu)',
                                      hint: 'Buka beberapa menu dalam satu tab bar atas',
                                    },
                                    {
                                      value: 'submenu',
                                      label: 'Grup Dropdown (Buka-Tutup Submenu)',
                                      hint: 'Tampilkan anak menu bersarang di sidebar',
                                    },
                                  ]}
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                  Ikon Grup
                                </label>
                                <PortalSelectMenu
                                  ariaLabel="Ikon grup sidebar"
                                  headerLabel="Pilih Ikon Grup"
                                  leadingIcon={FolderKanban}
                                  fullWidth
                                  value={mergeGroupIcon}
                                  onChange={setMergeGroupIcon}
                                  options={SIDEBAR_ICON_OPTIONS.map((ic) => ({
                                    value: ic,
                                    label: ic,
                                  }))}
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                  Badge Label (Opsional)
                                </label>
                                <input
                                  type="text"
                                  maxLength={16}
                                  value={mergeGroupBadge}
                                  onChange={(e) =>
                                    handleTitleCaseInput(e, setMergeGroupBadge)
                                  }
                                  onCompositionEnd={(e) =>
                                    handleTitleCaseCompositionEnd(e, setMergeGroupBadge)
                                  }
                                  onBlur={() =>
                                    setMergeGroupBadge((prev) => toTitleCase(prev))
                                  }
                                  placeholder="Contoh: CRUD"
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                />
                              </div>
                            </>
                          )}

                          <div className="sm:col-span-2 flex justify-end gap-2">
                            <button
                              type="submit"
                              className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                            >
                              Terapkan Gabung Menu
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}

                  {/* Hierarchy List: Top-level groups/menus & nested grouped menus */}
                  <div className="space-y-2">
                    {draftTopLevel.map((item, topIdx) => {
                      const children =
                        item.kind === 'group'
                          ? draftSidebarLayout.items.filter(
                              (c) => c.parentId === item.id,
                            )
                          : [];
                      const isChecked = selectedForMerge.includes(item.id);

                      return (
                        <div key={item.id} className="space-y-1.5">
                          <div
                            className={`flex flex-col gap-2 rounded-2xl border px-3.5 py-2.5 transition-all sm:flex-row sm:items-center sm:justify-between ${
                              item.kind === 'group'
                                ? 'border-indigo-200/90 bg-indigo-50/40 dark:border-indigo-900/60 dark:bg-indigo-950/25'
                                : item.visible
                                  ? 'border-slate-200 bg-white dark:border-slate-700/80 dark:bg-slate-800/85'
                                  : 'border-slate-200/80 bg-slate-50/70 opacity-70 dark:border-slate-800 dark:bg-slate-950/60'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              {item.kind !== 'group' ? (
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => handleToggleSelectForMerge(item.id)}
                                  title="Centang untuk menggabungkan ke grup"
                                  className="h-4 w-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                                />
                              ) : (
                                <span className="font-mono text-[11px] font-bold text-indigo-600 w-4 text-center dark:text-indigo-400">
                                  G
                                </span>
                              )}

                              <span className="font-mono text-[11px] font-bold text-slate-400 w-5 tabular-nums">
                                #{topIdx + 1}
                              </span>

                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                                {renderSidebarMenuIconByName(item.iconName, 'h-4 w-4')}
                              </div>

                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                      {item.label}
                                    </p>
                                    {item.badgeText && (
                                      <span className="font-mono text-[10px] font-semibold text-blue-600 dark:text-sky-400">
                                        · {item.badgeText}
                                      </span>
                                    )}
                                    {item.kind === 'group' && (
                                      <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                                        · {item.groupDisplayMode === 'tabs'
                                          ? `Tab Terpadu (${children.length})`
                                          : `Submenu (${children.length})`}
                                      </span>
                                    )}
                                    {item.kind === 'custom' && (
                                      <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                        · Kustom
                                      </span>
                                    )}
                                  </div>
                                  <p className="truncate font-mono text-[10.5px] text-slate-400">
                                    {item.kind === 'custom'
                                      ? `→ ${item.targetView ?? 'table'}${item.categorySlug ? ` (${item.categorySlug})` : ''}${item.openCreateModal ? ' · +Tambah' : ''}`
                                      : `ID: ${item.id}`}
                                  </p>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleDraftSidebarVisible(item.id)}
                                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                                  item.visible
                                    ? 'border border-emerald-500/30 bg-emerald-50 text-emerald-700 dark:border-emerald-600/40 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : 'border border-slate-300/70 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                                }`}
                              >
                                {item.visible ? (
                                  <Eye className="h-3 w-3" />
                                ) : (
                                  <EyeOff className="h-3 w-3" />
                                )}
                                <span>{item.visible ? 'Tampil' : 'Sembunyi'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenEditSidebarEntry(item)}
                                title="Edit label, ikon, grup, atau target menu"
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>

                              <button
                                type="button"
                                disabled={topIdx === 0}
                                onClick={() =>
                                  handleMoveDraftSidebarSibling(item.id, '', -1)
                                }
                                title="Naikkan urutan"
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-blue-600 disabled:opacity-30 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={topIdx === draftTopLevel.length - 1}
                                onClick={() =>
                                  handleMoveDraftSidebarSibling(item.id, '', 1)
                                }
                                title="Turunkan urutan"
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-blue-600 disabled:opacity-30 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>

                              {item.kind !== 'system' && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteGroupOrCustomDraft(item.id)}
                                  title={
                                    item.kind === 'group'
                                      ? 'Bubarkan & hapus grup (isi menu otomatis dipisahkan kembali)'
                                      : 'Hapus menu kustom ini'
                                  }
                                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Nested Grouped Children */}
                          {item.kind === 'group' && children.length > 0 && (
                            <div className="ml-6 space-y-1.5 border-l border-slate-200 pl-3.5 dark:border-slate-700">
                              {children.map((child, childIdx) => (
                                <div
                                  key={child.id}
                                  className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700 dark:bg-slate-800/80"
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                                      {renderSidebarMenuIconByName(
                                        child.iconName,
                                        'h-3.5 w-3.5',
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                                          {child.label}
                                        </p>
                                        {child.badgeText && (
                                          <span className="rounded bg-blue-100 px-1.5 py-0.5 font-mono text-[9px] font-bold text-blue-700 dark:bg-sky-900/60 dark:text-sky-300">
                                            {child.badgeText}
                                          </span>
                                        )}
                                      </div>
                                      <p className="truncate font-mono text-[10px] text-slate-400">
                                        {child.id}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleSplitSingleEntry(child.id)}
                                      title="Pisahkan menu ini keluar dari grup menjadi menu mandiri"
                                      className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[10.5px] font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer whitespace-nowrap dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300"
                                    >
                                      <Unlink className="h-3 w-3" />
                                      <span>Pisahkan</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleDraftSidebarVisible(child.id)
                                      }
                                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                      title={child.visible ? 'Sembunyikan' : 'Tampilkan'}
                                    >
                                      {child.visible ? (
                                        <Eye className="h-3.5 w-3.5 text-emerald-600" />
                                      ) : (
                                        <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditSidebarEntry(child)}
                                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-blue-600 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                      title="Edit menu"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={childIdx === 0}
                                      onClick={() =>
                                        handleMoveDraftSidebarSibling(
                                          child.id,
                                          item.id,
                                          -1,
                                        )
                                      }
                                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-30 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                    >
                                      <ArrowUp className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={childIdx === children.length - 1}
                                      onClick={() =>
                                        handleMoveDraftSidebarSibling(
                                          child.id,
                                          item.id,
                                          1,
                                        )
                                      }
                                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-30 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                    >
                                      <ArrowDown className="h-3 w-3" />
                                    </button>
                                    {child.kind === 'custom' && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleDeleteGroupOrCustomDraft(child.id)
                                        }
                                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 cursor-pointer dark:border-red-900/60 dark:bg-red-950/40"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {hasSidebarDraftChanges && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                      <span>
                        Ada perubahan menu sidebar yang belum disimpan ke server.
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setDraftSidebarLayout(
                              normalizeSidebarLayoutConfig(sidebarLayout),
                            )
                          }
                          className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 cursor-pointer dark:border-amber-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          Batalkan
                        </button>
                        <button
                          type="button"
                          disabled={savingGlobalSidebar}
                          onClick={() => void handleSaveGlobalSidebar(draftSidebarLayout)}
                          className="rounded-lg bg-blue-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-blue-700 cursor-pointer"
                        >
                          Simpan Sekarang
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}
      </div>

      {/* Modal Tambah / Edit Menu atau Grup Sidebar (CRUD Admin Utama) */}
      {sidebarFormOpen &&
        (() => {
          const modalNode = (
            <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setSidebarFormOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {editingSidebarEntryId
                    ? entryFormKind === 'group'
                      ? 'Edit Grup Menu Sidebar'
                      : 'Edit Item Menu Sidebar'
                    : entryFormKind === 'group'
                      ? 'Buat Grup Gabungan Baru'
                      : 'Tambah Menu / Shortcut Kustom'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Atur label, ikon, keanggotaan grup, atau shortcut CRUD kategori.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSidebarFormOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitSidebarEntryForm} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Label Menu <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={entryFormLabel}
                    onChange={(e) => handleTitleCaseInput(e, setEntryFormLabel)}
                    onCompositionEnd={(e) =>
                      handleTitleCaseCompositionEnd(e, setEntryFormLabel)
                    }
                    onBlur={() => setEntryFormLabel((prev) => toTitleCase(prev))}
                    placeholder={
                      entryFormKind === 'group'
                        ? 'Contoh: Kelola Barang (CRUD)'
                        : 'Contoh: Input Radio HT'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Badge Singkat (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={16}
                    value={entryFormBadge}
                    onChange={(e) => handleTitleCaseInput(e, setEntryFormBadge)}
                    onCompositionEnd={(e) =>
                      handleTitleCaseCompositionEnd(e, setEntryFormBadge)
                    }
                    onBlur={() => setEntryFormBadge((prev) => toTitleCase(prev))}
                    placeholder="Contoh: CRUD, HT, BARU"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Ikon Menu
                </span>
                <div className="grid grid-cols-6 gap-1.5">
                  {SIDEBAR_ICON_OPTIONS.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setEntryFormIcon(ic)}
                      title={ic}
                      className={`flex h-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                        entryFormIcon === ic
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-sky-500 dark:bg-blue-950/60 dark:text-sky-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {renderSidebarMenuIconByName(ic, 'h-4 w-4')}
                    </button>
                  ))}
                </div>
              </div>

              {entryFormKind === 'group' ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Cara Tampilan Gabungan Grup
                  </label>
                  <PortalSelectMenu
                    ariaLabel="Cara tampilan gabungan grup"
                    headerLabel="Mode Grup Sidebar"
                    leadingIcon={Layers}
                    fullWidth
                    value={entryFormGroupMode}
                    onChange={(val) =>
                      setEntryFormGroupMode(val as SidebarGroupDisplayMode)
                    }
                    options={[
                      {
                        value: 'tabs',
                        label: '1 Menu Sidebar (Halaman Multi-Tab Terpadu)',
                        hint: 'Gabungkan menjadi tab pada satu halaman',
                      },
                      {
                        value: 'submenu',
                        label: 'Grup Dropdown (Buka-Tutup Submenu di Sidebar)',
                        hint: 'Tampilkan daftar anak menu di sidebar',
                      },
                    ]}
                  />
                </div>
              ) : (
                <>
                  {draftGroups.length > 0 && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Gabungkan ke Dalam Grup (Atau Biarkan Terpisah)
                      </label>
                      <PortalSelectMenu
                        ariaLabel="Pilih grup induk sidebar"
                        headerLabel="Posisi Menu Sidebar"
                        leadingIcon={FolderTree}
                        fullWidth
                        value={entryFormParentId}
                        onChange={setEntryFormParentId}
                        options={[
                          {
                            value: '',
                            label: 'Terpisah (Menu Mandiri Tingkat Utama)',
                            hint: 'Tampil sejajar sebagai menu utama',
                          },
                          ...draftGroups.map((g) => ({
                            value: g.id,
                            label: `Gabung di grup: ${g.label}`,
                            badge: g.groupDisplayMode === 'tabs' ? 'Tabs' : 'Submenu',
                          })),
                        ]}
                      />
                    </div>
                  )}

                  {(!editingSidebarEntryId ||
                    draftSidebarLayout.items.find((i) => i.id === editingSidebarEntryId)
                      ?.kind === 'custom') && (
                    <>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Halaman Tujuan
                          </label>
                          <PortalSelectMenu
                            ariaLabel="Pilih halaman tujuan"
                            headerLabel="Halaman Tujuan"
                            leadingIcon={Table2}
                            fullWidth
                            value={entryFormTargetView}
                            onChange={(val) =>
                              setEntryFormTargetView(val as AppMenuId)
                            }
                            options={APP_MENU_DESCRIPTORS.filter(
                              (desc) => desc.id !== 'database',
                            ).map((desc) => ({
                              value: desc.id,
                              label: desc.label,
                            }))}
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Filter / Preset Kategori (Opsional)
                          </label>
                          <PortalSelectMenu
                            ariaLabel="Filter atau preset kategori"
                            headerLabel="Filter Kategori"
                            leadingIcon={Tags}
                            fullWidth
                            value={entryFormCategorySlug}
                            onChange={setEntryFormCategorySlug}
                            options={[
                              {
                                value: '',
                                label: 'Semua Kategori',
                              },
                              ...categories.map((cat) => ({
                                value: cat.slug,
                                label: `${cat.namaKategori} (${cat.kodeKategori})`,
                                badge: cat.kodeKategori,
                              })),
                            ]}
                          />
                        </div>
                      </div>

                      <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs cursor-pointer dark:border-slate-800 dark:bg-slate-800/50">
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          Langsung Buka Form Tambah Barang
                        </span>
                        <input
                          type="checkbox"
                          checked={entryFormOpenCreateModal}
                          onChange={(e) =>
                            setEntryFormOpenCreateModal(e.target.checked)
                          }
                          className="h-4 w-4 accent-blue-600 rounded"
                        />
                      </label>
                    </>
                  )}
                </>
              )}

              <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs cursor-pointer dark:border-slate-800 dark:bg-slate-800/50">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  Tampilkan Menu di Sidebar
                </span>
                <input
                  type="checkbox"
                  checked={entryFormVisible}
                  onChange={(e) => setEntryFormVisible(e.target.checked)}
                  className="h-4 w-4 accent-blue-600 rounded"
                />
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSidebarFormOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  {editingSidebarEntryId ? 'Perbarui Menu' : 'Tambahkan'}
                </button>
              </div>
            </form>
          </div>
        </div>
          );
          return typeof document !== 'undefined'
            ? createPortal(modalNode, document.body)
            : modalNode;
        })()}
    </div>
  );
}

function SettingsSwitch({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
}: {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${
        checked
          ? 'border-blue-600 bg-blue-600 dark:border-sky-500 dark:bg-sky-500'
          : 'border-slate-300 bg-slate-200 dark:border-slate-700 dark:bg-slate-800'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-4.5' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

function AdminNotificationsAndLogResetTab({
  notifications = [],
  adminUid = '',
  items = [],
  isPrimaryAdmin = false,
  onOpenItemDetail,
}: {
  notifications?: NotifikasiItem[];
  adminUid?: string;
  items?: InventoryItem[];
  isPrimaryAdmin?: boolean;
  onOpenItemDetail?: (itemId: string) => void;
}) {
  const { notifySuccess, notifyError } = useNotification();
  const [activeFilter, setActiveFilter] = useState<NotifikasiFilter>('semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [resetMenuOpen, setResetMenuOpen] = useState(false);
  const [pendingReset, setPendingReset] = useState<{
    mode: 'read_only' | 'filtered' | 'all';
    count: number;
  } | null>(null);
  const resetMenuRef = useRef<HTMLDivElement | null>(null);

  const [showLogResetModal, setShowLogResetModal] = useState(false);
  const [logResetConfirmText, setLogResetConfirmText] = useState('');
  const [resettingLog, setResettingLog] = useState(false);

  useEffect(() => {
    if (!resetMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (resetMenuRef.current && !resetMenuRef.current.contains(event.target as Node)) {
        setResetMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [resetMenuOpen]);

  const filteredItems = useMemo(() => {
    return notifications.filter((notif) => {
      if (activeFilter === 'penambahan' && notif.tipe !== 'penambahan_barang') return false;
      if (activeFilter === 'status_penting' && notif.tipe !== 'perubahan_status') return false;
      if (activeFilter === 'belum_dibaca' && notif.dibaca) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = notif.namaBarang.toLowerCase().includes(q);
        const matchesSn = notif.snBarang.toLowerCase().includes(q);
        const matchesKode = (notif.kodeBarang || '').toLowerCase().includes(q);
        const matchesMsg = notif.pesan.toLowerCase().includes(q);
        const matchesActor = notif.dibuatOleh.toLowerCase().includes(q);
        if (!matchesName && !matchesSn && !matchesKode && !matchesMsg && !matchesActor) return false;
      }
      return true;
    });
  }, [notifications, activeFilter, searchQuery]);

  const counts = useMemo(() => ({
    semua: notifications.length,
    penambahan: notifications.filter((n) => n.tipe === 'penambahan_barang').length,
    status_penting: notifications.filter((n) => n.tipe === 'perubahan_status').length,
    belum_dibaca: notifications.filter((n) => !n.dibaca).length,
    sudah_dibaca: notifications.filter((n) => n.dibaca).length,
  }), [notifications]);

  const isFilterOrSearchActive = activeFilter !== 'semua' || searchQuery.trim().length > 0;
  const canResetFiltered = isFilterOrSearchActive && filteredItems.length > 0 && filteredItems.length < notifications.length;

  const handleMarkAllRead = async () => {
    const unreadIds = notifications.filter((n) => !n.dibaca).map((n) => n.id);
    if (unreadIds.length === 0) return;
    setActionInProgress('all_read');
    try {
      await markAllNotifikasiAsRead(unreadIds, adminUid);
      notifySuccess('Semua Notifikasi Ditandai Dibaca', `${unreadIds.length} notifikasi berhasil diperbarui.`);
    } catch (err) {
      notifyError('Gagal Memperbarui Notifikasi', err instanceof Error ? err.message : 'Terjadi kendala.');
    } finally {
      setActionInProgress(null);
    }
  };

  const handleToggleRead = async (notif: NotifikasiItem) => {
    setActionInProgress(notif.id);
    try {
      if (!notif.dibaca) await markNotifikasiAsRead(notif.id, adminUid);
    } catch (err) {
      notifyError('Gagal Memperbarui', err instanceof Error ? err.message : 'Terjadi kendala.');
    } finally {
      setActionInProgress(null);
    }
  };

  const handleDelete = async (notifId: string) => {
    setActionInProgress(notifId);
    try {
      await deleteNotifikasi(notifId);
      notifySuccess('Notifikasi Dihapus', 'Rekaman berhasil dihapus.');
    } catch (err) {
      notifyError('Gagal Menghapus', err instanceof Error ? err.message : 'Terjadi kendala.');
    } finally {
      setActionInProgress(null);
    }
  };

  const handleConfirmReset = async () => {
    if (!pendingReset) return;
    const { mode } = pendingReset;
    setActionInProgress('reset');
    try {
      if (mode === 'read_only') {
        const deleted = await resetAllNotifikasiHistory({ onlyRead: true });
        notifySuccess('Histori Dibaca Dihapus', `${deleted} notifikasi yang sudah dibaca dihapus.`);
      } else if (mode === 'filtered') {
        const targetIds = filteredItems.map((n) => n.id);
        const deleted = await deleteNotifikasiBatch(targetIds);
        notifySuccess('Histori Terfilter Dihapus', `${deleted} notifikasi dihapus.`);
        setSearchQuery('');
        setActiveFilter('semua');
      } else {
        const deleted = await resetAllNotifikasiHistory({ onlyRead: false });
        notifySuccess('Semua Histori Direset', `${deleted} notifikasi dikosongkan.`);
        setSearchQuery('');
        setActiveFilter('semua');
      }
      setPendingReset(null);
    } catch (err) {
      notifyError('Gagal Reset', err instanceof Error ? err.message : 'Terjadi kendala.');
    } finally {
      setActionInProgress(null);
    }
  };

  const handleSendTestAlert = async () => {
    setSendingTest(true);
    try {
      await createTestNotifikasi();
      notifySuccess('Uji Coba Berhasil', 'Notifikasi simulasi berhasil dikirim.');
    } catch (err) {
      notifyError('Gagal Mengirim Uji Coba', err instanceof Error ? err.message : 'Terjadi kendala.');
    } finally {
      setSendingTest(false);
    }
  };

  useEffect(() => {
    if (!showLogResetModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !resettingLog) {
        setShowLogResetModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showLogResetModal, resettingLog]);

  return (
    <div className="space-y-6">
      {/* 1. Pusat Notifikasi Admin Utama Panel */}
      <div className="rounded-xl border border-slate-200/90 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-sky-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Pusat Notifikasi Admin Utama
                </h2>
                <span className="text-xs text-slate-400 dark:text-slate-500">
                  · Sinkronisasi Firestore Real-Time
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Pemantauan peringatan penambahan barang dan perubahan status penting aset secara langsung.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSendTestAlert}
              disabled={sendingTest || actionInProgress === 'reset'}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Bell className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
              <span>{sendingTest ? 'Mengirim...' : 'Uji Coba Alert'}</span>
            </button>

            {/* Menu Reset Histori Notifikasi */}
            <div className="relative" ref={resetMenuRef}>
              <button
                type="button"
                onClick={() => setResetMenuOpen((prev) => !prev)}
                disabled={notifications.length === 0 || actionInProgress !== null}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Histori</span>
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${resetMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {resetMenuOpen && (
                <div className="absolute right-0 mt-2 w-72 origin-top-right rounded-xl border border-slate-200 bg-white p-1.5 text-left shadow-xl z-30 dark:border-slate-700 dark:bg-slate-900">
                  <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Menu Reset Histori
                  </div>
                  <button
                    type="button"
                    disabled={counts.sudah_dibaca === 0}
                    onClick={() => { setResetMenuOpen(false); setPendingReset({ mode: 'read_only', count: counts.sudah_dibaca }); }}
                    className="flex w-full items-start justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-100 disabled:opacity-45 cursor-pointer dark:hover:bg-slate-800"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">Hapus yang Sudah Dibaca</div>
                      <p className="text-[11px] text-slate-500">Bersihkan histori yang sudah dibaca.</p>
                    </div>
                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">{counts.sudah_dibaca}</span>
                  </button>
                  {canResetFiltered && (
                    <button
                      type="button"
                      onClick={() => { setResetMenuOpen(false); setPendingReset({ mode: 'filtered', count: filteredItems.length }); }}
                      className="mt-0.5 flex w-full items-start justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-amber-50 cursor-pointer dark:hover:bg-amber-950/40"
                    >
                      <div>
                        <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">Hapus Hasil Filter Tampil</div>
                        <p className="text-[11px] text-slate-500">Hapus rekaman sesuai filter pencarian.</p>
                      </div>
                      <span className="rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] text-amber-800 dark:bg-amber-950 dark:text-amber-300">{filteredItems.length}</span>
                    </button>
                  )}
                  <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                  <button
                    type="button"
                    disabled={notifications.length === 0}
                    onClick={() => { setResetMenuOpen(false); setPendingReset({ mode: 'all', count: notifications.length }); }}
                    className="flex w-full items-start justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-rose-50 disabled:opacity-45 cursor-pointer dark:hover:bg-rose-950/50"
                  >
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Reset Semua Histori</span>
                      </div>
                      <p className="text-[11px] text-slate-500">Kosongkan seluruh rekaman notifikasi.</p>
                    </div>
                    <span className="rounded-md bg-rose-100 px-1.5 py-0.5 font-mono text-[11px] text-rose-700 dark:bg-rose-950 dark:text-rose-300">{notifications.length}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Filters & Search Toolbar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            <button
              type="button"
              onClick={() => setActiveFilter('semua')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${activeFilter === 'semua' ? 'bg-slate-900 text-white dark:bg-sky-600' : 'bg-white text-slate-600 border border-slate-200 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'}`}
            >
              Semua ({counts.semua})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter('penambahan')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${activeFilter === 'penambahan' ? 'bg-emerald-600 text-white' : 'bg-white text-emerald-700 border border-emerald-200 dark:bg-slate-800 dark:border-emerald-900/60 dark:text-emerald-300'}`}
            >
              <PackagePlus className="h-3.5 w-3.5" />
              <span>Penambahan ({counts.penambahan})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter('status_penting')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${activeFilter === 'status_penting' ? 'bg-amber-600 text-white' : 'bg-white text-amber-800 border border-amber-200 dark:bg-slate-800 dark:border-amber-900/60 dark:text-amber-300'}`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Status Penting ({counts.status_penting})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter('belum_dibaca')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${activeFilter === 'belum_dibaca' ? 'bg-rose-600 text-white' : 'bg-white text-rose-700 border border-rose-200 dark:bg-slate-800 dark:border-rose-900/60 dark:text-rose-300'}`}
            >
              Belum Dibaca ({counts.belum_dibaca})
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari aset / SN / status..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            {counts.belum_dibaca > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={actionInProgress !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-50 border border-sky-200 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap dark:bg-sky-950/50 dark:border-sky-800 dark:text-sky-300"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Tandai Semua Dibaca</span>
              </button>
            )}
          </div>
        </div>

        {/* Pending Reset Confirmation Banner */}
        {pendingReset && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-rose-200 bg-rose-50 px-5 py-3 text-rose-950 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-100">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 text-rose-600" />
              <p className="text-xs font-bold">Konfirmasi Reset: {pendingReset.count} rekaman akan dihapus permanen.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={actionInProgress === 'reset'}
                onClick={() => setPendingReset(null)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={actionInProgress === 'reset'}
                onClick={handleConfirmReset}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {actionInProgress === 'reset' ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Menghapus...</span>
                  </>
                ) : (
                  <span>Ya, Hapus</span>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Notifications List */}
        <div className="min-h-[220px] max-h-[420px] overflow-y-auto divide-y divide-slate-100 p-2 sm:p-3 dark:divide-slate-800">
          {filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-slate-400">
              <Bell className="h-10 w-10 stroke-1 mb-2 opacity-40" />
              <p className="text-xs font-medium">Tidak ada rekaman notifikasi ditemukan.</p>
            </div>
          ) : (
            filteredItems.map((notif) => (
              <div key={notif.id} className={`flex items-start justify-between gap-3 p-3 rounded-xl transition-colors ${!notif.dibaca ? 'bg-amber-50/60 dark:bg-amber-950/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}>
                <div className="flex items-start gap-3 min-w-0">
                  <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${notif.tipe === 'penambahan_barang' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'}`}>
                    {notif.tipe === 'penambahan_barang' ? <PackagePlus className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{notif.namaBarang}</p>
                      <span className="font-mono text-[10px] text-slate-500">SN: {notif.snBarang}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{notif.pesan}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                      <span>Oleh: {notif.dibuatOleh}</span>
                      <span>•</span>
                      <span>{notif.tanggal}</span>
                      {notif.itemId && onOpenItemDetail && (
                        <>
                          <span>•</span>
                          <button type="button" onClick={() => onOpenItemDetail(notif.itemId)} className="font-semibold text-blue-600 hover:underline dark:text-sky-400 cursor-pointer">Lihat Aset →</button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!notif.dibaca && (
                    <button
                      type="button"
                      disabled={actionInProgress !== null}
                      onClick={() => handleToggleRead(notif)}
                      title="Tandai sudah dibaca"
                      className="p-1.5 text-slate-400 hover:text-emerald-600 rounded-lg hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={actionInProgress !== null}
                    onClick={() => handleDelete(notif.id)}
                    title="Hapus notifikasi"
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 2. Reset Log Aktivitas Real-Time Panel */}
      <div className="rounded-xl border border-rose-200/90 bg-white p-5 dark:border-rose-900/60 dark:bg-slate-900">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-400">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Reset Log Aktivitas Real-Time
                </h3>
                <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                  · Khusus Admin Utama
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Membersihkan seluruh rekaman log aktivitas mutasi dan riwayat perubahan inventaris dari database Firestore. Tindakan ini tidak dapat dibatalkan.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!isPrimaryAdmin}
            title={
              isPrimaryAdmin
                ? 'Reset seluruh Log Aktivitas Real-Time dan riwayat perubahan inventaris'
                : 'Hanya Admin Utama yang dapat mereset Log Aktivitas Real-Time'
            }
            onClick={() => {
              if (!isPrimaryAdmin) return;
              setLogResetConfirmText('');
              setShowLogResetModal(true);
            }}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shrink-0 whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reset Log Aktivitas</span>
          </button>
        </div>
      </div>

      {/* Confirmation Modal for Activity Log Reset */}
      {showLogResetModal &&
        (() => {
          const modalNode = (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
              onClick={() => {
                if (!resettingLog) setShowLogResetModal(false);
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 dark:bg-slate-900 dark:border-slate-800"
              >
            <div className="flex items-center gap-3 mb-4 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Konfirmasi Reset Log Aktivitas Real-Time
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Tindakan ini akan menghapus seluruh rekaman log pergerakan dan histori perubahan aset dari koleksi <code className="font-mono text-rose-600 dark:text-rose-400">inventory_activity_logs</code>. Ketik <strong className="font-mono text-slate-900 dark:text-white">RESET</strong> untuk mengonfirmasi.
            </p>
            <input
              type="text"
              value={logResetConfirmText}
              onChange={(e) => setLogResetConfirmText(e.target.value)}
              placeholder="Ketik RESET di sini"
              className="mt-3 w-full rounded-xl border border-rose-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-rose-500 focus:outline-none dark:border-rose-800 dark:bg-slate-900 dark:text-white"
            />
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={resettingLog}
                onClick={() => setShowLogResetModal(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={resettingLog || logResetConfirmText.trim().toUpperCase() !== 'RESET'}
                onClick={async () => {
                  if (logResetConfirmText.trim().toUpperCase() !== 'RESET') return;
                  setResettingLog(true);
                  try {
                    const res = await resetAllInventoryHistory(items);
                    setShowLogResetModal(false);
                    setLogResetConfirmText('');
                    notifySuccess('Log Aktivitas Direset!', `Berhasil membersihkan ${res.deletedHistory} entri riwayat dan ${res.deletedActivityLogs} log aktivitas.`);
                  } catch (err) {
                    notifyError('Gagal Reset Log', err instanceof Error ? err.message : 'Gagal mereset log aktivitas.');
                  } finally {
                    setResettingLog(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {resettingLog ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Ya, Reset Log Aktivitas</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
          );
          return typeof document !== 'undefined'
            ? createPortal(modalNode, document.body)
            : modalNode;
        })()}
    </div>
  );
}
