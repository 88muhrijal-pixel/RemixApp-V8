import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  collection,
  onSnapshot,
  query,
} from 'firebase/firestore';
import {
  Archive,
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  FileSpreadsheet,
  Home,
  Layers,
  LayoutGrid,
  List,
  LogOut,
  MailCheck,
  Menu,
  PackagePlus,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sheet,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Table2,
  X,
  Moon,
  Sun,
  Image as ImageIcon,
  ZoomIn,
  ZoomOut,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AssetImage } from './components/AssetImage';
import { BrandLogo, BrandLogoMark } from './components/BrandLogo';
import { CategoryDefinitionsProvider } from './components/CategoryContext';
import { CategorySchemaEditorModal } from './components/CategorySchemaEditorModal';
import { ChangeHistoryView } from './components/ChangeHistoryView';
import { Dashboard } from './components/Dashboard';
import {
  GoogleSheetsView,
  type AutoSyncStatus,
} from './components/GoogleSheetsView';
import { HeaderHistoryNotifications } from './components/HeaderHistoryNotifications';
import { AdminNotifikasiBell } from './components/AdminNotifikasiBell';
import { AdminNotifikasiAlerts } from './components/AdminNotifikasiAlerts';
import { AdminNotifikasiModal } from './components/AdminNotifikasiModal';
import type { NotifikasiItem } from './types/notifikasi';
import { AssignUseModal } from './components/AssignUseModal';
import { InputBarangView } from './components/InputBarangView';
import {
  InventoryFormModal,
  type InventoryModelTemplate,
} from './components/InventoryFormModal';
import {
  ExcelImportModal,
  type ExcelImportCompleteResult,
} from './components/ExcelImportModal';
import { KategoriBarangView } from './components/KategoriBarangView';
import { PergerakanBarangView } from './components/PergerakanBarangView';
import { LoginScreen } from './components/LoginScreen';
import { useNotification } from './components/NotificationProvider';
import { OperationProgressBar } from './components/OperationProgressBar';
import { PageLoadingScreen } from './components/PageLoadingScreen';
import {
  PrintReportView,
  type PrintPaperSize,
  type PrintViewSubMode,
} from './components/PrintReportView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { QrCardsSkeleton } from './components/QrCardsSkeleton';
import { InventoryTableSkeleton } from './components/InventoryTableSkeleton';
import { QrCodeImage } from './components/QrCodeImage';
import { QrGalleryView } from './components/QrGalleryView';
import { QrScannerView } from './components/QrScannerView';
import { QrDetailModal } from './components/QrDetailModal';
import { StatusBarangView } from './components/StatusBarangView';
import { StatusDescriptionModal } from './components/StatusDescriptionModal';
import {
  StatusDefinitionsProvider,
  StatusIndicator,
} from './components/StatusIndicator';
import { StatusQuickSelect } from './components/StatusQuickSelect';
import { resolveStatusMeta } from './components/StatusIndicator';
import {
  renderSidebarMenuIconByName,
  SidebarSettingsView,
  type SettingsTab,
} from './components/SidebarSettingsView';
import {
  TableActionsModal,
  getTableActionButtonHoverTone,
  renderTableActionIcon,
} from './components/TableActionsModal';
import { CategoryTableRecentStrip } from './components/CategoryTableRecentStrip';
import {
  TableCategoryMenu,
  TablePageSizeMenu,
  TableSortMenu,
  resolveDeviceCategoryVisual,
} from './components/TableMenuControls';
import { UserProfileView } from './components/UserProfileView';
import {
  getTableActionsConfig,
  normalizeTableActionsConfig,
  saveTableActionsConfig,
  TABLE_ACTIONS_CONFIG_STORAGE_KEY,
  type TableActionMenuItemConfig,
} from './utils/tableActionsConfig';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAILS,
  CATEGORIES_COLLECTION,
  clearWorkspaceAccessToken,
  createDatabaseBackup,
  createInventoryItem,
  db,
  deleteInventoryItem,
  ensureUserProfile,
  fetchAllInventoryHistory,
  INVENTORY_COLLECTION,
  isBootstrappedAdminEmail,
  logFirestoreError,
  quickUpdateInventoryStatus,
  recordCompletedDatabaseBackup,
  resequenceInventoryStatuses,
  resendVerificationEmail,
  resetCategorySchemaToDefault,
  resolveInitialRoleForEmail,
  saveBackupScheduleConfig,
  saveCategorySchemaConfig,
  saveDashboardLayout,
  saveLetterheadConfigToFirestore,
  saveRolePermissions,
  saveSidebarLayout,
  seedDefaultInventoryCategories,
  seedDefaultInventoryStatuses,
  seedSampleInventory,
  signOutAccount,
  STATUSES_COLLECTION,
  subscribeToAllUsers,
  subscribeToBackupSchedule,
  subscribeToCategorySchemas,
  subscribeToDashboardLayout,
  subscribeToLetterheadConfig,
  subscribeToOwnPrimaryAdminStatus,
  subscribeToPrimaryAdmins,
  subscribeToRolePermissions,
  subscribeToSidebarLayout,
  subscribeToUserInvites,
  subscribeToUserProfile,
  subscribeWorkspaceAccessToken,
  subscribeToAppMenuControls,
  saveAppMenuControls,
  saveSessionSecurityConfig,
  subscribeToSessionSecurityConfig,
  updateInventoryItem,
  updateUserQrCardsOrder,
} from './lib/firebase';
import {
  DEFAULT_SESSION_SECURITY_CONFIG,
  normalizeSessionSecurityConfig,
  type SessionSecurityConfig,
} from './utils/sessionSecurityConfig';
import {
  DEFAULT_APP_MENU_CONTROLS,
  normalizeAppMenuControlsConfig,
  type AppMenuControlsConfig,
} from './utils/appMenuControls';
import {
  BACKUP_OVERDUE_THRESHOLD_DAYS,
  DEFAULT_BACKUP_SCHEDULE,
  downloadBackupJsonFile,
  evaluateBackupOverdue,
  formatBackupDateTimeId,
  getOverdueAutoNotifiedDay,
  getTodayLocalYmd,
  loadCachedBackupSchedule,
  setOverdueAutoNotifiedDay,
  type BackupScheduleConfig,
} from './utils/backupSchedule';
import {
  buildInventorySyncFingerprint,
  loadAutoSyncConfig,
  overwriteSheetWithInventory,
  saveAutoSyncConfig,
  WorkspaceAuthError,
  type GoogleSheetsAutoSyncConfig,
} from './lib/googleSheets';
import {
  DEFAULT_ROLE_PERMISSIONS,
  DEFAULT_STATUS_DEFINITIONS,
  FIELD_LIMITS,
  getAccessibleCategoryIds,
  getDisplayKodeBarang,
  getOrderedRoleIds,
  getRoleMeta,
  isStatusTersediaOrStandby,
  isStatusWithReplacement,
  normalizeUserCategoryAccessMode,
  OperationType,
  requiresStatusDescription,
  resolveEffectiveCategoryPermissions,
  resolveEffectiveMenus,
  resolveEffectivePermissions,
  shouldClearStatusDescription,
  STATUS_COLOR_KEYS,
  STATUS_ICON_KEYS,
  type AdvancedSearchFilters,
  type AppMenuId,
  type CategoryCapabilityFlags,
  type CategorySchemaConfig,
  type InventoryCategoryRecord,
  type InventoryFormInput,
  type InventoryItem,
  type InventoryStatus,
  type InventoryStatusRecord,
  type PrimaryAdminAccount,
  type RolePermissionsConfig,
  type StatusColorKey,
  type StatusIconKey,
  type UserInvite,
  type UserProfile,
  type UserRole,
} from './types/inventory';
import {
  formatCustomFieldValue,
  getEffectiveCategorySchema,
} from './utils/categorySchemaConfig';
import { exportInventoryToCsvWithProgress } from './utils/csvExport';
import {
  buildCategoryDashboardWidgetId,
  CATEGORY_WIDGET_PREFIX,
  DEFAULT_DASHBOARD_LAYOUT,
  MAX_DYNAMIC_CATEGORY_DASHBOARD_WIDGETS,
  normalizeDashboardLayoutConfig,
  subscribeDashboardWidgetRegistry,
  syncDynamicDashboardWidgetsByPrefix,
  type DashboardLayoutConfig,
  type DashboardWidgetMeta,
} from './utils/dashboardLayout';
import {
  DEFAULT_SIDEBAR_LAYOUT,
  normalizeSidebarLayoutConfig,
  type SidebarLayoutConfig,
  type SidebarLayoutEntry,
} from './utils/sidebarLayout';
import { getItemImages } from './utils/imageUtils';
import {
  DEFAULT_LETTERHEAD_CONFIG,
  exportInventorySummaryToPdfWithProgress,
  exportMonthlyInventoryPdfWithProgress,
  normalizeLetterheadConfig,
  type CompanyLetterheadConfig,
} from './utils/pdfExport';
import {
  buildMonthlyInventorySummary,
  DEFAULT_MONTHLY_REPORT_SCHEDULE,
  getCurrentMonthKey,
  loadMonthlyReportSchedule,
  saveMonthlyReportSchedule,
  shouldAutoGenerateMonthlyPdf,
  type MonthlyReportScheduleConfig,
} from './utils/monthlyReport';
import {
  buildDynamicPrintStatusColumns,
  normalizeStatusKey,
} from './utils/statusPrint';
import {
  exportQrCodesZipWithProgress,
  type QrZipImageStyle,
} from './utils/qrZipExport';
import {
  buildActiveDeviceCategories,
  getDeviceCategoryById,
  isBuiltinDeviceCategorySlug,
  matchItemToDeviceCategory,
  requiresIdRadioForCategory,
  requiresKodeBarangForCategory,
  requiresNetworkSimForCategory,
  type DeviceCategoryId,
} from './utils/deviceCatalog';
import {
  handleTitleCaseCompositionEnd,
  handleTitleCaseInput,
  toTitleCase,
} from './utils/textCase';

const LETTERHEAD_STORAGE_KEY = 'inventa_pdf_letterhead_v1';

type NavView =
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
type StatusFilter = 'Semua' | InventoryStatus;
type SortField =
  | 'tanggal-desc'
  | 'tanggal-asc'
  | 'kode-asc'
  | 'kode-desc'
  | 'model-asc'
  | 'model-desc'
  | 'status';
type MatchMode = 'all' | 'any';
type TableDensity = 'comfortable' | 'compact';
type QrCardsLayout = 'grid' | 'list';

const QR_CARDS_LAYOUT_STORAGE_KEY = 'inventa_qr_cards_layout_v1';

const EMPTY_ADVANCED_FILTERS: AdvancedSearchFilters = {
  namaBarang: '',
  modelBarang: '',
  snBarang: '',
  pengguna: '',
  statusBarang: '',
};

type ActiveBarangCategory = 'all' | DeviceCategoryId;

const DEFAULT_DATABASE_SETTINGS_TAB = {
  tab: 'database' as const,
  tick: 1,
};

const VIEW_SLIDE_VARIANTS = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? 36 : -36,
  }),
  center: {
    opacity: 1,
    x: 0,
    transition: {
      x: { type: 'spring' as const, stiffness: 380, damping: 34, mass: 0.85 },
      opacity: { duration: 0.2, ease: 'easeOut' as const },
    },
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? -28 : 28,
    transition: {
      x: { duration: 0.16, ease: [0.4, 0, 1, 1] as const },
      opacity: { duration: 0.14, ease: 'easeIn' as const },
    },
  }),
};

const HEADER_SLIDE_VARIANTS = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? 16 : -16,
  }),
  center: {
    opacity: 1,
    x: 0,
    transition: {
      x: { type: 'spring' as const, stiffness: 420, damping: 36, mass: 0.8 },
      opacity: { duration: 0.18, ease: 'easeOut' as const },
    },
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? -12 : 12,
    transition: {
      duration: 0.13,
      ease: 'easeIn' as const,
    },
  }),
};

function getUserInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '—';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function App() {
  const {
    notifySuccess,
    notifyWarning,
    notifyError,
    soundEnabled,
    toggleSound,
  } = useNotification();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [allInvites, setAllInvites] = useState<UserInvite[]>([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [isDesignatedPrimaryAdmin, setIsDesignatedPrimaryAdmin] = useState(false);
  const [primaryAdmins, setPrimaryAdmins] = useState<PrimaryAdminAccount[]>([]);
  const [loadingPrimaryAdmins, setLoadingPrimaryAdmins] = useState(false);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const [rolePermissions, setRolePermissions] = useState<RolePermissionsConfig>(
    DEFAULT_ROLE_PERMISSIONS,
  );
  const [loadingRolePermissions, setLoadingRolePermissions] = useState(false);
  const [dashboardLayout, setDashboardLayout] = useState<DashboardLayoutConfig>(
    DEFAULT_DASHBOARD_LAYOUT,
  );
  const rawDashboardLayoutRef = useRef<unknown>(null);
  const [loadingDashboardLayout, setLoadingDashboardLayout] = useState(false);
  const [savingDashboardLayout, setSavingDashboardLayout] = useState(false);
  const [verificationTick, setVerificationTick] = useState(0);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [adminNotifikasiModalOpen, setAdminNotifikasiModalOpen] = useState(false);
  const [adminNotifikasiList, setAdminNotifikasiList] = useState<NotifikasiItem[]>([]);
  const [sessionSecurityConfig, setSessionSecurityConfig] =
    useState<SessionSecurityConfig>(DEFAULT_SESSION_SECURITY_CONFIG);
  const [loadingSessionSecurityConfig, setLoadingSessionSecurityConfig] =
    useState(true);
  const [idleCountdownSeconds, setIdleCountdownSeconds] = useState<number | null>(
    null,
  );
  const lastActiveTimestampRef = useRef<number>(Date.now());
  const lastActivityEventThrottleRef = useRef<number>(0);

  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [categoryRecords, setCategoryRecords] = useState<
    InventoryCategoryRecord[]
  >([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const autoSeededCategoriesRef = useRef<string | null>(null);

  const [statusRecords, setStatusRecords] = useState<InventoryStatusRecord[]>([]);
  const [loadingStatuses, setLoadingStatuses] = useState(true);
  const autoSeededStatusesRef = useRef<string | null>(null);
  const autoSeededPindahRef = useRef<string | null>(null);
  const autoSeededKembaliRef = useRef<string | null>(null);
  const resequencingStatusesRef = useRef(false);
  const attemptedStatusResequenceSigRef = useRef<string>('');

  const [sidebarLayout, setSidebarLayout] = useState<SidebarLayoutConfig>(
    DEFAULT_SIDEBAR_LAYOUT,
  );
  const [loadingSidebarLayout, setLoadingSidebarLayout] = useState(false);
  const [openSidebarGroups, setOpenSidebarGroups] = useState<
    Record<string, boolean>
  >({});
  const [sidebarMenuQuery, setSidebarMenuQuery] = useState('');
  const [activeMergedGroupId, setActiveMergedGroupId] = useState<string | null>(
    null,
  );
  const [tableActionItems, setTableActionItems] = useState<TableActionMenuItemConfig[]>(
    getTableActionsConfig,
  );
  const [tableActionsEditorOpen, setTableActionsEditorOpen] = useState(false);
  const [categorySchemas, setCategorySchemas] = useState<Record<string, CategorySchemaConfig>>({});
  const [schemaEditorOpen, setSchemaEditorOpen] = useState(false);
  const [schemaEditorCategoryId, setSchemaEditorCategoryId] = useState<string | undefined>(undefined);
  const [requestedSettingsTab, setRequestedSettingsTab] = useState<{
    tab: SettingsTab;
    tick: number;
  } | null>(null);
  const [currentSettingsTab, setCurrentSettingsTab] =
    useState<SettingsTab>('appearance');
  const [requestedCategorySlug, setRequestedCategorySlug] = useState<{
    slug: string;
    tick: number;
  } | null>(null);
  const [openPrimaryAdminRequest, setOpenPrimaryAdminRequest] = useState<{
    tick: number;
  } | null>(null);
  const [[activeView, slideDirection], setViewState] = useState<[NavView, number]>(['dashboard', 1]);
  const setActiveView = useCallback(
    (nextView: NavView) => {
      setViewState(([currentView]) => {
        if (currentView === nextView) return [currentView, 1];
        const order = sidebarLayout.items
          .filter((item) => item.kind !== 'group')
          .map((item) =>
            item.kind === 'custom' ? item.targetView ?? 'table' : item.id,
          );
        const prevIndex = order.indexOf(currentView);
        const nextIndex = order.indexOf(nextView);
        const direction =
          prevIndex !== -1 && nextIndex !== -1
            ? nextIndex > prevIndex
              ? 1
              : -1
            : 1;
        return [nextView, direction];
      });
    },
    [sidebarLayout.items],
  );

  const prevUserRef = useRef<User | null>(null);
  useEffect(() => {
    if (!prevUserRef.current && user) {
      setActiveView('dashboard');
    }
    prevUserRef.current = user;
  }, [user, setActiveView]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const openSettingsSubTab = useCallback(
    (tab: SettingsTab) => {
      const normalizedTab: SettingsTab = tab === 'approvals' ? 'levels' : tab;
      setCurrentSettingsTab(normalizedTab);
      setRequestedSettingsTab({ tab: normalizedTab, tick: Date.now() });
      setOpenSidebarGroups((prev) => ({
        ...prev,
        'settings-submenu': true,
      }));
      setActiveMergedGroupId(null);
      setActiveView('settings');
      setMobileMenuOpen(false);
    },
    [setActiveView],
  );
  const handleOpenAddPrimaryAdmin = useCallback(() => {
    const tick = Date.now();
    setOpenPrimaryAdminRequest({ tick });
    openSettingsSubTab('primary_admins');
  }, [openSettingsSubTab]);
  const handleConsumePrimaryAdminRequest = useCallback(() => {
    setOpenPrimaryAdminRequest(null);
  }, []);

  const copiedSnTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (copiedSnTimerRef.current !== null) {
        window.clearTimeout(copiedSnTimerRef.current);
      }
    };
  }, []);
  const handleManageCategoryPermissions = useCallback(
    (categorySlug: string) => {
      const tick = Date.now();
      setRequestedCategorySlug({ slug: categorySlug, tick });
      openSettingsSubTab('levels');
    },
    [openSettingsSubTab],
  );
  const [historyFilterItemId, setHistoryFilterItemId] = useState<string>('');
  const [mobileTableMode, setMobileTableMode] = useState<'table' | 'cards'>('table');
  const [showBackToTop, setShowBackToTop] = useState<boolean>(false);

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 350) {
        setShowBackToTop(true);
      } else {
        setShowBackToTop(false);
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const [printPaperSize, setPrintPaperSize] = useState<PrintPaperSize>('a4');

  const handlePrintWithPaperSize = (overrideSize?: PrintPaperSize) => {
    const targetSize = overrideSize ?? printPaperSize;
    document.body.className = document.body.className.replace(/print-size-\S+/g, '').trim();
    document.body.classList.add(`print-size-${targetSize}`);
    window.print();
  };
  const getViewportTier = (width: number) =>
    width < 768 ? 'mobile' : width < 1150 ? 'compact' : 'desktop';

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    typeof window !== 'undefined'
      ? window.innerWidth >= 768 && window.innerWidth < 1150
      : false,
  );
  const [selectedInputCategory, setSelectedInputCategory] =
    useState<DeviceCategoryId>('ht');
  const [activeBarangCategory, setActiveBarangCategory] =
    useState<ActiveBarangCategory>('all');
  const DARK_MODE_STORAGE_KEY = 'inventa_dark_mode_v1';
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(DARK_MODE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(DARK_MODE_STORAGE_KEY, String(darkMode));
      if (darkMode) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    } catch {
      // ignore
    }
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const channel = new BroadcastChannel('inventa_workspace_sync');
        channel.postMessage({ type: 'dark_mode_updated', payload: darkMode });
        channel.close();
      } catch {
        // ignore
      }
    }
  }, [darkMode]);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === DARK_MODE_STORAGE_KEY && e.newValue) {
        setDarkMode(e.newValue === 'true');
      }
    };
    window.addEventListener('storage', handleStorage);
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('inventa_workspace_sync');
        channel.onmessage = (event) => {
          if (event.data?.type === 'dark_mode_updated') {
            setDarkMode(Boolean(event.data.payload));
          }
        };
      } catch {
        channel = null;
      }
    }
    return () => {
      window.removeEventListener('storage', handleStorage);
      channel?.close();
    };
  }, []);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === TABLE_ACTIONS_CONFIG_STORAGE_KEY && e.newValue) {
        setTableActionItems(getTableActionsConfig());
      }
    };
    window.addEventListener('storage', handleStorage);
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('inventa_workspace_sync');
        channel.onmessage = (event) => {
          if (event.data?.type === 'table_actions_updated' && event.data?.payload) {
            setTableActionItems(getTableActionsConfig());
          }
        };
      } catch {
        channel = null;
      }
    }
    return () => {
      window.removeEventListener('storage', handleStorage);
      channel?.close();
    };
  }, []);
  const prevTierRef = useRef<'mobile' | 'compact' | 'desktop'>(
    typeof window !== 'undefined' ? getViewportTier(window.innerWidth) : 'desktop',
  );
  const checkDesktopHoverCapable = () => {
    if (typeof window === 'undefined') return false;
    const isDesktopWidth = getViewportTier(window.innerWidth) === 'desktop';
    const hasFineHoverPointer =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(hover: hover) and (pointer: fine)').matches
        : true;
    return isDesktopWidth && hasFineHoverPointer;
  };
  const [allowSettingsHover, setAllowSettingsHover] = useState<boolean>(
    checkDesktopHoverCapable,
  );
  const lastLetterheadJsonRef = useRef<string>('');

  const [searchQuery, setSearchQuery] = useState('');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [advancedFilters, setAdvancedFilters] = useState<AdvancedSearchFilters>(
    EMPTY_ADVANCED_FILTERS,
  );
  const [advancedMatchMode, setAdvancedMatchMode] = useState<MatchMode>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Semua');
  const [sortBy, setSortBy] = useState<SortField>('tanggal-desc');
  const [tableDensity, setTableDensity] = useState<TableDensity>('comfortable');
  const [qrCardsLayout, setQrCardsLayout] = useState<QrCardsLayout>(() => {
    try {
      const saved = localStorage.getItem(QR_CARDS_LAYOUT_STORAGE_KEY);
      if (saved === 'grid' || saved === 'list') return saved;
    } catch {
      // ignore
    }
    return 'grid';
  });

  const [qrCardsOrder, setQrCardsOrder] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('inventa_qr_cards_order_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);

  useEffect(() => {
    if (userProfile?.qrCardsOrder && Array.isArray(userProfile.qrCardsOrder)) {
      setQrCardsOrder(userProfile.qrCardsOrder);
    }
  }, [userProfile?.qrCardsOrder]);



  useEffect(() => {
    try {
      localStorage.setItem('inventa_qr_cards_order_v1', JSON.stringify(qrCardsOrder));
    } catch {
      // ignore
    }
  }, [qrCardsOrder]);

  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [formOpen, setFormOpen] = useState(false);
  const [excelImportConfig, setExcelImportConfig] = useState<{
    open: boolean;
    initialCategoryId: 'all' | DeviceCategoryId;
  }>({ open: false, initialCategoryId: 'all' });
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [formTemplateItem, setFormTemplateItem] =
    useState<InventoryModelTemplate | null>(null);
  const [qrDetailItemId, setQrDetailItemId] = useState<string | null>(null);
  const [imagePreviewItem, setImagePreviewItem] =
    useState<InventoryItem | null>(null);
  const [activePreviewImageIndex, setActivePreviewImageIndex] = useState(0);
  const [previewZoom, setPreviewZoom] = useState<number>(1);
  const [deleteTarget, setDeleteTarget] = useState<InventoryItem | null>(null);
  const [assignUseModalData, setAssignUseModalData] = useState<{
    item: InventoryItem;
    targetStatus: InventoryStatus;
  } | null>(null);
  const [statusDescModalData, setStatusDescModalData] = useState<{
    item: InventoryItem;
    targetStatus: InventoryStatus;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => {
    if (!imagePreviewItem) return;
    const previewImages = getItemImages(imagePreviewItem);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setImagePreviewItem(null);
        setPreviewZoom(1);
      } else if (previewImages.length > 1 && e.key === 'ArrowRight') {
        setActivePreviewImageIndex((prev) => (prev + 1) % previewImages.length);
        setPreviewZoom(1);
      } else if (previewImages.length > 1 && e.key === 'ArrowLeft') {
        setActivePreviewImageIndex(
          (prev) => (prev - 1 + previewImages.length) % previewImages.length,
        );
        setPreviewZoom(1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [imagePreviewItem]);

  useEffect(() => {
    if (!deleteTarget) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) {
        setDeleteTarget(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deleteTarget, deleting]);
  const [copiedSnId, setCopiedSnId] = useState<string | null>(null);
  const [recentlyCreatedSn, setRecentlyCreatedSn] = useState<string | null>(null);
  const [recentlyCreatedItemId, setRecentlyCreatedItemId] = useState<string | null>(null);
  useEffect(() => {
    if (!recentlyCreatedSn && !recentlyCreatedItemId) return;
    const timer = window.setTimeout(() => {
      setRecentlyCreatedSn(null);
      setRecentlyCreatedItemId(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [recentlyCreatedSn, recentlyCreatedItemId]);
  const [csvExportState, setCsvExportState] = useState<{
    active: boolean;
    progress: number;
    label: string;
  }>({
    active: false,
    progress: 0,
    label: '',
  });
  const [pdfExportState, setPdfExportState] = useState<{
    active: boolean;
    progress: number;
    label: string;
  }>({
    active: false,
    progress: 0,
    label: '',
  });
  const [qrZipStyle, setQrZipStyle] = useState<QrZipImageStyle>('label');
  const [zipExportState, setZipExportState] = useState<{
    active: boolean;
    progress: number;
    label: string;
  }>({
    active: false,
    progress: 0,
    label: '',
  });
  const [requestedPrintSubMode, setRequestedPrintSubMode] = useState<{
    mode: PrintViewSubMode;
    tick: number;
  }>({ mode: 'report', tick: 0 });
  const [monthlyReportSchedule, setMonthlyReportSchedule] =
    useState<MonthlyReportScheduleConfig>(DEFAULT_MONTHLY_REPORT_SCHEDULE);
  const autoMonthlyPdfTriggeredRef = useRef<string>('');
  const [letterheadConfig, setLetterheadConfig] =
    useState<CompanyLetterheadConfig>(() => {
      try {
        const raw = localStorage.getItem(LETTERHEAD_STORAGE_KEY);
        if (raw) {
          return normalizeLetterheadConfig({
            ...DEFAULT_LETTERHEAD_CONFIG,
            ...JSON.parse(raw),
          });
        }
      } catch {
        // ignore storage errors
      }
      return DEFAULT_LETTERHEAD_CONFIG;
    });
  const [loadingLetterheadConfig, setLoadingLetterheadConfig] = useState(true);

  useEffect(() => {
    document.body.className = document.body.className.replace(/print-size-\S+/g, '').trim();
    document.body.classList.add(`print-size-${printPaperSize}`);

    let pageStyle = document.getElementById('inventa-dynamic-page-css') as HTMLStyleElement | null;
    if (!pageStyle) {
      pageStyle = document.createElement('style');
      pageStyle.id = 'inventa-dynamic-page-css';
      document.head.appendChild(pageStyle);
    }

    const a4MarginCss =
      letterheadConfig.printMarginPreset === 'narrow'
        ? '6mm 8mm'
        : letterheadConfig.printMarginPreset === 'wide'
          ? '16mm 18mm'
          : '10mm 12mm';

    const pageRule =
      printPaperSize === 'thermal-58'
        ? '@page { size: 58mm auto; margin: 2mm; }'
        : printPaperSize === 'thermal-80'
          ? '@page { size: 80mm auto; margin: 3mm; }'
          : printPaperSize === 'a4-landscape'
            ? `@page { size: A4 landscape; margin: ${a4MarginCss}; }`
            : `@page { size: A4 portrait; margin: ${a4MarginCss}; }`;

    pageStyle.textContent = `@media print { ${pageRule} }`;
  }, [printPaperSize, letterheadConfig.printMarginPreset]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const updateHoverCapability = () => {
      setAllowSettingsHover(checkDesktopHoverCapable());
    };

    const handleResize = () => {
      updateHoverCapability();
      const nextTier = getViewportTier(window.innerWidth);
      if (nextTier !== prevTierRef.current) {
        prevTierRef.current = nextTier;
        if (nextTier === 'mobile') {
          setMobileMenuOpen(false);
        } else if (nextTier === 'compact') {
          setMobileMenuOpen(false);
          setSidebarCollapsed(true);
        } else {
          setMobileMenuOpen(false);
          setSidebarCollapsed(false);
        }
      }
    };

    updateHoverCapability();
    window.addEventListener('resize', handleResize);
    const hoverMediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(hover: hover) and (pointer: fine)')
        : null;
    if (hoverMediaQuery) {
      hoverMediaQuery.addEventListener?.('change', updateHoverCapability);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      hoverMediaQuery?.removeEventListener?.('change', updateHoverCapability);
    };
  }, []);

  useEffect(() => {
    const serialized = JSON.stringify(letterheadConfig);
    if (serialized === lastLetterheadJsonRef.current) return;
    lastLetterheadJsonRef.current = serialized;

    try {
      localStorage.setItem(LETTERHEAD_STORAGE_KEY, serialized);
    } catch {
      // ignore storage errors
    }

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const channel = new BroadcastChannel('inventa_workspace_sync');
        channel.postMessage({
          type: 'letterhead_updated',
          payload: letterheadConfig,
        });
        channel.close();
      } catch {
        // ignore BroadcastChannel errors
      }
    }
  }, [letterheadConfig]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const applyExternalConfig = (next: Partial<CompanyLetterheadConfig>) => {
      const merged = normalizeLetterheadConfig({
        ...DEFAULT_LETTERHEAD_CONFIG,
        ...next,
      });
      const serialized = JSON.stringify(merged);
      if (serialized === lastLetterheadJsonRef.current) return;
      lastLetterheadJsonRef.current = serialized;
      setLetterheadConfig(merged);
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== LETTERHEAD_STORAGE_KEY || !event.newValue) return;
      try {
        applyExternalConfig(JSON.parse(event.newValue));
      } catch {
        // ignore parse errors
      }
    };

    window.addEventListener('storage', handleStorage);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('inventa_workspace_sync');
        channel.onmessage = (event) => {
          if (
            event.data?.type === 'letterhead_updated' &&
            event.data?.payload
          ) {
            applyExternalConfig(event.data.payload);
          }
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      window.removeEventListener('storage', handleStorage);
      channel?.close();
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.removeItem('inventa_local_offline_admin');
    } catch {
      // ignore storage errors
    }
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      setPreviewRole(null);
      if (!currentUser) {
        setUserProfile(null);
        setAllUsers([]);
        setAllInvites([]);
        setIsDesignatedPrimaryAdmin(false);
        setPrimaryAdmins([]);
        setLoadingPrimaryAdmins(false);
        setOpenPrimaryAdminRequest(null);
        setRolePermissions(DEFAULT_ROLE_PERMISSIONS);
        setLoadingRolePermissions(false);
        setItems([]);
        setCategoryRecords([]);
        setStatusRecords([]);
        setLoadingData(false);
        setLoadingCategories(false);
        setLoadingStatuses(false);
        setSidebarLayout(DEFAULT_SIDEBAR_LAYOUT);
        setLoadingSidebarLayout(false);
        setActiveMergedGroupId(null);
        setSessionSecurityConfig(DEFAULT_SESSION_SECURITY_CONFIG);
        setLoadingSessionSecurityConfig(false);
        setIdleCountdownSeconds(null);
      }
    });
    return () => unsubscribe();
  }, []);

  const isEmailVerified = useMemo(() => {
    void verificationTick;
    return Boolean(user?.emailVerified);
  }, [user, verificationTick]);

  const isRootAdminAccount = useMemo(
    () => isBootstrappedAdminEmail(user?.email),
    [user],
  );
  const isBootstrappedAdminAccount = isRootAdminAccount || isDesignatedPrimaryAdmin;

  const realRole: UserRole = isBootstrappedAdminAccount
    ? 'admin'
    : (userProfile?.role ?? resolveInitialRoleForEmail(user?.email));
  const effectiveRole: UserRole =
    realRole === 'admin' && previewRole ? previewRole : realRole;
  const isPrimaryAdminActive = isBootstrappedAdminAccount && previewRole === null;

  const orderedRoleIds = useMemo(
    () => getOrderedRoleIds(rolePermissions),
    [rolePermissions],
  );

  useEffect(() => {
    if (previewRole && !orderedRoleIds.includes(previewRole)) {
      setPreviewRole(null);
    }
  }, [previewRole, orderedRoleIds]);

  useEffect(() => {
    if (!isPrimaryAdminActive && tableActionsEditorOpen) {
      setTableActionsEditorOpen(false);
    }
  }, [isPrimaryAdminActive, tableActionsEditorOpen]);

  const permissions = useMemo(
    () =>
      resolveEffectivePermissions(
        effectiveRole,
        rolePermissions,
        isPrimaryAdminActive,
      ),
    [effectiveRole, rolePermissions, isPrimaryAdminActive],
  );

  const allowedMenus = useMemo(
    () =>
      resolveEffectiveMenus(
        effectiveRole,
        rolePermissions,
        isPrimaryAdminActive,
      ),
    [effectiveRole, rolePermissions, isPrimaryAdminActive],
  );

  const effectiveTableActions = useMemo(
    () =>
      tableActionItems.filter((act) => {
        if (!act.visible) return false;
        if (act.id === 'edit' && !permissions.canEdit) return false;
        if (act.id === 'delete' && !permissions.canDelete) return false;
        return true;
      }),
    [tableActionItems, permissions.canEdit, permissions.canDelete],
  );

  const activeCategories = useMemo(
    () => buildActiveDeviceCategories(categoryRecords),
    [categoryRecords],
  );

  const isRestrictedCategoryMode =
    !isPrimaryAdminActive &&
    normalizeUserCategoryAccessMode(userProfile?.categoryAccessMode) === 'restricted';

  const getCategoryPermissions = useCallback(
    (categorySlug: string | null | undefined): CategoryCapabilityFlags =>
      resolveEffectiveCategoryPermissions({
        role: effectiveRole,
        rolePermissions,
        userProfile,
        categorySlug,
        isPrimaryAdminActive,
      }),
    [effectiveRole, rolePermissions, userProfile, isPrimaryAdminActive],
  );

  const getItemPermissions = useCallback(
    (item: InventoryItem | null | undefined): CategoryCapabilityFlags => {
      if (!item) {
        return {
          canView: false,
          canCreate: false,
          canEdit: false,
          canChangeStatus: false,
          canDelete: false,
          canExport: false,
        };
      }
      if (!isRestrictedCategoryMode) {
        return {
          canView: permissions.canView,
          canCreate: permissions.canCreate,
          canEdit: permissions.canEdit,
          canChangeStatus: permissions.canChangeStatus,
          canDelete: permissions.canDelete,
          canExport: permissions.canExport,
        };
      }
      const catId = matchItemToDeviceCategory(item, activeCategories);
      return getCategoryPermissions(catId);
    },
    [isRestrictedCategoryMode, permissions, activeCategories, getCategoryPermissions],
  );

  const viewableCategoryIds = useMemo(
    () =>
      getAccessibleCategoryIds({
        activeCategoryIds: activeCategories.map((c) => c.id),
        capability: 'canView',
        role: effectiveRole,
        rolePermissions,
        userProfile,
        isPrimaryAdminActive,
      }),
    [activeCategories, effectiveRole, rolePermissions, userProfile, isPrimaryAdminActive],
  );

  const creatableCategoryIds = useMemo(
    () =>
      getAccessibleCategoryIds({
        activeCategoryIds: activeCategories.map((c) => c.id),
        capability: 'canCreate',
        role: effectiveRole,
        rolePermissions,
        userProfile,
        isPrimaryAdminActive,
      }),
    [activeCategories, effectiveRole, rolePermissions, userProfile, isPrimaryAdminActive],
  );

  const viewableCategories = useMemo(() => {
    if (!isRestrictedCategoryMode) return activeCategories;
    const allowed = new Set(viewableCategoryIds);
    return activeCategories.filter((c) => allowed.has(c.id));
  }, [isRestrictedCategoryMode, activeCategories, viewableCategoryIds]);

  const viewableCategoryRecords = useMemo(() => {
    if (!isRestrictedCategoryMode) return categoryRecords;
    const allowed = new Set(viewableCategoryIds);
    return categoryRecords.filter((rec) =>
      allowed.has(rec.slug.trim().toLowerCase()),
    );
  }, [isRestrictedCategoryMode, categoryRecords, viewableCategoryIds]);

  const activeReplacementUsageMap = useMemo(() => {
    const map = new Map<
      string,
      Array<{
        hostItem: InventoryItem;
        hostId: string;
        hostSn: string;
        hostStatus: string;
        hostNama: string;
        hostModel: string;
        hostPengguna?: string;
        hostLokasi?: string;
        hostTanggal?: string;
      }>
    >();
    for (const item of items) {
      const isReplacementActive =
        isStatusWithReplacement(item.statusBarang) &&
        item.penggantiAda !== false;
      if (isReplacementActive) {
        const pSn = (item.snPengganti || '').trim().toLowerCase();
        const hostSn = (item.snBarang || '').trim();
        if (pSn && pSn !== hostSn.toLowerCase()) {
          const list = map.get(pSn) || [];
          list.push({
            hostItem: item,
            hostId: item.id,
            hostSn: hostSn || '—',
            hostStatus: item.statusBarang,
            hostNama: item.namaBarang,
            hostModel: item.modelBarang,
            hostPengguna: item.pengguna,
            hostLokasi: item.lokasiBarang,
            hostTanggal: item.tanggal,
          });
          map.set(pSn, list);
        }
      }
    }
    return map;
  }, [items]);

  const visibleItems = useMemo(() => {
    if (!isRestrictedCategoryMode) return items;
    return items.filter((item) => getItemPermissions(item).canView);
  }, [items, isRestrictedCategoryMode, getItemPermissions]);

  const exportableVisibleItems = useMemo(() => {
    if (!permissions.canExport) return [];
    if (!isRestrictedCategoryMode) return visibleItems;
    return visibleItems.filter((item) => getItemPermissions(item).canExport);
  }, [permissions.canExport, isRestrictedCategoryMode, visibleItems, getItemPermissions]);

  useEffect(() => {
    const activeCustomCategories = categoryRecords
      .filter((rec) => rec.aktif && !isBuiltinDeviceCategorySlug(rec.slug))
      .sort(
        (a, b) =>
          a.urutan - b.urutan ||
          a.namaKategori.localeCompare(b.namaKategori, 'id'),
      )
      .slice(0, MAX_DYNAMIC_CATEGORY_DASHBOARD_WIDGETS);

    const usedIds = new Set<string>();
    let previousAnchor = 'device-categories';
    const dynamicWidgets: DashboardWidgetMeta[] = [];

    for (const rec of activeCustomCategories) {
      const widgetId = buildCategoryDashboardWidgetId(rec.slug);
      if (usedIds.has(widgetId)) continue;
      usedIds.add(widgetId);
      const cleanDesc = rec.keterangan.trim();
      dynamicWidgets.push({
        id: widgetId,
        title: `Kategori: ${rec.namaKategori}`,
        description: cleanDesc
          ? `${cleanDesc} (Kode: ${rec.kodeKategori})`
          : `Ringkasan unit, status operasional, dan daftar terbaru kategori ${rec.namaKategori} (${rec.kodeKategori}).`,
        defaultSpan: 'half',
        defaultVisible: true,
        category: 'ringkasan',
        insertAfter: previousAnchor,
      });
      previousAnchor = widgetId;
    }

    syncDynamicDashboardWidgetsByPrefix(CATEGORY_WIDGET_PREFIX, dynamicWidgets);
  }, [categoryRecords]);

  useEffect(() => {
    const preferredIds = isRestrictedCategoryMode
      ? creatableCategoryIds.length > 0
        ? creatableCategoryIds
        : viewableCategoryIds
      : activeCategories.map((c) => c.id);

    if (
      preferredIds.length > 0 &&
      !preferredIds.includes(selectedInputCategory)
    ) {
      setSelectedInputCategory(preferredIds[0]);
    }
  }, [
    isRestrictedCategoryMode,
    creatableCategoryIds,
    viewableCategoryIds,
    activeCategories,
    selectedInputCategory,
  ]);

  useEffect(() => {
    if (
      activeBarangCategory !== 'all' &&
      !viewableCategories.some((c) => c.id === activeBarangCategory)
    ) {
      setActiveBarangCategory('all');
    }
  }, [viewableCategories, activeBarangCategory]);

  const [appMenuControls, setAppMenuControls] = useState<AppMenuControlsConfig>(
    DEFAULT_APP_MENU_CONTROLS,
  );
  const [loadingAppMenuControls, setLoadingAppMenuControls] = useState(true);

  const isSidebarEntryAllowed = useCallback(
    (entry: SidebarLayoutEntry): boolean => {
      if (!entry.visible || entry.kind === 'group') return false;
      if (entry.kind === 'system' && entry.id === 'database') return false;
      if (entry.kind === 'custom') {
        if (entry.openCreateModal && !appMenuControls.showInputQuickAddButton) {
          return false;
        }
        const customTarget = entry.targetView ?? 'table';
        if (
          customTarget === 'input-barang' &&
          entry.categorySlug &&
          !appMenuControls.showInputSubmenus
        ) {
          return false;
        }
        if (
          customTarget === 'table' &&
          entry.categorySlug &&
          !appMenuControls.showTableSubmenus
        ) {
          return false;
        }
        if (isRestrictedCategoryMode && entry.categorySlug) {
          const catPerms = getCategoryPermissions(entry.categorySlug);
          if (entry.openCreateModal && !catPerms.canCreate) {
            return false;
          }
          if (
            customTarget === 'input-barang' &&
            !catPerms.canCreate &&
            !catPerms.canView
          ) {
            return false;
          }
          if (customTarget === 'table' && !catPerms.canView) {
            return false;
          }
        }
      }
      const target =
        entry.kind === 'custom'
          ? entry.targetView ?? 'table'
          : (entry.id as AppMenuId);
      return Boolean(allowedMenus[target]);
    },
    [
      allowedMenus,
      effectiveRole,
      isPrimaryAdminActive,
      appMenuControls.showInputQuickAddButton,
      appMenuControls.showInputSubmenus,
      appMenuControls.showTableSubmenus,
      isRestrictedCategoryMode,
      getCategoryPermissions,
    ],
  );

  const isSettingsAdmin =
    isPrimaryAdminActive ||
    (effectiveRole === 'admin' && permissions.canManageUsers);
  const isSettingsPrimaryAdmin = isPrimaryAdminActive;

  const settingsSubMenus = useMemo(() => {
    type SettingsSubMenuItem = {
      id: SettingsTab;
      label: string;
      iconName: string;
      count?: number;
      highlightCount?: boolean;
    };
    const pendingApprovalsCount = allUsers.filter(
      (u) => !u.isActive && !isBootstrappedAdminEmail(u.email),
    ).length;
    const primaryAdminCount =
      BOOTSTRAPPED_ADMIN_EMAILS.length +
      primaryAdmins.filter((a) => !isBootstrappedAdminEmail(a.email)).length;
    const unreadNotifCount = adminNotifikasiList.filter((n) => !n.dibaca).length;

    const list: SettingsSubMenuItem[] = [
      {
        id: 'appearance',
        label: 'Tampilan & Sidebar',
        iconName: 'SlidersHorizontal',
      },
      {
        id: 'page_loading',
        label: 'Layar Pemuatan',
        iconName: 'Loader2',
      },
      ...(isSettingsAdmin && isSettingsPrimaryAdmin
        ? [
            {
              id: 'dashboard' as const,
              label: 'Tata Letak Dashboard',
              iconName: 'LayoutGrid',
            },
            {
              id: 'menu_controls' as const,
              label: 'Otoritas Menu & Fitur',
              iconName: 'Check',
            },
            {
              id: 'print_report' as const,
              label: 'Laporan & Cetak',
              iconName: 'FileSpreadsheet',
            },
          ]
        : []),
      ...(isSettingsAdmin
        ? [
            {
              id: 'locations' as const,
              label: 'Master Lokasi',
              iconName: 'MapPin',
            },
            {
              id: 'database' as const,
              label: 'Backup & Database',
              iconName: 'Database',
            },
          ]
        : []),
      {
        id: 'password',
        label: 'Edit Kata Sandi',
        iconName: 'KeyRound',
      },
      ...(isSettingsAdmin
        ? [
            {
              id: 'levels' as const,
              label: 'Pengguna & Level',
              iconName: 'Shield',
              count:
                pendingApprovalsCount > 0
                  ? pendingApprovalsCount
                  : allUsers.length,
              highlightCount: pendingApprovalsCount > 0,
            },
          ]
        : []),
      ...(isSettingsAdmin && isSettingsPrimaryAdmin
        ? [
            {
              id: 'primary_admins' as const,
              label: 'Admin Utama',
              iconName: 'ShieldPlus',
              count: primaryAdminCount,
            },
            {
              id: 'session_security' as const,
              label: 'Auto-Logout & Sesi',
              iconName: 'Clock',
            },
          ]
        : []),
      ...(isSettingsAdmin
        ? [
            {
              id: 'admin_notifications' as const,
              label: 'Notifikasi & Log',
              iconName: 'Bell',
              count: unreadNotifCount,
              highlightCount: unreadNotifCount > 0,
            },
          ]
        : []),
    ];
    return list;
  }, [
    isSettingsAdmin,
    isSettingsPrimaryAdmin,
    allUsers,
    primaryAdmins,
    adminNotifikasiList,
  ]);

  const isSettingsSubmenuVisibleInDesktopSidebar = useMemo(() => {
    if (sidebarCollapsed) return false;
    const settingsEntry = sidebarLayout.items.find(
      (entry) => entry.kind === 'system' && entry.id === 'settings',
    );
    if (!settingsEntry || !isSidebarEntryAllowed(settingsEntry)) return false;

    const normalizedQuery = sidebarMenuQuery.trim().toLowerCase();
    const isFilteringMenu = normalizedQuery.length > 0;

    if (isFilteringMenu) {
      const parentMatches = settingsEntry.label
        .toLowerCase()
        .includes(normalizedQuery);
      const anySubMatches = settingsSubMenus.some((sub) =>
        sub.label.toLowerCase().includes(normalizedQuery),
      );
      if (!parentMatches && !anySubMatches) return false;
    }

    if (settingsEntry.parentId) {
      const parentGroup = sidebarLayout.items.find(
        (entry) => entry.kind === 'group' && entry.id === settingsEntry.parentId,
      );
      if (
        !parentGroup ||
        !parentGroup.visible ||
        parentGroup.groupDisplayMode === 'tabs'
      ) {
        return false;
      }
      const isParentGroupOpen = isFilteringMenu
        ? true
        : (openSidebarGroups[parentGroup.id] ?? true);
      if (!isParentGroupOpen) return false;
    }

    return isFilteringMenu
      ? true
      : (openSidebarGroups['settings-submenu'] ?? false);
  }, [
    sidebarCollapsed,
    sidebarLayout.items,
    isSidebarEntryAllowed,
    sidebarMenuQuery,
    settingsSubMenus,
    openSidebarGroups,
  ]);

  const defaultLandingView = useMemo<NavView>(() => {
    const groupVisibility = new Map(
      sidebarLayout.items
        .filter((item) => item.kind === 'group')
        .map((item) => [item.id, item.visible]),
    );
    const firstVisible = sidebarLayout.items.find((entry) => {
      if (entry.kind === 'group') return false;
      if (entry.parentId && !groupVisibility.get(entry.parentId)) return false;
      return isSidebarEntryAllowed(entry);
    });
    if (firstVisible) {
      return (
        firstVisible.kind === 'custom'
          ? firstVisible.targetView ?? 'table'
          : firstVisible.id
      ) as NavView;
    }
    const firstAllowed = sidebarLayout.items.find((entry) => {
      if (entry.kind === 'group') return false;
      const target =
        entry.kind === 'custom'
          ? entry.targetView ?? 'table'
          : (entry.id as AppMenuId);
      return Boolean(allowedMenus[target]);
    });
    if (firstAllowed) {
      return (
        firstAllowed.kind === 'custom'
          ? firstAllowed.targetView ?? 'table'
          : firstAllowed.id
      ) as NavView;
    }
    return 'settings';
  }, [sidebarLayout.items, isSidebarEntryAllowed, allowedMenus]);

  const [isSwitchingCategory, setIsSwitchingCategory] = useState(false);
  const prevCategoryRef = useRef(activeBarangCategory);
  useEffect(() => {
    if (prevCategoryRef.current !== activeBarangCategory) {
      prevCategoryRef.current = activeBarangCategory;
      setIsSwitchingCategory(true);
      const timer = window.setTimeout(() => {
        setIsSwitchingCategory(false);
      }, 350);
      return () => window.clearTimeout(timer);
    }
  }, [activeBarangCategory]);

  const handleSelectBarangCategoryTable = useCallback(
    (categoryId: ActiveBarangCategory) => {
      if (
        categoryId !== 'all' &&
        isRestrictedCategoryMode &&
        !getCategoryPermissions(categoryId).canView
      ) {
        notifyError(
          'Izin Kategori Ditolak',
          'Akun Anda tidak memiliki izin melihat kategori barang ini.',
        );
        return;
      }
      setActiveBarangCategory(categoryId);
      setActiveView('table');
      setCurrentPage(1);
      setMobileMenuOpen(false);
    },
    [isRestrictedCategoryMode, getCategoryPermissions, notifyError, setActiveView],
  );

  const handleOpenTambahBarang = useCallback(
    (targetCategory?: DeviceCategoryId | null) => {
      if (!permissions.canCreate) return;
      if (isRestrictedCategoryMode) {
        if (targetCategory && !getCategoryPermissions(targetCategory).canCreate) {
          const blockedMeta = getDeviceCategoryById(targetCategory, activeCategories);
          notifyError(
            'Izin Kategori Ditolak',
            `Akun Anda tidak memiliki izin menambah barang di kategori ${blockedMeta.shortTitle}.`,
          );
          return;
        }
        if (creatableCategoryIds.length === 0) {
          notifyError(
            'Izin Kategori Ditolak',
            'Akun Anda belum memiliki izin Tambah Barang pada kategori mana pun.',
          );
          return;
        }
      }

      const fallbackCategoryId = isRestrictedCategoryMode
        ? creatableCategoryIds[0]
        : null;

      let resolvedMeta = targetCategory
        ? getDeviceCategoryById(targetCategory, activeCategories)
        : activeView === 'input-barang'
          ? getDeviceCategoryById(selectedInputCategory, activeCategories)
          : activeView === 'table' && activeBarangCategory !== 'all'
            ? getDeviceCategoryById(activeBarangCategory, activeCategories)
            : null;

      if (
        isRestrictedCategoryMode &&
        resolvedMeta &&
        !getCategoryPermissions(resolvedMeta.id).canCreate
      ) {
        resolvedMeta = fallbackCategoryId
          ? getDeviceCategoryById(fallbackCategoryId, activeCategories)
          : null;
      }

      setEditingItem(null);

      if (resolvedMeta) {
        setSelectedInputCategory(resolvedMeta.id);
        if (!isRestrictedCategoryMode || getCategoryPermissions(resolvedMeta.id).canView) {
          setActiveBarangCategory(resolvedMeta.id);
        }
        setFormTemplateItem({
          namaBarang: resolvedMeta.defaultNamaBarang,
          modelBarang: '',
          statusBarang: 'Tersedia',
          isCategoryPreset: true,
          categoryId: resolvedMeta.id,
        });
      } else {
        setFormTemplateItem(null);
      }

      setFormOpen(true);
      setMobileMenuOpen(false);
    },
    [
      permissions.canCreate,
      isRestrictedCategoryMode,
      getCategoryPermissions,
      creatableCategoryIds,
      activeCategories,
      activeView,
      activeBarangCategory,
      selectedInputCategory,
      notifyError,
    ],
  );

  const handleOpenExcelImport = useCallback(
    (targetCategory?: ActiveBarangCategory | null) => {
      if (!permissions.canCreate) return;
      if (isRestrictedCategoryMode) {
        if (
          targetCategory &&
          targetCategory !== 'all' &&
          !getCategoryPermissions(targetCategory).canCreate
        ) {
          const blockedMeta = getDeviceCategoryById(targetCategory, activeCategories);
          notifyError(
            'Izin Kategori Ditolak',
            `Akun Anda tidak memiliki izin mengimpor barang ke kategori ${blockedMeta.shortTitle}.`,
          );
          return;
        }
        if (creatableCategoryIds.length === 0) {
          notifyError(
            'Izin Kategori Ditolak',
            'Akun Anda belum memiliki izin Tambah / Impor Barang pada kategori mana pun.',
          );
          return;
        }
      }

      const resolvedCategory: 'all' | DeviceCategoryId =
        targetCategory && targetCategory !== 'all'
          ? targetCategory
          : activeView === 'table' && activeBarangCategory !== 'all'
            ? activeBarangCategory
            : isRestrictedCategoryMode && creatableCategoryIds.length === 1
              ? creatableCategoryIds[0]
              : 'all';

      setExcelImportConfig({
        open: true,
        initialCategoryId: resolvedCategory,
      });
      setMobileMenuOpen(false);
    },
    [
      permissions.canCreate,
      isRestrictedCategoryMode,
      getCategoryPermissions,
      creatableCategoryIds,
      activeCategories,
      activeView,
      activeBarangCategory,
      notifyError,
    ],
  );

  const executeSidebarEntryNavigation = useCallback(
    (entry: SidebarLayoutEntry, mergedGroupId: string | null = null) => {
      const target: NavView =
        entry.kind === 'custom'
          ? ((entry.targetView ?? 'table') as NavView)
          : (entry.id as NavView);

      setActiveMergedGroupId(mergedGroupId);

      if (target === 'database') {
        openSettingsSubTab('database');
        return;
      }

      if (target === 'settings') {
        setOpenSidebarGroups((prev) => ({
          ...prev,
          'settings-submenu': true,
        }));
      }

      if (target === 'history') {
        setHistoryFilterItemId('');
      }

      if (entry.kind === 'custom') {
        if (entry.openCreateModal && permissions.canCreate) {
          handleOpenTambahBarang(entry.categorySlug || null);
          return;
        }
        if (entry.categorySlug) {
          if (target === 'input-barang') {
            setSelectedInputCategory(entry.categorySlug);
          } else if (target === 'table') {
            if (
              isRestrictedCategoryMode &&
              !getCategoryPermissions(entry.categorySlug).canView
            ) {
              notifyError(
                'Izin Kategori Ditolak',
                'Akun Anda tidak memiliki izin melihat kategori barang ini.',
              );
              return;
            }
            setActiveBarangCategory(entry.categorySlug);
            setCurrentPage(1);
          }
        } else if (target === 'table') {
          setActiveBarangCategory('all');
        }
      } else if (target === 'table') {
        setActiveBarangCategory('all');
      }

      setActiveView(target);
      setMobileMenuOpen(false);
    },
    [
      permissions.canCreate,
      handleOpenTambahBarang,
      openSettingsSubTab,
      setActiveView,
      isRestrictedCategoryMode,
      getCategoryPermissions,
      notifyError,
    ],
  );

  useEffect(() => {
    if (!authReady || !user || !isEmailVerified) return;

    void ensureUserProfile(user).catch((err) => {
      notifyError(
        'Gagal Memuat Profil',
        err instanceof Error ? err.message : 'Gagal memuat profil pengguna.',
      );
    });

    const profileLoadedRef = { current: false };
    const unsubscribe = subscribeToUserProfile(
      user.uid,
      user.email,
      (profile) => {
        if (profile !== null) {
          profileLoadedRef.current = true;
          setUserProfile(profile);
        } else {
          setUserProfile(null);
          if (profileLoadedRef.current && user.email && !isBootstrappedAdminEmail(user.email)) {
            void signOutAccount()
              .then(() => {
                notifyWarning(
                  'Akun Dihapus',
                  'Akun Anda telah dihapus oleh Administrator. Anda telah dikeluarkan dari aplikasi.',
                );
              })
              .catch(() => {
                // ignore sign-out error on deleted account
              });
          }
        }
      },
    );

    return () => unsubscribe();
  }, [authReady, user, isEmailVerified, notifyError, notifyWarning]);

  useEffect(() => {
    if (!authReady || !user || !isEmailVerified) {
      setLoadingRolePermissions(false);
      return;
    }

    setLoadingRolePermissions(true);
    const unsubscribe = subscribeToRolePermissions(
      (config) => {
        setRolePermissions(config);
        setLoadingRolePermissions(false);
      },
      () => {
        setLoadingRolePermissions(false);
      },
    );

    return () => unsubscribe();
  }, [authReady, user, isEmailVerified]);

  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !isEmailVerified ||
      (!isBootstrappedAdminAccount && (!userProfile || !userProfile.isActive))
    ) {
      rawDashboardLayoutRef.current = null;
      setDashboardLayout(DEFAULT_DASHBOARD_LAYOUT);
      setLoadingDashboardLayout(false);
      return;
    }

    setLoadingDashboardLayout(true);
    const unsubscribe = subscribeToDashboardLayout(
      (config, rawData) => {
        rawDashboardLayoutRef.current = rawData ?? null;
        setDashboardLayout(config);
        setLoadingDashboardLayout(false);
      },
      () => {
        setLoadingDashboardLayout(false);
      },
    );

    return () => unsubscribe();
  }, [authReady, user, isEmailVerified, isBootstrappedAdminAccount, userProfile]);

  useEffect(() => {
    return subscribeDashboardWidgetRegistry(() => {
      setDashboardLayout((prev) =>
        normalizeDashboardLayoutConfig(rawDashboardLayoutRef.current ?? prev),
      );
    });
  }, []);

  const handleSaveDashboardLayout = useCallback(
    async (next: DashboardLayoutConfig) => {
      if (!isPrimaryAdminActive) {
        const err = new Error(
          'Hanya Admin Utama yang memiliki otoritas mengatur data dan tata letak Dashboard.',
        );
        notifyError('Akses Ditolak', err.message);
        throw Object.assign(err, { _alreadyNotified: true });
      }
      const normalized = normalizeDashboardLayoutConfig(next);
      rawDashboardLayoutRef.current = normalized;
      setDashboardLayout(normalized);
      setSavingDashboardLayout(true);
      try {
        await saveDashboardLayout(normalized);
      } catch (err) {
        notifyError(
          'Gagal Menyimpan Tata Letak Dashboard',
          err instanceof Error
            ? err.message
            : 'Terjadi kendala saat menyimpan tata letak dashboard.',
        );
        if (err && typeof err === 'object') {
          Object.assign(err, { _alreadyNotified: true });
        }
        throw err;
      } finally {
        setSavingDashboardLayout(false);
      }
    },
    [isPrimaryAdminActive, notifyError],
  );

  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !isEmailVerified ||
      (!isBootstrappedAdminAccount && (!userProfile || !userProfile.isActive))
    ) {
      setSidebarLayout(DEFAULT_SIDEBAR_LAYOUT);
      setLoadingSidebarLayout(false);
      return;
    }

    setLoadingSidebarLayout(true);
    const unsubscribe = subscribeToSidebarLayout(
      (config) => {
        setSidebarLayout(config);
        setLoadingSidebarLayout(false);
      },
      () => {
        setLoadingSidebarLayout(false);
      },
    );

    return () => unsubscribe();
  }, [authReady, user, isEmailVerified, isBootstrappedAdminAccount, userProfile]);

  const handleSaveSidebarLayout = useCallback(
    async (next: SidebarLayoutConfig) => {
      if (!isPrimaryAdminActive) {
        const err = new Error(
          'Hanya Admin Utama yang memiliki otoritas mengatur struktur menu Sidebar.',
        );
        notifyError('Akses Ditolak', err.message);
        throw Object.assign(err, { _alreadyNotified: true });
      }
      const normalized = normalizeSidebarLayoutConfig(next);
      setSidebarLayout(normalized);
      try {
        await saveSidebarLayout(normalized);
      } catch (err) {
        notifyError(
          'Gagal Menyimpan Struktur Sidebar',
          err instanceof Error
            ? err.message
            : 'Terjadi kendala saat menyimpan pengaturan menu sidebar.',
        );
        if (err && typeof err === 'object') {
          Object.assign(err, { _alreadyNotified: true });
        }
        throw err;
      }
    },
    [isPrimaryAdminActive, notifyError],
  );

  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !isEmailVerified ||
      (!isBootstrappedAdminAccount && (!userProfile || !userProfile.isActive))
    ) {
      setAppMenuControls(DEFAULT_APP_MENU_CONTROLS);
      setLoadingAppMenuControls(false);
      return;
    }

    setLoadingAppMenuControls(true);
    const unsubscribe = subscribeToAppMenuControls(
      (config) => {
        setAppMenuControls(config);
        setLoadingAppMenuControls(false);
      },
      () => {
        setLoadingAppMenuControls(false);
      },
    );

    return () => unsubscribe();
  }, [authReady, user, isEmailVerified, isBootstrappedAdminAccount, userProfile]);

  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !isEmailVerified ||
      (!isBootstrappedAdminAccount && (!userProfile || !userProfile.isActive))
    ) {
      setCategorySchemas({});
      return;
    }

    const unsubscribe = subscribeToCategorySchemas(
      (schemas) => {
        setCategorySchemas(schemas);
      },
      () => {
        // Fallback cache ditangani oleh subscriber
      },
    );

    return () => unsubscribe();
  }, [authReady, user, isEmailVerified, isBootstrappedAdminAccount, userProfile]);

  const handleSaveAppMenuControls = useCallback(
    async (next: AppMenuControlsConfig) => {
      if (!isPrimaryAdminActive) {
        const err = new Error(
          'Hanya Admin Utama yang memiliki otoritas mengatur menu dan fitur aplikasi.',
        );
        notifyError('Akses Ditolak', err.message);
        throw Object.assign(err, { _alreadyNotified: true });
      }
      const normalized = normalizeAppMenuControlsConfig(next);
      setAppMenuControls(normalized);
      try {
        await saveAppMenuControls(normalized);
        notifySuccess(
          'Setelan Menu Disimpan',
          'Otoritas menu dan fitur global berhasil diperbarui di server.',
        );
      } catch (err) {
        notifyError(
          'Gagal Menyimpan Setelan Menu',
          err instanceof Error ? err.message : 'Terjadi kendala saat menyimpan.',
        );
        if (err && typeof err === 'object') {
          Object.assign(err, { _alreadyNotified: true });
        }
        throw err;
      }
    },
    [isPrimaryAdminActive, notifyError, notifySuccess],
  );

  useEffect(() => {
    if (
      !loadingAppMenuControls &&
      appMenuControls?.tableActionItems &&
      Array.isArray(appMenuControls.tableActionItems)
    ) {
      const normalized = normalizeTableActionsConfig(appMenuControls.tableActionItems);
      setTableActionItems(normalized);
      if (JSON.stringify(normalized) !== JSON.stringify(getTableActionsConfig())) {
        saveTableActionsConfig(normalized);
      }
    }
  }, [loadingAppMenuControls, appMenuControls?.tableActionItems]);

  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !isEmailVerified ||
      (!isBootstrappedAdminAccount && (!userProfile || !userProfile.isActive))
    ) {
      setLoadingLetterheadConfig(false);
      return;
    }

    setLoadingLetterheadConfig(true);
    const unsubscribe = subscribeToLetterheadConfig(
      (config, exists) => {
        if (exists) {
          const normalized = normalizeLetterheadConfig(config);
          const serialized = JSON.stringify(normalized);
          if (serialized !== lastLetterheadJsonRef.current) {
            lastLetterheadJsonRef.current = serialized;
            try {
              localStorage.setItem(LETTERHEAD_STORAGE_KEY, serialized);
            } catch {
              // ignore storage errors
            }
            setLetterheadConfig(normalized);
          }
        }
        setLoadingLetterheadConfig(false);
      },
      () => {
        setLoadingLetterheadConfig(false);
      },
    );

    return () => unsubscribe();
  }, [authReady, user, isEmailVerified, isBootstrappedAdminAccount, userProfile]);

  const handleSaveLetterheadConfig = useCallback(
    async (next: CompanyLetterheadConfig) => {
      if (!isPrimaryAdminActive) {
        const err = new Error(
          'Hanya Admin Utama yang memiliki otoritas menyimpan format cetak & laporan global.',
        );
        notifyError('Akses Ditolak', err.message);
        throw Object.assign(err, { _alreadyNotified: true });
      }
      const normalized = normalizeLetterheadConfig(next);
      try {
        await saveLetterheadConfigToFirestore(normalized);
        const serialized = JSON.stringify(normalized);
        lastLetterheadJsonRef.current = serialized;
        try {
          localStorage.setItem(LETTERHEAD_STORAGE_KEY, serialized);
        } catch {
          // ignore storage errors
        }
        setLetterheadConfig(normalized);
        notifySuccess(
          'Format Cetak & Laporan Disimpan',
          'Pengaturan kop surat, kolom laporan, dan penandatangan berhasil disimpan ke server untuk seluruh pengguna.',
        );
      } catch (err) {
        notifyError(
          'Gagal Menyimpan Format Cetak',
          err instanceof Error
            ? err.message
            : 'Terjadi kendala saat menyimpan pengaturan cetak & laporan ke server.',
        );
        if (err && typeof err === 'object') {
          Object.assign(err, { _alreadyNotified: true });
        }
        throw err;
      }
    },
    [isPrimaryAdminActive, notifyError, notifySuccess],
  );

  const handleUpdateTableActions = useCallback(
    async (next: TableActionMenuItemConfig[]) => {
      if (!isPrimaryAdminActive) {
        const err = new Error(
          'Hanya Admin Utama yang memiliki otoritas mengatur tombol menu kolom Aksi tabel.',
        );
        notifyError('Akses Ditolak', err.message);
        throw err;
      }
      const normalized = saveTableActionsConfig(next);
      setTableActionItems(normalized);
      const nextControls = normalizeAppMenuControlsConfig({
        ...appMenuControls,
        tableActionItems: normalized,
      });
      setAppMenuControls(nextControls);
      try {
        await saveAppMenuControls(nextControls);
      } catch (err) {
        notifyError(
          'Gagal Sinkronisasi Tombol Aksi',
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan konfigurasi tombol aksi tabel ke server.',
        );
        throw err;
      }
    },
    [isPrimaryAdminActive, appMenuControls, notifyError],
  );

  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !isEmailVerified ||
      (!isBootstrappedAdminAccount && (!userProfile || !userProfile.isActive))
    ) {
      setSessionSecurityConfig(DEFAULT_SESSION_SECURITY_CONFIG);
      setLoadingSessionSecurityConfig(false);
      return;
    }

    setLoadingSessionSecurityConfig(true);
    const unsubscribe = subscribeToSessionSecurityConfig(
      (config) => {
        setSessionSecurityConfig(config);
        setLoadingSessionSecurityConfig(false);
      },
      () => {
        setLoadingSessionSecurityConfig(false);
      },
    );

    return () => unsubscribe();
  }, [authReady, user, isEmailVerified, isBootstrappedAdminAccount, userProfile]);

  const handleSaveSessionSecurityConfig = useCallback(
    async (next: SessionSecurityConfig) => {
      if (!isPrimaryAdminActive) {
        const err = new Error(
          'Hanya Admin Utama yang memiliki otoritas mengatur keamanan sesi dan auto-logout.',
        );
        notifyError('Akses Ditolak', err.message);
        throw err;
      }
      const normalized = normalizeSessionSecurityConfig(next);
      setSessionSecurityConfig(normalized);
      try {
        await saveSessionSecurityConfig(normalized);
        notifySuccess(
          'Pengaturan Auto-Logout Disimpan',
          `Batas waktu inaktivitas berhasil disetel ke ${normalized.idleTimeoutMinutes} menit.`,
        );
      } catch (err) {
        notifyError(
          'Gagal Menyimpan Pengaturan Sesi',
          err instanceof Error ? err.message : 'Terjadi kendala saat menyimpan.',
        );
        throw err;
      }
    },
    [isPrimaryAdminActive, notifyError, notifySuccess],
  );

  const [currentDeviceFormFactor, setCurrentDeviceFormFactor] = useState<
    'mobile' | 'tablet' | 'desktop'
  >(() => {
    if (typeof window === 'undefined') return 'desktop';
    const width = window.innerWidth;
    const isTouchOnly =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(hover: none) and (pointer: coarse)').matches;
    if (width < 768) return 'mobile';
    if (width < 1150 || isTouchOnly) return 'tablet';
    return 'desktop';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const computeDeviceFormFactor = (): 'mobile' | 'tablet' | 'desktop' => {
      const width = window.innerWidth;
      const isTouchOnly =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(hover: none) and (pointer: coarse)').matches;
      if (width < 768) return 'mobile';
      if (width < 1150 || isTouchOnly) return 'tablet';
      return 'desktop';
    };
    const handleResize = () => {
      setCurrentDeviceFormFactor(computeDeviceFormFactor());
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(hover: none) and (pointer: coarse)')
        : null;
    if (mq && typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleResize);
    }
    return () => {
      window.removeEventListener('resize', handleResize);
      if (mq && typeof mq.removeEventListener === 'function') {
        mq.removeEventListener('change', handleResize);
      }
    };
  }, []);

  const isAutoLogoutActiveOnDevice = useMemo(() => {
    if (!user || !sessionSecurityConfig.autoLogoutEnabled) return false;
    if (currentDeviceFormFactor === 'mobile' && sessionSecurityConfig.applyOnMobile) return true;
    if (currentDeviceFormFactor === 'tablet' && sessionSecurityConfig.applyOnTablet) return true;
    if (currentDeviceFormFactor === 'desktop' && sessionSecurityConfig.applyOnDesktop) return true;
    return false;
  }, [user, sessionSecurityConfig, currentDeviceFormFactor]);

  const LAST_ACTIVITY_KEY = 'inventa_last_user_activity_ts';

  const resetIdleTimer = useCallback(() => {
    const now = Date.now();
    lastActiveTimestampRef.current = now;
    try {
      localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
    } catch {
      // ignore
    }
    setIdleCountdownSeconds(null);
  }, []);

  const handleAutoLogout = useCallback(async () => {
    const timeoutMinutes = sessionSecurityConfig.idleTimeoutMinutes;
    setIdleCountdownSeconds(null);
    try {
      setItems([]);
      setUser(null);
      setUserProfile(null);
      setAllUsers([]);
      setAllInvites([]);
      setCategoryRecords([]);
      setStatusRecords([]);
      setLoadingData(false);
      setLoadingCategories(false);
      setLoadingStatuses(false);
      setRolePermissions(DEFAULT_ROLE_PERMISSIONS);
      setLoadingRolePermissions(false);
      setSidebarLayout(DEFAULT_SIDEBAR_LAYOUT);
      setLoadingSidebarLayout(false);
      setActiveMergedGroupId(null);

      await signOutAccount();
      notifyWarning(
        'Sesi Berakhir (Auto-Logout)',
        `Anda telah keluar otomatis dari aplikasi karena tidak ada aktivitas selama ${timeoutMinutes} menit. Silakan masuk kembali.`,
        { sound: 'warning' },
      );
    } catch {
      // ignore
    }
  }, [sessionSecurityConfig.idleTimeoutMinutes, notifyWarning]);

  useEffect(() => {
    if (!authReady || !user || !isAutoLogoutActiveOnDevice) {
      setIdleCountdownSeconds(null);
      return;
    }

    const now = Date.now();
    lastActiveTimestampRef.current = now;
    try {
      localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
    } catch {
      // ignore
    }

    const handleUserActivity = () => {
      const currentTime = Date.now();
      if (currentTime - lastActivityEventThrottleRef.current > 1000) {
        lastActivityEventThrottleRef.current = currentTime;
        lastActiveTimestampRef.current = currentTime;
        try {
          localStorage.setItem(LAST_ACTIVITY_KEY, String(currentTime));
        } catch {
          // ignore
        }
        setIdleCountdownSeconds((prev) => (prev !== null ? null : prev));
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === LAST_ACTIVITY_KEY && e.newValue) {
        const remoteTime = Number(e.newValue);
        if (Number.isFinite(remoteTime) && remoteTime > lastActiveTimestampRef.current) {
          lastActiveTimestampRef.current = remoteTime;
          setIdleCountdownSeconds(null);
        }
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const currentTime = Date.now();
        const timeoutMs = sessionSecurityConfig.idleTimeoutMinutes * 60 * 1000;
        let effectiveLastActive = lastActiveTimestampRef.current;
        try {
          const stored = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
          if (Number.isFinite(stored) && stored > effectiveLastActive) {
            effectiveLastActive = stored;
            lastActiveTimestampRef.current = stored;
          }
        } catch {
          // ignore
        }
        if (currentTime - effectiveLastActive >= timeoutMs) {
          void handleAutoLogout();
        } else {
          handleUserActivity();
        }
      }
    };

    const events: (keyof WindowEventMap)[] = [
      'pointerdown',
      'mousemove',
      'keydown',
      'touchstart',
      'scroll',
      'click',
    ];

    events.forEach((evt) => {
      window.addEventListener(evt, handleUserActivity, { passive: true });
    });
    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const intervalTimer = window.setInterval(() => {
      if (
        csvExportState.active ||
        pdfExportState.active ||
        zipExportState.active ||
        seeding
      ) {
        lastActiveTimestampRef.current = Date.now();
        return;
      }

      let effectiveLastActive = lastActiveTimestampRef.current;
      try {
        const stored = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
        if (Number.isFinite(stored) && stored > effectiveLastActive) {
          effectiveLastActive = stored;
          lastActiveTimestampRef.current = stored;
        }
      } catch {
        // ignore
      }

      const currentTime = Date.now();
      const elapsedMs = currentTime - effectiveLastActive;
      const timeoutMs = sessionSecurityConfig.idleTimeoutMinutes * 60 * 1000;
      const remainingSec = Math.max(0, Math.ceil((timeoutMs - elapsedMs) / 1000));

      if (remainingSec <= 0) {
        window.clearInterval(intervalTimer);
        void handleAutoLogout();
        return;
      }

      if (sessionSecurityConfig.showCountdownWarning && remainingSec <= 30) {
        setIdleCountdownSeconds(remainingSec);
      } else {
        setIdleCountdownSeconds((prev) => (prev !== null ? null : prev));
      }
    }, 1000);

    return () => {
      events.forEach((evt) => {
        window.removeEventListener(evt, handleUserActivity);
      });
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(intervalTimer);
    };
  }, [
    authReady,
    user,
    isAutoLogoutActiveOnDevice,
    sessionSecurityConfig.idleTimeoutMinutes,
    sessionSecurityConfig.showCountdownWarning,
    csvExportState.active,
    pdfExportState.active,
    zipExportState.active,
    seeding,
    handleAutoLogout,
  ]);

  const [backupSchedule, setBackupSchedule] = useState<BackupScheduleConfig>(
    () => loadCachedBackupSchedule(),
  );
  const [loadingBackupSchedule, setLoadingBackupSchedule] = useState(true);
  const [backupClockTick, setBackupClockTick] = useState(0);
  const scheduledBackupRunningRef = useRef(false);
  const dueBackupNotifiedKeyRef = useRef<string>('');

  useEffect(() => {
    if (!authReady || !user || !isEmailVerified) {
      setMonthlyReportSchedule(DEFAULT_MONTHLY_REPORT_SCHEDULE);
      return;
    }
    setMonthlyReportSchedule(loadMonthlyReportSchedule(user.uid));
  }, [authReady, user, isEmailVerified]);

  const handleChangeMonthlySchedule = useCallback(
    (next: MonthlyReportScheduleConfig) => {
      if (!user) return;
      const saved = saveMonthlyReportSchedule(user.uid, next);
      setMonthlyReportSchedule(saved);
    },
    [user],
  );

  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !isEmailVerified ||
      (!isBootstrappedAdminAccount && (!userProfile || !userProfile.isActive))
    ) {
      setBackupSchedule(DEFAULT_BACKUP_SCHEDULE);
      setLoadingBackupSchedule(false);
      return;
    }

    setLoadingBackupSchedule(true);
    const unsubscribe = subscribeToBackupSchedule(
      (config) => {
        setBackupSchedule(config);
        setLoadingBackupSchedule(false);
      },
      () => {
        setLoadingBackupSchedule(false);
      },
    );

    return () => unsubscribe();
  }, [authReady, user, isEmailVerified, isBootstrappedAdminAccount, userProfile]);

  useEffect(() => {
    if (!authReady || !user || !isEmailVerified) return;
    const timer = window.setInterval(() => {
      setBackupClockTick((tick) => tick + 1);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [authReady, user, isEmailVerified]);

  const canAccessDatabaseMenu =
    isPrimaryAdminActive ||
    (effectiveRole === 'admin' && permissions.canManageUsers);

  const handleSaveBackupSchedule = useCallback(
    async (next: BackupScheduleConfig) => {
      const saved = await saveBackupScheduleConfig(next);
      setBackupSchedule(saved);
    },
    [],
  );

  const handleRecordBackupComplete = useCallback(
    async (meta: {
      fileName: string;
      totalItems: number;
      totalHistory: number;
    }) => {
      const updated = await recordCompletedDatabaseBackup({
        currentConfig: backupSchedule,
        fileName: meta.fileName,
        totalItems: meta.totalItems,
        totalHistory: meta.totalHistory,
      });
      setBackupSchedule(updated);
    },
    [backupSchedule],
  );

  const handleOpenDatabaseBackup = useCallback(() => {
    openSettingsSubTab('database');
  }, [openSettingsSubTab]);

  const backupOverdueInfo = useMemo(() => {
    void backupClockTick;
    return evaluateBackupOverdue(backupSchedule.lastBackupAt, items);
  }, [backupSchedule.lastBackupAt, items, backupClockTick]);

  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !isEmailVerified ||
      loadingData ||
      loadingBackupSchedule ||
      !canAccessDatabaseMenu ||
      !backupOverdueInfo.isOverdue
    ) {
      return;
    }

    const todayYmd = getTodayLocalYmd();
    if (getOverdueAutoNotifiedDay(user.uid) === todayYmd) {
      return;
    }

    setOverdueAutoNotifiedDay(user.uid, todayYmd);
    const ageLabel =
      backupOverdueInfo.daysSinceLastBackup !== null
        ? `${backupOverdueInfo.daysSinceLastBackup} hari yang lalu`
        : `lebih dari ${BACKUP_OVERDUE_THRESHOLD_DAYS} hari`;

    notifyWarning(
      `Pengingat Backup Database (> ${BACKUP_OVERDUE_THRESHOLD_DAYS} Hari)`,
      backupOverdueInfo.reason === 'last_backup_older_than_7_days'
        ? `Backup JSON terakhir dilakukan ${ageLabel} (${formatBackupDateTimeId(backupSchedule.lastBackupAt)}). Segera unduh cadangan terbaru di menu Database.`
        : `Belum ada backup JSON tercatat, sementara data inventaris sudah berusia ${ageLabel}. Segera buat cadangan JSON di menu Database.`,
      {
        confirmLabel: 'Mengerti',
        secondaryAction: {
          label: 'Buka Menu Database',
          onClick: handleOpenDatabaseBackup,
        },
      },
    );
  }, [
    authReady,
    user,
    isEmailVerified,
    loadingData,
    loadingBackupSchedule,
    canAccessDatabaseMenu,
    backupOverdueInfo,
    backupSchedule.lastBackupAt,
    handleOpenDatabaseBackup,
    notifyWarning,
  ]);

  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !isEmailVerified ||
      loadingData ||
      loadingBackupSchedule ||
      (!isBootstrappedAdminAccount && realRole !== 'admin') ||
      !appMenuControls.dbAllowBackup ||
      !backupSchedule.enabled ||
      !backupSchedule.nextBackupAt
    ) {
      return;
    }

    const dueMs = Date.parse(backupSchedule.nextBackupAt);
    if (Number.isNaN(dueMs) || Date.now() < dueMs) {
      return;
    }

    if (
      scheduledBackupRunningRef.current ||
      dueBackupNotifiedKeyRef.current === backupSchedule.nextBackupAt
    ) {
      return;
    }

    dueBackupNotifiedKeyRef.current = backupSchedule.nextBackupAt;

    if (!backupSchedule.autoDownloadWhenDue) {
      notifyWarning(
        'Jadwal Backup Database Telah Tiba',
        `Jadwal cadangan JSON (${formatBackupDateTimeId(backupSchedule.nextBackupAt)}) sudah jatuh tempo. Buka menu Database untuk mengunduh file JSON.`,
        {
          confirmLabel: 'Nanti',
          secondaryAction: {
            label: 'Buka Menu Database',
            onClick: handleOpenDatabaseBackup,
          },
        },
      );
      return;
    }

    scheduledBackupRunningRef.current = true;
    void (async () => {
      try {
        const payload = await createDatabaseBackup(items);
        const fileName = downloadBackupJsonFile(payload, 'inventa-scheduled-backup');
        const updated = await recordCompletedDatabaseBackup({
          currentConfig: backupSchedule,
          fileName,
          totalItems: payload.stats.totalItems,
          totalHistory: payload.stats.totalHistory,
        });
        setBackupSchedule(updated);
        notifySuccess(
          'Backup Terjadwal Otomatis Diunduh',
          `Cadangan JSON terjadwal "${fileName}" (${payload.stats.totalItems} barang & ${payload.stats.totalHistory} entri riwayat) berhasil diunduh.`,
        );
      } catch (err) {
        notifyError(
          'Backup Terjadwal Gagal',
          err instanceof Error
            ? err.message
            : 'Gagal menjalankan backup JSON terjadwal otomatis.',
        );
      } finally {
        scheduledBackupRunningRef.current = false;
      }
    })();
  }, [
    authReady,
    user,
    isEmailVerified,
    loadingData,
    loadingBackupSchedule,
    isBootstrappedAdminAccount,
    realRole,
    appMenuControls.dbAllowBackup,
    backupSchedule,
    backupClockTick,
    items,
    handleOpenDatabaseBackup,
    notifyError,
    notifySuccess,
    notifyWarning,
  ]);

  useEffect(() => {
    if (!authReady || !user || !isEmailVerified || !user.email) {
      setIsDesignatedPrimaryAdmin(false);
      return;
    }

    const unsubscribe = subscribeToOwnPrimaryAdminStatus(user.email, (active) => {
      setIsDesignatedPrimaryAdmin(active);
    });

    return () => unsubscribe();
  }, [authReady, user, isEmailVerified]);

  useEffect(() => {
    const canListUsers =
      authReady &&
      Boolean(user) &&
      isEmailVerified &&
      (isBootstrappedAdminAccount ||
        (realRole === 'admin' && Boolean(userProfile?.isActive)));

    if (!canListUsers) {
      setAllUsers([]);
      setLoadingUsers(false);
      return;
    }

    setLoadingUsers(true);
    const unsubscribeUsers = subscribeToAllUsers(
      (list) => {
        setAllUsers(list);
        setLoadingUsers(false);
      },
      () => {
        setLoadingUsers(false);
      },
    );

    return () => {
      unsubscribeUsers();
    };
  }, [
    authReady,
    user,
    isEmailVerified,
    isBootstrappedAdminAccount,
    realRole,
    userProfile,
  ]);

  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !isEmailVerified ||
      !isBootstrappedAdminAccount ||
      realRole !== 'admin'
    ) {
      setAllInvites([]);
      setPrimaryAdmins([]);
      setLoadingInvites(false);
      setLoadingPrimaryAdmins(false);
      return;
    }

    setLoadingInvites(true);
    setLoadingPrimaryAdmins(true);

    const unsubscribeInvites = subscribeToUserInvites(
      (list) => {
        setAllInvites(list);
        setLoadingInvites(false);
      },
      () => {
        setLoadingInvites(false);
      },
    );

    const unsubscribePrimaryAdmins = subscribeToPrimaryAdmins(
      (list) => {
        setPrimaryAdmins(list);
        setLoadingPrimaryAdmins(false);
      },
      () => {
        setLoadingPrimaryAdmins(false);
      },
    );

    return () => {
      unsubscribeInvites();
      unsubscribePrimaryAdmins();
    };
  }, [authReady, user, isEmailVerified, isBootstrappedAdminAccount, realRole]);

  useEffect(() => {
    if (!allowedMenus[activeView as AppMenuId]) {
      if (defaultLandingView !== activeView) {
        setActiveView(defaultLandingView);
      }
    }
  }, [activeView, allowedMenus, defaultLandingView, setActiveView]);

  useEffect(() => {
    if (!authReady || !user || !isEmailVerified || !auth.currentUser) return;
    if (!isBootstrappedAdminAccount && (!userProfile || !userProfile.isActive)) {
      if (userProfile && !userProfile.isActive) {
        setItems([]);
        setLoadingData(false);
      }
      return;
    }

    const realPermissions = resolveEffectivePermissions(
      realRole,
      rolePermissions,
      isBootstrappedAdminAccount,
    );
    if (!isBootstrappedAdminAccount) {
      if (loadingRolePermissions) return;
      if (!realPermissions.canView) {
        setItems([]);
        setLoadingData(false);
        return;
      }
    }

    setLoadingData(true);
    const q = query(collection(db, INVENTORY_COLLECTION));

    const unsubscribe = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snapshot) => {
        const rawLoaded: InventoryItem[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          const parsedGambarList = Array.isArray(d.gambarList)
            ? d.gambarList
                .map((g) => String(g ?? '').trim())
                .filter(Boolean)
                .slice(0, FIELD_LIMITS.maxImagesPerItem)
            : undefined;
          const primaryGambar =
            String(d.gambar ?? '').trim() || parsedGambarList?.[0] || '';
          const parsedStatusBarang =
            typeof d.statusBarang === 'string' &&
            d.statusBarang.trim().length > 0 &&
            d.statusBarang.trim().length <= FIELD_LIMITS.statusNamaMax
              ? d.statusBarang.trim()
              : 'Tersedia';
          return {
            id: docSnap.id,
            ownerId: String(d.ownerId ?? ''),
            namaBarang: String(d.namaBarang ?? '').trim(),
            modelBarang: String(d.modelBarang ?? '').trim(),
            ...(typeof d.kodeBarang === 'string' &&
            d.kodeBarang.trim()
              ? { kodeBarang: d.kodeBarang.trim() }
              : {}),
            snBarang: String(d.snBarang ?? '').trim(),
            ...(typeof d.ipAddress === 'string' && d.ipAddress.trim()
              ? { ipAddress: d.ipAddress.trim() }
              : {}),
            ...(typeof d.noSimCard === 'string' && d.noSimCard.trim()
              ? { noSimCard: d.noSimCard.trim() }
              : {}),
            ...(typeof d.idRadio === 'string' && d.idRadio.trim()
              ? { idRadio: d.idRadio.trim() }
              : {}),
            statusBarang: parsedStatusBarang,
            pengguna: (() => {
              const rawPengguna = String(d.pengguna ?? '').trim();
              if (
                isStatusTersediaOrStandby(parsedStatusBarang) &&
                rawPengguna.toLowerCase() === 'barang standby'
              ) {
                return '';
              }
              return rawPengguna;
            })(),
            ...(typeof d.lokasiBarang === 'string' && d.lokasiBarang.trim()
              ? { lokasiBarang: d.lokasiBarang.trim() }
              : {}),
            gambar: primaryGambar,
            ...(parsedGambarList && parsedGambarList.length > 0
              ? { gambarList: parsedGambarList }
              : {}),
            qrcode: String(d.qrcode ?? '').trim(),
            tanggal: String(d.tanggal ?? '').trim(),
            ...(typeof d.keterangan === 'string' && d.keterangan.trim()
              ? { keterangan: d.keterangan.trim() }
              : {}),
            ...(typeof d.penggantiAda === 'boolean'
              ? { penggantiAda: d.penggantiAda }
              : {}),
            ...(typeof d.snPengganti === 'string' && d.snPengganti.trim()
              ? { snPengganti: d.snPengganti.trim() }
              : {}),
            jumlahBarang: typeof d.jumlahBarang === 'number' ? d.jumlahBarang : 1,
            minStok: typeof d.minStok === 'number' ? d.minStok : 1,
            allowedForUserMovement: Boolean(d.allowedForUserMovement),
            ...(d.customAttributes &&
            typeof d.customAttributes === 'object' &&
            !Array.isArray(d.customAttributes)
              ? { customAttributes: d.customAttributes as Record<string, unknown> }
              : {}),
            ...(typeof d.lastStatusChangedBy === 'string'
              ? { lastStatusChangedBy: d.lastStatusChangedBy }
              : {}),
            ...(typeof d.lastStatusChangedByEmail === 'string'
              ? { lastStatusChangedByEmail: d.lastStatusChangedByEmail }
              : {}),
            ...(typeof d.lastStatusChangedByUid === 'string'
              ? { lastStatusChangedByUid: d.lastStatusChangedByUid }
              : {}),
            ...(typeof d.lastStatusChangedAt === 'string'
              ? { lastStatusChangedAt: d.lastStatusChangedAt }
              : {}),
            ...(typeof d.lastActionBy === 'string'
              ? { lastActionBy: d.lastActionBy }
              : {}),
            ...(typeof d.lastActionByEmail === 'string'
              ? { lastActionByEmail: d.lastActionByEmail }
              : {}),
            ...(typeof d.lastActionLabel === 'string'
              ? { lastActionLabel: d.lastActionLabel }
              : {}),
            createdAt: d.createdAt ?? null,
            updatedAt: d.updatedAt ?? null,
          };
        });

        // Strict Deduplication by Document ID & Unique Serial Number
        const idMap = new Map<string, InventoryItem>();
        for (const item of rawLoaded) {
          if (!item.id) continue;
          idMap.set(item.id, item);
        }

        const snMap = new Map<string, InventoryItem>();
        for (const item of idMap.values()) {
          const snKey = item.snBarang.trim().toLowerCase();
          if (snKey) {
            const existing = snMap.get(snKey);
            if (!existing) {
              snMap.set(snKey, item);
            } else {
              const existingStamp =
                (existing.updatedAt as { seconds?: number })?.seconds ??
                (existing.createdAt as { seconds?: number })?.seconds ??
                0;
              const currentStamp =
                (item.updatedAt as { seconds?: number })?.seconds ??
                (item.createdAt as { seconds?: number })?.seconds ??
                0;
              if (currentStamp >= existingStamp) {
                snMap.set(snKey, item);
              }
            }
          } else {
            snMap.set(item.id, item);
          }
        }

        const loaded = Array.from(snMap.values());
        setItems(loaded);
        setLoadingData(false);
      },
      (error) => {
        setLoadingData(false);
        if (!auth.currentUser) return;
        logFirestoreError(error, OperationType.LIST, INVENTORY_COLLECTION);
      },
    );

    return () => unsubscribe();
  }, [authReady, user, isEmailVerified, isBootstrappedAdminAccount, userProfile, realRole, rolePermissions, loadingRolePermissions]);

  useEffect(() => {
    if (!authReady || !user || !isEmailVerified || !auth.currentUser) return;
    if (!isBootstrappedAdminAccount && (!userProfile || !userProfile.isActive)) {
      if (userProfile && !userProfile.isActive) {
        setStatusRecords([]);
        setLoadingStatuses(false);
      }
      return;
    }

    const realPermissions = resolveEffectivePermissions(
      realRole,
      rolePermissions,
      isBootstrappedAdminAccount,
    );
    if (!isBootstrappedAdminAccount) {
      if (loadingRolePermissions) return;
      if (!realPermissions.canView) {
        setStatusRecords([]);
        setLoadingStatuses(false);
        return;
      }
    }

    setLoadingStatuses(true);
    const q = query(collection(db, STATUSES_COLLECTION));

    const canSeedStatuses = realPermissions.canCreate;

    const unsubscribe = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snapshot) => {
        const statusMap = new Map<string, InventoryStatusRecord>();
        for (const docSnap of snapshot.docs) {
          const d = docSnap.data();
          const cleanNama = String(d.namaStatus ?? '').trim();
          if (!cleanNama) continue;
          const statusKey = cleanNama.toLowerCase();
          if (statusMap.has(statusKey)) continue;

          const rawColor = String(d.warna ?? 'slate') as StatusColorKey;
          const rawIcon = String(d.ikon ?? 'Tag') as StatusIconKey;
          statusMap.set(statusKey, {
            id: docSnap.id,
            ownerId: String(d.ownerId ?? ''),
            namaStatus: cleanNama,
            kodeStatus: String(d.kodeStatus ?? '').trim(),
            warna: STATUS_COLOR_KEYS.includes(rawColor) ? rawColor : 'slate',
            ikon: STATUS_ICON_KEYS.includes(rawIcon) ? rawIcon : 'Tag',
            keterangan: String(d.keterangan ?? ''),
            urutan:
              typeof d.urutan === 'number' && Number.isFinite(d.urutan)
                ? d.urutan
                : 0,
            aktif: typeof d.aktif === 'boolean' ? d.aktif : true,
            createdAt: d.createdAt ?? null,
            updatedAt: d.updatedAt ?? null,
          });
        }

        const loaded = Array.from(statusMap.values()).sort(
          (a, b) =>
            a.urutan - b.urutan ||
            a.namaStatus.localeCompare(b.namaStatus, 'id'),
        );

        setStatusRecords(loaded);
        setLoadingStatuses(false);

        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {
          return;
        }

        const rawDocIds = snapshot.docs.map((d) => d.id);

        if (
          loaded.length === 0 &&
          canSeedStatuses &&
          autoSeededStatusesRef.current !== user.uid
        ) {
          const seededFlagKey = `inventa_statuses_seeded_v1_${user.uid}`;
          let alreadySeeded = false;
          try {
            alreadySeeded = Boolean(localStorage.getItem(seededFlagKey));
          } catch {
            alreadySeeded = false;
          }
          if (!alreadySeeded) {
            autoSeededStatusesRef.current = user.uid;
            autoSeededPindahRef.current = user.uid;
            autoSeededKembaliRef.current = user.uid;
            try {
              localStorage.setItem(seededFlagKey, '1');
              localStorage.setItem(`inventa_status_pindah_seeded_v1_${user.uid}`, '1');
              localStorage.setItem(`inventa_status_kembali_seeded_v1_${user.uid}`, '1');
            } catch {
              // ignore storage errors
            }
            void seedDefaultInventoryStatuses(user.uid, loaded, undefined, rawDocIds).catch((err) => {
              console.warn('Auto-seed status default dilewati:', err);
            });
          }
        } else {
          const slugsToAutoSeed: string[] = [];

          if (
            loaded.length > 0 &&
            canSeedStatuses &&
            autoSeededPindahRef.current !== user.uid &&
            !loaded.some(
              (s) =>
                s.namaStatus.trim().toLowerCase() === 'pindah' ||
                s.kodeStatus.trim().toLowerCase() === 'pnd',
            )
          ) {
            const pindahSeededKey = `inventa_status_pindah_seeded_v1_${user.uid}`;
            let alreadySeededPindah = false;
            try {
              alreadySeededPindah = Boolean(localStorage.getItem(pindahSeededKey));
            } catch {
              alreadySeededPindah = false;
            }
            if (!alreadySeededPindah) {
              autoSeededPindahRef.current = user.uid;
              try {
                localStorage.setItem(pindahSeededKey, '1');
              } catch {
                // ignore storage errors
              }
              slugsToAutoSeed.push('pindah');
            }
          }

          if (
            loaded.length > 0 &&
            canSeedStatuses &&
            autoSeededKembaliRef.current !== user.uid &&
            !loaded.some(
              (s) =>
                s.namaStatus.trim().toLowerCase() === 'kembali' ||
                s.kodeStatus.trim().toLowerCase() === 'kmb',
            )
          ) {
            const kembaliSeededKey = `inventa_status_kembali_seeded_v1_${user.uid}`;
            let alreadySeededKembali = false;
            try {
              alreadySeededKembali = Boolean(localStorage.getItem(kembaliSeededKey));
            } catch {
              alreadySeededKembali = false;
            }
            if (!alreadySeededKembali) {
              autoSeededKembaliRef.current = user.uid;
              try {
                localStorage.setItem(kembaliSeededKey, '1');
              } catch {
                // ignore storage errors
              }
              slugsToAutoSeed.push('kembali');
            }
          }

          if (slugsToAutoSeed.length > 0) {
            void seedDefaultInventoryStatuses(user.uid, loaded, slugsToAutoSeed, rawDocIds).catch((err) => {
              console.warn('Auto-seed status default tambahan dilewati:', err);
            });
          } else if (
            loaded.length > 0 &&
            realPermissions.canEdit &&
            !resequencingStatusesRef.current &&
            loaded.some((s, idx) => s.urutan !== idx + 1)
          ) {
            const seqSig = `${user.uid}:${loaded.map((s) => `${s.id}:${s.urutan}`).join(',')}`;
            if (attemptedStatusResequenceSigRef.current !== seqSig) {
              attemptedStatusResequenceSigRef.current = seqSig;
              resequencingStatusesRef.current = true;
              void resequenceInventoryStatuses(loaded)
                .catch((err) => {
                  console.warn('Auto-normalisasi no urutan status dilewati:', err);
                })
                .finally(() => {
                  resequencingStatusesRef.current = false;
                });
            }
          }
        }
      },
      (error) => {
        setLoadingStatuses(false);
        if (!auth.currentUser) return;
        logFirestoreError(error, OperationType.LIST, STATUSES_COLLECTION);
      },
    );

    return () => unsubscribe();
  }, [authReady, user, isEmailVerified, isBootstrappedAdminAccount, realRole, rolePermissions, loadingRolePermissions, userProfile]);

  useEffect(() => {
    if (!authReady || !user || !isEmailVerified || !auth.currentUser) return;
    if (!isBootstrappedAdminAccount && (!userProfile || !userProfile.isActive)) {
      if (userProfile && !userProfile.isActive) {
        setCategoryRecords([]);
        setLoadingCategories(false);
      }
      return;
    }

    const realPermissions = resolveEffectivePermissions(
      realRole,
      rolePermissions,
      isBootstrappedAdminAccount,
    );
    if (!isBootstrappedAdminAccount) {
      if (loadingRolePermissions) return;
      if (!realPermissions.canView) {
        setCategoryRecords([]);
        setLoadingCategories(false);
        return;
      }
    }

    setLoadingCategories(true);
    const q = query(collection(db, CATEGORIES_COLLECTION));

    const canSeedCategories = realPermissions.canCreate;

    const unsubscribe = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snapshot) => {
        const categoryMap = new Map<string, InventoryCategoryRecord>();
        for (const docSnap of snapshot.docs) {
          const d = docSnap.data();
          const cleanNama = String(d.namaKategori ?? '').trim();
          const cleanSlug = String(d.slug ?? '').trim().toLowerCase();
          if (!cleanNama || !cleanSlug) continue;
          const key = `${cleanSlug}:${cleanNama.toLowerCase()}`;
          if (categoryMap.has(key)) continue;

          const rawColor = String(d.warna ?? 'blue') as StatusColorKey;
          const rawIcon = String(d.ikon ?? 'Tag') as StatusIconKey;
          categoryMap.set(key, {
            id: docSnap.id,
            ownerId: String(d.ownerId ?? ''),
            slug: cleanSlug,
            namaKategori: cleanNama,
            kodeKategori: String(d.kodeKategori ?? 'KAT').trim().toUpperCase(),
            warna: STATUS_COLOR_KEYS.includes(rawColor) ? rawColor : 'blue',
            ikon: STATUS_ICON_KEYS.includes(rawIcon) ? rawIcon : 'Tag',
            keterangan: String(d.keterangan ?? ''),
            modelSaran: Array.isArray(d.modelSaran)
              ? d.modelSaran.map((m) => String(m ?? '').trim()).filter(Boolean)
              : [],
            kataKunci: Array.isArray(d.kataKunci)
              ? d.kataKunci.map((k) => String(k ?? '').trim()).filter(Boolean)
              : [],
            urutan:
              typeof d.urutan === 'number' && Number.isFinite(d.urutan)
                ? d.urutan
                : 0,
            aktif: typeof d.aktif === 'boolean' ? d.aktif : true,
            customSchema:
              d.customSchema && typeof d.customSchema === 'object'
                ? (d.customSchema as InventoryCategoryRecord['customSchema'])
                : undefined,
            createdAt: d.createdAt ?? null,
            updatedAt: d.updatedAt ?? null,
          });
        }

        const loaded = Array.from(categoryMap.values()).sort(
          (a, b) =>
            a.urutan - b.urutan ||
            a.namaKategori.localeCompare(b.namaKategori, 'id'),
        );

        setCategoryRecords(loaded);
        setLoadingCategories(false);

        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {
          return;
        }

        const rawDocIds = snapshot.docs.map((d) => d.id);

        if (
          loaded.length === 0 &&
          canSeedCategories &&
          autoSeededCategoriesRef.current !== user.uid
        ) {
          const seededFlagKey = `inventa_categories_seeded_v1_${user.uid}`;
          let alreadySeeded = false;
          try {
            alreadySeeded = Boolean(localStorage.getItem(seededFlagKey));
          } catch {
            alreadySeeded = false;
          }
          if (!alreadySeeded) {
            autoSeededCategoriesRef.current = user.uid;
            try {
              localStorage.setItem(seededFlagKey, '1');
            } catch {
              // ignore storage errors
            }
            void seedDefaultInventoryCategories(user.uid, loaded, rawDocIds).catch((err) => {
              console.warn('Auto-seed kategori default dilewati:', err);
            });
          }
        }
      },
      (error) => {
        setLoadingCategories(false);
        if (!auth.currentUser) return;
        logFirestoreError(error, OperationType.LIST, CATEGORIES_COLLECTION);
      },
    );

    return () => unsubscribe();
  }, [authReady, user, isEmailVerified, isBootstrappedAdminAccount, realRole, rolePermissions, loadingRolePermissions, userProfile]);

  const [workspaceAccessToken, setWorkspaceAccessToken] = useState<string | null>(
    null,
  );
  const [autoSyncConfig, setAutoSyncConfig] =
    useState<GoogleSheetsAutoSyncConfig | null>(null);
  const [autoSyncStatus, setAutoSyncStatus] = useState<AutoSyncStatus>('idle');
  const [autoSyncError, setAutoSyncError] = useState<string | null>(null);

  const latestItemsRef = useRef<InventoryItem[]>(visibleItems);
  latestItemsRef.current = visibleItems;
  const latestTokenRef = useRef<string | null>(workspaceAccessToken);
  latestTokenRef.current = workspaceAccessToken;
  const autoSyncConfigRef = useRef<GoogleSheetsAutoSyncConfig | null>(
    autoSyncConfig,
  );
  autoSyncConfigRef.current = autoSyncConfig;
  const userUidRef = useRef<string | null>(user?.uid ?? null);
  userUidRef.current = user?.uid ?? null;

  const isAutoSyncingRef = useRef(false);
  const pendingResyncRef = useRef(false);
  const syncDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const hasHydratedAutoSyncRef = useRef(false);

  useEffect(() => {
    return subscribeWorkspaceAccessToken((token: string | null) => {
      setWorkspaceAccessToken(token);
    });
  }, []);

  useEffect(() => {
    if (!user?.uid) {
      hasHydratedAutoSyncRef.current = false;
      setAutoSyncConfig(null);
      setAutoSyncStatus('idle');
      setAutoSyncError(null);
      return;
    }
    const loaded = loadAutoSyncConfig(user.uid);
    hasHydratedAutoSyncRef.current = true;
    setAutoSyncConfig(loaded);
    setAutoSyncError(null);
    if (!loaded?.enabled) {
      setAutoSyncStatus('idle');
    } else if (!latestTokenRef.current) {
      setAutoSyncStatus('needs-auth');
    } else {
      setAutoSyncStatus('synced');
    }
  }, [user?.uid]);

  useEffect(() => {
    if (!autoSyncConfig?.enabled) {
      setAutoSyncStatus('idle');
      setAutoSyncError(null);
      return;
    }
    if (!workspaceAccessToken) {
      setAutoSyncStatus('needs-auth');
    } else if (autoSyncStatus === 'needs-auth') {
      setAutoSyncStatus('synced');
    }
  }, [autoSyncConfig?.enabled, workspaceAccessToken, autoSyncStatus]);

  const executeAutoSync = useCallback(
    async (
      reason: 'auto' | 'manual' | 'initial',
      overrideConfig?: GoogleSheetsAutoSyncConfig,
    ): Promise<boolean> => {
      const cfg = overrideConfig ?? autoSyncConfigRef.current;
      const uid = userUidRef.current;
      const token = latestTokenRef.current;
      if (!uid || !cfg || !cfg.enabled) return false;
      if (!token) {
        setAutoSyncStatus('needs-auth');
        return false;
      }

      const currentItems = latestItemsRef.current;
      const nextFingerprint = buildInventorySyncFingerprint(currentItems);

      if (
        reason === 'auto' &&
        cfg.lastSyncFingerprint &&
        cfg.lastSyncFingerprint === nextFingerprint
      ) {
        return true;
      }

      if (isAutoSyncingRef.current) {
        pendingResyncRef.current = true;
        return false;
      }

      isAutoSyncingRef.current = true;
      setAutoSyncStatus('syncing');
      setAutoSyncError(null);

      try {
        const res = await overwriteSheetWithInventory(
          token,
          cfg.spreadsheetId,
          cfg.sheetTitle,
          cfg.sheetId,
          currentItems,
        );

        const updatedConfig: GoogleSheetsAutoSyncConfig = {
          ...cfg,
          enabled: true,
          lastSyncedAt: new Date().toISOString(),
          lastSyncedCount: res.rowsWritten,
          lastSyncFingerprint: nextFingerprint,
        };
        autoSyncConfigRef.current = updatedConfig;
        setAutoSyncConfig(updatedConfig);
        saveAutoSyncConfig(uid, updatedConfig);
        setAutoSyncStatus('synced');
        setAutoSyncError(null);

        if (reason === 'auto') {
          notifySuccess(
            'Google Sheets Tersinkron Otomatis',
            `${res.rowsWritten} barang diperbarui ke tab "${cfg.sheetTitle}" (${cfg.spreadsheetTitle}).`,
          );
        } else if (reason === 'manual') {
          notifySuccess(
            'Sinkronisasi Berhasil',
            `${res.rowsWritten} barang disinkronkan ke tab "${cfg.sheetTitle}" (${cfg.spreadsheetTitle}).`,
          );
        }
        return true;
      } catch (err) {
        if (err instanceof WorkspaceAuthError) {
          clearWorkspaceAccessToken();
          setAutoSyncStatus('needs-auth');
          setAutoSyncError(err.message);
          notifyWarning(
            'Sesi Google Workspace Berakhir',
            'Sinkronisasi otomatis dijeda sementara. Silakan otorisasi ulang di menu Google Sheets.',
          );
        } else {
          const message =
            err instanceof Error
              ? err.message
              : 'Gagal menyinkronkan data ke Google Sheets.';
          setAutoSyncStatus('error');
          setAutoSyncError(message);
          notifyError('Sinkronisasi Otomatis Gagal', message);
        }
        return false;
      } finally {
        isAutoSyncingRef.current = false;
        if (pendingResyncRef.current) {
          pendingResyncRef.current = false;
          const latestCfg = autoSyncConfigRef.current;
          const latestFingerprint = buildInventorySyncFingerprint(
            latestItemsRef.current,
          );
          if (
            latestCfg?.enabled &&
            latestTokenRef.current &&
            latestCfg.lastSyncFingerprint !== latestFingerprint
          ) {
            void executeAutoSync('auto');
          }
        }
      }
    },
    [notifyError, notifySuccess, notifyWarning],
  );

  useEffect(() => {
    if (syncDebounceTimerRef.current) {
      clearTimeout(syncDebounceTimerRef.current);
      syncDebounceTimerRef.current = null;
    }

    if (
      !authReady ||
      !user ||
      !isEmailVerified ||
      loadingData ||
      !hasHydratedAutoSyncRef.current
    ) {
      return;
    }

    if (!autoSyncConfig?.enabled) return;

    if (!workspaceAccessToken) {
      setAutoSyncStatus('needs-auth');
      return;
    }

    const nextFingerprint = buildInventorySyncFingerprint(visibleItems);
    if (autoSyncConfig.lastSyncFingerprint === nextFingerprint) {
      return;
    }

    syncDebounceTimerRef.current = setTimeout(() => {
      syncDebounceTimerRef.current = null;
      void executeAutoSync('auto');
    }, 1200);

    return () => {
      if (syncDebounceTimerRef.current) {
        clearTimeout(syncDebounceTimerRef.current);
        syncDebounceTimerRef.current = null;
      }
    };
  }, [
    authReady,
    user,
    isEmailVerified,
    loadingData,
    visibleItems,
    workspaceAccessToken,
    autoSyncConfig?.enabled,
    autoSyncConfig?.spreadsheetId,
    autoSyncConfig?.sheetTitle,
    autoSyncConfig?.lastSyncFingerprint,
    executeAutoSync,
  ]);

  const handleEnableAutoSync = useCallback(
    async (target: {
      spreadsheetId: string;
      spreadsheetTitle: string;
      sheetId: number;
      sheetTitle: string;
      spreadsheetUrl: string;
      alreadySyncedCurrentItems?: boolean;
    }): Promise<boolean> => {
      if (!user?.uid) return false;
      const currentFingerprint = target.alreadySyncedCurrentItems
        ? buildInventorySyncFingerprint(latestItemsRef.current)
        : undefined;
      const nextCfg: GoogleSheetsAutoSyncConfig = {
        enabled: true,
        spreadsheetId: target.spreadsheetId,
        spreadsheetTitle: target.spreadsheetTitle,
        sheetId: target.sheetId,
        sheetTitle: target.sheetTitle,
        spreadsheetUrl: target.spreadsheetUrl,
        ...(target.alreadySyncedCurrentItems
          ? {
              lastSyncedAt: new Date().toISOString(),
              lastSyncedCount: latestItemsRef.current.length,
              lastSyncFingerprint: currentFingerprint,
            }
          : {}),
      };

      autoSyncConfigRef.current = nextCfg;
      setAutoSyncConfig(nextCfg);
      saveAutoSyncConfig(user.uid, nextCfg);

      if (target.alreadySyncedCurrentItems) {
        setAutoSyncStatus('synced');
        setAutoSyncError(null);
        notifySuccess(
          'Sinkronisasi Otomatis Aktif',
          `Setiap perubahan inventaris akan disinkronkan ke tab "${target.sheetTitle}" (${target.spreadsheetTitle}).`,
        );
        return true;
      }

      const ok = await executeAutoSync('initial', nextCfg);
      if (ok) {
        notifySuccess(
          'Sinkronisasi Otomatis Aktif',
          `${latestItemsRef.current.length} barang disinkronkan ke tab "${target.sheetTitle}". Perubahan berikutnya akan tersinkron otomatis.`,
        );
      }
      return ok;
    },
    [executeAutoSync, notifySuccess, user?.uid],
  );

  const handleDisableAutoSync = useCallback(() => {
    if (syncDebounceTimerRef.current) {
      clearTimeout(syncDebounceTimerRef.current);
      syncDebounceTimerRef.current = null;
    }
    pendingResyncRef.current = false;
    setAutoSyncStatus('idle');
    setAutoSyncError(null);

    if (!user?.uid) {
      autoSyncConfigRef.current = null;
      setAutoSyncConfig(null);
      return;
    }

    const current = autoSyncConfigRef.current;
    const nextCfg: GoogleSheetsAutoSyncConfig | null = current
      ? { ...current, enabled: false }
      : null;
    autoSyncConfigRef.current = nextCfg;
    setAutoSyncConfig(nextCfg);
    saveAutoSyncConfig(user.uid, nextCfg);
    notifySuccess(
      'Sinkronisasi Otomatis Dinonaktifkan',
      'Perubahan inventaris tidak lagi dikirim otomatis ke Google Sheets.',
    );
  }, [notifySuccess, user?.uid]);

  const handleTriggerManualAutoSync = useCallback(async () => {
    await executeAutoSync('manual');
  }, [executeAutoSync]);

  const handleRecordExternalSheetSync = useCallback(
    (spreadsheetId: string, sheetTitle: string, rowsWritten: number) => {
      if (!user?.uid) return;
      const current = autoSyncConfigRef.current;
      if (
        current &&
        current.spreadsheetId === spreadsheetId &&
        current.sheetTitle === sheetTitle
      ) {
        const updated: GoogleSheetsAutoSyncConfig = {
          ...current,
          lastSyncedAt: new Date().toISOString(),
          lastSyncedCount: rowsWritten,
          lastSyncFingerprint: buildInventorySyncFingerprint(
            latestItemsRef.current,
          ),
        };
        autoSyncConfigRef.current = updated;
        setAutoSyncConfig(updated);
        saveAutoSyncConfig(user.uid, updated);
        if (updated.enabled) {
          setAutoSyncStatus('synced');
          setAutoSyncError(null);
        }
      }
    },
    [user?.uid],
  );

  const selectableStatusNames = useMemo(() => {
    const source =
      statusRecords.length > 0
        ? statusRecords.filter((s) => s.aktif).map((s) => s.namaStatus)
        : DEFAULT_STATUS_DEFINITIONS.map((d) => d.namaStatus);

    const unique: string[] = [];
    const seen = new Set<string>();
    for (const name of source) {
      const trimmed = name.trim();
      const key = trimmed.toLowerCase();
      if (trimmed && !seen.has(key)) {
        seen.add(key);
        unique.push(trimmed);
      }
    }
    if (unique.length === 0) {
      for (const def of DEFAULT_STATUS_DEFINITIONS) {
        unique.push(def.namaStatus);
      }
    }
    return unique;
  }, [statusRecords]);

  const filterStatusNames = useMemo(() => {
    const source =
      statusRecords.length > 0
        ? statusRecords.map((s) => s.namaStatus)
        : DEFAULT_STATUS_DEFINITIONS.map((d) => d.namaStatus);

    const unique: string[] = [];
    const seen = new Set<string>();
    for (const name of source) {
      const trimmed = name.trim();
      const key = trimmed.toLowerCase();
      if (trimmed && !seen.has(key)) {
        seen.add(key);
        unique.push(trimmed);
      }
    }
    for (const item of visibleItems) {
      const trimmed = item.statusBarang.trim();
      const key = trimmed.toLowerCase();
      if (trimmed && !seen.has(key)) {
        seen.add(key);
        unique.push(trimmed);
      }
    }
    return unique;
  }, [statusRecords, visibleItems]);

  const categoryItemCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cat of viewableCategories) {
      counts[cat.id] = 0;
    }
    for (const item of visibleItems) {
      const matched = matchItemToDeviceCategory(item, activeCategories);
      if (matched && matched in counts) {
        counts[matched] = (counts[matched] ?? 0) + 1;
      }
    }
    return counts;
  }, [visibleItems, viewableCategories, activeCategories]);

  const activeCategoryMeta = useMemo(
    () =>
      activeBarangCategory === 'all'
        ? null
        : getDeviceCategoryById(activeBarangCategory, activeCategories),
    [activeBarangCategory, activeCategories],
  );

  const activeTableSchema = useMemo(() => {
    if (activeView !== 'table' || activeBarangCategory === 'all') return null;
    const catSlug = activeBarangCategory.toLowerCase();
    const catRec = categoryRecords.find((c) => c.slug.toLowerCase() === catSlug) ?? null;
    if (!categorySchemas[catSlug] && !catRec?.customSchema) return null;
    return getEffectiveCategorySchema(catSlug, categorySchemas, catRec);
  }, [activeView, activeBarangCategory, categorySchemas, categoryRecords]);

  const activeCustomTableFields = useMemo(() => {
    if (!activeTableSchema) return [];
    const colMap = new Map(
      activeTableSchema.tableColumns
        .filter((c) => c.isCustomField && c.customFieldId)
        .map((c) => [c.customFieldId as string, c]),
    );
    return activeTableSchema.customFields.filter((cf) => {
      const col = colMap.get(cf.id);
      return col ? col.visible : cf.showInTable;
    });
  }, [activeTableSchema]);

  const showKodeBarangColumn = useMemo(() => {
    if (activeTableSchema) {
      return activeTableSchema.standardFields.kodeBarang.enabled;
    }
    return (
      activeBarangCategory === 'all' ||
      requiresKodeBarangForCategory(
        { selectedCategoryId: activeBarangCategory },
        activeCategories,
      )
    );
  }, [activeTableSchema, activeBarangCategory, activeCategories]);

  useEffect(() => {
    if (!showKodeBarangColumn && (sortBy === 'kode-asc' || sortBy === 'kode-desc')) {
      setSortBy('tanggal-desc');
    }
  }, [showKodeBarangColumn, sortBy]);

  const selectedInputCategoryMeta = useMemo(
    () => getDeviceCategoryById(selectedInputCategory, activeCategories),
    [selectedInputCategory, activeCategories],
  );

  const categoryScopedItems = useMemo(() => {
    const base =
      activeView !== 'table' || activeBarangCategory === 'all'
        ? visibleItems
        : visibleItems.filter(
            (item) =>
              matchItemToDeviceCategory(item, activeCategories) ===
              activeBarangCategory,
          );

    return base;
  }, [visibleItems, activeView, activeBarangCategory, activeCategories]);

  const showNetworkSimColumns = useMemo(() => {
    if (activeTableSchema) {
      return (
        activeTableSchema.standardFields.ipAddress.enabled ||
        activeTableSchema.standardFields.noSimCard.enabled
      );
    }
    return (
      requiresNetworkSimForCategory(
        {
          selectedCategoryId:
            activeBarangCategory === 'all' ? null : activeBarangCategory,
        },
        activeCategories,
      ) ||
      (activeBarangCategory === 'all' &&
        categoryScopedItems.some((it) =>
          Boolean(it.ipAddress?.trim() || it.noSimCard?.trim()),
        ))
    );
  }, [activeTableSchema, activeBarangCategory, activeCategories, categoryScopedItems]);

  const showIdRadioColumn = useMemo(() => {
    if (activeTableSchema) {
      return activeTableSchema.standardFields.idRadio.enabled;
    }
    return (
      requiresIdRadioForCategory(
        {
          selectedCategoryId:
            activeBarangCategory === 'all' ? null : activeBarangCategory,
        },
        activeCategories,
      ) ||
      (activeBarangCategory === 'all' &&
        categoryScopedItems.some((it) => Boolean(it.idRadio?.trim())))
    );
  }, [activeTableSchema, activeBarangCategory, activeCategories, categoryScopedItems]);

  const showLokasiBarangColumn = useMemo(() => {
    if (activeTableSchema) {
      const col = activeTableSchema.tableColumns.find((c) => c.columnKey === 'lokasiBarang');
      return (
        activeTableSchema.standardFields.lokasi.enabled &&
        (col ? col.visible : true)
      );
    }
    return categoryScopedItems.some((it) => Boolean(it.lokasiBarang?.trim()));
  }, [activeTableSchema, categoryScopedItems]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      Semua: categoryScopedItems.length,
    };
    for (const st of filterStatusNames) {
      counts[st] = 0;
    }
    for (const item of categoryScopedItems) {
      counts[item.statusBarang] = (counts[item.statusBarang] ?? 0) + 1;
    }
    return counts;
  }, [categoryScopedItems, filterStatusNames]);

  const activeDetailItem = useMemo(
    () => visibleItems.find((i) => i.id === qrDetailItemId) ?? null,
    [visibleItems, qrDetailItemId],
  );

  const activeAdvancedCount = useMemo(() => {
    let count = 0;
    if (advancedFilters.namaBarang.trim()) count++;
    if (advancedFilters.modelBarang.trim()) count++;
    if (advancedFilters.snBarang.trim()) count++;
    if (advancedFilters.pengguna.trim()) count++;
    return count;
  }, [advancedFilters]);

  const isSearching =
    searchQuery.trim().length > 0 || activeAdvancedCount > 0 || statusFilter !== 'Semua';

  const filteredItems = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    const fNama = advancedFilters.namaBarang.trim().toLowerCase();
    const fModel = advancedFilters.modelBarang.trim().toLowerCase();
    const fSn = advancedFilters.snBarang.trim().toLowerCase();
    const fPengguna = advancedFilters.pengguna.trim().toLowerCase();
    const fStatus = advancedFilters.statusBarang;

    const scoreFieldMatch = (value: string, queryText: string): number => {
      if (!queryText) return 0;
      const lower = value.toLowerCase();
      if (lower === queryText) return 5;
      if (lower.startsWith(queryText)) return 3;
      if (lower.includes(queryText)) return 1;
      return 0;
    };

    const scored = categoryScopedItems
      .map((item) => {
        if (statusFilter !== 'Semua' && item.statusBarang !== statusFilter) {
          return null;
        }

        let score = 0;

        if (term) {
          const customText = item.customAttributes
            ? Object.values(item.customAttributes)
                .map((v) => (Array.isArray(v) ? v.join(' ') : String(v ?? '')))
                .join(' ')
            : '';
          const quickMatches = [
            scoreFieldMatch(item.namaBarang, term),
            scoreFieldMatch(item.modelBarang, term),
            scoreFieldMatch(getDisplayKodeBarang(item), term),
            scoreFieldMatch(item.snBarang, term),
            scoreFieldMatch(item.ipAddress ?? '', term),
            scoreFieldMatch(item.noSimCard ?? '', term),
            scoreFieldMatch(item.idRadio ?? '', term),
            scoreFieldMatch(item.pengguna, term),
            scoreFieldMatch(item.lokasiBarang ?? '', term),
            scoreFieldMatch(customText, term),
            scoreFieldMatch(item.qrcode, term),
            scoreFieldMatch(item.tanggal, term),
            scoreFieldMatch(item.statusBarang, term),
          ];
          const maxQuick = Math.max(...quickMatches);
          if (maxQuick === 0) return null;
          score += maxQuick + quickMatches.filter((s) => s > 0).length;
        }

        const checks: boolean[] = [];
        if (fNama) {
          const s = scoreFieldMatch(item.namaBarang, fNama);
          checks.push(s > 0);
          score += s * 2;
        }
        if (fModel) {
          const s = scoreFieldMatch(item.modelBarang, fModel);
          checks.push(s > 0);
          score += s * 2;
        }
        if (fSn) {
          const s = scoreFieldMatch(item.snBarang, fSn);
          checks.push(s > 0);
          score += s * 3;
        }
        if (fPengguna) {
          const s = scoreFieldMatch(item.pengguna, fPengguna);
          checks.push(s > 0);
          score += s * 2;
        }
        if (fStatus) {
          const matchesStatus = item.statusBarang === fStatus;
          checks.push(matchesStatus);
          if (matchesStatus) score += 3;
        }

        if (checks.length > 0) {
          const passed =
            advancedMatchMode === 'all'
              ? checks.every(Boolean)
              : checks.some(Boolean);
          if (!passed) return null;
        }

        return { item, score };
      })
      .filter((entry): entry is { item: InventoryItem; score: number } => entry !== null);

    const getCreatedStampMs = (it: InventoryItem): number => {
      const ts = (it.createdAt ?? it.updatedAt) as
        | { toMillis?: () => number; seconds?: number }
        | null
        | undefined;
      if (!ts) return 0;
      if (typeof ts.toMillis === 'function') return ts.toMillis();
      if (typeof ts.seconds === 'number') return ts.seconds * 1000;
      return 0;
    };

    const sortedItems = scored
      .sort((a, b) => {
        if ((term || activeAdvancedCount > 0) && b.score !== a.score) {
          return b.score - a.score;
        }
        if (sortBy === 'tanggal-desc') {
          if (recentlyCreatedSn || recentlyCreatedItemId) {
            const aRecent =
              (recentlyCreatedItemId && a.item.id === recentlyCreatedItemId) ||
              (recentlyCreatedSn &&
                a.item.snBarang.trim().toLowerCase() === recentlyCreatedSn)
                ? 1
                : 0;
            const bRecent =
              (recentlyCreatedItemId && b.item.id === recentlyCreatedItemId) ||
              (recentlyCreatedSn &&
                b.item.snBarang.trim().toLowerCase() === recentlyCreatedSn)
                ? 1
                : 0;
            if (bRecent !== aRecent) return bRecent - aRecent;
          }
          const dateCmp = b.item.tanggal.localeCompare(a.item.tanggal);
          if (dateCmp !== 0) return dateCmp;
          return getCreatedStampMs(b.item) - getCreatedStampMs(a.item);
        }
        if (sortBy === 'tanggal-asc') {
          return a.item.tanggal.localeCompare(b.item.tanggal);
        }
        if (sortBy === 'kode-asc' || sortBy === 'kode-desc') {
          const aCode = getDisplayKodeBarang(a.item);
          const bCode = getDisplayKodeBarang(b.item);
          if (!aCode && !bCode) return 0;
          if (!aCode) return 1;
          if (!bCode) return -1;
          return sortBy === 'kode-asc'
            ? aCode.localeCompare(bCode, 'id')
            : bCode.localeCompare(aCode, 'id');
        }
        if (sortBy === 'model-asc') {
          return a.item.modelBarang.localeCompare(b.item.modelBarang, 'id');
        }
        if (sortBy === 'model-desc') {
          return b.item.modelBarang.localeCompare(a.item.modelBarang, 'id');
        }
        return a.item.statusBarang.localeCompare(b.item.statusBarang, 'id');
      })
      .map((entry) => entry.item);

    const seenIds = new Set<string>();
    const seenSns = new Set<string>();
    const uniqueItems: InventoryItem[] = [];

    for (const item of sortedItems) {
      if (seenIds.has(item.id)) continue;
      const snKey = item.snBarang.trim().toLowerCase();
      if (snKey && seenSns.has(snKey)) continue;
      seenIds.add(item.id);
      if (snKey) seenSns.add(snKey);
      uniqueItems.push(item);
    }

    return uniqueItems;
  }, [
    categoryScopedItems,
    searchQuery,
    advancedFilters,
    advancedMatchMode,
    activeAdvancedCount,
    statusFilter,
    sortBy,
    recentlyCreatedSn,
    recentlyCreatedItemId,
  ]);

  const gridDisplayItems = useMemo(() => {
    if (!qrCardsOrder || qrCardsOrder.length === 0) return filteredItems;
    const orderMap = new Map(qrCardsOrder.map((id, idx) => [id, idx]));
    const sorted = [...filteredItems].sort((a, b) => {
      const idxA = orderMap.get(a.id) ?? 999999;
      const idxB = orderMap.get(b.id) ?? 999999;
      return idxA - idxB;
    });
    return sorted;
  }, [filteredItems, qrCardsOrder]);

  const totalPages = useMemo(() => {
    if (pageSize <= 0) return 1;
    return Math.max(1, Math.ceil(filteredItems.length / pageSize));
  }, [filteredItems.length, pageSize]);

  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedItems = useMemo(() => {
    if (pageSize <= 0) return filteredItems;
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, pageSize, safeCurrentPage]);

  const pageOffset = pageSize <= 0 ? 0 : (safeCurrentPage - 1) * pageSize;

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    advancedFilters,
    advancedMatchMode,
    statusFilter,
    sortBy,
    pageSize,
    activeBarangCategory,
  ]);

  useEffect(() => {
    const validIds = new Set(visibleItems.map((item) => item.id));
    setSelectedIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [visibleItems]);

  const selectedItems = useMemo(() => {
    const selectedSet = new Set(selectedIds);
    return filteredItems.filter((item) => selectedSet.has(item.id));
  }, [filteredItems, selectedIds]);

  const allVisibleSelected =
    paginatedItems.length > 0 &&
    paginatedItems.every((item) => selectedIds.includes(item.id));

  const handleToggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleIds = new Set(paginatedItems.map((i) => i.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      setSelectedIds((prev) => {
        const merged = new Set(prev);
        for (const item of paginatedItems) {
          merged.add(item.id);
        }
        return Array.from(merged);
      });
    }
  };

  const handleToggleSelectItem = (itemId: string) => {
    setSelectedIds((prev) =>
      prev.includes(itemId)
        ? prev.filter((id) => id !== itemId)
        : [...prev, itemId],
    );
  };

  const handleResendVerification = async () => {
    if (!user) return;
    setResendingVerification(true);
    try {
      await resendVerificationEmail(user);
      notifySuccess(
        'Email Terkirim!',
        'Email verifikasi baru telah dikirim. Periksa kotak masuk atau folder spam Anda.',
      );
    } catch (err) {
      notifyError(
        'Gagal Mengirim Email',
        err instanceof Error
          ? err.message
          : 'Gagal mengirim ulang email verifikasi.',
      );
    } finally {
      setResendingVerification(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!user) return;
    try {
      await user.reload();
      await user.getIdToken(true);
      setVerificationTick((prev) => prev + 1);
      if (auth.currentUser?.emailVerified) {
        notifySuccess(
          'Terverifikasi!',
          'Akun Anda berhasil diverifikasi dan siap digunakan.',
        );
      } else {
        notifyWarning(
          'Belum Terverifikasi',
          'Email Anda belum terverifikasi. Silakan klik tautan verifikasi di email Anda terlebih dahulu.',
        );
      }
    } catch (err) {
      notifyError(
        'Gagal Memeriksa Status',
        err instanceof Error ? err.message : 'Gagal memeriksa status verifikasi.',
      );
    }
  };

  const handleSignOut = async () => {
    const userIdentifier =
      userProfile?.displayName ||
      user?.displayName ||
      user?.email ||
      'Pengguna';
    try {
      setItems([]);
      setUser(null);
      setUserProfile(null);
      setAllUsers([]);
      setAllInvites([]);
      setCategoryRecords([]);
      setCategorySchemas({});
      setSchemaEditorOpen(false);
      setStatusRecords([]);
      setLoadingData(false);
      setLoadingCategories(false);
      setLoadingStatuses(false);
      setRolePermissions(DEFAULT_ROLE_PERMISSIONS);
      setLoadingRolePermissions(false);
      setSidebarLayout(DEFAULT_SIDEBAR_LAYOUT);
      setLoadingSidebarLayout(false);
      setActiveMergedGroupId(null);

      await signOutAccount();
      notifySuccess(
        'Berhasil Keluar',
        `Anda telah berhasil keluar dari sistem inventaris. Sampai jumpa kembali, ${userIdentifier}!`,
        { sound: 'info' },
      );
    } catch (err) {
      notifyError(
        'Gagal Keluar Akun',
        err instanceof Error ? err.message : 'Terjadi kendala saat keluar akun.',
      );
    }
  };

  const redirectToCreatedItemTable = (
    data: InventoryFormInput,
    createdId?: string,
  ): string => {
    const matchedCatId = matchItemToDeviceCategory(data, activeCategories);
    const canViewMatched = matchedCatId
      ? getCategoryPermissions(matchedCatId).canView
      : true;
    const targetCategory: ActiveBarangCategory =
      matchedCatId && canViewMatched ? matchedCatId : 'all';
    const targetLabel = matchedCatId
      ? getDeviceCategoryById(matchedCatId, activeCategories).shortTitle
      : 'Semua Barang';

    const cleanSn = data.snBarang.trim().toLowerCase();
    setRecentlyCreatedSn(cleanSn);
    if (createdId) {
      setRecentlyCreatedItemId(createdId);
    }

    if (allowedMenus.table) {
      const tableTabsGroup = sidebarLayout.items.find(
        (g) =>
          g.kind === 'group' &&
          g.visible &&
          g.groupDisplayMode === 'tabs' &&
          sidebarLayout.items.some(
            (c) =>
              c.parentId === g.id &&
              c.visible &&
              (c.kind === 'system' ? c.id === 'table' : c.targetView === 'table'),
          ),
      );
      setActiveMergedGroupId(tableTabsGroup ? tableTabsGroup.id : null);
      setActiveBarangCategory(targetCategory);
      setStatusFilter('Semua');
      setSearchQuery('');
      setAdvancedFilters(EMPTY_ADVANCED_FILTERS);
      setSortBy('tanggal-desc');
      setCurrentPage(1);
      setActiveView('table');
      setMobileMenuOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    return targetLabel;
  };

  const handleSaveItem = async (
    data: InventoryFormInput,
    meta?: { keepAddingSameModel?: boolean },
  ) => {
    if (!user) return;
    if (editingItem) {
      if (!getItemPermissions(editingItem).canEdit) {
        throw new Error('Akun Anda tidak memiliki izin mengubah barang pada kategori ini.');
      }
    } else {
      const targetCatId = matchItemToDeviceCategory(data, activeCategories);
      if (
        !permissions.canCreate ||
        (isRestrictedCategoryMode && !getCategoryPermissions(targetCatId).canCreate)
      ) {
        throw new Error('Akun Anda tidak memiliki izin menambah barang pada kategori ini.');
      }
    }
    const saveCatId = matchItemToDeviceCategory(data, activeCategories);
    const saveCatRecord = saveCatId
      ? categoryRecords.find((c) => c.slug.toLowerCase() === saveCatId.toLowerCase()) ?? null
      : null;
    const saveCategorySchema =
      saveCatId && (categorySchemas[saveCatId.toLowerCase()] || saveCatRecord?.customSchema)
        ? getEffectiveCategorySchema(saveCatId, categorySchemas, saveCatRecord)
        : null;
    if (editingItem) {
      await updateInventoryItem(editingItem, data, {
        categories: activeCategories,
        categorySchema: saveCategorySchema,
      });
      notifySuccess(
        'Tersimpan!',
        `Perubahan data "${data.namaBarang}" (SN: ${data.snBarang}) berhasil disimpan.`,
        { sound: 'update' },
      );
    } else {
      const createdId = await createInventoryItem(user.uid, data, {
        categories: activeCategories,
        categorySchema: saveCategorySchema,
      });
      const cleanSn = data.snBarang.trim().toLowerCase();
      setRecentlyCreatedSn(cleanSn);
      if (createdId) {
        setRecentlyCreatedItemId(createdId);
      }
      if (meta?.keepAddingSameModel) {
        return;
      }
      const targetLabel = redirectToCreatedItemTable(data, createdId);
      const displayKode = getDisplayKodeBarang(data);
      const codeSnippet = displayKode
        ? `Kode: ${displayKode} · SN: ${data.snBarang}`
        : `SN: ${data.snBarang}`;
      notifySuccess(
        'Berhasil Masuk ke Tabel!',
        `Barang baru "${data.namaBarang}" (${codeSnippet}) berhasil disimpan dan disorot di tabel ${targetLabel}.`,
        { sound: 'create' },
      );
    }
  };

  const handleQuickStatusChange = async (
    item: InventoryItem,
    nextStatus: InventoryStatus,
  ) => {
    if (!getItemPermissions(item).canChangeStatus) {
      notifyError(
        'Izin Kategori Ditolak',
        'Akun Anda tidak memiliki izin mengubah status barang pada kategori ini.',
      );
      return;
    }
    const cleanStatus = nextStatus.trim().toLowerCase();
    const isDigunakan =
      cleanStatus === 'digunakan' ||
      cleanStatus.includes('digunakan');

    if (isDigunakan) {
      setAssignUseModalData({ item, targetStatus: nextStatus });
      return;
    }

    if (requiresStatusDescription(nextStatus)) {
      setStatusDescModalData({ item, targetStatus: nextStatus });
      return;
    }

    const shouldClearUserOnQuickStatus =
      isStatusTersediaOrStandby(nextStatus) || cleanStatus.includes('kembali');
    const nextQuickPengguna = shouldClearUserOnQuickStatus ? '' : item.pengguna;

    try {
      await quickUpdateInventoryStatus(item, nextStatus, nextQuickPengguna);
      notifySuccess(
        'Status Diperbarui!',
        `Status "${item.namaBarang}" berhasil diubah menjadi ${nextStatus}.`,
        { sound: 'update' },
      );
    } catch (err) {
      notifyError(
        'Gagal Memperbarui Status',
        err instanceof Error ? err.message : 'Gagal memperbarui status barang.',
      );
    }
  };

  const handleConfirmStatusDescription = async (
    item: InventoryItem,
    targetStatus: InventoryStatus,
    keterangan: string,
    extra?: {
      penggantiAda?: boolean;
      snPengganti?: string;
    },
  ) => {
    if (!getItemPermissions(item).canChangeStatus) {
      notifyError(
        'Izin Kategori Ditolak',
        'Akun Anda tidak memiliki izin mengubah status barang pada kategori ini.',
      );
      return;
    }
    await quickUpdateInventoryStatus(item, targetStatus, '', {
      keterangan,
      penggantiAda: extra?.penggantiAda,
      snPengganti: extra?.snPengganti,
    });
    notifySuccess(
      'Status & Keterangan Diperbarui!',
      `Status "${item.namaBarang}" berhasil diubah menjadi ${targetStatus}${
        extra?.penggantiAda && extra?.snPengganti ? ` (Pengganti SN: ${extra.snPengganti})` : ''
      }.`,
      { sound: 'update' },
    );
  };

  const handleConfirmAssignUse = async (
    item: InventoryItem,
    targetStatus: InventoryStatus,
    pengguna: string,
    gambarList: string[],
  ) => {
    if (!getItemPermissions(item).canChangeStatus) {
      notifyError(
        'Izin Kategori Ditolak',
        'Akun Anda tidak memiliki izin mengubah status barang pada kategori ini.',
      );
      return;
    }
    await quickUpdateInventoryStatus(item, targetStatus, pengguna, {
      gambarList,
    });
    notifySuccess(
      'Status Diperbarui!',
      `Status "${item.namaBarang}" berhasil diubah menjadi ${targetStatus} (Pengguna: ${pengguna}).`,
      { sound: 'update' },
    );
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (!getItemPermissions(deleteTarget).canDelete) {
      notifyError(
        'Izin Kategori Ditolak',
        'Akun Anda tidak memiliki izin menghapus barang pada kategori ini.',
      );
      return;
    }
    const deletedName = deleteTarget.namaBarang;
    const deletedSn = deleteTarget.snBarang;
    setDeleting(true);
    try {
      await deleteInventoryItem(deleteTarget);
      if (qrDetailItemId === deleteTarget.id) {
        setQrDetailItemId(null);
      }
      setDeleteTarget(null);
      notifySuccess(
        'Terhapus!',
        `Barang "${deletedName}" (SN: ${deletedSn}) berhasil dihapus dari inventaris.`,
        { sound: 'delete' },
      );
    } catch (err) {
      notifyError(
        'Gagal Menghapus Barang',
        err instanceof Error ? err.message : 'Gagal menghapus barang.',
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleResetAllFilters = () => {
    setSearchQuery('');
    setAdvancedFilters(EMPTY_ADVANCED_FILTERS);
    setStatusFilter('Semua');
  };

  const handleSeedSamples = async () => {
    if (!user || !permissions.canCreate || isRestrictedCategoryMode) return;
    setSeeding(true);
    try {
      await seedSampleInventory(user.uid);
      notifySuccess(
        'Berhasil!',
        '4 data contoh inventaris berhasil dimuat ke dalam sistem.',
        { sound: 'create' },
      );
    } catch (err) {
      notifyError(
        'Gagal Memuat Contoh',
        err instanceof Error ? err.message : 'Gagal memuat data contoh.',
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleCopySn = async (item: InventoryItem) => {
    try {
      await navigator.clipboard.writeText(item.snBarang);
      setCopiedSnId(item.id);
      if (copiedSnTimerRef.current !== null) {
        window.clearTimeout(copiedSnTimerRef.current);
      }
      copiedSnTimerRef.current = window.setTimeout(() => {
        copiedSnTimerRef.current = null;
        setCopiedSnId(null);
      }, 1600);
      notifySuccess(
        'SN Disalin!',
        `Nomor seri "${item.snBarang}" (${item.namaBarang}) berhasil disalin ke clipboard.`,
      );
    } catch {
      notifyWarning(
        'Clipboard Terbatas',
        `Tidak dapat menyalin otomatis. Salin SN secara manual: ${item.snBarang}`,
      );
    }
  };

  const handleExportInventoryCsv = async (
    targetItems: InventoryItem[],
    customLabel?: string,
  ) => {
    if (csvExportState.active || !permissions.canExport) return;
    const exportTarget = isRestrictedCategoryMode
      ? targetItems.filter((it) => getItemPermissions(it).canExport)
      : targetItems;
    if (exportTarget.length === 0) {
      notifyError(
        'Ekspor CSV Dibatasi',
        'Tidak ada barang pada kategori dengan izin ekspor aktif.',
      );
      return;
    }
    const label =
      customLabel || `Mengekspor ${exportTarget.length} data barang ke CSV...`;
    setCsvExportState({ active: true, progress: 10, label });
    try {
      await exportInventoryToCsvWithProgress(exportTarget, (pct) => {
        setCsvExportState({ active: true, progress: pct, label });
      });
      notifySuccess(
        'Ekspor CSV Selesai!',
        `Laporan spreadsheet CSV berisi ${exportTarget.length} data barang berhasil diunduh.`,
      );
    } catch (err) {
      notifyError(
        'Gagal Ekspor CSV',
        err instanceof Error ? err.message : 'Gagal mengekspor file CSV.',
      );
    } finally {
      setCsvExportState({ active: false, progress: 0, label: '' });
    }
  };

  const handleExportInventoryPdf = async (targetItems: InventoryItem[]) => {
    if (pdfExportState.active || csvExportState.active || !permissions.canExport) return;
    const exportTarget = isRestrictedCategoryMode
      ? targetItems.filter((it) => getItemPermissions(it).canExport)
      : targetItems;
    if (exportTarget.length === 0) {
      notifyError(
        'Ekspor PDF Dibatasi',
        'Tidak ada barang pada kategori dengan izin ekspor aktif.',
      );
      return;
    }
    const label = `Menyusun laporan ringkasan PDF (${exportTarget.length} barang)...`;
    setPdfExportState({ active: true, progress: 10, label });

    const activeFilterNotes: string[] = [];
    if (statusFilter !== 'Semua') activeFilterNotes.push(`Status: ${statusFilter}`);
    if (searchQuery.trim()) activeFilterNotes.push(`Cari: "${searchQuery.trim()}"`);
    const filterSummary =
      activeFilterNotes.length > 0
        ? `Filter: ${activeFilterNotes.join(' · ')} (${exportTarget.length} unit)`
        : `Seluruh Data (${exportTarget.length} unit)`;

    try {
      await exportInventorySummaryToPdfWithProgress(
        exportTarget,
        {
          letterhead: letterheadConfig,
          printedBy:
            userProfile?.displayName || user?.displayName || user?.email || 'Administrator',
          filterSummary,
          orientation: printPaperSize === 'a4-landscape' ? 'landscape' : 'portrait',
          activeCategories,
          activeStatuses: statusRecords,
        },
        (pct) => {
          setPdfExportState({ active: true, progress: pct, label });
        },
      );
      notifySuccess(
        'Laporan PDF Siap!',
        `Ringkasan laporan PDF resmi (${exportTarget.length} aset) dengan kop surat perusahaan berhasil diunduh.`,
      );
    } catch (err) {
      notifyError(
        'Gagal Membuat PDF',
        err instanceof Error ? err.message : 'Gagal membuat laporan PDF.',
      );
    } finally {
      setPdfExportState({ active: false, progress: 0, label: '' });
    }
  };

  const handleExportMonthlyInventoryPdf = useCallback(
    async (
      targetMonthKey?: string,
      includeAllAssets?: boolean,
      isAutoRun = false,
    ) => {
      if (pdfExportState.active || csvExportState.active || !permissions.canExport) return;
      if (exportableVisibleItems.length === 0) {
        if (!isAutoRun) {
          notifyError(
            'Laporan Bulanan Dibatasi',
            'Tidak ada aset pada kategori dengan izin ekspor aktif.',
          );
        }
        return;
      }
      const monthKey = targetMonthKey || getCurrentMonthKey();
      const useAllAssets =
        typeof includeAllAssets === 'boolean'
          ? includeAllAssets
          : monthlyReportSchedule.includeAllAssetsTable;
      const label = `Menyusun laporan bulanan PDF (${monthKey})...`;
      setPdfExportState({ active: true, progress: 8, label });

      try {
        const isAdminAccount =
          isBootstrappedAdminAccount ||
          realRole === 'admin' ||
          isDesignatedPrimaryAdmin;
        let historyEntries: Awaited<ReturnType<typeof fetchAllInventoryHistory>> = [];
        try {
          historyEntries = await fetchAllInventoryHistory(exportableVisibleItems, {
            ownerId: user?.uid,
            isAdmin: isAdminAccount,
          });
        } catch {
          historyEntries = [];
        }

        const summary = buildMonthlyInventorySummary(
          exportableVisibleItems,
          activeCategories,
          historyEntries,
          monthKey,
          undefined,
          statusRecords,
        );

        const fileName = await exportMonthlyInventoryPdfWithProgress(
          summary,
          exportableVisibleItems,
          {
            letterhead: letterheadConfig,
            printedBy:
              userProfile?.displayName ||
              user?.displayName ||
              user?.email ||
              'Administrator',
            includeAllAssetsTable: useAllAssets,
            orientation: printPaperSize === 'a4-landscape' ? 'landscape' : 'portrait',
            activeStatuses: statusRecords,
          },
          (pct) => {
            setPdfExportState({ active: true, progress: pct, label });
          },
        );

        if (user) {
          const updated = saveMonthlyReportSchedule(user.uid, {
            ...monthlyReportSchedule,
            lastGeneratedMonth: summary.monthKey,
            lastGeneratedAt: new Date().toISOString(),
            lastFileName: fileName,
            lastItemCount: summary.totalItems,
          });
          setMonthlyReportSchedule(updated);
        }

        notifySuccess(
          isAutoRun
            ? 'Laporan Bulanan Otomatis Diunduh!'
            : 'Laporan Bulanan PDF Siap!',
          `Laporan ringkasan bulan ${summary.monthLabel} ("${fileName}") dengan ${summary.totalItems} total aset & +${summary.newItemsThisMonth.length} unit baru berhasil diunduh.`,
        );
      } catch (err) {
        notifyError(
          'Gagal Membuat Laporan Bulanan PDF',
          err instanceof Error
            ? err.message
            : 'Gagal menyusun laporan bulanan PDF.',
        );
      } finally {
        setPdfExportState({ active: false, progress: 0, label: '' });
      }
    },
    [
      pdfExportState.active,
      csvExportState.active,
      permissions.canExport,
      monthlyReportSchedule,
      isBootstrappedAdminAccount,
      realRole,
      isDesignatedPrimaryAdmin,
      exportableVisibleItems,
      user,
      activeCategories,
      statusRecords,
      letterheadConfig,
      printPaperSize,
      userProfile?.displayName,
      notifySuccess,
      notifyError,
    ],
  );

  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !isEmailVerified ||
      loadingData ||
      !permissions.canExport ||
      exportableVisibleItems.length === 0 ||
      !monthlyReportSchedule.autoDownloadEnabled
    ) {
      return;
    }

    const dueInfo = shouldAutoGenerateMonthlyPdf(monthlyReportSchedule);
    if (!dueInfo.due) return;

    const triggerKey = `${user.uid}:${dueInfo.targetMonthKey}`;
    if (autoMonthlyPdfTriggeredRef.current === triggerKey) {
      return;
    }
    autoMonthlyPdfTriggeredRef.current = triggerKey;

    void handleExportMonthlyInventoryPdf(
      dueInfo.targetMonthKey,
      monthlyReportSchedule.includeAllAssetsTable,
      true,
    );
  }, [
    authReady,
    user,
    isEmailVerified,
    loadingData,
    permissions.canExport,
    exportableVisibleItems.length,
    monthlyReportSchedule,
    handleExportMonthlyInventoryPdf,
  ]);

  const handleExportQrZip = async (
    targetItems: InventoryItem[],
    customLabel?: string,
  ) => {
    if (
      zipExportState.active ||
      csvExportState.active ||
      pdfExportState.active ||
      !permissions.canExport
    ) {
      return;
    }
    const exportTarget = isRestrictedCategoryMode
      ? targetItems.filter((it) => getItemPermissions(it).canExport)
      : targetItems;
    if (exportTarget.length === 0) {
      notifyError(
        'Tidak Ada Data QR',
        'Tidak ada barang yang cocok atau diizinkan untuk diekspor ke ZIP.',
      );
      return;
    }
    const modeDesc =
      qrZipStyle === 'qr-only' ? 'QR murni (PNG)' : 'label QR siap cetak (PNG)';
    const label =
      customLabel ||
      `Membuat arsip ZIP berisi ${exportTarget.length} gambar ${modeDesc}...`;
    setZipExportState({ active: true, progress: 6, label });
    try {
      const result = await exportQrCodesZipWithProgress(
        exportTarget,
        { style: qrZipStyle },
        (pct) => {
          setZipExportState({ active: true, progress: pct, label });
        },
      );
      notifySuccess(
        'Arsip QR ZIP Diunduh!',
        `File "${result.zipFilename}" berisi ${result.fileCount} gambar ${modeDesc} berhasil diunduh.`,
      );
    } catch (err) {
      notifyError(
        'Gagal Membuat ZIP QR',
        err instanceof Error
          ? err.message
          : 'Terjadi kendala saat mengemas file PNG QR ke dalam ZIP.',
      );
    } finally {
      setZipExportState({ active: false, progress: 0, label: '' });
    }
  };

  const viewTitleMap: Record<NavView, string> = {
    dashboard: 'Dashboard',
    'input-barang': 'Input Barang',
    table: 'Data Barang',
    categories: 'Kategori Barang',
    statuses: 'Status Barang',
    'scan-qr': 'Scan QR Code',
    'qr-cards': 'Galeri & Label QR',
    history: 'Riwayat Perubahan',
    export: 'Laporan & Ekspor',
    'google-sheets': 'Google Sheets',
    database: 'Backup, Restore & Format',
    profile: 'Profil Pengguna',
    settings: 'Pengaturan Aplikasi',
    movement: 'Pergerakan Barang',
  };

  const viewSubtitleMap: Record<NavView, string> = {
    dashboard: 'Panel kontrol & ringkasan aset',
    'input-barang':
      'Menu input terstruktur untuk perangkat komunikasi dan kategori barang aktif',
    table: 'Daftar seluruh inventaris barang',
    categories:
      'Kelola master kategori perangkat, awalan kode QR, model saran, dan kata kunci',
    statuses: 'Kelola master status barang, warna badge, ikon, dan sinkronisasi data',
    'scan-qr': 'Pemindai QR code & riwayat audit aset',
    'qr-cards': 'Katalog visual & label QR code',
    history: 'Log audit perubahan pengguna & status',
    export: 'Pratinjau laporan resmi siap cetak, ekspor PDF/CSV & label QR',
    'google-sheets': 'Sinkronisasi dua arah Google Sheets & Google Drive',
    database: 'Cadangkan, pulihkan, atau reset data inventaris',
    profile: 'Kelola biodata pribadi, foto profil, kontak, dan ringkasan otorisasi akun',
    settings: 'Atur tampilan, menu sidebar, edit sandi, dan manajemen level akses',
    movement: 'Pencatatan pergerakan mutasi barang (Siapa, Dimana, Kapan, Foto Bukti) & tabel histori',
  };

  const activeMergedGroup = useMemo(() => {
    if (!activeMergedGroupId) return null;
    const grp = sidebarLayout.items.find(
      (e) =>
        e.id === activeMergedGroupId &&
        e.kind === 'group' &&
        e.visible &&
        e.groupDisplayMode === 'tabs',
    );
    if (!grp) return null;
    const children = sidebarLayout.items.filter(
      (c) => c.parentId === grp.id && isSidebarEntryAllowed(c),
    );
    if (children.length === 0) return null;
    const containsCurrentView = children.some(
      (c) =>
        ((c.kind === 'custom' ? c.targetView ?? 'table' : c.id) as NavView) ===
        activeView,
    );
    if (!containsCurrentView) return null;
    return { group: grp, children };
  }, [activeMergedGroupId, sidebarLayout.items, isSidebarEntryAllowed, activeView]);

  const activeTableTitle =
    activeView === 'table' && activeCategoryMeta
      ? `Tabel ${activeCategoryMeta.shortTitle}`
      : activeView === 'input-barang'
        ? `Input ${selectedInputCategoryMeta.shortTitle}`
        : viewTitleMap[activeView];

  const activeTableSubtitle =
    activeView === 'table' && activeCategoryMeta
      ? `Daftar aset, nomor seri, status, dan label QR khusus kategori ${activeCategoryMeta.shortTitle}`
      : activeView === 'input-barang'
        ? `${selectedInputCategoryMeta.orderNumber}. ${selectedInputCategoryMeta.menuLabel} — ${selectedInputCategoryMeta.description}`
        : viewSubtitleMap[activeView];

  const currentDisplayName =
    userProfile?.displayName || user?.displayName || 'Pengguna Inventa';
  const currentAvatarUrl = userProfile?.photoDataUrl || user?.photoURL || '';

  if (!authReady) {
    return <PageLoadingScreen />;
  }

  if (!user) {
    return <LoginScreen />;
  }

  if (!isEmailVerified) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-6 py-12 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-sky-400">
            <MailCheck className="h-6 w-6" />
          </div>
          <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Verifikasi Alamat Email Anda
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Kami telah mengirim tautan verifikasi ke{' '}
            <strong className="font-mono text-slate-900 dark:text-white">{user.email}</strong>.
            Silakan buka email Anda dan klik tautan verifikasi untuk mengakses sistem sesuai level akun Anda.
          </p>

          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              onClick={handleCheckVerification}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Saya Sudah Verifikasi (Muat Ulang)</span>
            </button>
            <button
              type="button"
              disabled={resendingVerification}
              onClick={handleResendVerification}
              className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              {resendingVerification
                ? 'Mengirim Ulang...'
                : 'Kirim Ulang Email Verifikasi'}
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full rounded-lg px-4 py-2 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-300 dark:hover:text-white cursor-pointer"
            >
              Keluar Akun
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (userProfile && !userProfile.isActive && !isBootstrappedAdminAccount) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-6 py-12 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-lg dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300 bg-amber-50 text-amber-600 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-400">
            <Clock className="h-7 w-7" />
          </div>
          <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Menunggu Persetujuan Admin Utama
          </h1>
          <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Akun Anda (<strong className="font-mono text-slate-900 dark:text-white">{user.email}</strong>) telah terdaftar dan saat ini menunggu konfirmasi (Terima / Tolak) dari <strong>Admin Utama</strong> sebelum dapat mengakses sistem inventaris.
          </p>
          <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/80 p-3 text-left text-[11px] leading-relaxed text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-300">
            <p>
              💡 <strong>Informasi:</strong> Admin Utama dapat mengonfirmasi atau menolak akun Anda melalui menu <em>Pengaturan → Pengguna &amp; Level → Konfirmasi Pendaftaran Akun Baru</em>.
            </p>
          </div>
          <div className="mt-6 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 cursor-pointer shadow-sm"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Periksa Status Akun</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar Akun</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <CategoryDefinitionsProvider categories={categoryRecords} categorySchemas={categorySchemas}>
    <StatusDefinitionsProvider statuses={statusRecords}>
    <div id="app-shell-root" className={`flex min-h-dvh flex-col overflow-x-clip pb-16 transition-colors ${darkMode ? 'dark bg-slate-950 text-slate-100' : 'bg-[#F8FAFC] text-slate-900'}`}>
      {/* Fixed Modern Architectural Top Navbar */}
      <header className="no-print fixed top-0 right-0 left-0 z-30 flex h-14 shrink-0 items-stretch bg-slate-900/95 dark:bg-slate-950/95 border-b border-slate-800/80 backdrop-blur-md text-white">
        {/* Brand block matching desktop sidebar width */}
        <div
          className={`hidden shrink-0 items-center bg-[#0B1120] dark:bg-[#070B14] border-r border-slate-800/80 transition-all duration-200 md:flex ${
            sidebarCollapsed ? 'w-16 justify-center px-2' : 'w-64 justify-start px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveView(defaultLandingView)}
            className="flex items-center text-white whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 rounded-lg transition-opacity hover:opacity-90 cursor-pointer"
            aria-label="InventaApp Beranda"
          >
            <BrandLogo tone="navbar" collapsed={sidebarCollapsed} />
          </button>
        </div>

        <div className="flex min-w-0 flex-1 items-center justify-between gap-1.5 px-2.5 sm:gap-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            {/* Mobile Hamburger Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 text-white transition-all shadow-xs md:hidden cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Desktop Sidebar Toggle Button */}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 text-white transition-all shadow-xs md:inline-flex cursor-pointer"
              title={sidebarCollapsed ? 'Perluas Sidebar' : 'Ciutkan Sidebar'}
              aria-label="Ubah lebar sidebar"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Mobile Brand Title */}
            <button
              type="button"
              onClick={() => setActiveView(defaultLandingView)}
              className="flex min-w-0 items-center text-white whitespace-nowrap md:hidden cursor-pointer"
              aria-label="InventaApp Beranda"
            >
              <BrandLogo tone="navbar" size="sm" />
            </button>

            {/* Contextual Desktop Breadcrumb */}
            {appMenuControls.showBreadcrumb && (
              <div className="hidden lg:flex items-center gap-2 text-xs text-slate-300/90 min-w-0">
                <span className="font-medium text-slate-400 whitespace-nowrap">Ruang Kerja</span>
                <span className="text-slate-600" aria-hidden="true">/</span>
                <span className="font-semibold text-white truncate">{viewTitleMap[activeView]}</span>
                {(activeView === 'table' || activeView === 'qr-cards') && (
                  <>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="font-mono text-[11px] text-sky-300 tabular-nums whitespace-nowrap">
                      {visibleItems.length} aset
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <PWAInstallButton compact />
            {/* Real-time Alert Bell for Admin Utama (tabel notifikasi) */}
            {(isBootstrappedAdminAccount ||
              (realRole === 'admin' && Boolean(userProfile?.isActive))) &&
              user && (
                <AdminNotifikasiBell
                  isAdmin={
                    isBootstrappedAdminAccount ||
                    (realRole === 'admin' && Boolean(userProfile?.isActive))
                  }
                  adminUid={user.uid}
                  onOpenModal={() => setAdminNotifikasiModalOpen(true)}
                  onNotificationsChange={setAdminNotifikasiList}
                />
              )}

            {/* Notification Center */}
            {appMenuControls.showNotifications && (
              <HeaderHistoryNotifications
                userId={user.uid}
                isAdmin={isBootstrappedAdminAccount || realRole === 'admin'}
                canViewData={
                  permissions.canView &&
                  (isBootstrappedAdminAccount ||
                    (Boolean(userProfile?.isActive) && !loadingRolePermissions))
                }
                items={visibleItems}
                loadingItems={loadingData}
                onOpenHistoryForItem={(targetItemId) => {
                  if (!allowedMenus.history) return;
                  setHistoryFilterItemId(targetItemId);
                  setActiveView('history');
                }}
                onOpenAllHistory={() => {
                  if (!allowedMenus.history) return;
                  setHistoryFilterItemId('');
                  setActiveView('history');
                }}
                backupOverdueInfo={backupOverdueInfo}
                lastBackupAt={backupSchedule.lastBackupAt}
                canOpenDatabase={canAccessDatabaseMenu}
                onOpenDatabaseBackup={handleOpenDatabaseBackup}
              />
            )}

            {/* Quick Notification Sound Toggle in Header */}
            {appMenuControls.showSoundToggle && (
              <button
                type="button"
                onClick={toggleSound}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 text-white transition-all shadow-xs cursor-pointer"
                title={
                  soundEnabled
                    ? 'Suara Notifikasi Aktif (Klik untuk bisukan)'
                    : 'Suara Notifikasi Dibisukan (Klik untuk aktifkan)'
                }
                aria-label={
                  soundEnabled
                    ? 'Nonaktifkan suara notifikasi'
                    : 'Aktifkan suara notifikasi'
                }
                aria-pressed={soundEnabled}
              >
                {soundEnabled ? (
                  <Volume2 className="h-4 w-4 text-emerald-300" />
                ) : (
                  <VolumeX className="h-4 w-4 text-slate-400" />
                )}
              </button>
            )}

            {/* Quick Dark Mode Toggle in Header */}
            {appMenuControls.showThemeToggle && (
              <button
                type="button"
                onClick={() => setDarkMode((prev) => !prev)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 text-white transition-all shadow-xs cursor-pointer"
                title={darkMode ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
                aria-label="Toggle tema gelap/terang"
              >
                {darkMode ? (
                  <Sun className="h-4 w-4 text-amber-300" />
                ) : (
                  <Moon className="h-4 w-4 text-sky-200" />
                )}
              </button>
            )}

            {/* User Profile Trigger */}
            {appMenuControls.showProfilePill && (
              <button
                type="button"
                onClick={() => {
                  if (allowedMenus.profile) {
                    setActiveView('profile');
                  }
                }}
                disabled={!allowedMenus.profile}
                title={allowedMenus.profile ? 'Buka Profil Pengguna' : currentDisplayName}
                className={`hidden sm:flex items-center gap-2.5 rounded-xl border py-1 pl-1.5 pr-3 text-xs text-white transition-colors ${
                  activeView === 'profile'
                    ? 'border-blue-300/60 bg-white/20'
                    : 'border-white/15 bg-white/10 hover:bg-white/15'
                } ${allowedMenus.profile ? 'cursor-pointer' : 'cursor-default'}`}
              >
                {currentAvatarUrl ? (
                  <img
                    src={currentAvatarUrl}
                    alt={currentDisplayName}
                    className="h-7 w-7 shrink-0 rounded-lg object-cover ring-1 ring-white/35"
                  />
                ) : (
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 font-display text-[11px] font-bold text-white ring-1 ring-white/30">
                    {getUserInitials(currentDisplayName)}
                  </span>
                )}
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="max-w-[120px] truncate font-medium lg:max-w-[170px]">
                    {currentDisplayName}
                  </span>
                  <span className="text-slate-500" aria-hidden="true">·</span>
                  <span
                    className={`font-mono text-[11px] font-medium whitespace-nowrap ${
                      effectiveRole === 'admin'
                        ? 'text-emerald-300'
                        : effectiveRole === 'operator'
                          ? 'text-amber-300'
                          : effectiveRole === 'viewer'
                            ? 'text-slate-300'
                            : 'text-sky-300'
                    }`}
                  >
                    {permissions.label}
                    {previewRole ? '*' : ''}
                  </span>
                </div>
              </button>
            )}

            {/* Logout Button */}
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/10 hover:bg-red-500/90 active:scale-95 px-2.5 sm:px-3 text-xs font-semibold text-white transition-all shadow-xs whitespace-nowrap cursor-pointer"
              title="Keluar dari akun Anda"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex min-w-0 flex-1 pt-14 print:pt-0">
        {/* Architectural Dark Sidebar (Compact Icon Rail on Tablet md+, Full Sidebar on Desktop) */}
        <aside
          className={`no-print hidden shrink-0 flex-col bg-[#0B1120] dark:bg-[#070B14] border-r border-slate-800/80 text-slate-300 transition-[width] duration-200 md:fixed md:top-14 md:bottom-0 md:left-0 md:z-20 md:flex md:overflow-hidden ${
            sidebarCollapsed ? 'w-16' : 'w-64'
          }`}
        >
          {!sidebarCollapsed && (
            <div className="shrink-0 px-3 pt-3 pb-1.5">
              <div className="relative flex items-center rounded-lg border border-slate-800/90 bg-white/[0.03] px-2.5 py-1.5 transition-colors focus-within:border-sky-500/50 focus-within:bg-white/[0.055]">
                <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <input
                  type="text"
                  value={sidebarMenuQuery}
                  onChange={(e) => setSidebarMenuQuery(e.target.value)}
                  placeholder="Cari menu..."
                  aria-label="Cari menu sidebar"
                  className="ml-2 w-full min-w-0 bg-transparent text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none"
                />
                {sidebarMenuQuery && (
                  <button
                    type="button"
                    onClick={() => setSidebarMenuQuery('')}
                    aria-label="Bersihkan pencarian menu"
                    className="ml-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          <nav
            className="sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pt-2.5 pb-24 text-[13px] font-medium space-y-0.5"
            aria-label="Menu utama"
          >
            {(() => {
              const normalizedQuery = sidebarMenuQuery.trim().toLowerCase();
              const isFilteringMenu = normalizedQuery.length > 0 && !sidebarCollapsed;

              const isEntryActive = (entry: SidebarLayoutEntry): boolean => {
                if (entry.kind === 'group') {
                  if (activeMergedGroupId === entry.id) return true;
                  const children = sidebarLayout.items.filter(
                    (c) => c.parentId === entry.id && isSidebarEntryAllowed(c),
                  );
                  return children.some((c) => isEntryActive(c));
                }
                if (entry.kind === 'custom') {
                  if (entry.openCreateModal) return false;
                  const target = entry.targetView ?? 'table';
                  if (activeView !== target) return false;
                  if (entry.categorySlug) {
                    if (target === 'table') return activeBarangCategory === entry.categorySlug;
                    if (target === 'input-barang') return selectedInputCategory === entry.categorySlug;
                  }
                  return true;
                }
                return activeView === entry.id;
              };

              const renderDesktopLeafEntry = (
                entry: SidebarLayoutEntry,
                mergedGroupId: string | null = null,
                isNested = false,
              ) => {
                if (entry.kind === 'system' && entry.id === 'settings') {
                  const isSettingsViewActive =
                    activeView === 'settings' || activeView === 'database';
                  const parentMatches = entry.label.toLowerCase().includes(normalizedQuery);
                  const visibleSettingsSubs =
                    isFilteringMenu && !parentMatches
                      ? settingsSubMenus.filter((sub) =>
                          sub.label.toLowerCase().includes(normalizedQuery),
                        )
                      : settingsSubMenus;

                  if (isFilteringMenu && !parentMatches && visibleSettingsSubs.length === 0) {
                    return null;
                  }

                  const isSettingsSubmenuOpen = isFilteringMenu
                    ? true
                    : openSidebarGroups['settings-submenu'] ?? false;

                  return (
                    <div
                      key={entry.id}
                      className="space-y-0.5"
                      onPointerEnter={(e) => {
                        if (!allowSettingsHover || e.pointerType !== 'mouse') return;
                        setOpenSidebarGroups((prev) => ({
                          ...prev,
                          'settings-submenu': true,
                        }));
                      }}
                      onPointerLeave={(e) => {
                        if (!allowSettingsHover || e.pointerType !== 'mouse') return;
                        setOpenSidebarGroups((prev) => ({
                          ...prev,
                          'settings-submenu': false,
                        }));
                      }}
                    >
                      {!isNested && (
                        <div className="mt-3 border-t border-slate-800/75 pt-3">
                          <p className="px-2.5 pb-1 text-[11px] font-medium text-slate-500">
                            Sistem & Pengaturan
                          </p>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (!isSettingsViewActive) {
                            setOpenSidebarGroups((prev) => ({
                              ...prev,
                              'settings-submenu': true,
                            }));
                            setActiveMergedGroupId(mergedGroupId);
                            setActiveView('settings');
                          } else {
                            setOpenSidebarGroups((prev) => ({
                              ...prev,
                              'settings-submenu': !(prev['settings-submenu'] ?? false),
                            }));
                          }
                        }}
                        aria-expanded={isSettingsSubmenuOpen}
                        title={entry.label}
                        className={`group flex min-h-[38px] w-full items-center justify-between gap-2 rounded-lg ${
                          isNested ? 'px-2.5 py-1.5 text-xs' : 'px-2.5 py-2 text-[13px]'
                        } text-left transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 cursor-pointer ${
                          isSettingsViewActive
                            ? 'bg-white/[0.06] text-white font-semibold'
                            : isNested
                              ? 'text-slate-400 hover:bg-white/[0.045] hover:text-slate-100'
                              : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`transition-colors ${
                              isSettingsViewActive
                                ? 'text-sky-400'
                                : 'text-slate-400 group-hover:text-sky-300'
                            }`}
                          >
                            {renderSidebarMenuIconByName(
                              entry.iconName,
                              isNested ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0',
                            )}
                          </span>
                          <span className="truncate">{entry.label}</span>
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform duration-150 group-hover:text-slate-300 ${
                            isSettingsSubmenuOpen ? 'rotate-0' : '-rotate-90'
                          }`}
                        />
                      </button>

                      <AnimatePresence initial={false}>
                        {isSettingsSubmenuOpen && (
                          <motion.div
                            key="desktop-settings-submenu"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.16, ease: 'easeOut' }}
                            className="overflow-hidden"
                          >
                            <div className="mt-1 ml-3.5 space-y-0.5 border-l border-slate-800/80 pl-2.5">
                              {visibleSettingsSubs.map((sub) => {
                                const isSubActive =
                                  isSettingsViewActive &&
                                  currentSettingsTab === sub.id;
                                const showCount =
                                  sub.count !== undefined &&
                                  (sub.count > 0 ||
                                    sub.id === 'levels' ||
                                    sub.id === 'primary_admins');
                                return (
                                  <button
                                    key={`desktop-settings-sub-${sub.id}`}
                                    type="button"
                                    onClick={() => openSettingsSubTab(sub.id)}
                                    title={sub.label}
                                    className={`group flex min-h-[34px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs text-left transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 cursor-pointer ${
                                      isSubActive
                                        ? 'bg-blue-600/20 text-white font-semibold ring-1 ring-inset ring-blue-400/35 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]'
                                        : 'text-slate-400 hover:bg-white/[0.045] hover:text-slate-100'
                                    }`}
                                  >
                                    <span className="flex min-w-0 items-center gap-2">
                                      <span
                                        className={`transition-colors ${
                                          isSubActive
                                            ? 'text-sky-400'
                                            : 'text-slate-500 group-hover:text-sky-300'
                                        }`}
                                      >
                                        {renderSidebarMenuIconByName(
                                          sub.iconName,
                                          'h-3.5 w-3.5 shrink-0',
                                        )}
                                      </span>
                                      <span className="truncate">{sub.label}</span>
                                    </span>
                                    {showCount && (
                                      <span
                                        className={`shrink-0 font-mono text-[11px] tabular-nums ${
                                          isSubActive
                                            ? 'text-sky-300 font-semibold'
                                            : sub.highlightCount
                                              ? 'text-amber-400 font-semibold'
                                              : 'text-slate-500 group-hover:text-slate-300'
                                        }`}
                                      >
                                        {sub.count}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                }

                if (
                  isFilteringMenu &&
                  !entry.label.toLowerCase().includes(normalizedQuery)
                ) {
                  return null;
                }

                const isActive = isEntryActive(entry);
                const handleClick = () =>
                  executeSidebarEntryNavigation(entry, mergedGroupId);
                const isTableItem = entry.kind === 'system' && entry.id === 'table';

                return (
                  <div key={entry.id}>
                    <button
                      type="button"
                      onClick={handleClick}
                      title={entry.label}
                      className={`group relative flex min-h-[38px] w-full items-center justify-between gap-2.5 rounded-lg ${
                        isNested ? 'px-2.5 py-1.5 text-xs' : 'px-2.5 py-2 text-[13px]'
                      } text-left transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 cursor-pointer ${
                        isActive
                          ? 'bg-blue-600/20 text-white font-semibold ring-1 ring-inset ring-blue-400/35 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]'
                          : isNested
                            ? 'text-slate-400 hover:bg-white/[0.045] hover:text-slate-100'
                            : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`transition-colors ${
                            isActive
                              ? 'text-sky-400'
                              : isNested
                                ? 'text-slate-500 group-hover:text-sky-300'
                                : 'text-slate-400 group-hover:text-sky-300'
                          }`}
                        >
                          {renderSidebarMenuIconByName(
                            entry.iconName,
                            isNested ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0',
                          )}
                        </span>
                        <span className="truncate">{entry.label}</span>
                      </span>
                      {isTableItem ? (
                        <span
                          className={`shrink-0 font-mono text-[11px] tabular-nums ${
                            isActive
                              ? 'text-sky-300 font-semibold'
                              : 'text-slate-500 group-hover:text-slate-300'
                          }`}
                        >
                          {visibleItems.length}
                        </span>
                      ) : entry.badgeText ? (
                        <span
                          className={`shrink-0 font-mono text-[10.5px] font-medium ${
                            isActive
                              ? 'text-sky-300'
                              : 'text-slate-500 group-hover:text-slate-300'
                          }`}
                        >
                          {entry.badgeText}
                        </span>
                      ) : null}
                    </button>
                  </div>
                );
              };

              const topLevelEntries = sidebarLayout.items.filter(
                (item) => !item.parentId && item.visible,
              );

              const renderedEntries = topLevelEntries
                .map((entry) => {
                  if (entry.kind === 'group') {
                    const groupChildren = sidebarLayout.items.filter(
                      (c) => c.parentId === entry.id && isSidebarEntryAllowed(c),
                    );
                    if (groupChildren.length === 0) return null;
                    const groupActive = isEntryActive(entry);

                    if (sidebarCollapsed) {
                      return (
                        <div key={entry.id}>
                          <button
                            type="button"
                            onClick={() =>
                              executeSidebarEntryNavigation(
                                groupChildren[0],
                                entry.groupDisplayMode === 'tabs' ? entry.id : null,
                              )
                            }
                            title={`${entry.label} (${groupChildren.length} menu)`}
                            className={`mx-auto flex h-9 w-9 items-center justify-center rounded-lg transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 cursor-pointer ${
                              groupActive
                                ? 'bg-blue-600/25 text-sky-300 ring-1 ring-inset ring-blue-400/40'
                                : 'text-slate-400 hover:bg-white/[0.06] hover:text-white'
                            }`}
                          >
                            {renderSidebarMenuIconByName(entry.iconName, 'h-4 w-4 shrink-0')}
                          </button>
                        </div>
                      );
                    }

                    const groupMatches = entry.label
                      .toLowerCase()
                      .includes(normalizedQuery);
                    const filteredChildren =
                      isFilteringMenu && !groupMatches
                        ? groupChildren.filter((c) =>
                            c.label.toLowerCase().includes(normalizedQuery),
                          )
                        : groupChildren;
                    if (isFilteringMenu && !groupMatches && filteredChildren.length === 0) {
                      return null;
                    }

                    if (entry.groupDisplayMode === 'tabs') {
                      return (
                        <div key={entry.id}>
                          <button
                            type="button"
                            onClick={() =>
                              executeSidebarEntryNavigation(groupChildren[0], entry.id)
                            }
                            title={`${entry.label} (${groupChildren.map((c) => c.label).join(' · ')})`}
                            className={`group flex min-h-[38px] w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 cursor-pointer ${
                              groupActive
                                ? 'bg-blue-600/20 text-white font-semibold ring-1 ring-inset ring-blue-400/35 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]'
                                : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`transition-colors ${
                                  groupActive
                                    ? 'text-sky-400'
                                    : 'text-slate-400 group-hover:text-sky-300'
                                }`}
                              >
                                {renderSidebarMenuIconByName(entry.iconName, 'h-4 w-4 shrink-0')}
                              </span>
                              <span className="truncate">{entry.label}</span>
                            </span>
                            <span
                              className={`shrink-0 font-mono text-[11px] tabular-nums ${
                                groupActive
                                  ? 'text-sky-300 font-semibold'
                                  : 'text-slate-500 group-hover:text-slate-300'
                              }`}
                            >
                              {groupChildren.length}
                            </span>
                          </button>
                        </div>
                      );
                    }

                    const isGroupOpen = isFilteringMenu
                      ? true
                      : openSidebarGroups[entry.id] ?? true;
                    return (
                      <div key={entry.id} className="space-y-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenSidebarGroups((prev) => ({
                              ...prev,
                              [entry.id]: !(prev[entry.id] ?? true),
                            }))
                          }
                          aria-expanded={isGroupOpen}
                          title={entry.label}
                          className={`group flex min-h-[38px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 cursor-pointer ${
                            groupActive
                              ? 'bg-white/[0.06] text-white font-semibold'
                              : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`transition-colors ${
                                groupActive
                                  ? 'text-sky-400'
                                  : 'text-slate-400 group-hover:text-sky-300'
                              }`}
                            >
                              {renderSidebarMenuIconByName(entry.iconName, 'h-4 w-4 shrink-0')}
                            </span>
                            <span className="truncate">{entry.label}</span>
                          </span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform duration-150 group-hover:text-slate-300 ${
                              isGroupOpen ? 'rotate-0' : '-rotate-90'
                            }`}
                          />
                        </button>

                        <AnimatePresence initial={false}>
                          {isGroupOpen && (
                            <motion.div
                              key={`desktop-group-${entry.id}`}
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.16, ease: 'easeOut' }}
                              className="overflow-hidden"
                            >
                              <div className="mt-1 ml-3.5 space-y-0.5 border-l border-slate-800/80 pl-2.5">
                                {filteredChildren.map((child) =>
                                  renderDesktopLeafEntry(child, null, true),
                                )}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  }

                  if (!isSidebarEntryAllowed(entry)) return null;

                  if (sidebarCollapsed) {
                    const isActive = isEntryActive(entry);
                    return (
                      <div key={entry.id} className="space-y-1">
                        {entry.id === 'settings' && (
                          <div className="mx-2 my-2 border-t border-slate-800/80" />
                        )}
                        <button
                          type="button"
                          onClick={() => executeSidebarEntryNavigation(entry, null)}
                          title={entry.label}
                          className={`mx-auto flex h-9 w-9 items-center justify-center rounded-lg transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 cursor-pointer ${
                            isActive
                              ? 'bg-blue-600/25 text-sky-300 ring-1 ring-inset ring-blue-400/40'
                              : 'text-slate-400 hover:bg-white/[0.06] hover:text-white'
                          }`}
                        >
                          {renderSidebarMenuIconByName(entry.iconName, 'h-4 w-4 shrink-0')}
                        </button>
                      </div>
                    );
                  }

                  return renderDesktopLeafEntry(entry, null, false);
                })
                .filter(Boolean);

              return (
                <>
                  {!sidebarCollapsed && !isFilteringMenu && (
                    <p className="px-2.5 pb-1 text-[11px] font-medium text-slate-500">
                      Navigasi Utama
                    </p>
                  )}
                  {renderedEntries.length > 0 ? (
                    renderedEntries
                  ) : (
                    <div className="px-3 py-8 text-center">
                      <p className="text-xs font-medium text-slate-400">
                        Menu tidak ditemukan
                      </p>
                      <button
                        type="button"
                        onClick={() => setSidebarMenuQuery('')}
                        className="mt-2 text-[11px] font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
                      >
                        Reset pencarian
                      </button>
                    </div>
                  )}
                </>
              );
            })()}
          </nav>
        </aside>

        {/* Mobile Sidebar Drawer (< md) */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              key="mobile-drawer-root"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="no-print fixed inset-0 z-40 flex overscroll-none md:hidden"
            >
              <div
                className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
                onClick={() => setMobileMenuOpen(false)}
              />
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                className="relative z-10 flex h-full w-72 max-w-[84vw] flex-col overflow-hidden bg-[#0B1120] dark:bg-[#070B14] text-slate-300 shadow-2xl border-r border-slate-800/80"
              >
                {/* Mobile Drawer Header */}
                <div className="flex h-14 shrink-0 items-center justify-between bg-[#0B1120] dark:bg-[#070B14] px-4 text-white border-b border-slate-800/80">
                  <BrandLogo tone="navbar" size="sm" />
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-white/[0.08] hover:text-white active:scale-95 transition cursor-pointer"
                    aria-label="Tutup menu"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Compact Mobile Account Strip */}
                {appMenuControls.showProfilePill && (
                  <button
                    type="button"
                    onClick={() => {
                      if (allowedMenus.profile) {
                        setActiveView('profile');
                        setMobileMenuOpen(false);
                      }
                    }}
                    disabled={!allowedMenus.profile}
                    className={`flex w-full shrink-0 items-center gap-2.5 border-b border-slate-800/80 px-4 py-3 text-left transition-colors ${
                      activeView === 'profile'
                        ? 'bg-white/[0.06]'
                        : 'hover:bg-white/[0.035]'
                    } ${allowedMenus.profile ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    {currentAvatarUrl ? (
                      <img
                        src={currentAvatarUrl}
                        alt={currentDisplayName}
                        className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-white/20"
                      />
                    ) : (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600/25 ring-1 ring-blue-400/35 font-display text-xs font-bold text-sky-300">
                        {getUserInitials(currentDisplayName)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-white">
                        {currentDisplayName}
                      </p>
                      <p className="truncate text-[11px] text-slate-400">
                        {permissions.label}
                        {previewRole ? ' · Pratinjau' : ''}
                      </p>
                    </div>
                  </button>
                )}

                {/* Mobile Drawer Quick Menu Filter */}
                <div className="shrink-0 px-3 pt-3 pb-1.5">
                  <div className="relative flex items-center rounded-lg border border-slate-800/90 bg-white/[0.03] px-2.5 py-2 transition-colors focus-within:border-sky-500/50 focus-within:bg-white/[0.055]">
                    <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    <input
                      type="text"
                      value={sidebarMenuQuery}
                      onChange={(e) => setSidebarMenuQuery(e.target.value)}
                      placeholder="Cari menu..."
                      aria-label="Cari menu navigasi"
                      className="ml-2 w-full min-w-0 bg-transparent text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none"
                    />
                    {sidebarMenuQuery && (
                      <button
                        type="button"
                        onClick={() => setSidebarMenuQuery('')}
                        aria-label="Bersihkan pencarian menu"
                        className="ml-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <nav
                  className="sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-2.5 pb-24 text-[13px] font-medium space-y-0.5"
                  aria-label="Menu utama"
                >
                  {(() => {
                    const normalizedQuery = sidebarMenuQuery.trim().toLowerCase();
                    const isFilteringMenu = normalizedQuery.length > 0;

                    const isEntryActive = (entry: SidebarLayoutEntry): boolean => {
                      if (entry.kind === 'group') {
                        if (activeMergedGroupId === entry.id) return true;
                        const children = sidebarLayout.items.filter(
                          (c) => c.parentId === entry.id && isSidebarEntryAllowed(c),
                        );
                        return children.some((c) => isEntryActive(c));
                      }
                      if (entry.kind === 'custom') {
                        if (entry.openCreateModal) return false;
                        const target = entry.targetView ?? 'table';
                        if (activeView !== target) return false;
                        if (entry.categorySlug) {
                          if (target === 'table') return activeBarangCategory === entry.categorySlug;
                          if (target === 'input-barang') return selectedInputCategory === entry.categorySlug;
                        }
                        return true;
                      }
                      return activeView === entry.id;
                    };

                    const renderMobileLeafEntry = (
                      entry: SidebarLayoutEntry,
                      mergedGroupId: string | null = null,
                      isNested = false,
                    ) => {
                      if (entry.kind === 'system' && entry.id === 'settings') {
                        const isSettingsViewActive =
                          activeView === 'settings' || activeView === 'database';
                        const parentMatches = entry.label
                          .toLowerCase()
                          .includes(normalizedQuery);
                        const visibleSettingsSubs =
                          isFilteringMenu && !parentMatches
                            ? settingsSubMenus.filter((sub) =>
                                sub.label.toLowerCase().includes(normalizedQuery),
                              )
                            : settingsSubMenus;

                        if (
                          isFilteringMenu &&
                          !parentMatches &&
                          visibleSettingsSubs.length === 0
                        ) {
                          return null;
                        }

                        const isSettingsSubmenuOpen = isFilteringMenu
                          ? true
                          : openSidebarGroups['settings-submenu'] ?? false;

                        return (
                          <div key={entry.id} className="space-y-0.5">
                            {!isNested && (
                              <div className="mt-3 border-t border-slate-800/75 pt-3">
                                <p className="px-2.5 pb-1 text-[11px] font-medium text-slate-500">
                                  Sistem & Pengaturan
                                </p>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setOpenSidebarGroups((prev) => ({
                                  ...prev,
                                  'settings-submenu': !(
                                    prev['settings-submenu'] ?? false
                                  ),
                                }))
                              }
                              aria-expanded={isSettingsSubmenuOpen}
                              className={`group flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg ${
                                isNested ? 'px-2.5 py-2 text-xs' : 'px-2.5 py-2.5 text-[13px]'
                              } text-left transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 cursor-pointer ${
                                isSettingsViewActive
                                  ? 'bg-white/[0.06] text-white font-semibold'
                                  : isNested
                                    ? 'text-slate-400 hover:bg-white/[0.045] hover:text-slate-100'
                                    : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <span
                                  className={`transition-colors ${
                                    isSettingsViewActive
                                      ? 'text-sky-400'
                                      : 'text-slate-400 group-hover:text-sky-300'
                                  }`}
                                >
                                  {renderSidebarMenuIconByName(
                                    entry.iconName,
                                    isNested ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0',
                                  )}
                                </span>
                                <span className="truncate">{entry.label}</span>
                              </span>
                              <ChevronDown
                                className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-150 ${
                                  isSettingsSubmenuOpen ? 'rotate-0' : '-rotate-90'
                                }`}
                              />
                            </button>

                            <AnimatePresence initial={false}>
                              {isSettingsSubmenuOpen && (
                                <motion.div
                                  key="mobile-settings-submenu"
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: 'auto' }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.16, ease: 'easeOut' }}
                                  className="overflow-hidden"
                                >
                                  <div className="mt-1 ml-3.5 space-y-0.5 border-l border-slate-800/80 pl-2.5">
                                    {visibleSettingsSubs.map((sub) => {
                                      const isSubActive =
                                        isSettingsViewActive &&
                                        currentSettingsTab === sub.id;
                                      const showCount =
                                        sub.count !== undefined &&
                                        (sub.count > 0 ||
                                          sub.id === 'levels' ||
                                          sub.id === 'primary_admins');
                                      return (
                                        <button
                                          key={`mobile-settings-sub-${sub.id}`}
                                          type="button"
                                          onClick={() => openSettingsSubTab(sub.id)}
                                          className={`group flex min-h-[38px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs text-left transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 cursor-pointer ${
                                            isSubActive
                                              ? 'bg-blue-600/20 text-white font-semibold ring-1 ring-inset ring-blue-400/35 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]'
                                              : 'text-slate-400 hover:bg-white/[0.045] hover:text-slate-100'
                                          }`}
                                        >
                                          <span className="flex min-w-0 items-center gap-2">
                                            <span
                                              className={`transition-colors ${
                                                isSubActive
                                                  ? 'text-sky-400'
                                                  : 'text-slate-500 group-hover:text-sky-300'
                                              }`}
                                            >
                                              {renderSidebarMenuIconByName(
                                                sub.iconName,
                                                'h-3.5 w-3.5 shrink-0',
                                              )}
                                            </span>
                                            <span className="truncate">{sub.label}</span>
                                          </span>
                                          {showCount && (
                                            <span
                                              className={`shrink-0 font-mono text-[11px] tabular-nums ${
                                                isSubActive
                                                  ? 'text-sky-300 font-semibold'
                                                  : sub.highlightCount
                                                    ? 'text-amber-400 font-semibold'
                                                    : 'text-slate-500'
                                              }`}
                                            >
                                              {sub.count}
                                            </span>
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      }

                      if (
                        isFilteringMenu &&
                        !entry.label.toLowerCase().includes(normalizedQuery)
                      ) {
                        return null;
                      }

                      const isActive = isEntryActive(entry);
                      const handleClick = () =>
                        executeSidebarEntryNavigation(entry, mergedGroupId);
                      const isTableItem = entry.kind === 'system' && entry.id === 'table';

                      return (
                        <div key={entry.id}>
                          <button
                            type="button"
                            onClick={handleClick}
                            className={`group flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-lg ${
                              isNested ? 'px-2.5 py-2 text-xs' : 'px-2.5 py-2.5 text-[13px]'
                            } text-left transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 cursor-pointer ${
                              isActive
                                ? 'bg-blue-600/20 text-white font-semibold ring-1 ring-inset ring-blue-400/35 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]'
                                : isNested
                                  ? 'text-slate-400 hover:bg-white/[0.045] hover:text-slate-100'
                                  : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`transition-colors ${
                                  isActive
                                    ? 'text-sky-400'
                                    : isNested
                                      ? 'text-slate-500 group-hover:text-sky-300'
                                      : 'text-slate-400 group-hover:text-sky-300'
                                }`}
                              >
                                {renderSidebarMenuIconByName(
                                  entry.iconName,
                                  isNested ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0',
                                )}
                              </span>
                              <span className="truncate">{entry.label}</span>
                            </span>
                            {isTableItem ? (
                              <span
                                className={`shrink-0 font-mono text-[11px] tabular-nums ${
                                  isActive ? 'text-sky-300 font-semibold' : 'text-slate-500'
                                }`}
                              >
                                {visibleItems.length}
                              </span>
                            ) : entry.badgeText ? (
                              <span
                                className={`shrink-0 font-mono text-[10.5px] font-medium ${
                                  isActive ? 'text-sky-300' : 'text-slate-500'
                                }`}
                              >
                                {entry.badgeText}
                              </span>
                            ) : null}
                          </button>
                        </div>
                      );
                    };

                    const topLevelEntries = sidebarLayout.items.filter(
                      (item) => !item.parentId && item.visible,
                    );

                    const renderedMobileEntries = topLevelEntries
                      .map((entry) => {
                        if (entry.kind === 'group') {
                          const groupChildren = sidebarLayout.items.filter(
                            (c) => c.parentId === entry.id && isSidebarEntryAllowed(c),
                          );
                          if (groupChildren.length === 0) return null;
                          const groupActive = isEntryActive(entry);
                          const groupMatches = entry.label
                            .toLowerCase()
                            .includes(normalizedQuery);
                          const filteredChildren =
                            isFilteringMenu && !groupMatches
                              ? groupChildren.filter((c) =>
                                  c.label.toLowerCase().includes(normalizedQuery),
                                )
                              : groupChildren;
                          if (
                            isFilteringMenu &&
                            !groupMatches &&
                            filteredChildren.length === 0
                          ) {
                            return null;
                          }

                          if (entry.groupDisplayMode === 'tabs') {
                            return (
                              <div key={entry.id}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    executeSidebarEntryNavigation(
                                      groupChildren[0],
                                      entry.id,
                                    )
                                  }
                                  className={`group flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2.5 text-left transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 cursor-pointer ${
                                    groupActive
                                      ? 'bg-blue-600/20 text-white font-semibold ring-1 ring-inset ring-blue-400/35'
                                      : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
                                  }`}
                                >
                                  <span className="flex min-w-0 items-center gap-2.5">
                                    <span
                                      className={`transition-colors ${
                                        groupActive
                                          ? 'text-sky-400'
                                          : 'text-slate-400 group-hover:text-sky-300'
                                      }`}
                                    >
                                      {renderSidebarMenuIconByName(entry.iconName, 'h-4 w-4 shrink-0')}
                                    </span>
                                    <span className="truncate">{entry.label}</span>
                                  </span>
                                  <span
                                    className={`shrink-0 font-mono text-[11px] tabular-nums ${
                                      groupActive ? 'text-sky-300 font-semibold' : 'text-slate-500'
                                    }`}
                                  >
                                    {groupChildren.length}
                                  </span>
                                </button>
                              </div>
                            );
                          }

                          const isGroupOpen = isFilteringMenu
                            ? true
                            : openSidebarGroups[entry.id] ?? true;
                          return (
                            <div key={entry.id} className="space-y-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenSidebarGroups((prev) => ({
                                    ...prev,
                                    [entry.id]: !(prev[entry.id] ?? true),
                                  }))
                                }
                                aria-expanded={isGroupOpen}
                                className={`group flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2.5 text-left transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 cursor-pointer ${
                                  groupActive
                                    ? 'bg-white/[0.06] text-white font-semibold'
                                    : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
                                }`}
                              >
                                <span className="flex min-w-0 items-center gap-2.5">
                                  <span
                                    className={`transition-colors ${
                                      groupActive
                                        ? 'text-sky-400'
                                        : 'text-slate-400 group-hover:text-sky-300'
                                    }`}
                                  >
                                    {renderSidebarMenuIconByName(entry.iconName, 'h-4 w-4 shrink-0')}
                                  </span>
                                  <span className="truncate">{entry.label}</span>
                                </span>
                                <ChevronDown
                                  className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-150 ${
                                    isGroupOpen ? 'rotate-0' : '-rotate-90'
                                  }`}
                                />
                              </button>

                              <AnimatePresence initial={false}>
                                {isGroupOpen && (
                                  <motion.div
                                    key={`mobile-group-${entry.id}`}
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    exit={{ opacity: 0, height: 0 }}
                                    transition={{ duration: 0.16, ease: 'easeOut' }}
                                    className="overflow-hidden"
                                  >
                                    <div className="mt-1 ml-3.5 space-y-0.5 border-l border-slate-800/80 pl-2.5">
                                      {filteredChildren.map((child) =>
                                        renderMobileLeafEntry(child, null, true),
                                      )}
                                    </div>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          );
                        }

                        if (!isSidebarEntryAllowed(entry)) return null;
                        return renderMobileLeafEntry(entry, null, false);
                      })
                      .filter(Boolean);

                    return (
                      <>
                        {!isFilteringMenu && (
                          <p className="px-2.5 pb-1 text-[11px] font-medium text-slate-500">
                            Navigasi Utama
                          </p>
                        )}
                        {renderedMobileEntries.length > 0 ? (
                          renderedMobileEntries
                        ) : (
                          <div className="px-3 py-8 text-center">
                            <p className="text-xs font-medium text-slate-400">
                              Menu tidak ditemukan
                            </p>
                            <button
                              type="button"
                              onClick={() => setSidebarMenuQuery('')}
                              className="mt-2 text-[11px] font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
                            >
                              Reset pencarian
                            </button>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </nav>

                {allowedMenus.settings && appMenuControls.showManageSidebarShortcut && (
                  <div className="shrink-0 border-t border-slate-800/80 bg-slate-950/40 p-2.5">
                    <button
                      type="button"
                      onClick={() => openSettingsSubTab('appearance')}
                      className="flex min-h-[40px] w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.05] hover:text-white transition-colors cursor-pointer"
                    >
                      <SlidersHorizontal className="h-4 w-4 shrink-0 text-slate-400" />
                      <span className="truncate">Atur Menu Sidebar</span>
                    </button>
                  </div>
                )}
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Content Canvas (#ECF0F5) */}
        <div
          className={`flex min-w-0 flex-1 flex-col transition-[padding] duration-200 print:pl-0 ${
            sidebarCollapsed ? 'md:pl-16' : 'md:pl-64'
          }`}
        >
          <main className="@container/main w-full flex-1 overflow-x-clip px-3 py-3 sm:px-5 sm:py-4 lg:px-6 lg:py-5">
            {/* Print-Only Corporate Letterhead & Formal Report Header (for table, qr-cards, history) */}
            {activeView !== 'export' && (
              <>
                <header className="print-only print-thermal-hide uppercase mb-4 border-b-2 border-slate-900 pb-3 text-slate-900">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <BrandLogoMark size="lg" className="h-11 w-11 shrink-0" />
                      <div className="min-w-0">
                        <p className="font-display text-sm font-bold tracking-wide text-slate-900 uppercase">
                          {letterheadConfig.companyName || DEFAULT_LETTERHEAD_CONFIG.companyName}
                        </p>
                        <p className="text-[11px] font-semibold text-blue-800 uppercase">
                          {letterheadConfig.department || DEFAULT_LETTERHEAD_CONFIG.department}
                        </p>
                        <p className="text-[10px] text-slate-600">
                          {letterheadConfig.address} · {letterheadConfig.contact}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 border border-slate-300 bg-slate-50 px-3 py-1.5 text-right">
                      <p className="font-display text-xs font-bold tracking-wide text-slate-900 uppercase">
                        {activeTableTitle}
                      </p>
                      <p className="mt-0.5 font-mono text-[9.5px] text-slate-600 tabular-nums">
                        Doc: INV/{activeView === 'history' ? 'AUD' : activeView === 'qr-cards' ? 'QR' : 'TBL'}/{(() => {
                          const d = new Date();
                          return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
                        })()}
                      </p>
                      <p className="font-mono text-[9.5px] text-slate-600 tabular-nums">
                        Cetak:{' '}
                        {new Date().toLocaleDateString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}{' '}
                        · Oleh: <strong className="font-sans text-slate-900">{currentDisplayName}</strong>
                      </p>
                    </div>
                  </div>
                  {(isSearching || statusFilter !== 'Semua' || (activeView === 'table' && activeBarangCategory !== 'all')) && (
                    <div className="mt-2 border border-slate-300 bg-slate-50 px-2.5 py-1 text-[10px] text-slate-700">
                      Cakupan data:{' '}
                      <strong>
                        {activeView === 'table' && activeCategoryMeta
                          ? `Kategori: ${activeCategoryMeta.shortTitle} · `
                          : ''}
                        Status: {statusFilter}
                        {searchQuery.trim() ? ` · Pencarian: "${searchQuery.trim()}"` : ''}
                      </strong>{' '}
                      ({filteredItems.length} dari {categoryScopedItems.length} unit)
                    </div>
                  )}
                  {(activeView === 'table' || activeView === 'history') && (() => {
                    const printStatusCols = buildDynamicPrintStatusColumns(
                      categoryScopedItems,
                      statusRecords,
                    );
                    const totalCells = 1 + printStatusCols.length;
                    const gridColsClass =
                      totalCells <= 4
                        ? 'grid-cols-4'
                        : totalCells === 5
                          ? 'grid-cols-5'
                          : totalCells === 6
                            ? 'grid-cols-6'
                            : totalCells === 7
                              ? 'grid-cols-7'
                              : 'grid-cols-4';
                    return (
                      <div className="mt-2.5 overflow-hidden border border-slate-300 bg-white text-center text-[9.5px]">
                        <div className={`-mr-px -mb-px grid ${gridColsClass}`}>
                          <div className="border-r border-b border-slate-200 px-2 py-1">
                            <span className="block text-slate-500">Total Aset</span>
                            <strong className="font-mono text-xs text-slate-900 tabular-nums">
                              {filteredItems.length}
                            </strong>
                          </div>
                          {printStatusCols.map((col) => {
                            const count =
                              statusCounts[col.label] ??
                              categoryScopedItems.filter(
                                (it) => normalizeStatusKey(it.statusBarang) === col.key,
                              ).length;
                            return (
                              <div
                                key={col.key}
                                className="border-r border-b border-slate-200 px-2 py-1"
                              >
                                <span className="block truncate text-slate-500">
                                  {col.label}
                                </span>
                                <strong
                                  className={`font-mono text-xs tabular-nums ${col.textClass}`}
                                >
                                  {count}
                                </strong>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </header>

                {/* Print-Only Compact Thermal Mini Header (58mm / 80mm) */}
                <div className="print-thermal-only uppercase mb-2 border-b border-dashed border-slate-700 pb-1.5 text-center text-slate-900">
                  <p className="font-display text-[11px] font-bold uppercase">
                    {letterheadConfig.companyName || DEFAULT_LETTERHEAD_CONFIG.companyName}
                  </p>
                  <p className="text-[9px] font-semibold uppercase text-slate-700">
                    {activeView === 'qr-cards'
                      ? 'LABEL ASET QR INVENTARIS'
                      : activeTableTitle}
                  </p>
                  <p className="font-mono text-[8.5px] text-slate-600">
                    {new Date().toLocaleDateString('id-ID')} · {filteredItems.length} aset
                  </p>
                </div>
              </>
            )}

            {/* Crisp Desktop Page Header & Unboxed Breadcrumb */}
            <div className="no-print mb-5 flex flex-col gap-3 border-b border-slate-200/80 pb-4 dark:border-slate-800/80 sm:mb-6 @[820px]/main:flex-row @[820px]/main:items-end @[820px]/main:justify-between">
              <AnimatePresence mode="wait" custom={slideDirection} initial={false}>
                <motion.div
                  key={`${activeView}-${activeBarangCategory}-${activeView === 'input-barang' ? selectedInputCategory : 'none'}`}
                  custom={slideDirection}
                  variants={HEADER_SLIDE_VARIANTS}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  className="min-w-0 flex-1 space-y-1"
                >
                  {appMenuControls.showBreadcrumb && (
                    <nav
                      aria-label="Breadcrumb"
                      className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"
                    >
                      <button
                        type="button"
                        onClick={() => setActiveView(defaultLandingView)}
                        className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-sky-400 hover:underline transition-colors cursor-pointer"
                      >
                        <Home className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Beranda</span>
                      </button>
                      <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                        /
                      </span>
                      {activeView === 'table' && activeCategoryMeta ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSelectBarangCategoryTable('all')}
                            className="font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-sky-400 hover:underline transition-colors cursor-pointer"
                          >
                            Data Barang
                          </button>
                          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                            /
                          </span>
                          <span className="font-medium text-blue-700 dark:text-sky-400">
                            {activeCategoryMeta.shortTitle}
                          </span>
                        </>
                      ) : activeView === 'input-barang' ? (
                        <>
                          <span className="font-medium text-slate-600 dark:text-slate-300">
                            Input Barang
                          </span>
                          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                            /
                          </span>
                          <span className="font-medium text-emerald-700 dark:text-emerald-400">
                            {selectedInputCategoryMeta.shortTitle}
                          </span>
                        </>
                      ) : (
                        <span className="font-medium text-blue-700 dark:text-sky-400">
                          {viewTitleMap[activeView]}
                        </span>
                      )}
                    </nav>
                  )}
                  <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                    {activeTableTitle}
                  </h1>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {activeTableSubtitle}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            {realRole === 'admin' && previewRole !== null && (
              <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/30 px-4 py-2.5 text-xs text-slate-800 dark:text-slate-200 shadow-xs">
                <span>
                  <strong>Mode Pratinjau UI Aktif:</strong> Anda sedang melihat tampilan sebagai level{' '}
                  <strong>{getRoleMeta(previewRole, rolePermissions).label}</strong>.
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewRole(null)}
                  className="rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-800 px-3 py-1 font-semibold text-blue-700 dark:text-sky-300 hover:bg-blue-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Kembali ke Admin
                </button>
              </div>
            )}

            <OperationProgressBar
              active={
                pdfExportState.active ||
                csvExportState.active ||
                zipExportState.active ||
                seeding ||
                deleting ||
                loadingData ||
                loadingUsers
              }
              progress={
                pdfExportState.active
                  ? pdfExportState.progress
                  : csvExportState.active
                    ? csvExportState.progress
                    : zipExportState.active
                      ? zipExportState.progress
                      : null
              }
              tone={
                pdfExportState.active
                  ? 'blue'
                  : csvExportState.active || zipExportState.active
                    ? 'mint'
                    : deleting
                      ? 'amber'
                      : 'blue'
              }
              label={
                pdfExportState.active
                  ? pdfExportState.label
                  : csvExportState.active
                    ? csvExportState.label
                    : zipExportState.active
                      ? zipExportState.label
                      : seeding
                        ? 'Menyinkronkan data contoh ke database...'
                        : deleting
                          ? 'Menghapus barang & menyinkronkan database...'
                          : loadingData
                            ? 'Menyinkronkan data inventaris terbaru...'
                            : 'Menyinkronkan daftar pengguna...'
              }
              className="mb-5"
            />

            {/* Merged Group Tab Bar (when Admin Utama merges menus in 'tabs' mode) */}
            {activeMergedGroup && (
              <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-2.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-sky-400">
                    {renderSidebarMenuIconByName(
                      activeMergedGroup.group.iconName,
                      'h-4 w-4',
                    )}
                  </span>
                  <span>{activeMergedGroup.group.label}</span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <Layers className="h-3 w-3" />
                    {activeMergedGroup.children.length} tab
                  </span>
                </div>
                <div
                  role="tablist"
                  aria-label={`Tab menu ${activeMergedGroup.group.label}`}
                  className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 shadow-2xs dark:border-slate-700/80 dark:bg-slate-800/90"
                >
                  {activeMergedGroup.children.map((child) => {
                    const childTarget = (
                      child.kind === 'custom'
                        ? child.targetView ?? 'table'
                        : child.id
                    ) as NavView;
                    const isTabActive =
                      activeView === childTarget &&
                      (!child.categorySlug ||
                        (childTarget === 'table'
                          ? activeBarangCategory === child.categorySlug
                          : childTarget === 'input-barang'
                            ? selectedInputCategory === child.categorySlug
                            : true));
                    return (
                      <button
                        key={child.id}
                        type="button"
                        role="tab"
                        aria-selected={isTabActive}
                        onClick={() =>
                          executeSidebarEntryNavigation(
                            child,
                            activeMergedGroup.group.id,
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                          isTabActive
                            ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                            : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                        }`}
                      >
                        {renderSidebarMenuIconByName(child.iconName, 'h-3.5 w-3.5')}
                        <span>{child.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Users Management View OR Change History View OR Dashboard View OR Filtered List Views */}
            <AnimatePresence mode="wait" custom={slideDirection} initial={false}>
              <motion.div
                key={activeView}
                custom={slideDirection}
                variants={VIEW_SLIDE_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                className="w-full"
              >
            {activeView === 'database' ? (
              <SidebarSettingsView
                isAdmin={
                  isPrimaryAdminActive ||
                  (effectiveRole === 'admin' && permissions.canManageUsers)
                }
                isPrimaryAdmin={isPrimaryAdminActive}
                user={user}
                displayName={currentDisplayName}
                roleLabel={permissions.label}
                currentUserId={user.uid}
                users={allUsers}
                loadingUsers={loadingUsers}
                invites={allInvites}
                loadingInvites={loadingInvites}
                primaryAdmins={primaryAdmins}
                loadingPrimaryAdmins={loadingPrimaryAdmins}
                openPrimaryAdminRequest={openPrimaryAdminRequest}
                onConsumePrimaryAdminRequest={handleConsumePrimaryAdminRequest}
                previewRole={previewRole}
                onChangePreviewRole={setPreviewRole}
                rolePermissions={rolePermissions}
                loadingRolePermissions={loadingRolePermissions}
                allowedMenus={allowedMenus}
                onSaveRolePermissions={saveRolePermissions}
                dashboardLayout={dashboardLayout}
                loadingDashboardLayout={loadingDashboardLayout}
                onSaveDashboardLayout={handleSaveDashboardLayout}
                sidebarLayout={sidebarLayout}
                loadingSidebarLayout={loadingSidebarLayout}
                onSaveSidebarLayout={handleSaveSidebarLayout}
                appMenuControls={appMenuControls}
                loadingAppMenuControls={loadingAppMenuControls}
                onSaveAppMenuControls={handleSaveAppMenuControls}
                tableActionItems={tableActionItems}
                categories={categoryRecords}
                items={items}
                backupSchedule={backupSchedule}
                loadingBackupSchedule={loadingBackupSchedule}
                onSaveBackupSchedule={handleSaveBackupSchedule}
                onRecordBackupComplete={handleRecordBackupComplete}
                letterheadConfig={letterheadConfig}
                loadingLetterheadConfig={loadingLetterheadConfig}
                onSaveLetterheadConfig={handleSaveLetterheadConfig}
                printPaperSize={printPaperSize}
                onChangePrintPaperSize={setPrintPaperSize}
                qrZipStyle={qrZipStyle}
                onChangeQrZipStyle={setQrZipStyle}
                sessionSecurityConfig={sessionSecurityConfig}
                loadingSessionSecurityConfig={loadingSessionSecurityConfig}
                onSaveSessionSecurityConfig={handleSaveSessionSecurityConfig}
                currentDeviceFormFactor={currentDeviceFormFactor}
                sidebarCollapsed={sidebarCollapsed}
                settingsSubmenuExpandedInSidebar={isSettingsSubmenuVisibleInDesktopSidebar}
                onNavigateToDashboard={() => {
                  setActiveView(allowedMenus.dashboard ? 'dashboard' : defaultLandingView);
                  setMobileMenuOpen(false);
                }}
                requestedTab={
                  requestedSettingsTab?.tab === 'database'
                    ? requestedSettingsTab
                    : DEFAULT_DATABASE_SETTINGS_TAB
                }
                onActiveTabChange={setCurrentSettingsTab}
                requestedCategorySlug={requestedCategorySlug}
                notifications={adminNotifikasiList}
                adminUid={user?.uid ?? ''}
                onOpenItemDetail={(itemId) => setQrDetailItemId(itemId)}
                onOpenMovementView={
                  allowedMenus.movement
                    ? () => {
                        setActiveView('movement');
                        setMobileMenuOpen(false);
                      }
                    : undefined
                }
              />
            ) : activeView === 'movement' && allowedMenus.movement ? (
              <PergerakanBarangView
                items={visibleItems}
                user={user}
                userProfile={userProfile}
                isBootstrappedAdminAccount={isPrimaryAdminActive}
                realRole={effectiveRole}
                permissions={permissions}
                appMenuControls={appMenuControls}
                onOpenExcelImport={(slug) => handleOpenExcelImport(slug ?? 'all')}
                notifySuccess={notifySuccess}
                notifyError={notifyError}
              />
            ) : activeView === 'profile' && allowedMenus.profile ? (
              <UserProfileView
                user={user}
                userProfile={userProfile}
                displayName={currentDisplayName}
                effectiveRole={effectiveRole}
                permissions={permissions}
                rolePermissions={rolePermissions}
                isPrimaryAdmin={isPrimaryAdminActive}
                isPreviewActive={previewRole !== null}
                canOpenSettings={allowedMenus.settings}
                isAdmin={
                  isPrimaryAdminActive ||
                  (effectiveRole === 'admin' && permissions.canManageUsers)
                }
                onOpenSettingsTab={(tab) => openSettingsSubTab(tab)}
                onOpenAddPrimaryAdmin={handleOpenAddPrimaryAdmin}
              />
            ) : activeView === 'settings' ? (
              <SidebarSettingsView
                isAdmin={
                  isPrimaryAdminActive ||
                  (effectiveRole === 'admin' && permissions.canManageUsers)
                }
                isPrimaryAdmin={isPrimaryAdminActive}
                user={user}
                displayName={currentDisplayName}
                roleLabel={permissions.label}
                currentUserId={user.uid}
                users={allUsers}
                loadingUsers={loadingUsers}
                invites={allInvites}
                loadingInvites={loadingInvites}
                primaryAdmins={primaryAdmins}
                loadingPrimaryAdmins={loadingPrimaryAdmins}
                openPrimaryAdminRequest={openPrimaryAdminRequest}
                onConsumePrimaryAdminRequest={handleConsumePrimaryAdminRequest}
                previewRole={previewRole}
                onChangePreviewRole={setPreviewRole}
                rolePermissions={rolePermissions}
                loadingRolePermissions={loadingRolePermissions}
                allowedMenus={allowedMenus}
                onSaveRolePermissions={saveRolePermissions}
                dashboardLayout={dashboardLayout}
                loadingDashboardLayout={loadingDashboardLayout}
                onSaveDashboardLayout={handleSaveDashboardLayout}
                sidebarLayout={sidebarLayout}
                loadingSidebarLayout={loadingSidebarLayout}
                onSaveSidebarLayout={handleSaveSidebarLayout}
                appMenuControls={appMenuControls}
                loadingAppMenuControls={loadingAppMenuControls}
                onSaveAppMenuControls={handleSaveAppMenuControls}
                tableActionItems={tableActionItems}
                categories={categoryRecords}
                items={items}
                backupSchedule={backupSchedule}
                loadingBackupSchedule={loadingBackupSchedule}
                onSaveBackupSchedule={handleSaveBackupSchedule}
                onRecordBackupComplete={handleRecordBackupComplete}
                letterheadConfig={letterheadConfig}
                loadingLetterheadConfig={loadingLetterheadConfig}
                onSaveLetterheadConfig={handleSaveLetterheadConfig}
                printPaperSize={printPaperSize}
                onChangePrintPaperSize={setPrintPaperSize}
                qrZipStyle={qrZipStyle}
                onChangeQrZipStyle={setQrZipStyle}
                sessionSecurityConfig={sessionSecurityConfig}
                loadingSessionSecurityConfig={loadingSessionSecurityConfig}
                onSaveSessionSecurityConfig={handleSaveSessionSecurityConfig}
                currentDeviceFormFactor={currentDeviceFormFactor}
                sidebarCollapsed={sidebarCollapsed}
                settingsSubmenuExpandedInSidebar={isSettingsSubmenuVisibleInDesktopSidebar}
                onNavigateToDashboard={() => {
                  setActiveView(allowedMenus.dashboard ? 'dashboard' : defaultLandingView);
                  setMobileMenuOpen(false);
                }}
                requestedTab={requestedSettingsTab}
                onActiveTabChange={setCurrentSettingsTab}
                requestedCategorySlug={requestedCategorySlug}
                notifications={adminNotifikasiList}
                adminUid={user?.uid ?? ''}
                onOpenItemDetail={(itemId) => setQrDetailItemId(itemId)}
                onOpenMovementView={
                  allowedMenus.movement
                    ? () => {
                        setActiveView('movement');
                        setMobileMenuOpen(false);
                      }
                    : undefined
                }
              />
            ) : !permissions.canView ? (
              <div className="rounded-2xl border border-slate-200/90 bg-white px-6 py-14 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300">
                  <Shield className="h-5 w-5" />
                </div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Akses Lihat Data Dibatasi
                </h2>
                <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                  Admin Utama belum mengaktifkan hak akses <strong>Lihat Data</strong> untuk level{' '}
                  <strong>{permissions.label}</strong>. Hubungi Admin Utama atau buka Pengaturan Aplikasi.
                </p>
              </div>
            ) : activeView === 'categories' && allowedMenus.categories ? (
              <KategoriBarangView
                ownerId={user.uid}
                categories={isRestrictedCategoryMode ? viewableCategoryRecords : categoryRecords}
                loadingCategories={loadingCategories}
                items={visibleItems}
                canCreate={
                  permissions.canCreate &&
                  (!isRestrictedCategoryMode || creatableCategoryIds.length > 0)
                }
                canEdit={permissions.canEdit}
                canDelete={permissions.canDelete}
                onFilterItemsByCategory={(categorySlug) => {
                  if (allowedMenus.table) {
                    handleSelectBarangCategoryTable(categorySlug);
                  }
                }}
                onQuickAddByCategory={(categorySlug) =>
                  handleOpenTambahBarang(categorySlug)
                }
                onOpenExcelImport={(categorySlug) =>
                  handleOpenExcelImport(categorySlug ?? 'all')
                }
                onManageCategoryPermissions={
                  isPrimaryAdminActive ? handleManageCategoryPermissions : undefined
                }
                tableActions={effectiveTableActions}
                onOpenTableActionsEditor={() => setTableActionsEditorOpen(true)}
                showActionsCustomizeButton={
                  isPrimaryAdminActive && appMenuControls.showActionsCustomizeButton
                }
                showRestoreDefaults={appMenuControls.categoriesShowRestoreDefaults}
                showQuickAdd={appMenuControls.categoriesShowQuickAdd}
                categorySchemas={categorySchemas}
                isPrimaryAdmin={isPrimaryAdminActive}
                onOpenSchemaEditor={(categorySlug) => {
                  setSchemaEditorCategoryId(categorySlug);
                  setSchemaEditorOpen(true);
                }}
              />
            ) : activeView === 'statuses' && allowedMenus.statuses ? (
              <StatusBarangView
                ownerId={user.uid}
                statuses={statusRecords}
                items={visibleItems}
                loadingStatuses={loadingStatuses}
                canCreate={permissions.canCreate}
                canEdit={permissions.canEdit}
                canDelete={permissions.canDelete}
                onFilterItemsByStatus={(statusName) => {
                  setStatusFilter(statusName);
                  setAdvancedFilters((prev) => ({
                    ...prev,
                    statusBarang: statusName,
                  }));
                  if (allowedMenus.table) {
                    setActiveView('table');
                  }
                }}
                tableActions={effectiveTableActions}
                onOpenTableActionsEditor={() => setTableActionsEditorOpen(true)}
                showActionsCustomizeButton={
                  isPrimaryAdminActive && appMenuControls.showActionsCustomizeButton
                }
                showRestoreDefaults={appMenuControls.statusesShowRestoreDefaults}
              />
            ) : activeView === 'scan-qr' && allowedMenus['scan-qr'] ? (
              <QrScannerView
                items={visibleItems}
                onOpenItem={(item) => setQrDetailItemId(item.id)}
                onEditItem={
                  permissions.canEdit
                    ? (item) => {
                        if (!getItemPermissions(item).canEdit) {
                          notifyError(
                            'Izin Kategori Ditolak',
                            'Akun Anda tidak memiliki izin mengedit barang pada kategori ini.',
                          );
                          return;
                        }
                        setEditingItem(item);
                        setFormOpen(true);
                      }
                    : undefined
                }
              />
            ) : activeView === 'google-sheets' && allowedMenus['google-sheets'] ? (
              <GoogleSheetsView
                user={user}
                items={visibleItems}
                filteredItems={filteredItems}
                selectedItems={selectedItems}
                canCreate={permissions.canCreate}
                canEdit={permissions.canEdit}
                appMenuControls={appMenuControls}
                autoSyncConfig={autoSyncConfig}
                autoSyncStatus={autoSyncStatus}
                autoSyncError={autoSyncError}
                onEnableAutoSync={handleEnableAutoSync}
                onDisableAutoSync={handleDisableAutoSync}
                onTriggerManualAutoSync={handleTriggerManualAutoSync}
                onRecordExternalSheetSync={handleRecordExternalSheetSync}
              />
            ) : activeView === 'history' && allowedMenus.history ? (
              <ChangeHistoryView
                userId={user.uid}
                isAdmin={isPrimaryAdminActive || effectiveRole === 'admin'}
                isPrimaryAdmin={isPrimaryAdminActive}
                canViewData={
                  permissions.canView &&
                  (isBootstrappedAdminAccount ||
                    (Boolean(userProfile?.isActive) && !loadingRolePermissions))
                }
                items={visibleItems}
                loadingItems={loadingData}
                selectedItemId={historyFilterItemId}
                onChangeSelectedItemId={setHistoryFilterItemId}
                onOpenItemDetail={(item) => setQrDetailItemId(item.id)}
                onOpenInventoryTable={() => {
                  if (allowedMenus.table) {
                    setActiveView('table');
                  }
                }}
                tableActions={effectiveTableActions}
                onPreviewImage={(item) => {
                  setActivePreviewImageIndex(0);
                  setImagePreviewItem(item);
                }}
              />
            ) : activeView === 'input-barang' && allowedMenus['input-barang'] ? (
              <InputBarangView
                items={visibleItems}
                selectedCategoryId={selectedInputCategory}
                onSelectCategory={setSelectedInputCategory}
                allowedCreateCategoryIds={
                  isRestrictedCategoryMode ? creatableCategoryIds : undefined
                }
                allowedViewCategoryIds={
                  isRestrictedCategoryMode ? viewableCategoryIds : undefined
                }
                statusRecords={statusRecords}
                isAdmin={isPrimaryAdminActive || effectiveRole === 'admin'}
                canCreate={
                  permissions.canCreate &&
                  (!isRestrictedCategoryMode || creatableCategoryIds.length > 0)
                }
                appMenuControls={appMenuControls}
                recentlyCreatedSn={recentlyCreatedSn}
                recentlyCreatedItemId={recentlyCreatedItemId}
                onCreateItem={async (data, meta) => {
                  if (!user) return;
                  const targetCatId = matchItemToDeviceCategory(data, activeCategories);
                  if (
                    !permissions.canCreate ||
                    (isRestrictedCategoryMode &&
                      !getCategoryPermissions(targetCatId).canCreate)
                  ) {
                    throw new Error(
                      'Akun Anda tidak memiliki izin menambah barang pada kategori ini.',
                    );
                  }
                  const saveCatRecord = targetCatId
                    ? categoryRecords.find(
                        (c) => c.slug.toLowerCase() === targetCatId.toLowerCase(),
                      ) ?? null
                    : null;
                  const saveCategorySchema =
                    targetCatId &&
                    (categorySchemas[targetCatId.toLowerCase()] ||
                      saveCatRecord?.customSchema)
                      ? getEffectiveCategorySchema(
                          targetCatId,
                          categorySchemas,
                          saveCatRecord,
                        )
                      : null;
                  const createdId = await createInventoryItem(user.uid, data, {
                    categories: activeCategories,
                    categorySchema: saveCategorySchema,
                  });
                  const cleanSn = data.snBarang.trim().toLowerCase();
                  setRecentlyCreatedSn(cleanSn);
                  if (createdId) {
                    setRecentlyCreatedItemId(createdId);
                  }
                  if (meta?.keepAddingSameModel) {
                    return;
                  }
                  const targetLabel = redirectToCreatedItemTable(data, createdId);
                  const displayKode = getDisplayKodeBarang(data);
                  const codeSnippet = displayKode
                    ? `Kode: ${displayKode} · SN: ${data.snBarang}`
                    : `SN: ${data.snBarang}`;
                  notifySuccess(
                    'Berhasil Masuk ke Tabel!',
                    `Barang baru "${data.namaBarang}" (${codeSnippet}) berhasil disimpan dan disorot di tabel ${targetLabel}.`,
                    { sound: 'create' },
                  );
                }}
                onOpenItemDetail={(item) => setQrDetailItemId(item.id)}
                onOpenCategoryTable={(categoryId) =>
                  handleSelectBarangCategoryTable(categoryId)
                }
              />
            ) : activeView === 'dashboard' && allowedMenus.dashboard ? (
              <Dashboard
                userId={user.uid}
                isAdmin={isPrimaryAdminActive || effectiveRole === 'admin'}
                isPrimaryAdmin={isPrimaryAdminActive}
                canViewData={
                  permissions.canView &&
                  (isBootstrappedAdminAccount ||
                    (Boolean(userProfile?.isActive) && !loadingRolePermissions))
                }
                layoutConfig={dashboardLayout}
                savingLayout={savingDashboardLayout}
                onChangeLayout={handleSaveDashboardLayout}
                onOpenLayoutSettings={
                  isPrimaryAdminActive
                    ? () => openSettingsSubTab('dashboard')
                    : undefined
                }
                items={visibleItems}
                loading={loadingData}
                seeding={seeding}
                canCreate={
                  permissions.canCreate &&
                  (!isRestrictedCategoryMode || creatableCategoryIds.length > 0)
                }
                onSeedSamples={handleSeedSamples}
                onSelectStatus={(selectedStatus) => {
                  setStatusFilter(selectedStatus);
                  setAdvancedFilters((prev) => ({
                    ...prev,
                    statusBarang: selectedStatus,
                  }));
                  if (allowedMenus.table) {
                    setActiveView('table');
                  }
                }}
                onOpenTable={() => {
                  if (allowedMenus.table) {
                    setActiveView('table');
                  }
                }}
                onOpenInputBarang={(categoryId) => {
                  if (categoryId) {
                    setSelectedInputCategory(categoryId);
                  }
                  if (allowedMenus['input-barang']) {
                    setActiveView('input-barang');
                  } else if (categoryId && permissions.canCreate) {
                    handleOpenTambahBarang(categoryId);
                  }
                }}
                onQuickTambahKategori={(categoryId) =>
                  handleOpenTambahBarang(categoryId)
                }
                onOpenCategoryTable={(categoryId) => {
                  if (allowedMenus.table) {
                    handleSelectBarangCategoryTable(categoryId);
                  }
                }}
                onOpenItem={(item) => setQrDetailItemId(item.id)}
                onOpenHistory={() => {
                  if (allowedMenus.history) {
                    setHistoryFilterItemId('');
                    setActiveView('history');
                  }
                }}
                onOpenHistoryItem={(targetItemId) => {
                  if (allowedMenus.history) {
                    setHistoryFilterItemId(targetItemId);
                    setActiveView('history');
                  }
                }}
                canExport={
                  permissions.canExport &&
                  (!isRestrictedCategoryMode || exportableVisibleItems.length > 0)
                }
                monthlyPdfBusy={pdfExportState.active}
                monthlyPdfProgress={pdfExportState.progress}
                onDownloadMonthlyPdf={() => {
                  void handleExportMonthlyInventoryPdf(getCurrentMonthKey());
                }}
                onOpenMonthlyReport={
                  allowedMenus.export
                    ? () => {
                        setRequestedPrintSubMode({
                          mode: 'monthly',
                          tick: Date.now(),
                        });
                        setActiveView('export');
                      }
                    : undefined
                }
              />
            ) : activeView === 'export' ? (
              <PrintReportView
                items={isRestrictedCategoryMode ? exportableVisibleItems : visibleItems}
                userId={user.uid}
                isAdmin={isPrimaryAdminActive || effectiveRole === 'admin'}
                currentDisplayName={currentDisplayName}
                currentRoleLabel={permissions.label}
                canExport={
                  permissions.canExport &&
                  (!isRestrictedCategoryMode || exportableVisibleItems.length > 0)
                }
                appMenuControls={appMenuControls}
                letterheadConfig={letterheadConfig}
                printPaperSize={printPaperSize}
                onChangePrintPaperSize={setPrintPaperSize}
                onPrint={(overrideSize) => handlePrintWithPaperSize(overrideSize)}
                onExportPdf={(targetItems) => handleExportInventoryPdf(targetItems)}
                onExportMonthlyPdf={(monthKey, includeAllAssets) =>
                  handleExportMonthlyInventoryPdf(monthKey, includeAllAssets)
                }
                onExportCsv={(targetItems, label) =>
                  handleExportInventoryCsv(targetItems, label)
                }
                onExportQrZip={(targetItems, label) =>
                  handleExportQrZip(targetItems, label)
                }
                qrZipStyle={qrZipStyle}
                onChangeQrZipStyle={setQrZipStyle}
                pdfBusy={pdfExportState.active}
                pdfProgress={pdfExportState.progress}
                csvBusy={csvExportState.active}
                csvProgress={csvExportState.progress}
                zipBusy={zipExportState.active}
                zipProgress={zipExportState.progress}
                initialCategoryFilter={activeBarangCategory}
                initialStatusFilter={statusFilter}
                initialSubMode={requestedPrintSubMode.mode}
                initialSubModeTick={requestedPrintSubMode.tick}
                monthlySchedule={monthlyReportSchedule}
                onChangeMonthlySchedule={handleChangeMonthlySchedule}
              />
            ) : (
            <>
              {/* Unified Register Filter & Action Toolbar */}
              <section className="no-print mb-5 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      {filteredItems.length}
                      <span className="font-normal text-slate-500 dark:text-slate-400">
                        {' '}
                        dari {categoryScopedItems.length} unit
                      </span>
                    </span>
                    {activeView === 'table' && activeCategoryMeta && (
                      <>
                        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-medium text-blue-700 dark:text-sky-400">
                          {activeCategoryMeta.shortTitle}
                        </span>
                      </>
                    )}
                    {isSearching && (
                      <>
                        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          Terfilter
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {permissions.canCreate &&
                      (activeView === 'table' && activeCategoryMeta
                        ? getCategoryPermissions(activeCategoryMeta.id).canCreate
                        : !isRestrictedCategoryMode || creatableCategoryIds.length > 0) &&
                      appMenuControls.showQuickAddButton &&
                      !(
                        activeView === 'table' &&
                        activeCategoryMeta &&
                        !appMenuControls.showCategoryQuickAddButton
                      ) && (
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenTambahBarang(
                              activeView === 'table' && activeCategoryMeta
                                ? activeCategoryMeta.id
                                : undefined,
                            )
                          }
                          className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {activeView === 'table' && activeCategoryMeta
                              ? `Tambah ${activeCategoryMeta.qrPrefix}`
                              : 'Tambah Barang'}
                          </span>
                        </button>
                      )}

                    {permissions.canCreate &&
                      (activeView === 'table' && activeCategoryMeta
                        ? getCategoryPermissions(activeCategoryMeta.id).canCreate
                        : !isRestrictedCategoryMode || creatableCategoryIds.length > 0) && (
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenExcelImport(
                              activeView === 'table' && activeCategoryMeta
                                ? activeCategoryMeta.id
                                : 'all',
                            )
                          }
                          title={
                            activeView === 'table' && activeCategoryMeta
                              ? `Impor data Excel masuk ke tabel ${activeCategoryMeta.shortTitle}`
                              : 'Impor data Excel masuk ke tabel Data Barang (semua tabel)'
                          }
                          className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950/80 whitespace-nowrap cursor-pointer"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Impor Excel</span>
                        </button>
                      )}

                    {appMenuControls.showViewModeSwitcher &&
                      (allowedMenus.table || allowedMenus['qr-cards']) && (
                        <div
                          className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200/90 bg-slate-100/90 p-0.5 shadow-2xs dark:border-slate-700/80 dark:bg-slate-800/90"
                          role="group"
                          aria-label="Mode tampilan daftar"
                        >
                          {allowedMenus.table && (
                            <button
                              type="button"
                              onClick={() => setActiveView('table')}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                                activeView === 'table'
                                  ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                              }`}
                            >
                              <Table2 className="h-3.5 w-3.5" />
                              <span>Tabel</span>
                            </button>
                          )}
                          {allowedMenus['qr-cards'] && (
                            <button
                              type="button"
                              onClick={() => setActiveView('qr-cards')}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                                activeView === 'qr-cards'
                                  ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                              }`}
                            >
                              <LayoutGrid className="h-3.5 w-3.5" />
                              <span>Galeri</span>
                            </button>
                          )}
                        </div>
                      )}

                    {activeView === 'qr-cards' &&
                      appMenuControls.showQrLayoutSwitcher &&
                      visibleItems.length > 0 && (
                        <div
                          className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200/90 bg-slate-100/90 p-0.5 shadow-2xs dark:border-slate-700/80 dark:bg-slate-800/90"
                          role="group"
                          aria-label="Tata letak kartu QR"
                        >
                          <button
                            type="button"
                            onClick={() => setQrCardsLayout('grid')}
                            title="Tampilan Grid (Kartu Galeri)"
                            aria-pressed={qrCardsLayout === 'grid'}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                              qrCardsLayout === 'grid'
                                ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                            }`}
                          >
                            <LayoutGrid className="h-3.5 w-3.5" />
                            <span>Grid</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setQrCardsLayout('list')}
                            title="Tampilan List (Daftar Rapat)"
                            aria-pressed={qrCardsLayout === 'list'}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                              qrCardsLayout === 'list'
                                ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                            }`}
                          >
                            <List className="h-3.5 w-3.5" />
                            <span>List</span>
                          </button>
                        </div>
                      )}

                    {activeView === 'table' && visibleItems.length > 0 && (
                      <>
                        {appMenuControls.showDensityToggle && (
                          <div
                            className="hidden items-center gap-0.5 rounded-xl border border-slate-200/90 bg-slate-100/90 p-0.5 shadow-2xs dark:border-slate-700/80 dark:bg-slate-800/90 md:inline-flex"
                            role="group"
                            aria-label="Kerapatan baris tabel"
                          >
                            <button
                              type="button"
                              onClick={() => setTableDensity('comfortable')}
                              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                                tableDensity === 'comfortable'
                                  ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                              }`}
                            >
                              Nyaman
                            </button>
                            <button
                              type="button"
                              onClick={() => setTableDensity('compact')}
                              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                                tableDensity === 'compact'
                                  ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                              }`}
                            >
                              Ringkas
                            </button>
                          </div>
                        )}

                        {isPrimaryAdminActive && appMenuControls.showActionsCustomizeButton && (
                          <button
                            type="button"
                            onClick={() => setTableActionsEditorOpen(true)}
                            title="Edit tombol menu yang ditampilkan pada kolom Aksi tabel"
                            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                            <span>Tombol Aksi</span>
                            <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                              {tableActionItems.filter((a) => a.visible).length}/{tableActionItems.length}
                            </span>
                          </button>
                        )}
                      </>
                    )}

                    {visibleItems.length > 0 &&
                      permissions.canExport &&
                      appMenuControls.showToolbarExport &&
                      (appMenuControls.showCsvButton || appMenuControls.showQrZipButton) &&
                      (() => {
                        const exportableFilteredItems = isRestrictedCategoryMode
                          ? filteredItems.filter((item) => getItemPermissions(item).canExport)
                          : filteredItems;
                        if (exportableFilteredItems.length === 0) {
                          return null;
                        }
                        return (
                          <div className="inline-flex items-center gap-1.5">
                            {appMenuControls.showCsvButton && (
                              <button
                                type="button"
                                disabled={csvExportState.active || zipExportState.active}
                                onClick={() =>
                                  handleExportInventoryCsv(exportableFilteredItems)
                                }
                                title="Ekspor daftar barang saat ini ke spreadsheet CSV"
                                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                              >
                                <Download className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                                <span>
                                  {csvExportState.active
                                    ? `CSV (${csvExportState.progress}%)...`
                                    : 'CSV'}
                                </span>
                              </button>
                            )}
                            {appMenuControls.showQrZipButton && (
                              <button
                                type="button"
                                disabled={zipExportState.active || csvExportState.active}
                                onClick={() =>
                                  handleExportQrZip(exportableFilteredItems)
                                }
                                title="Unduh arsip ZIP berisi semua QR Code daftar ini"
                                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50/70 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                              >
                                <Archive className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                <span>
                                  {zipExportState.active
                                    ? `ZIP (${zipExportState.progress}%)...`
                                    : 'ZIP QR'}
                                </span>
                              </button>
                            )}
                          </div>
                        );
                       })()}
                   </div>
                 </div>

                {activeView === 'table' && appMenuControls.showCategoryTabs && (
                  <div className="border-b border-slate-100 bg-slate-50/40 px-4 py-2.5 sm:px-5 dark:border-slate-800 dark:bg-slate-900/60">
                    {/* Desktop / Tablet: Horizontal Category Tabs */}
                    <div
                      role="tablist"
                      aria-label="Pilih tabel kategori barang"
                      className="hidden md:flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 shadow-2xs dark:border-slate-700/80 dark:bg-slate-800/90"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeBarangCategory === 'all'}
                        onClick={() => handleSelectBarangCategoryTable('all')}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          activeBarangCategory === 'all'
                            ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25 ring-2 ring-blue-600/50 dark:bg-sky-500 dark:text-slate-950 dark:shadow-sky-500/30'
                            : 'bg-white text-slate-800 hover:bg-slate-100 hover:text-slate-950 shadow-2xs border border-slate-200/90 dark:bg-slate-800/90 dark:text-slate-100 dark:border-slate-700 dark:hover:bg-slate-700/80 dark:hover:text-white'
                        }`}
                      >
                        <Layers className={`h-4 w-4 shrink-0 ${activeBarangCategory === 'all' ? 'text-white dark:text-slate-950' : 'text-blue-600 dark:text-sky-400'}`} aria-hidden="true" />
                        <span>Semua Barang</span>
                        <span
                          className={`rounded-lg px-2 py-0.5 font-mono text-[11px] font-extrabold tabular-nums ${
                            activeBarangCategory === 'all'
                              ? 'bg-blue-700 text-white dark:bg-sky-600 dark:text-slate-950'
                              : 'bg-slate-100 text-slate-900 border border-slate-200 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700'
                          }`}
                        >
                          {visibleItems.length}
                        </span>
                      </button>
                      {viewableCategories.map((sub) => {
                        const selected = activeBarangCategory === sub.id;
                        const visual = resolveDeviceCategoryVisual(
                          sub.id,
                          categoryRecords,
                        );
                        const CatIcon = visual.Icon;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            onClick={() => handleSelectBarangCategoryTable(sub.id)}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                              selected
                                ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25 ring-2 ring-blue-600/50 dark:bg-sky-500 dark:text-slate-950 dark:shadow-sky-500/30'
                                : 'bg-white text-slate-800 hover:bg-slate-100 hover:text-slate-950 shadow-2xs border border-slate-200/90 dark:bg-slate-800/90 dark:text-slate-100 dark:border-slate-700 dark:hover:bg-slate-700/80 dark:hover:text-white'
                            }`}
                          >
                            <CatIcon
                              className={`h-4 w-4 shrink-0 ${
                                selected ? 'text-white dark:text-slate-950' : visual.iconTone
                              }`}
                              aria-hidden="true"
                            />
                            <span className={`font-mono text-[11px] font-semibold ${selected ? 'text-blue-100 dark:text-slate-800' : 'text-slate-500 dark:text-slate-400'}`}>
                              {sub.orderNumber}.
                            </span>
                            <span>{sub.shortTitle}</span>
                            <span
                              className={`rounded-lg px-2 py-0.5 font-mono text-[11px] font-extrabold tabular-nums ${
                                selected
                                  ? 'bg-blue-700 text-white dark:bg-sky-600 dark:text-slate-950'
                                  : 'bg-slate-100 text-slate-900 border border-slate-200 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700'
                              }`}
                            >
                              {categoryItemCounts[sub.id] ?? 0}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Mobile (< md): Compact Category Dropdown */}
                    <div className="md:hidden">
                      <TableCategoryMenu
                        activeCategory={activeBarangCategory}
                        categories={viewableCategories}
                        categoryRecords={categoryRecords}
                        categoryItemCounts={categoryItemCounts}
                        totalItems={visibleItems.length}
                        onSelect={handleSelectBarangCategoryTable}
                        className="w-full justify-between"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-3 bg-slate-50/50 px-4 py-3 sm:px-5 dark:bg-slate-800/40">
                  <div className="flex min-w-0 flex-col gap-2.5 @[1100px]/main:flex-row @[1100px]/main:items-center @[1100px]/main:justify-between">
                    <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                      <div className="relative w-full flex-1 @[1020px]/main:min-w-[240px] @[1020px]/main:max-w-md">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => handleTitleCaseInput(e, setSearchQuery)}
                          onCompositionEnd={(e) =>
                            handleTitleCaseCompositionEnd(e, setSearchQuery)
                          }
                          onBlur={() => setSearchQuery((prev) => toTitleCase(prev))}
                          placeholder={
                            showKodeBarangColumn
                              ? 'Cari kode barang, model, SN, pengguna...'
                              : 'Cari model barang, SN, pengguna...'
                          }
                          className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-400"
                        />
                      </div>

                      {(appMenuControls.showAdvancedSearch || appMenuControls.showSortDropdown) && (
                        <div className="flex flex-wrap items-center gap-2">
                          {appMenuControls.showAdvancedSearch && (
                            <button
                              type="button"
                              onClick={() => setAdvancedOpen((prev) => !prev)}
                              aria-expanded={advancedOpen}
                              className={`inline-flex h-9 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                advancedOpen || activeAdvancedCount > 0
                                  ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-sky-500 dark:bg-blue-950/60 dark:text-sky-300'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                              }`}
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" />
                              <span className="truncate">
                                Lanjutan
                                {activeAdvancedCount > 0 ? ` (${activeAdvancedCount})` : ''}
                              </span>
                            </button>
                          )}

                          {appMenuControls.showSortDropdown && (
                            <TableSortMenu
                              value={sortBy}
                              showKodeBarangColumn={showKodeBarangColumn}
                              onChange={setSortBy}
                            />
                          )}
                        </div>
                      )}
                    </div>

                    {appMenuControls.showStatusFilterTabs && (
                      <div
                        role="tablist"
                        aria-label="Filter status barang"
                        className="flex max-w-full items-center gap-1 overflow-x-auto @[920px]/main:flex-wrap @[920px]/main:overflow-visible rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 shadow-2xs dark:border-slate-700/80 dark:bg-slate-800/90"
                      >
                        {(['Semua', ...filterStatusNames] as StatusFilter[]).map(
                          (st) => {
                            const isSelectedStatus = statusFilter === st;
                            const statusMeta =
                              st === 'Semua'
                                ? null
                                : resolveStatusMeta(st, statusRecords);
                            return (
                              <button
                                key={st}
                                type="button"
                                role="tab"
                                aria-selected={isSelectedStatus}
                                onClick={() => {
                                  setStatusFilter(st);
                                  setAdvancedFilters((prev) => ({
                                    ...prev,
                                    statusBarang: st === 'Semua' ? '' : st,
                                  }));
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                                  isSelectedStatus
                                    ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-sky-300 dark:ring-slate-700'
                                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
                                }`}
                              >
                                {statusMeta && (
                                  <span
                                    className={`h-2 w-2 rounded-full shrink-0 ${statusMeta.style.swatchClass} ${
                                      isSelectedStatus ? 'opacity-100' : 'opacity-70'
                                    }`}
                                    aria-hidden="true"
                                  />
                                )}
                                <span>{st}</span>
                                <span
                                  className={`rounded-md px-1.5 py-0.5 font-mono text-[10.5px] tabular-nums ${
                                    isSelectedStatus
                                      ? 'bg-blue-50 text-blue-700 font-semibold dark:bg-sky-950/70 dark:text-sky-300'
                                      : 'bg-slate-200/70 text-slate-600 dark:bg-slate-700/80 dark:text-slate-300'
                                  }`}
                                >
                                  {statusCounts[st] ?? 0}
                                </span>
                              </button>
                            );
                          },
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {((appMenuControls.showAdvancedSearch && advancedOpen) || (isSearching && categoryScopedItems.length > 0)) && (
                <section className="no-print mb-5 space-y-3">
                  {appMenuControls.showAdvancedSearch && advancedOpen && (
                    <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                        <div>
                          <h2 className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                            Pencarian Lanjutan Multi-Kolom
                          </h2>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Saring data berdasarkan nama barang, model barang, SN barang, dan pengguna.
                          </p>
                        </div>
                        <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setAdvancedMatchMode('all')}
                            className={`rounded-lg px-2.5 py-1 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                              advancedMatchMode === 'all'
                                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            Semua Kriteria
                          </button>
                          <button
                            type="button"
                            onClick={() => setAdvancedMatchMode('any')}
                            className={`rounded-lg px-2.5 py-1 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                              advancedMatchMode === 'any'
                                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            Salah Satu
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 @[520px]/main:grid-cols-2 @[960px]/main:grid-cols-4">
                        <div>
                          <label
                            htmlFor="adv-nama"
                            className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                          >
                            Nama Barang
                          </label>
                          <input
                            id="adv-nama"
                            type="text"
                            value={advancedFilters.namaBarang}
                            onChange={(e) =>
                              handleTitleCaseInput(e, (val) =>
                                setAdvancedFilters((prev) => ({
                                  ...prev,
                                  namaBarang: val,
                                })),
                              )
                            }
                            onCompositionEnd={(e) =>
                              handleTitleCaseCompositionEnd(e, (val) =>
                                setAdvancedFilters((prev) => ({
                                  ...prev,
                                  namaBarang: val,
                                })),
                              )
                            }
                            onBlur={() =>
                              setAdvancedFilters((prev) => ({
                                ...prev,
                                namaBarang: toTitleCase(prev.namaBarang),
                              }))
                            }
                            placeholder="Contoh: Laptop"
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="adv-model"
                            className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                          >
                            Model Barang
                          </label>
                          <input
                            id="adv-model"
                            type="text"
                            value={advancedFilters.modelBarang}
                            onChange={(e) =>
                              handleTitleCaseInput(e, (val) =>
                                setAdvancedFilters((prev) => ({
                                  ...prev,
                                  modelBarang: val,
                                })),
                              )
                            }
                            onCompositionEnd={(e) =>
                              handleTitleCaseCompositionEnd(e, (val) =>
                                setAdvancedFilters((prev) => ({
                                  ...prev,
                                  modelBarang: val,
                                })),
                              )
                            }
                            onBlur={() =>
                              setAdvancedFilters((prev) => ({
                                ...prev,
                                modelBarang: toTitleCase(prev.modelBarang),
                              }))
                            }
                            placeholder="Contoh: Aurora / Dell"
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="adv-sn"
                            className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                          >
                            SN Barang
                          </label>
                          <input
                            id="adv-sn"
                            type="text"
                            value={advancedFilters.snBarang}
                            onChange={(e) =>
                              setAdvancedFilters((prev) => ({
                                ...prev,
                                snBarang: e.target.value,
                              }))
                            }
                            placeholder="Contoh: SN-AUR-2026"
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 font-mono text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="adv-pengguna"
                            className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                          >
                            Pengguna
                          </label>
                          <input
                            id="adv-pengguna"
                            type="text"
                            value={advancedFilters.pengguna}
                            onChange={(e) =>
                              handleTitleCaseInput(e, (val) =>
                                setAdvancedFilters((prev) => ({
                                  ...prev,
                                  pengguna: val,
                                })),
                              )
                            }
                            onCompositionEnd={(e) =>
                              handleTitleCaseCompositionEnd(e, (val) =>
                                setAdvancedFilters((prev) => ({
                                  ...prev,
                                  pengguna: val,
                                })),
                              )
                            }
                            onBlur={() =>
                              setAdvancedFilters((prev) => ({
                                ...prev,
                                pengguna: toTitleCase(prev.pengguna),
                              }))
                            }
                            placeholder="Nama pengguna / divisi"
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {isSearching && categoryScopedItems.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs text-slate-600 dark:text-slate-400 shadow-xs">
                      <span className="tabular-nums">
                        Menampilkan{' '}
                        <strong className="font-semibold text-slate-900 dark:text-white">
                          {filteredItems.length}
                        </strong>{' '}
                        hasil dari {categoryScopedItems.length} barang
                      </span>
                      <button
                        type="button"
                        onClick={handleResetAllFilters}
                        className="inline-flex items-center gap-1.5 font-semibold text-blue-700 dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>Reset semua filter</span>
                      </button>
                    </div>
                  )}
                </section>
              )}

          {/* Loading State */}
          {loadingData || isSwitchingCategory ? (
            activeView === 'qr-cards' ? (
              <QrCardsSkeleton layout={qrCardsLayout} />
            ) : activeView === 'table' ? (
              <InventoryTableSkeleton
                rowCount={pageSize}
                showKodeBarangColumn={showKodeBarangColumn}
                showBulkActionsBar={appMenuControls.showBulkActionsBar}
                tableDensity={tableDensity}
                showActionsColumn={effectiveTableActions.length > 0}
              />
            ) : (
              <PageLoadingScreen
                inline
                variant="dots"
                message="Memuat data inventaris..."
                submessage="Menyinkronkan daftar aset terbaru"
              />
            )
          ) : categoryScopedItems.length === 0 ? (
            /* Empty State (either restricted no-access, global empty, or empty category table) */
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-16 text-center shadow-xs">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <PackagePlus className="h-6 w-6" />
              </div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {isRestrictedCategoryMode && viewableCategories.length === 0
                  ? 'Tidak Ada Kategori yang Diizinkan'
                  : activeView === 'table' && activeCategoryMeta
                    ? `Belum Ada Data ${activeCategoryMeta.shortTitle}`
                    : 'Belum Ada Data Inventaris Barang'}
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
                {isRestrictedCategoryMode && viewableCategories.length === 0
                  ? 'Admin Utama belum mengaktifkan izin lihat data untuk kategori perangkat mana pun pada akun Anda.'
                  : activeView === 'table' && activeCategoryMeta
                    ? `Belum ada unit ${activeCategoryMeta.shortTitle} yang tercatat di tabel ini.`
                    : permissions.canCreate
                      ? 'Belum ada data barang inventaris yang tercatat di tabel ini.'
                      : 'Belum ada data barang inventaris yang tercatat (level Viewer bersifat baca saja).'}
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                {isRestrictedCategoryMode && viewableCategories.length === 0 ? null : activeView === 'table' && activeCategoryMeta ? (
                  <>
                    {permissions.canCreate &&
                      getCategoryPermissions(activeCategoryMeta.id).canCreate && (
                        <button
                          type="button"
                          onClick={() => handleOpenExcelImport(activeCategoryMeta.id)}
                          className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 whitespace-nowrap cursor-pointer dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950/80"
                        >
                          <FileSpreadsheet className="h-4 w-4" />
                          <span>Impor Excel ke {activeCategoryMeta.shortTitle}</span>
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => handleSelectBarangCategoryTable('all')}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                    >
                      <Table2 className="h-4 w-4" />
                      <span>Lihat Semua Data Barang</span>
                    </button>
                  </>
                ) : (
                  permissions.canCreate && (
                    <>
                      {(!isRestrictedCategoryMode || creatableCategoryIds.length > 0) && (
                        <button
                          type="button"
                          onClick={() => handleOpenExcelImport('all')}
                          className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 whitespace-nowrap cursor-pointer dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950/80"
                        >
                          <FileSpreadsheet className="h-4 w-4" />
                          <span>Impor Data dari Excel</span>
                        </button>
                      )}
                      {!isRestrictedCategoryMode && appMenuControls.showSeedSamplesButton && (
                        <button
                          type="button"
                          disabled={seeding}
                          onClick={handleSeedSamples}
                          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                        >
                          <Sparkles className="h-4 w-4" />
                          <span>
                            {seeding ? 'Memuat Contoh...' : 'Muat 4 Data Contoh'}
                          </span>
                        </button>
                      )}
                    </>
                  )
                )}
              </div>
            </div>
          ) : filteredItems.length === 0 ? (
            /* No search/filter match */
            <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-12 text-center shadow-xs">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Tidak ada barang yang sesuai dengan kriteria pencarian Anda.
              </p>
              <button
                type="button"
                onClick={handleResetAllFilters}
                className="mt-3 text-xs font-semibold text-blue-700 dark:text-sky-400 hover:underline cursor-pointer"
              >
                Reset Semua Pencarian &amp; Filter
              </button>
            </div>
          ) : activeView === 'table' ? (
            <>
              <CategoryTableRecentStrip
                items={categoryScopedItems}
                activeCategoryMeta={activeCategoryMeta}
                categoryRecords={categoryRecords}
                showKodeBarangColumn={showKodeBarangColumn}
                recentlyCreatedSn={recentlyCreatedSn}
                recentlyCreatedItemId={recentlyCreatedItemId}
                copiedSnId={copiedSnId}
                canEdit={permissions.canEdit}
                canChangeStatus={permissions.canChangeStatus}
                canEditItem={(item) => getItemPermissions(item).canEdit}
                canChangeStatusItem={(item) => getItemPermissions(item).canChangeStatus}
                selectableStatusNames={selectableStatusNames}
                statusRecords={statusRecords}
                onCopySn={handleCopySn}
                onOpenDetail={(item) => setQrDetailItemId(item.id)}
                onPreviewPhoto={(item) => {
                  setActivePreviewImageIndex(0);
                  setImagePreviewItem(item);
                }}
                onOpenHistory={(item) => {
                  setHistoryFilterItemId(item.id);
                  setActiveView('history');
                }}
                onEditItem={(item) => {
                  setEditingItem(item);
                  setFormOpen(true);
                }}
                onQuickStatusChange={handleQuickStatusChange}
              />

              {/* View 1: Enterprise High-Craft Inventory Ledger */}
              <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              {appMenuControls.showBulkActionsBar && selectedItems.length > 0 && (() => {
                const selectedExportableItems = isRestrictedCategoryMode
                  ? selectedItems.filter((it) => getItemPermissions(it).canExport)
                  : selectedItems;
                return (
                <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-blue-200/80 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/40 px-4 py-2.5 text-xs">
                  <span className="font-semibold text-blue-950 dark:text-sky-200 tabular-nums">
                    {selectedItems.length} barang dipilih
                  </span>
                  <div className="flex items-center gap-2">
                    {permissions.canExport && selectedExportableItems.length > 0 && (
                      <>
                        <button
                          type="button"
                          disabled={csvExportState.active || zipExportState.active}
                          onClick={() =>
                            handleExportInventoryCsv(
                              selectedExportableItems,
                              `Mengekspor ${selectedExportableItems.length} barang terpilih ke CSV...`,
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-800 px-3 py-1.5 font-medium text-blue-800 dark:text-sky-300 transition-colors hover:bg-blue-50 dark:hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>
                            {csvExportState.active
                              ? `Mengekspor (${csvExportState.progress}%)...`
                              : `Ekspor Terpilih (${selectedExportableItems.length})`}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={zipExportState.active || csvExportState.active}
                          onClick={() =>
                            handleExportQrZip(
                              selectedExportableItems,
                              `Mengemas ${selectedExportableItems.length} QR code terpilih ke ZIP...`,
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-800 px-3 py-1.5 font-medium text-indigo-700 dark:text-indigo-300 transition-colors hover:bg-indigo-50 dark:hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap cursor-pointer"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          <span>
                            {zipExportState.active
                              ? `ZIP (${zipExportState.progress}%)...`
                              : `ZIP QR Terpilih (${selectedExportableItems.length})`}
                          </span>
                        </button>
                      </>
                    )}
                    {appMenuControls.showGoogleSheetsShortcut && allowedMenus['google-sheets'] && (
                      <button
                        type="button"
                        onClick={() => setActiveView('google-sheets')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-800 px-3 py-1.5 font-medium text-emerald-700 dark:text-emerald-300 transition-colors hover:bg-emerald-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                      >
                        <Sheet className="h-3.5 w-3.5" />
                        <span>Kirim ke Google Sheets</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="rounded-xl px-2.5 py-1.5 font-medium text-slate-600 dark:text-slate-300 transition-colors hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      Batal Pilih
                    </button>
                  </div>
                </div>
                );
              })()}

              {/* Mobile Table Helper & Mode Switch (< md) */}
              <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-3.5 py-2 text-[11px] text-slate-600 md:hidden dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
                <span className="truncate">
                  {mobileTableMode === 'table'
                    ? showKodeBarangColumn
                      ? 'Geser tabel ke samping · Kode Barang tetap disematkan'
                      : 'Geser tabel ke samping · Model Barang tetap disematkan'
                    : 'Tampilan kartu ringkas mobile'}
                </span>
                <div
                  className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900"
                  role="group"
                  aria-label="Mode tampilan mobile"
                >
                  <button
                    type="button"
                    onClick={() => setMobileTableMode('table')}
                    className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      mobileTableMode === 'table'
                        ? 'bg-slate-900 text-white dark:bg-sky-600'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    Tabel
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileTableMode('cards')}
                    className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      mobileTableMode === 'cards'
                        ? 'bg-slate-900 text-white dark:bg-sky-600'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    Kartu
                  </button>
                </div>
              </div>

              {/* Optional Compact Mobile Card Ledger (< md when Kartu selected) */}
              {mobileTableMode === 'cards' && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 md:hidden print:hidden">
                <div className="no-print flex items-center justify-between bg-slate-50/80 dark:bg-slate-800/50 px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                  {appMenuControls.showBulkActionsBar ? (
                    <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={handleToggleSelectAllVisible}
                        className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600/20"
                      />
                      <span>Pilih semua di halaman ini</span>
                    </label>
                  ) : (
                    <span className="font-medium">Daftar Barang</span>
                  )}
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {paginatedItems.length} item
                  </span>
                </div>

                {paginatedItems.map((item, idx) => {
                  const itemPerms = getItemPermissions(item);
                  const itemSnKey = (item.snBarang || '').trim().toLowerCase();
                  const replacementUsages = itemSnKey ? activeReplacementUsageMap.get(itemSnKey) : undefined;
                  const rowActions = effectiveTableActions.filter((act) => {
                    if (act.id === 'edit') return itemPerms.canEdit;
                    if (act.id === 'delete') return itemPerms.canDelete;
                    return true;
                  });
                  const isSelected = selectedIds.includes(item.id);
                  const isRecentlyCreated = Boolean(
                    (recentlyCreatedItemId && item.id === recentlyCreatedItemId) ||
                    (recentlyCreatedSn &&
                      item.snBarang.trim().toLowerCase() === recentlyCreatedSn),
                  );
                  return (
                    <article
                      key={`mobile-${item.id}`}
                      className={`space-y-3 p-4 transition-colors ${
                        isRecentlyCreated
                          ? 'row-new-highlight-5s bg-emerald-50/85 ring-2 ring-emerald-400/70 dark:bg-emerald-950/45 dark:ring-emerald-500/60 shadow-sm'
                          : isSelected
                            ? 'bg-blue-50/40 dark:bg-blue-950/30'
                            : 'bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          {appMenuControls.showBulkActionsBar && (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelectItem(item.id)}
                              aria-label={`Pilih ${item.namaBarang}`}
                              className="no-print mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-700 focus:ring-blue-600/20"
                            />
                          )}
                          <div className="relative shrink-0">
                            <AssetImage
                              src={item.gambar}
                              alt={item.namaBarang}
                              className="h-12 w-12 shrink-0 rounded-xl ring-1 ring-slate-200/80 dark:ring-slate-700 cursor-pointer"
                              onClick={() => {
                                setActivePreviewImageIndex(0);
                                setImagePreviewItem(item);
                              }}
                            />
                            {getItemImages(item).length > 1 && (
                              <span className="pointer-events-none absolute -right-1 -bottom-1 rounded-md bg-slate-900/85 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-white ring-1 ring-white dark:ring-slate-900">
                                +{getItemImages(item).length - 1}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {showKodeBarangColumn ? (
                                <button
                                  type="button"
                                  onClick={() => setQrDetailItemId(item.id)}
                                  className={`block max-w-full truncate text-left text-sm font-semibold hover:text-blue-700 dark:hover:text-sky-400 cursor-pointer ${
                                    getDisplayKodeBarang(item)
                                      ? 'font-mono text-slate-900 dark:text-white'
                                      : 'text-slate-400 dark:text-slate-500'
                                  }`}
                                  title={
                                    getDisplayKodeBarang(item)
                                      ? `Kode Barang: ${getDisplayKodeBarang(item)}`
                                      : 'Tanpa Kode Barang'
                                  }
                                >
                                  {getDisplayKodeBarang(item) || '—'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setQrDetailItemId(item.id)}
                                  className="block max-w-full truncate text-left text-sm font-semibold text-slate-900 hover:text-blue-700 dark:text-white dark:hover:text-sky-400 cursor-pointer"
                                  title={`${item.modelBarang || item.namaBarang} — Klik untuk detail & riwayat`}
                                >
                                  {item.modelBarang || item.namaBarang}
                                </button>
                              )}
                              {isRecentlyCreated && (
                                <span
                                  title="Barang baru ditambahkan ke tabel (disorot 5 detik)"
                                  className="no-print inline-flex items-center gap-1 shrink-0 rounded-md bg-emerald-600 px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wide text-white uppercase shadow-xs dark:bg-emerald-500 dark:text-slate-950"
                                >
                                  <span className="relative flex h-1.5 w-1.5">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white dark:bg-slate-950"></span>
                                  </span>
                                  Baru Ditambahkan
                                </span>
                              )}
                            </div>
                            {showKodeBarangColumn && (
                              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                {item.modelBarang}
                              </p>
                            )}
                            <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              #{String(pageOffset + idx + 1).padStart(2, '0')} · {item.tanggal}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setQrDetailItemId(item.id)}
                          title="Lihat Detail & QR Code"
                          className="shrink-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1 cursor-pointer"
                        >
                          <QrCodeImage value={item.qrcode} size={42} />
                        </button>
                      </div>

                      {/* Strip Galeri Foto yang Diunggah pada Kartu Mobile (removed per user request) */}

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-col gap-1">
                          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                            <span>{item.snBarang}</span>
                            <button
                              type="button"
                              onClick={() => handleCopySn(item)}
                              className="no-print rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                              aria-label={`Salin SN ${item.snBarang}`}
                            >
                              {copiedSnId === item.id ? (
                                <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </div>
                          {replacementUsages && replacementUsages.length > 0 && (
                            <div className="mt-2 flex flex-col gap-2 rounded-xl border border-amber-300/90 bg-gradient-to-br from-amber-50/95 via-white/95 to-amber-100/60 p-3 text-xs text-amber-950 shadow-2xs dark:border-amber-700/70 dark:from-amber-950/80 dark:via-slate-900/95 dark:to-amber-950/60 dark:text-amber-100">
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-600 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-white shadow-xs dark:bg-amber-500 dark:text-slate-950">
                                  <ArrowRightLeft className="h-3 w-3 shrink-0" />
                                  Unit Pengganti Aktif
                                </span>
                                <span className="font-mono text-[10px] text-amber-800 dark:text-amber-300">
                                  {replacementUsages.length} unit asal
                                </span>
                              </div>
                              <div className="flex flex-col gap-1.5 pt-0.5">
                                {replacementUsages.map((usage, uIdx) => (
                                  <div
                                    key={`mob-repl-usage-${uIdx}`}
                                    className="flex flex-col gap-1 rounded-lg border border-amber-200/90 bg-white/95 p-2 text-[11px] shadow-2xs dark:border-amber-900/60 dark:bg-slate-800/95"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-bold text-slate-900 dark:text-white truncate">
                                        {usage.hostModel || usage.hostNama}
                                      </span>
                                      <span className="shrink-0 rounded-md bg-rose-100 px-2 py-0.5 font-semibold text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 text-[10px] uppercase">
                                        Status: {usage.hostStatus}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-slate-600 dark:text-slate-300">
                                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                        SN: {usage.hostSn}
                                      </span>
                                      {usage.hostPengguna && (
                                        <span>Pengguna: {usage.hostPengguna}</span>
                                      )}
                                      {usage.hostLokasi && (
                                        <span>Lokasi: {usage.hostLokasi}</span>
                                      )}
                                      {usage.hostTanggal && (
                                        <span className="font-mono text-slate-400">Tgl: {usage.hostTanggal}</span>
                                      )}
                                    </div>
                                    <div className="no-print flex justify-end pt-1 border-t border-slate-100 dark:border-slate-700/80">
                                      <button
                                        type="button"
                                        onClick={() => setQrDetailItemId(usage.hostId)}
                                        className="inline-flex items-center gap-1 rounded bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 font-semibold text-amber-800 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900/60 transition-colors cursor-pointer"
                                      >
                                        <span>Periksa Unit Asal</span>
                                        <ArrowRightLeft className="h-3 w-3" />
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        <span className="truncate text-xs text-slate-600 dark:text-slate-300">
                          {item.pengguna || '— Belum ditugaskan'}
                        </span>
                      </div>

                      {(item.ipAddress ||
                        item.noSimCard ||
                        item.idRadio ||
                        item.lokasiBarang ||
                        (item.customAttributes && Object.keys(item.customAttributes).length > 0)) && (
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          {item.ipAddress && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 dark:border-slate-700 dark:bg-slate-800">
                              <span className="font-sans text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                                IP
                              </span>
                              <span>{item.ipAddress}</span>
                            </span>
                          )}
                          {item.noSimCard && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 dark:border-slate-700 dark:bg-slate-800">
                              <span className="font-sans text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                                SIM
                              </span>
                              <span>{item.noSimCard}</span>
                            </span>
                          )}
                          {item.idRadio && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 dark:border-slate-700 dark:bg-slate-800">
                              <span className="font-sans text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                                ID Radio
                              </span>
                              <span>{item.idRadio}</span>
                            </span>
                          )}
                          {item.lokasiBarang?.trim() && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 font-sans dark:border-slate-700 dark:bg-slate-800">
                              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                                Lokasi
                              </span>
                              <span>{item.lokasiBarang}</span>
                            </span>
                          )}
                          {(() => {
                            const attrs = item.customAttributes ?? {};
                            const keys = Object.keys(attrs);
                            if (keys.length === 0) return null;
                            const matchedId = matchItemToDeviceCategory(item, activeCategories);
                            const rec = matchedId
                              ? categoryRecords.find((c) => c.slug.toLowerCase() === matchedId.toLowerCase()) ?? null
                              : null;
                            const fields = matchedId
                              ? getEffectiveCategorySchema(matchedId, categorySchemas, rec).customFields
                              : [];
                            return keys.slice(0, 4).map((k) => {
                              const def = fields.find((f) => f.id === k);
                              const formatted = formatCustomFieldValue(attrs[k], def);
                              if (!formatted || formatted === '—') return null;
                              return (
                                <span
                                  key={`mob-cf-${item.id}-${k}`}
                                  className="inline-flex items-center gap-1 rounded-md border border-blue-200/70 bg-blue-50/70 px-2 py-0.5 font-sans text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-sky-300"
                                >
                                  <span className="text-[10px] font-semibold opacity-75">
                                    {def?.label || k}
                                  </span>
                                  <span>{formatted}</span>
                                </span>
                              );
                            });
                          })()}
                        </div>
                      )}

                      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-2.5">
                        <div className="min-w-0 flex-1">
                          {itemPerms.canChangeStatus ? (
                            <StatusQuickSelect
                              value={item.statusBarang}
                              options={selectableStatusNames}
                              statusRecords={statusRecords}
                              itemLabel={item.namaBarang}
                              compact
                              onSelect={(nextStatus) =>
                                handleQuickStatusChange(item, nextStatus)
                              }
                            />
                          ) : (
                            <StatusIndicator
                              status={item.statusBarang}
                              variant="badge"
                            />
                          )}
                          {Boolean(item.snPengganti || (!shouldClearStatusDescription(item.statusBarang) && item.keterangan)) ? (
                            <div
                              className="mt-1.5 flex flex-col gap-1.5 rounded-xl border border-slate-200/90 bg-gradient-to-br from-slate-50/90 via-white/80 to-blue-50/20 px-2.5 py-2 text-[11px] leading-snug text-slate-700 shadow-2xs dark:border-slate-700/80 dark:from-slate-800/90 dark:via-slate-800/80 dark:to-slate-900/60 dark:text-slate-200"
                              title={item.keterangan || `Pengganti: SN ${item.snPengganti}`}
                            >
                              {item.snPengganti && (() => {
                                const repObj = items.find((it) => (it.snBarang || '').trim().toLowerCase() === item.snPengganti!.trim().toLowerCase());
                                return (
                                  <div className="flex flex-col gap-1.5 rounded-lg border border-blue-200/80 bg-blue-50/70 p-2 text-[11px] text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-sky-200">
                                    <div className="flex items-center justify-between gap-1.5">
                                      <span className="inline-flex items-center gap-1 rounded bg-blue-600 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-white shadow-xs">
                                        SN Pengganti
                                      </span>
                                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                                        {item.snPengganti}
                                      </span>
                                    </div>
                                    {repObj && (
                                      <div className="flex flex-wrap items-center justify-between gap-1 rounded border border-blue-200/90 bg-white/90 px-2 py-1 text-[10.5px] dark:border-blue-900/80 dark:bg-slate-800/80">
                                        <div className="flex min-w-0 flex-1 items-center gap-1">
                                          <span className="font-semibold truncate text-slate-800 dark:text-slate-100">
                                            Unit: {repObj.modelBarang || repObj.namaBarang}
                                          </span>
                                          <span className="text-slate-500 dark:text-slate-400">
                                            ({repObj.statusBarang})
                                          </span>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => setQrDetailItemId(repObj.id)}
                                          className="no-print font-semibold text-blue-600 hover:underline dark:text-sky-400 shrink-0 cursor-pointer"
                                        >
                                          Lihat Unit
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}
                              <div className="flex items-start justify-between gap-1.5">
                                <p className="line-clamp-2 min-w-0 flex-1 font-medium text-slate-600 dark:text-slate-300">
                                  <span className="font-semibold text-slate-800 dark:text-slate-100 mr-1">
                                    Ket:
                                  </span>
                                  {item.keterangan || '—'}
                                </p>
                                {requiresStatusDescription(item.statusBarang) &&
                                  itemPerms.canChangeStatus && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setStatusDescModalData({
                                          item,
                                          targetStatus: item.statusBarang,
                                        })
                                      }
                                      className="no-print shrink-0 rounded-md bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 font-semibold text-blue-700 hover:bg-blue-100 dark:text-sky-300 dark:hover:bg-blue-900/60 transition-colors cursor-pointer"
                                    >
                                      Ubah
                                    </button>
                                  )}
                              </div>
                            </div>
                          ) : (
                            requiresStatusDescription(item.statusBarang) &&
                            itemPerms.canChangeStatus && (
                              <button
                                type="button"
                                onClick={() =>
                                  setStatusDescModalData({
                                    item,
                                    targetStatus: item.statusBarang,
                                  })
                                }
                                className="no-print mt-1.5 inline-flex items-center gap-1 rounded-xl border border-dashed border-blue-300/90 bg-blue-50/60 px-2 py-1 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-100/70 dark:border-sky-700/70 dark:bg-sky-950/30 dark:text-sky-300 dark:hover:bg-sky-950/50 cursor-pointer"
                              >
                                + Isi Keterangan
                              </button>
                            )
                          )}
                          {item.lastStatusChangedBy && (
                            <div
                              className="no-print mt-1.5 inline-flex items-center gap-1.5 max-w-full truncate rounded-md bg-slate-100/70 dark:bg-slate-800/60 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400"
                              title={`Pengubah status terakhir: ${item.lastStatusChangedBy}${item.lastStatusChangedAt ? ` (${item.lastStatusChangedAt})` : ''}`}
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-blue-500 shrink-0" />
                              <span className="truncate">Oleh: <strong className="font-semibold text-slate-700 dark:text-slate-300">{item.lastStatusChangedBy}</strong></span>
                            </div>
                          )}
                        </div>

                        {rowActions.length > 0 && (
                          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-50/80 p-1 shadow-2xs dark:border-slate-700/80 dark:bg-slate-900/60">
                            {rowActions.map((act) => {
                              const handleActionClick = () => {
                                if (act.id === 'photo') {
                                  setActivePreviewImageIndex(0);
                                  setImagePreviewItem(item);
                                } else if (act.id === 'qr') {
                                  setQrDetailItemId(item.id);
                                } else if (act.id === 'history') {
                                  setHistoryFilterItemId(item.id);
                                  setActiveView('history');
                                } else if (act.id === 'edit') {
                                  setEditingItem(item);
                                  setFormOpen(true);
                                } else if (act.id === 'delete') {
                                  setDeleteTarget(item);
                                }
                              };
                              return (
                                <button
                                  key={`mobile-act-${item.id}-${act.id}`}
                                  type="button"
                                  onClick={handleActionClick}
                                  title={act.label}
                                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 cursor-pointer transition-colors ${getTableActionButtonHoverTone(act.id)}`}
                                  aria-label={`${act.label} ${item.namaBarang}`}
                                >
                                  {renderTableActionIcon(act.id, 'h-4 w-4')}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
              )}

              {/* Responsive Table Ledger with Sticky Nama Barang Column on Mobile & Compact Screens */}
              <div
                className={`overflow-x-auto overscroll-x-contain print:overflow-visible ${
                  mobileTableMode === 'cards' ? 'hidden md:block print:block' : 'block'
                }`}
              >
                <table className="w-full border-separate border-spacing-0 text-left text-sm">
                  <thead className="sticky top-0 z-20 print:static">
                    <tr className="bg-slate-50/95 text-xs font-semibold text-slate-600 [&>th]:border-b [&>th]:border-slate-200 dark:bg-slate-800/95 dark:text-slate-300 dark:[&>th]:border-slate-700">
                      {appMenuControls.showBulkActionsBar && (
                        <th className="no-print w-10 py-3 pl-4 pr-2">
                          <input
                             type="checkbox"
                            checked={allVisibleSelected}
                            onChange={handleToggleSelectAllVisible}
                            aria-label="Pilih semua barang di halaman ini"
                            className="h-4 w-4 cursor-pointer rounded border-slate-300 text-blue-700 focus:ring-blue-600/20"
                          />
                        </th>
                      )}
                      <th className="hidden w-10 px-2 py-3 font-mono text-[11px] font-semibold text-slate-400 md:table-cell print:table-cell">
                        No.
                      </th>
                      <th className="hidden px-3 py-3 whitespace-nowrap sm:table-cell print:table-cell">
                        <div className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                          <ImageIcon className="no-print h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                          <span>Foto</span>
                        </div>
                      </th>
                      {showKodeBarangColumn && (
                        <th className="sticky left-0 z-30 min-w-[132px] max-w-[172px] sm:min-w-[160px] sm:max-w-[205px] border-r border-slate-200/90 bg-slate-50 px-3 py-3 whitespace-nowrap shadow-[4px_0_10px_-4px_rgba(15,23,42,0.1)] dark:border-slate-700 dark:bg-slate-800 xl:static xl:z-auto xl:min-w-0 xl:max-w-none xl:border-r-0 xl:shadow-none print:static print:z-auto print:min-w-0 print:max-w-none print:border-r-0 print:shadow-none print:bg-transparent">
                          <button
                            type="button"
                            onClick={() =>
                              setSortBy((prev) =>
                                prev === 'kode-asc' ? 'kode-desc' : 'kode-asc',
                              )
                            }
                            className={`inline-flex items-center gap-1.5 font-semibold transition-colors hover:text-slate-900 dark:hover:text-white cursor-pointer ${
                              sortBy === 'kode-asc' || sortBy === 'kode-desc'
                                ? 'text-blue-700 dark:text-sky-400'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <span>Kode Barang</span>
                            {sortBy === 'kode-asc' ? (
                              <ArrowUp className="no-print h-3.5 w-3.5 text-blue-700 dark:text-sky-400" />
                            ) : sortBy === 'kode-desc' ? (
                              <ArrowDown className="no-print h-3.5 w-3.5 text-blue-700 dark:text-sky-400" />
                            ) : (
                              <ArrowUpDown className="no-print h-3 w-3 text-slate-400" />
                            )}
                          </button>
                        </th>
                      )}
                      <th
                        className={
                          showKodeBarangColumn
                            ? 'hidden px-3 py-3 whitespace-nowrap lg:table-cell print:table-cell'
                            : 'sticky left-0 z-30 min-w-[140px] max-w-[190px] sm:min-w-[170px] sm:max-w-[230px] border-r border-slate-200/90 bg-slate-50 px-3 py-3 whitespace-nowrap shadow-[4px_0_10px_-4px_rgba(15,23,42,0.1)] dark:border-slate-700 dark:bg-slate-800 xl:static xl:z-auto xl:min-w-0 xl:max-w-none xl:border-r-0 xl:shadow-none print:static print:z-auto print:min-w-0 print:max-w-none print:border-r-0 print:shadow-none print:bg-transparent'
                        }
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setSortBy((prev) =>
                              prev === 'model-asc' ? 'model-desc' : 'model-asc',
                            )
                          }
                          className={`inline-flex items-center gap-1.5 font-semibold transition-colors hover:text-slate-900 dark:hover:text-white cursor-pointer ${
                            sortBy === 'model-asc' || sortBy === 'model-desc'
                              ? 'text-blue-700 dark:text-sky-400'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <span>Model Barang</span>
                          {sortBy === 'model-asc' ? (
                            <ArrowUp className="no-print h-3.5 w-3.5 text-blue-700 dark:text-sky-400" />
                          ) : sortBy === 'model-desc' ? (
                            <ArrowDown className="no-print h-3.5 w-3.5 text-blue-700 dark:text-sky-400" />
                          ) : (
                            <ArrowUpDown className="no-print h-3 w-3 text-slate-400" />
                          )}
                        </button>
                      </th>
                      <th className="px-3 py-3 whitespace-nowrap">
                        SN Barang
                      </th>
                      <th className="px-3 py-3 whitespace-nowrap">
                        SN Pengganti
                      </th>
                      {showNetworkSimColumns && (
                        <>
                          <th className="px-3 py-3 whitespace-nowrap">
                            IP Address
                          </th>
                          <th className="px-3 py-3 whitespace-nowrap">
                            Nomor SIM Card
                          </th>
                        </>
                      )}
                      {showIdRadioColumn && (
                        <th className="px-3 py-3 whitespace-nowrap">
                          ID Radio
                        </th>
                      )}
                      <th className="px-3 py-3 whitespace-nowrap">
                        Pengguna
                      </th>
                      {showLokasiBarangColumn && (
                        <th className="px-3 py-3 whitespace-nowrap">
                          {activeTableSchema?.standardFields.lokasi.label || 'Lokasi'}
                        </th>
                      )}
                      {activeCustomTableFields.map((cf) => (
                        <th key={`th-cf-${cf.id}`} className="px-3 py-3 whitespace-nowrap">
                          {cf.label}
                          {cf.unit ? (
                            <span className="ml-1 font-normal text-slate-400">({cf.unit})</span>
                          ) : null}
                        </th>
                      ))}
                      <th className="px-3 py-3 whitespace-nowrap">QR Code</th>
                      <th className="hidden px-3 py-3 whitespace-nowrap md:table-cell print:table-cell">
                        <button
                          type="button"
                          onClick={() =>
                            setSortBy((prev) =>
                              prev === 'tanggal-desc'
                                ? 'tanggal-asc'
                                : 'tanggal-desc',
                            )
                          }
                          className={`inline-flex items-center gap-1.5 font-semibold transition-colors hover:text-slate-900 dark:hover:text-white cursor-pointer ${
                            sortBy === 'tanggal-desc' || sortBy === 'tanggal-asc'
                              ? 'text-blue-700 dark:text-sky-400'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <span>Tanggal</span>
                          {sortBy === 'tanggal-desc' ? (
                            <ArrowDown className="no-print h-3.5 w-3.5 text-blue-700 dark:text-sky-400" />
                          ) : sortBy === 'tanggal-asc' ? (
                            <ArrowUp className="no-print h-3.5 w-3.5 text-blue-700 dark:text-sky-400" />
                          ) : (
                            <ArrowUpDown className="no-print h-3 w-3 text-slate-400" />
                          )}
                        </button>
                      </th>
                      <th className="px-3 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSortBy('status')}
                          className={`inline-flex items-center gap-1.5 font-semibold transition-colors hover:text-slate-900 dark:hover:text-white cursor-pointer ${
                            sortBy === 'status'
                              ? 'text-blue-700 dark:text-sky-400'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <span>Status Barang</span>
                          <ArrowUpDown
                            className={`no-print h-3 w-3 ${
                              sortBy === 'status'
                                ? 'text-blue-700 dark:text-sky-400'
                                : 'text-slate-400'
                            }`}
                          />
                        </button>
                      </th>
                      {effectiveTableActions.length > 0 && (
                        <th className="no-print md:sticky md:right-0 md:z-30 md:bg-slate-50 md:dark:bg-slate-800 md:border-l md:border-slate-200/80 md:dark:border-slate-700 xl:static xl:z-auto xl:border-l-0 px-3.5 py-3 text-right whitespace-nowrap">
                          <span>Aksi</span>
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="[&>tr:not(:last-child)>td]:border-b [&>tr:not(:last-child)>td]:border-slate-100 dark:[&>tr:not(:last-child)>td]:border-slate-800">
                    {paginatedItems.map((item, idx) => {
                      const itemPerms = getItemPermissions(item);
                      const itemSnKey = (item.snBarang || '').trim().toLowerCase();
                      const replacementUsages = itemSnKey ? activeReplacementUsageMap.get(itemSnKey) : undefined;
                      const rowActions = effectiveTableActions.filter((act) => {
                        if (act.id === 'edit') return itemPerms.canEdit;
                        if (act.id === 'delete') return itemPerms.canDelete;
                        return true;
                      });
                      const isCompact = tableDensity === 'compact';
                      const cellPy = isCompact ? 'py-2' : 'py-3';
                      const isSelected = selectedIds.includes(item.id);
                      const isRecentlyCreated = Boolean(
                        (recentlyCreatedItemId && item.id === recentlyCreatedItemId) ||
                        (recentlyCreatedSn &&
                          item.snBarang.trim().toLowerCase() === recentlyCreatedSn),
                      );

                      return (
                        <tr
                          key={item.id}
                          className={`group relative transition-[transform,box-shadow,background-color] duration-200 ease-out hover:z-[5] xl:hover:-translate-y-0.5 hover:shadow-[0_6px_18px_-4px_rgba(15,23,42,0.12),0_2px_6px_-2px_rgba(15,23,42,0.06)] dark:hover:shadow-[0_8px_20px_-4px_rgba(0,0,0,0.45)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${
                            isRecentlyCreated
                              ? 'row-new-highlight-5s bg-emerald-50/75 hover:bg-emerald-50 dark:bg-emerald-950/35 dark:hover:bg-emerald-950/50'
                              : isSelected
                                ? 'bg-blue-50/40 hover:bg-blue-50/75 dark:bg-blue-950/30 dark:hover:bg-blue-950/50'
                                : 'hover:bg-white dark:hover:bg-slate-800/90'
                          }`}
                        >
                          {appMenuControls.showBulkActionsBar && (
                            <td className={`no-print relative pl-4 pr-2 ${cellPy}`}>
                              {isRecentlyCreated && (
                                <span
                                  className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-emerald-500 shadow-xs dark:bg-emerald-400"
                                  aria-hidden="true"
                                />
                              )}
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleSelectItem(item.id)}
                                aria-label={`Pilih ${item.namaBarang}`}
                                className="h-4 w-4 cursor-pointer rounded border-slate-300 text-blue-700 focus:ring-blue-600/20"
                              />
                            </td>
                          )}
                          <td
                            className={`hidden relative px-2 ${cellPy} font-mono text-xs text-slate-400 tabular-nums md:table-cell print:table-cell`}
                          >
                            {isRecentlyCreated && !appMenuControls.showBulkActionsBar && (
                              <span
                                className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-emerald-500 shadow-xs dark:bg-emerald-400"
                                aria-hidden="true"
                              />
                            )}
                            {String(pageOffset + idx + 1).padStart(2, '0')}
                          </td>
                          <td className={`hidden px-3 ${cellPy} sm:table-cell print:table-cell`}>
                            {(() => {
                              const images = getItemImages(item);
                              const hasMultiple = images.length > 1;
                              return (
                                <div className="flex items-center gap-1.5">
                                  <div className="group/thumb relative inline-block shrink-0">
                                    <AssetImage
                                      src={item.gambar}
                                      alt={item.namaBarang}
                                      className={`${
                                        isCompact ? 'h-9 w-9' : 'h-10 w-10'
                                      } rounded-xl ring-1 ring-slate-200/90 dark:ring-slate-700/80 shadow-xs transition-all duration-200 group-hover/thumb:scale-105 group-hover/thumb:ring-2 group-hover/thumb:ring-blue-500 cursor-pointer`}
                                      onClick={() => {
                                        setActivePreviewImageIndex(0);
                                        setImagePreviewItem(item);
                                      }}
                                    />
                                    <div
                                      onClick={() => {
                                        setActivePreviewImageIndex(0);
                                        setImagePreviewItem(item);
                                      }}
                                      className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-slate-900/40 opacity-0 transition-opacity duration-200 group-hover/thumb:opacity-100 cursor-pointer"
                                      title="Klik untuk melihat foto penuh"
                                    >
                                      <ZoomIn className="h-4 w-4 text-white drop-shadow-sm" />
                                    </div>
                                    {hasMultiple && (
                                      <span
                                        className="no-print pointer-events-none absolute -right-1 -bottom-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-blue-600 px-1 font-mono text-[9px] font-bold text-white shadow-xs ring-1 ring-white dark:ring-slate-900"
                                        title={`${images.length} foto diunggah`}
                                      >
                                        {images.length}
                                      </span>
                                    )}
                                  </div>

                                  {/* Compact thumbnail strip for multi-photos */}
                                  {hasMultiple && (
                                    <div className="no-print flex items-center gap-1 shrink-0">
                                      {images.slice(1, 3).map((subImg, subIdx) => (
                                        <button
                                          key={`${item.id}-subthumb-${subIdx}`}
                                          type="button"
                                          onClick={() => {
                                            setActivePreviewImageIndex(subIdx + 1);
                                            setImagePreviewItem(item);
                                          }}
                                          title={`Lihat foto ${subIdx + 2}`}
                                          className="group/mini relative h-7 w-7 overflow-hidden rounded-lg border border-slate-200/90 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 transition-all hover:scale-110 hover:border-blue-500 hover:ring-2 hover:ring-blue-400/40 cursor-pointer"
                                        >
                                          <AssetImage
                                            src={subImg}
                                            alt={`${item.namaBarang} foto ${subIdx + 2}`}
                                            className="h-full w-full object-cover"
                                          />
                                        </button>
                                      ))}
                                      {images.length > 3 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setActivePreviewImageIndex(3);
                                            setImagePreviewItem(item);
                                          }}
                                          className="flex h-7 px-1.5 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[10px] font-mono font-semibold text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 hover:text-blue-600 transition-colors cursor-pointer"
                                          title="Buka seluruh galeri foto"
                                        >
                                          +{images.length - 3}
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </td>
                          {showKodeBarangColumn ? (
                            <>
                              <td
                                className={`sticky left-0 z-[2] min-w-[132px] max-w-[172px] sm:min-w-[160px] sm:max-w-[205px] border-r border-slate-200/80 px-3 ${cellPy} shadow-[4px_0_10px_-4px_rgba(15,23,42,0.08)] transition-colors dark:border-slate-800 xl:static xl:z-auto xl:min-w-0 xl:max-w-none xl:border-r-0 xl:bg-transparent xl:shadow-none print:static print:z-auto print:min-w-0 print:max-w-none print:border-r-0 print:bg-transparent print:shadow-none ${
                                  isRecentlyCreated
                                    ? 'row-sticky-cell-5s bg-emerald-50/90 group-hover:bg-emerald-50 dark:bg-emerald-950/70 dark:group-hover:bg-emerald-950/80'
                                    : isSelected
                                      ? 'bg-blue-50 group-hover:bg-blue-50 dark:bg-slate-900 dark:group-hover:bg-slate-800'
                                      : 'bg-white group-hover:bg-slate-50 dark:bg-slate-900 dark:group-hover:bg-slate-800'
                                }`}
                              >
                                <div className="flex items-center gap-2.5">
                                  <div className="sm:hidden print:hidden relative shrink-0">
                                    <AssetImage
                                      src={item.gambar}
                                      alt={item.namaBarang}
                                      className="h-8 w-8 rounded-lg ring-1 ring-slate-200/90 dark:ring-slate-700 object-cover cursor-pointer hover:ring-2 hover:ring-blue-500 shadow-xs"
                                      onClick={() => {
                                        setActivePreviewImageIndex(0);
                                        setImagePreviewItem(item);
                                      }}
                                    />
                                    {getItemImages(item).length > 1 && (
                                      <span className="pointer-events-none absolute -bottom-1 -right-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-blue-600 px-1 font-mono text-[8px] font-bold text-white ring-1 ring-white dark:ring-slate-900">
                                        {getItemImages(item).length}
                                      </span>
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <button
                                        type="button"
                                        onClick={() => setQrDetailItemId(item.id)}
                                        className={`inline-flex max-w-full items-center gap-1.5 text-left font-semibold transition-colors hover:text-blue-700 xl:max-w-[260px] 2xl:max-w-[340px] dark:hover:text-sky-400 cursor-pointer ${
                                          getDisplayKodeBarang(item)
                                            ? 'font-mono text-slate-900 dark:text-slate-100'
                                            : 'text-slate-400 dark:text-slate-500'
                                        }`}
                                        title={
                                          getDisplayKodeBarang(item)
                                            ? `Kode Barang: ${getDisplayKodeBarang(item)} — Klik untuk detail & riwayat`
                                            : 'Tanpa Kode Barang — Klik untuk detail & riwayat'
                                        }
                                      >
                                        <span className="truncate">
                                          {getDisplayKodeBarang(item) || '—'}
                                        </span>
                                        <ChevronRight
                                          className="no-print h-3.5 w-3.5 shrink-0 text-slate-300 opacity-0 transition-opacity group-hover:opacity-100"
                                          aria-hidden="true"
                                        />
                                      </button>
                                      {isRecentlyCreated && (
                                        <span
                                          title="Barang baru ditambahkan ke tabel (disorot 5 detik)"
                                          className="no-print inline-flex items-center gap-1 shrink-0 rounded-md bg-emerald-600 px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wide text-white uppercase shadow-xs dark:bg-emerald-500 dark:text-slate-950"
                                        >
                                          <span className="relative flex h-1.5 w-1.5">
                                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                                            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white dark:bg-slate-950"></span>
                                          </span>
                                          Baru Ditambahkan
                                        </span>
                                      )}
                                    </div>
                                    <p className="mt-0.5 max-w-full truncate text-[11px] text-slate-500 lg:hidden print:hidden dark:text-slate-400">
                                      {item.modelBarang}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className={`hidden px-3 ${cellPy} text-slate-600 dark:text-slate-300 lg:table-cell print:table-cell`}>
                                <div
                                  className="max-w-[180px] xl:max-w-[220px] 2xl:max-w-[260px] truncate text-[13px]"
                                  title={item.modelBarang}
                                >
                                  {item.modelBarang}
                                </div>
                              </td>
                            </>
                          ) : (
                            <td
                              className={`sticky left-0 z-[2] min-w-[140px] max-w-[190px] sm:min-w-[170px] sm:max-w-[230px] border-r border-slate-200/80 px-3 ${cellPy} shadow-[4px_0_10px_-4px_rgba(15,23,42,0.08)] transition-colors dark:border-slate-800 xl:static xl:z-auto xl:min-w-0 xl:max-w-none xl:border-r-0 xl:bg-transparent xl:shadow-none print:static print:z-auto print:min-w-0 print:max-w-none print:border-r-0 print:bg-transparent print:shadow-none ${
                                isRecentlyCreated
                                  ? 'row-sticky-cell-5s bg-emerald-50/90 group-hover:bg-emerald-50 dark:bg-emerald-950/70 dark:group-hover:bg-emerald-950/80'
                                  : isSelected
                                    ? 'bg-blue-50 group-hover:bg-blue-50 dark:bg-slate-900 dark:group-hover:bg-slate-800'
                                    : 'bg-white group-hover:bg-slate-50 dark:bg-slate-900 dark:group-hover:bg-slate-800'
                              }`}
                            >
                              <div className="flex items-center gap-2.5">
                                <div className="sm:hidden print:hidden relative shrink-0">
                                  <AssetImage
                                    src={item.gambar}
                                    alt={item.namaBarang}
                                    className="h-8 w-8 rounded-lg ring-1 ring-slate-200/90 dark:ring-slate-700 object-cover cursor-pointer hover:ring-2 hover:ring-blue-500 shadow-xs"
                                    onClick={() => {
                                      setActivePreviewImageIndex(0);
                                      setImagePreviewItem(item);
                                    }}
                                  />
                                  {getItemImages(item).length > 1 && (
                                    <span className="pointer-events-none absolute -bottom-1 -right-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-blue-600 px-1 font-mono text-[8px] font-bold text-white ring-1 ring-white dark:ring-slate-900">
                                      {getItemImages(item).length}
                                    </span>
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <button
                                      type="button"
                                      onClick={() => setQrDetailItemId(item.id)}
                                      className="inline-flex max-w-full items-center gap-1.5 text-left text-[13px] font-semibold text-slate-900 transition-colors hover:text-blue-700 xl:max-w-[240px] 2xl:max-w-[280px] dark:text-slate-100 dark:hover:text-sky-400 cursor-pointer"
                                      title={`${item.modelBarang || item.namaBarang} — Klik untuk detail & riwayat`}
                                    >
                                      <span className="truncate">
                                        {item.modelBarang || item.namaBarang}
                                      </span>
                                      <ChevronRight
                                        className="no-print h-3.5 w-3.5 shrink-0 text-slate-300 opacity-0 transition-opacity group-hover:opacity-100"
                                        aria-hidden="true"
                                      />
                                    </button>
                                    {isRecentlyCreated && (
                                      <span
                                        title="Barang baru ditambahkan ke tabel (disorot 5 detik)"
                                        className="no-print inline-flex items-center gap-1 shrink-0 rounded-md bg-emerald-600 px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wide text-white uppercase shadow-xs dark:bg-emerald-500 dark:text-slate-950"
                                      >
                                        <span className="relative flex h-1.5 w-1.5">
                                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                                          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white dark:bg-slate-950"></span>
                                        </span>
                                        Baru Ditambahkan
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                          )}
                          <td className={`px-3 ${cellPy}`}>
                            <div className="flex flex-col gap-1">
                              <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 font-mono text-xs font-medium text-slate-800 dark:text-slate-200 tabular-nums print:border-0 print:bg-transparent print:p-0">
                                <span>{item.snBarang}</span>
                                <button
                                  type="button"
                                  onClick={() => handleCopySn(item)}
                                  title={
                                    copiedSnId === item.id
                                      ? 'Nomor seri disalin'
                                      : 'Salin SN Barang'
                                  }
                                  className="no-print rounded p-0.5 text-slate-400 transition-colors hover:bg-white dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                                  aria-label={`Salin SN ${item.snBarang}`}
                                >
                                  {copiedSnId === item.id ? (
                                    <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </button>
                              </div>
                              {replacementUsages && replacementUsages.length > 0 && (
                                <span
                                  className="inline-flex items-center gap-1 self-start rounded-md bg-amber-100 dark:bg-amber-950/80 px-2 py-0.5 text-[9.5px] font-semibold text-amber-800 dark:text-amber-300 border border-amber-300/80 dark:border-amber-800/80"
                                  title={`Unit ini aktif digunakan sebagai pengganti untuk unit berstatus Hilang/Perbaikan/Rusak (${replacementUsages.map((u) => `SN ${u.hostSn} [${u.hostStatus}]`).join(', ')})`}
                                >
                                  <ArrowRightLeft className="h-2.5 w-2.5 shrink-0" />
                                  <span>Unit Pengganti</span>
                                </span>
                              )}
                            </div>
                          </td>
                          <td className={`px-3 ${cellPy}`}>
                            {item.snPengganti ? (
                              <div className="flex flex-col gap-1">
                                <div className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/40 px-2 py-1 font-mono text-xs font-semibold text-blue-900 dark:text-sky-200 tabular-nums print:border-0 print:bg-transparent print:p-0">
                                  <span>{item.snPengganti}</span>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const snText = item.snPengganti || '';
                                      try {
                                        await navigator.clipboard.writeText(snText);
                                        notifySuccess('Berhasil Disalin', `SN Pengganti ${snText} disalin`);
                                      } catch {
                                        notifyWarning(
                                          'Clipboard Terbatas',
                                          `Tidak dapat menyalin otomatis. Salin SN Pengganti secara manual: ${snText}`,
                                        );
                                      }
                                    }}
                                    title="Salin SN Pengganti"
                                    className="no-print rounded p-0.5 text-blue-500 hover:bg-white dark:hover:bg-slate-700 hover:text-blue-700 dark:hover:text-white cursor-pointer"
                                    aria-label={`Salin SN Pengganti ${item.snPengganti}`}
                                  >
                                    <Copy className="h-3 w-3" />
                                  </button>
                                </div>
                                {(() => {
                                  const repObj = items.find((it) => (it.snBarang || '').trim().toLowerCase() === item.snPengganti!.trim().toLowerCase());
                                  return repObj ? (
                                    <div className="flex items-center justify-between gap-1 rounded border border-blue-200/70 bg-white/90 dark:border-blue-900/70 dark:bg-slate-800/80 px-2 py-0.5 text-[10.5px]">
                                      <span className="truncate text-slate-700 dark:text-slate-200 font-medium">
                                        {repObj.modelBarang || repObj.namaBarang} ({repObj.statusBarang})
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => setQrDetailItemId(repObj.id)}
                                        className="no-print text-blue-600 hover:underline dark:text-sky-400 font-semibold shrink-0 cursor-pointer"
                                      >
                                        Lihat
                                      </button>
                                    </div>
                                  ) : null;
                                })()}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400 dark:text-slate-500">—</span>
                            )}
                          </td>
                          {showNetworkSimColumns && (
                            <>
                              <td className={`px-3 ${cellPy} whitespace-nowrap font-mono text-xs tabular-nums`}>
                                {item.ipAddress?.trim() ? (
                                  <span className="text-slate-800 dark:text-slate-200">
                                    {item.ipAddress}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 dark:text-slate-500">
                                    —
                                  </span>
                                )}
                              </td>
                              <td className={`px-3 ${cellPy} whitespace-nowrap font-mono text-xs tabular-nums`}>
                                {item.noSimCard?.trim() ? (
                                  <span className="text-slate-800 dark:text-slate-200">
                                    {item.noSimCard}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 dark:text-slate-500">
                                    —
                                  </span>
                                )}
                              </td>
                            </>
                          )}
                          {showIdRadioColumn && (
                            <td className={`px-3 ${cellPy} whitespace-nowrap font-mono text-xs tabular-nums`}>
                              {item.idRadio?.trim() ? (
                                <span className="text-slate-800 dark:text-slate-200">
                                  {item.idRadio}
                                </span>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-500">
                                  —
                                </span>
                              )}
                            </td>
                          )}
                          <td className={`px-3 ${cellPy}`}>
                            {item.pengguna ? (
                              <div
                                className="flex max-w-[155px] items-center gap-2 lg:max-w-[190px] 2xl:max-w-[230px] print:max-w-none"
                                title={item.pengguna}
                              >
                                <span className="print:hidden flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 font-display text-[10px] font-semibold text-slate-700 dark:text-slate-200">
                                  {getUserInitials(item.pengguna)}
                                </span>
                                <span className="truncate text-[13px] font-medium text-slate-800 dark:text-slate-200 print:whitespace-normal">
                                  {item.pengguna}
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                — Belum ditugaskan
                              </span>
                            )}
                          </td>
                          {showLokasiBarangColumn && (
                            <td className={`px-3 ${cellPy} text-xs text-slate-700 dark:text-slate-300`}>
                              {item.lokasiBarang?.trim() ? (
                                <span className="block max-w-[160px] truncate" title={item.lokasiBarang}>
                                  {item.lokasiBarang}
                                </span>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-500">—</span>
                              )}
                            </td>
                          )}
                          {activeCustomTableFields.map((cf) => {
                            const rawVal = item.customAttributes?.[cf.id];
                            const formatted = formatCustomFieldValue(rawVal, cf);
                            const isSafeUrl =
                              cf.type === 'url' &&
                              typeof rawVal === 'string' &&
                              /^https?:\/\//i.test(rawVal.trim());
                            return (
                              <td
                                key={`td-cf-${item.id}-${cf.id}`}
                                className={`px-3 ${cellPy} text-xs text-slate-700 dark:text-slate-300 ${
                                  cf.type === 'number' || cf.type === 'currency' || cf.type === 'date'
                                    ? 'font-mono tabular-nums whitespace-nowrap'
                                    : ''
                                }`}
                              >
                                {formatted === '—' ? (
                                  <span className="text-slate-400 dark:text-slate-500">—</span>
                                ) : isSafeUrl ? (
                                  <a
                                    href={String(rawVal).trim()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="block max-w-[170px] truncate text-blue-600 hover:underline dark:text-sky-400"
                                    title={String(rawVal).trim()}
                                  >
                                    {formatted}
                                  </a>
                                ) : (
                                  <span className="block max-w-[180px] truncate" title={formatted}>
                                    {formatted}
                                  </span>
                                )}
                              </td>
                            );
                          })}
                          <td className={`px-3 ${cellPy}`}>
                            <button
                              type="button"
                              onClick={() => setQrDetailItemId(item.id)}
                              title="Lihat Detail, QR Code & Riwayat"
                              className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1 transition-colors hover:border-blue-400 print:border-0 print:p-0 cursor-pointer"
                            >
                              <QrCodeImage
                                value={item.qrcode}
                                size={isCompact ? 30 : 34}
                              />
                            </button>
                          </td>
                          <td
                            className={`hidden px-3 ${cellPy} font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap tabular-nums md:table-cell print:table-cell`}
                          >
                            {item.tanggal}
                          </td>
                          <td className={`px-3 ${cellPy} whitespace-nowrap align-top`}>
                            {itemPerms.canChangeStatus ? (
                              <>
                                <div className="no-print">
                                  <StatusQuickSelect
                                    value={item.statusBarang}
                                    options={selectableStatusNames}
                                    statusRecords={statusRecords}
                                    itemLabel={item.namaBarang}
                                    compact={isCompact}
                                    onSelect={(nextStatus) =>
                                      handleQuickStatusChange(item, nextStatus)
                                    }
                                  />
                                </div>
                                <div className="hidden print:block">
                                  <StatusIndicator
                                    status={item.statusBarang}
                                    variant="badge"
                                  />
                                </div>
                              </>
                            ) : (
                              <StatusIndicator
                                status={item.statusBarang}
                                variant="badge"
                              />
                            )}
                            {!shouldClearStatusDescription(item.statusBarang) &&
                            item.keterangan ? (
                              <div
                                className="mt-1.5 flex max-w-[215px] flex-col gap-1 rounded-lg border border-slate-200/80 bg-slate-50/90 px-2.5 py-1 text-[11px] leading-snug text-slate-600 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-300 print:mt-0.5 print:max-w-none print:border-0 print:bg-transparent print:p-0 print:text-[9.5px]"
                                title={item.keterangan}
                              >
                                <div className="flex items-start justify-between gap-1.5">
                                  <p className="min-w-0 flex-1 truncate print:whitespace-normal">
                                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                                      Ket:
                                    </span>{' '}
                                    {item.keterangan}
                                  </p>
                                  {requiresStatusDescription(item.statusBarang) &&
                                    itemPerms.canChangeStatus && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setStatusDescModalData({
                                            item,
                                            targetStatus: item.statusBarang,
                                          })
                                        }
                                        className="no-print shrink-0 font-semibold text-blue-700 hover:underline dark:text-sky-400 cursor-pointer"
                                      >
                                        Edit
                                      </button>
                                    )}
                                </div>
                              </div>
                            ) : (
                              requiresStatusDescription(item.statusBarang) &&
                              itemPerms.canChangeStatus && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setStatusDescModalData({
                                      item,
                                      targetStatus: item.statusBarang,
                                    })
                                  }
                                  className="no-print mt-1.5 inline-flex items-center gap-1 rounded-lg border border-dashed border-blue-300/90 bg-blue-50/60 px-2 py-0.5 text-[10.5px] font-medium text-blue-700 transition-colors hover:bg-blue-50 dark:border-sky-700/70 dark:bg-sky-950/30 dark:text-sky-300 dark:hover:bg-sky-950/50 cursor-pointer"
                                >
                                  + Tambah Keterangan
                                </button>
                              )
                            )}
                            {item.lastStatusChangedBy && (
                              <p
                                className="no-print mt-1 max-w-[200px] truncate text-[10.5px] text-slate-400 dark:text-slate-500"
                                title={`Pengubah status terakhir: ${item.lastStatusChangedBy}${item.lastStatusChangedByEmail ? ` (${item.lastStatusChangedByEmail})` : ''}${item.lastStatusChangedAt ? ` · ${item.lastStatusChangedAt}` : ''}`}
                              >
                                Oleh: {item.lastStatusChangedBy}
                              </p>
                            )}
                          </td>
                          {effectiveTableActions.length > 0 && (
                            <td
                              className={`no-print md:sticky md:right-0 md:z-[2] md:border-l md:border-slate-200/80 md:dark:border-slate-800 xl:static xl:z-auto xl:border-l-0 xl:bg-transparent px-3.5 ${cellPy} text-right whitespace-nowrap transition-colors ${
                                isSelected
                                  ? 'md:bg-blue-50 md:group-hover:bg-blue-50 dark:md:bg-slate-900 dark:md:group-hover:bg-slate-800'
                                  : 'md:bg-white md:group-hover:bg-slate-50 dark:md:bg-slate-900 dark:md:group-hover:bg-slate-800'
                              }`}
                            >
                              {rowActions.length > 0 ? (
                                <div className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200/80 bg-slate-50/75 p-0.5 dark:border-slate-700/80 dark:bg-slate-800/70">
                                  {rowActions.map((act) => {
                                    const handleActionClick = () => {
                                      if (act.id === 'photo') {
                                        setActivePreviewImageIndex(0);
                                        setImagePreviewItem(item);
                                      } else if (act.id === 'qr') {
                                        setQrDetailItemId(item.id);
                                      } else if (act.id === 'history') {
                                        setHistoryFilterItemId(item.id);
                                        setActiveView('history');
                                      } else if (act.id === 'edit') {
                                        setEditingItem(item);
                                        setFormOpen(true);
                                      } else if (act.id === 'delete') {
                                        setDeleteTarget(item);
                                      }
                                    };
                                    const tooltipLabel =
                                      act.id === 'photo'
                                        ? `Lihat Foto Aset (${getItemImages(item).length} foto)`
                                        : act.label;
                                    return (
                                      <button
                                        key={`desk-act-${item.id}-${act.id}`}
                                        type="button"
                                        onClick={handleActionClick}
                                        title={tooltipLabel}
                                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors dark:text-slate-400 cursor-pointer ${getTableActionButtonHoverTone(act.id)}`}
                                        aria-label={`${act.label} ${item.namaBarang}`}
                                      >
                                        {renderTableActionIcon(act.id, 'h-4 w-4')}
                                      </button>
                                    );
                                  })}
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400">—</span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="no-print flex flex-col gap-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3 text-xs text-slate-500 dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="tabular-nums">
                    Menampilkan{' '}
                    <strong className="font-semibold text-slate-800 dark:text-white">
                      {pageOffset + 1}–{pageOffset + paginatedItems.length}
                    </strong>{' '}
                    dari{' '}
                    <strong className="font-semibold text-slate-800 dark:text-white">
                      {filteredItems.length}
                    </strong>{' '}
                    barang
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 dark:text-slate-400">
                      Baris:
                    </span>
                    <TablePageSizeMenu
                      value={pageSize}
                      onChange={setPageSize}
                    />
                  </div>
                </div>

                {pageSize > 0 && totalPages > 1 ? (
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                      Hal. {safeCurrentPage} / {totalPages}
                    </span>
                    <div className="inline-flex items-center divide-x divide-slate-200 dark:divide-slate-700 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                      <button
                        type="button"
                        disabled={safeCurrentPage <= 1}
                        onClick={() =>
                          setCurrentPage((p) => Math.max(1, p - 1))
                        }
                        className="p-1.5 text-slate-600 dark:text-slate-300 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                        aria-label="Halaman sebelumnya"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={safeCurrentPage >= totalPages}
                        onClick={() =>
                          setCurrentPage((p) => Math.min(totalPages, p + 1))
                        }
                        className="p-1.5 text-slate-600 dark:text-slate-300 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                        aria-label="Halaman berikutnya"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">
                    Klik foto aset untuk pratinjau penuh atau nama barang untuk detail &amp; riwayat
                  </span>
                )}
              </div>
            </div>
            </>
          ) : activeView === 'qr-cards' ? (
            /* View 2: Tidied Asset Gallery & QR Label Cards (Grid vs List Layout) */
            <QrGalleryView
              layout={qrCardsLayout}
              gridItems={gridDisplayItems}
              listItems={filteredItems}
              qrCardsOrder={qrCardsOrder}
              showReorderReset={appMenuControls.qrShowReorderReset}
              draggedCardId={draggedCardId}
              dragOverCardId={dragOverCardId}
              copiedSnId={copiedSnId}
              canEdit={permissions.canEdit}
              canDelete={permissions.canDelete}
              canExport={permissions.canExport}
              canEditItem={(item) => getItemPermissions(item).canEdit}
              canDeleteItem={(item) => getItemPermissions(item).canDelete}
              canExportItem={(item) => getItemPermissions(item).canExport}
              qrZipStyle={qrZipStyle}
              exportBusy={
                zipExportState.active ||
                csvExportState.active ||
                pdfExportState.active
              }
              zipExportActive={zipExportState.active}
              zipExportProgress={zipExportState.progress}
              onChangeQrZipStyle={setQrZipStyle}
              onExportQrZip={(targetItems) => handleExportQrZip(targetItems)}
              onResetOrder={() => {
                void (async () => {
                  setQrCardsOrder([]);
                  try {
                    localStorage.removeItem('inventa_qr_cards_order_v1');
                  } catch {}
                  if (user?.uid) {
                    try {
                      await updateUserQrCardsOrder(user.uid, []);
                    } catch (err) {
                      notifyError(
                        'Gagal Mereset Urutan di Server',
                        err instanceof Error
                          ? err.message
                          : 'Urutan lokal direset, tetapi sinkronisasi Firestore gagal.',
                      );
                      return;
                    }
                  }
                  notifySuccess(
                    'Urutan Direset',
                    'Urutan kartu dikembalikan ke default.',
                  );
                })();
              }}
              onDragStartCard={(itemId) => setDraggedCardId(itemId)}
              onDragOverCard={(itemId) => {
                if (dragOverCardId !== itemId) {
                  setDragOverCardId(itemId);
                }
              }}
              onDropCard={(targetItemId, fallbackSourceId) => {
                void (async () => {
                  const sourceId = draggedCardId || fallbackSourceId;
                  setDraggedCardId(null);
                  setDragOverCardId(null);
                  if (sourceId && sourceId !== targetItemId) {
                    const currentIds = gridDisplayItems.map((i) => i.id);
                    const fromIdx = currentIds.indexOf(sourceId);
                    const toIdx = currentIds.indexOf(targetItemId);
                    if (fromIdx !== -1 && toIdx !== -1) {
                      const newIds = [...currentIds];
                      newIds.splice(fromIdx, 1);
                      newIds.splice(toIdx, 0, sourceId);
                      setQrCardsOrder(newIds);
                      try {
                        localStorage.setItem(
                          'inventa_qr_cards_order_v1',
                          JSON.stringify(newIds),
                        );
                      } catch {}
                      if (user?.uid) {
                        try {
                          await updateUserQrCardsOrder(user.uid, newIds);
                        } catch (err) {
                          notifyError(
                            'Gagal Menyimpan Urutan',
                            err instanceof Error
                              ? err.message
                              : 'Urutan tersimpan lokal, tetapi sinkronisasi Firestore gagal.',
                          );
                          return;
                        }
                      }
                      notifySuccess(
                        'Urutan Disimpan',
                        'Urutan kartu QR berhasil diperbarui dan disinkronkan ke Firestore.',
                      );
                    }
                  }
                })();
              }}
              onDragEndCard={() => {
                setDraggedCardId(null);
                setDragOverCardId(null);
              }}
              onPreviewImage={(item) => {
                setActivePreviewImageIndex(0);
                setImagePreviewItem(item);
              }}
              onOpenQrDetail={(itemId) => setQrDetailItemId(itemId)}
              onCopySn={(item) => handleCopySn(item)}
              onEditItem={(item) => {
                setEditingItem(item);
                setFormOpen(true);
              }}
              onDeleteItem={(item) => setDeleteTarget(item)}
              tableActions={effectiveTableActions}
              onOpenHistoryItem={(item) => {
                setHistoryFilterItemId(item.id);
                setActiveView('history');
              }}
              onOpenTableActionsEditor={() => setTableActionsEditorOpen(true)}
              showActionsCustomizeButton={
                isPrimaryAdminActive && appMenuControls.showActionsCustomizeButton
              }
            />
            ) : null}
            </>
          )}
              </motion.div>
            </AnimatePresence>

            {/* Print-Only Signature & Report Verification Footer (for table, qr-cards, history) */}
            {(activeView === 'table' ||
              activeView === 'qr-cards' ||
              activeView === 'history') &&
              (letterheadConfig.signatureLayout ?? 'two') !== 'none' && (
              <footer className="print-only print-thermal-hide print-avoid-break uppercase mt-6 border-t border-slate-300 pt-4 text-[10.5px] text-slate-700">
                <div
                  className={
                    letterheadConfig.signatureLayout === 'three'
                      ? 'grid grid-cols-3 gap-6'
                      : (letterheadConfig.signatureLayout ?? 'two') === 'two'
                        ? 'grid grid-cols-2 gap-8'
                        : 'flex'
                  }
                >
                  {((letterheadConfig.signatureLayout ?? 'two') === 'two' ||
                    letterheadConfig.signatureLayout === 'three' ||
                    letterheadConfig.signatureLayout === 'left-only') && (
                    <div>
                      <p className="font-semibold text-slate-900">
                        {letterheadConfig.leftSignerHeader?.trim() ||
                          'Disusun / Diperiksa Oleh,'}
                      </p>
                      <p className="text-slate-600">
                        {letterheadConfig.leftSignerTitle?.trim() ||
                          `${permissions.label} Inventaris`}
                      </p>
                      <div
                        className={
                          letterheadConfig.signatureSpaceSize === 'compact'
                            ? 'h-8'
                            : letterheadConfig.signatureSpaceSize === 'tall'
                              ? 'h-20'
                              : 'h-12'
                        }
                      />
                      <p className="inline-block min-w-[160px] border-t border-slate-700 pt-1 font-semibold text-slate-900">
                        {letterheadConfig.leftSignerName?.trim() ||
                          currentDisplayName}
                      </p>
                      {letterheadConfig.leftSignerNip?.trim() && (
                        <p className="font-mono text-[9.5px] text-slate-600">
                          {letterheadConfig.leftSignerNip.trim()}
                        </p>
                      )}
                      <p className="mt-0.5 font-mono text-[9.5px] text-slate-500">
                        Cakupan:{' '}
                        {isSearching || statusFilter !== 'Semua'
                          ? `Terfilter (${filteredItems.length} dari ${visibleItems.length} aset)`
                          : `Seluruh inventaris aktif (${visibleItems.length} aset)`}
                      </p>
                    </div>
                  )}
                  {letterheadConfig.signatureLayout === 'three' && (
                    <div className="text-center">
                      <p className="font-semibold text-slate-900">
                        {letterheadConfig.middleSignerHeader?.trim() ||
                          'Diketahui / Diverifikasi Oleh,'}
                      </p>
                      <p className="text-slate-600">
                        {letterheadConfig.middleSignerTitle?.trim() ||
                          'Kepala Bagian Operasional'}
                      </p>
                      <div
                        className={
                          letterheadConfig.signatureSpaceSize === 'compact'
                            ? 'h-8'
                            : letterheadConfig.signatureSpaceSize === 'tall'
                              ? 'h-20'
                              : 'h-12'
                        }
                      />
                      <p className="inline-block min-w-[160px] border-t border-slate-700 pt-1 font-semibold text-slate-900">
                        {letterheadConfig.middleSignerName?.trim() || 'Pejabat Pemeriksa'}
                      </p>
                      {letterheadConfig.middleSignerNip?.trim() && (
                        <p className="font-mono text-[9.5px] text-slate-600">
                          {letterheadConfig.middleSignerNip.trim()}
                        </p>
                      )}
                    </div>
                  )}
                  {((letterheadConfig.signatureLayout ?? 'two') === 'two' ||
                    letterheadConfig.signatureLayout === 'three' ||
                    letterheadConfig.signatureLayout === 'right-only') && (
                    <div className={letterheadConfig.signatureLayout === 'three' ? 'text-center' : 'ml-auto min-w-[190px] text-center'}>
                      {letterheadConfig.signatureLocation?.trim() && (
                        <p className="text-[10px] text-slate-600">
                          {letterheadConfig.showSignatureDate !== false
                            ? `${letterheadConfig.signatureLocation.trim()}, ${new Date().toLocaleDateString('id-ID', {
                                day: '2-digit',
                                month: 'long',
                                year: 'numeric',
                              })}`
                            : letterheadConfig.signatureLocation.trim()}
                        </p>
                      )}
                      <p>
                        {letterheadConfig.rightSignerHeader?.trim() ||
                          'Mengetahui & Menyetujui,'}
                      </p>
                      <p className="font-semibold text-slate-900">
                        {letterheadConfig.signerTitle ||
                          DEFAULT_LETTERHEAD_CONFIG.signerTitle}
                      </p>
                      <div
                        className={
                          letterheadConfig.signatureSpaceSize === 'compact'
                            ? 'h-8'
                            : letterheadConfig.signatureSpaceSize === 'tall'
                              ? 'h-20'
                              : 'h-12'
                        }
                      />
                      <p className="inline-block min-w-[160px] border-t border-slate-700 pt-1 font-semibold text-slate-900">
                        {letterheadConfig.signerName || currentDisplayName}
                      </p>
                      {letterheadConfig.rightSignerNip?.trim() && (
                        <p className="font-mono text-[9.5px] text-slate-600">
                          {letterheadConfig.rightSignerNip.trim()}
                        </p>
                      )}
                      {letterheadConfig.showSignatureDate !== false && (
                        <p className="mt-0.5 font-mono text-[9.5px] text-slate-500">
                          {new Date().toLocaleString('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </footer>
            )}
        </main>
        </div>
      </div>

      {/* Add / Edit Item Modal */}
      <InventoryFormModal
        open={formOpen}
        editingItem={editingItem}
        templateItem={formTemplateItem}
        existingItems={items}
        isAdmin={isPrimaryAdminActive || effectiveRole === 'admin'}
        canCreate={
          permissions.canCreate &&
          (!isRestrictedCategoryMode || creatableCategoryIds.length > 0)
        }
        canEdit={editingItem ? getItemPermissions(editingItem).canEdit : permissions.canEdit}
        allowedCategoryIds={isRestrictedCategoryMode ? creatableCategoryIds : undefined}
        appMenuControls={appMenuControls}
        onClose={() => {
          setFormOpen(false);
          setEditingItem(null);
          setFormTemplateItem(null);
        }}
        onSubmit={handleSaveItem}
      />

      {/* Bulk Excel Import Modal (All Tables & Category Tables) */}
      <ExcelImportModal
        open={excelImportConfig.open}
        onClose={() =>
          setExcelImportConfig((prev) => ({ ...prev, open: false }))
        }
        ownerId={user.uid}
        initialCategoryId={excelImportConfig.initialCategoryId}
        existingItems={items}
        activeCategories={activeCategories}
        statusRecords={statusRecords}
        isRestrictedCategoryMode={isRestrictedCategoryMode}
        creatableCategoryIds={creatableCategoryIds}
        canEdit={permissions.canEdit}
        canEditItem={(it) => getItemPermissions(it).canEdit}
        onImportComplete={(res: ExcelImportCompleteResult) => {
          if (res.lastCreatedSn) {
            setRecentlyCreatedSn(res.lastCreatedSn);
          }
          if (
            res.targetCategoryId !== 'all' &&
            (!isRestrictedCategoryMode ||
              getCategoryPermissions(res.targetCategoryId).canView) &&
            allowedMenus.table
          ) {
            setActiveView('table');
            setActiveBarangCategory(res.targetCategoryId);
            setCurrentPage(1);
          } else if (res.targetCategoryId === 'all' && allowedMenus.table) {
            setCurrentPage(1);
          }
        }}
        notifySuccess={notifySuccess}
        notifyError={notifyError}
      />

      {/* QR Code Detail & Print Modal */}
      <QrDetailModal
        item={activeDetailItem}
        canEdit={
          activeDetailItem
            ? getItemPermissions(activeDetailItem).canEdit
            : permissions.canEdit
        }
        canCreate={
          activeDetailItem
            ? getCategoryPermissions(
                matchItemToDeviceCategory(activeDetailItem, activeCategories),
              ).canCreate
            : permissions.canCreate
        }
        onClose={() => setQrDetailItemId(null)}
        onEdit={(item) => {
          setFormTemplateItem(null);
          setEditingItem(item);
          setFormOpen(true);
        }}
        onAddSameModel={(item) => {
          setEditingItem(null);
          setFormTemplateItem({
            namaBarang: item.namaBarang,
            modelBarang: item.modelBarang,
            gambarList: getItemImages(item),
            statusBarang: 'Tersedia',
          });
          setFormOpen(true);
        }}
        onOpenHistory={(targetItem) => {
          setHistoryFilterItemId(targetItem.id);
          setActiveView('history');
        }}
      />

      {/* Real-Time Toast Alerts for Admin Utama (tabel notifikasi) */}
      <AdminNotifikasiAlerts
        isAdmin={
          isBootstrappedAdminAccount ||
          (realRole === 'admin' && Boolean(userProfile?.isActive))
        }
        adminUid={user?.uid ?? ''}
        onOpenItemDetail={(itemId) => {
          setQrDetailItemId(itemId);
        }}
        onOpenModal={() => setAdminNotifikasiModalOpen(true)}
      />

      {/* Admin Notifikasi Full Management Modal (tabel notifikasi) */}
      <AdminNotifikasiModal
        open={adminNotifikasiModalOpen}
        onClose={() => setAdminNotifikasiModalOpen(false)}
        notifications={adminNotifikasiList}
        unreadCount={adminNotifikasiList.filter((n) => !n.dibaca).length}
        adminUid={user?.uid ?? ''}
        onOpenItemDetail={(itemId) => {
          setQrDetailItemId(itemId);
        }}
        onOpenResetSettings={
          allowedMenus.settings
            ? () => {
                setAdminNotifikasiModalOpen(false);
                openSettingsSubTab('admin_notifications');
              }
            : undefined
        }
      />

      {/* Image Lightbox Modal */}
      {imagePreviewItem && (() => {
        const previewImages = getItemImages(imagePreviewItem);
        const safePreviewIdx =
          activePreviewImageIndex < previewImages.length
            ? activePreviewImageIndex
            : 0;
        const activePreviewSrc =
          previewImages[safePreviewIdx] ?? imagePreviewItem.gambar;
        const hasMultiple = previewImages.length > 1;

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-5 backdrop-blur-md transition-all"
            role="dialog"
            aria-modal="true"
            onClick={() => {
              setImagePreviewItem(null);
              setPreviewZoom(1);
            }}
          >
            <div
              className="max-h-[94dvh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900 transition-all"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate font-display text-base font-bold text-slate-900 dark:text-white">
                      {imagePreviewItem.namaBarang}
                    </h3>
                    <StatusIndicator status={imagePreviewItem.statusBarang} />
                    {hasMultiple && (
                      <span className="shrink-0 rounded-full bg-blue-100 px-2 py-0.5 font-mono text-[10px] font-bold text-blue-700 dark:bg-blue-950/80 dark:text-sky-300">
                        Foto {safePreviewIdx + 1} dari {previewImages.length}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{imagePreviewItem.modelBarang}</span>
                    <span className="mx-1.5 opacity-40">·</span>
                    <span className="font-mono">{imagePreviewItem.snBarang}</span>
                    {imagePreviewItem.pengguna && (
                      <>
                        <span className="mx-1.5 opacity-40">·</span>
                        <span>Pengguna: {imagePreviewItem.pengguna}</span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Zoom button */}
                  <button
                    type="button"
                    onClick={() => setPreviewZoom((z) => (z === 1 ? 1.75 : 1))}
                    title={previewZoom === 1 ? 'Perbesar (Zoom In)' : 'Ukuran Normal (Zoom Out)'}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    {previewZoom === 1 ? (
                      <>
                        <ZoomIn className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Perbesar</span>
                      </>
                    ) : (
                      <>
                        <ZoomOut className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Normal</span>
                      </>
                    )}
                  </button>

                  {/* Download button */}
                  <a
                    href={activePreviewSrc}
                    download={`${imagePreviewItem.namaBarang.replace(/\s+/g, '_')}_foto_${safePreviewIdx + 1}.jpg`}
                    title="Unduh foto aset ini"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Unduh</span>
                  </a>

                  {/* Close button */}
                  <button
                    type="button"
                    onClick={() => {
                      setImagePreviewItem(null);
                      setPreviewZoom(1);
                    }}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    aria-label="Tutup pratinjau gambar"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Main Image Stage */}
              <div className="relative flex min-h-[260px] sm:min-h-[340px] items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 bg-slate-100/70 p-3 sm:p-5 dark:border-slate-800 dark:bg-slate-950/70">
                <div
                  className="transition-transform duration-300 ease-out"
                  style={{ transform: `scale(${previewZoom})` }}
                >
                  <AssetImage
                    src={activePreviewSrc}
                    alt={`${imagePreviewItem.namaBarang} - Foto ${safePreviewIdx + 1}`}
                    eager
                    className="max-h-[50vh] w-auto max-w-full rounded-lg object-contain shadow-md"
                  />
                </div>

                {hasMultiple && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setActivePreviewImageIndex(
                          (prev) =>
                            (prev - 1 + previewImages.length) % previewImages.length,
                        );
                        setPreviewZoom(1);
                      }}
                      aria-label="Foto sebelumnya"
                      className="absolute top-1/2 left-3 -translate-y-1/2 rounded-full border border-slate-200/80 bg-white/95 p-2 text-slate-700 shadow-md backdrop-blur-xs transition hover:bg-white hover:scale-105 cursor-pointer dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-200"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActivePreviewImageIndex(
                          (prev) => (prev + 1) % previewImages.length,
                        );
                        setPreviewZoom(1);
                      }}
                      aria-label="Foto berikutnya"
                      className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full border border-slate-200/80 bg-white/95 p-2 text-slate-700 shadow-md backdrop-blur-xs transition hover:bg-white hover:scale-105 cursor-pointer dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-200"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>

              {/* Multi-Photo Thumbnails Carousel Strip */}
              {hasMultiple && (
                <div className="mt-4">
                  <div className="flex items-center justify-center gap-2 overflow-x-auto py-1">
                    {previewImages.map((imgSrc, idx) => (
                      <button
                        key={`${idx}-${imgSrc.slice(0, 24)}`}
                        type="button"
                        onClick={() => {
                          setActivePreviewImageIndex(idx);
                          setPreviewZoom(1);
                        }}
                        aria-label={`Lihat foto ${idx + 1}`}
                        className={`group relative shrink-0 overflow-hidden rounded-xl border p-0.5 transition-all cursor-pointer ${
                          idx === safePreviewIdx
                            ? 'border-blue-600 ring-2 ring-blue-500/40 scale-105'
                            : 'border-slate-200 opacity-60 hover:opacity-100 hover:scale-100 dark:border-slate-700'
                        }`}
                      >
                        <AssetImage
                          src={imgSrc}
                          alt={`${imagePreviewItem.namaBarang} thumbnail ${idx + 1}`}
                          className="h-12 w-12 rounded-lg object-cover"
                        />
                        <span className="absolute bottom-0 right-0 rounded-tl bg-slate-900/80 px-1 font-mono text-[8px] font-bold text-white">
                          {idx + 1}
                        </span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-center text-[11px] text-slate-400 dark:text-slate-300">
                    Gunakan tombol panah keyboard ← → untuk berpindah foto · ESC untuk menutup
                  </p>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
          onClick={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92dvh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2
              id="delete-confirm-title"
              className="font-display text-base font-semibold text-slate-900 dark:text-white"
            >
              Hapus Barang Inventaris?
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Anda yakin ingin menghapus{' '}
              <span className="font-semibold text-slate-900 dark:text-white">
                {deleteTarget.namaBarang}
              </span>{' '}
              (<span className="font-mono text-xs">{deleteTarget.snBarang}</span>
              )? Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer sm:w-auto sm:py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="w-full rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 whitespace-nowrap cursor-pointer sm:w-auto sm:py-2"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      <AssignUseModal
        item={assignUseModalData?.item ?? null}
        targetStatus={assignUseModalData?.targetStatus}
        onClose={() => setAssignUseModalData(null)}
        onConfirm={handleConfirmAssignUse}
      />

      <StatusDescriptionModal
        item={statusDescModalData?.item ?? null}
        targetStatus={statusDescModalData?.targetStatus}
        existingItems={items}
        onClose={() => setStatusDescModalData(null)}
        onConfirm={handleConfirmStatusDescription}
      />

      <TableActionsModal
        open={tableActionsEditorOpen}
        onClose={() => setTableActionsEditorOpen(false)}
        items={tableActionItems}
        canEdit={permissions.canEdit}
        canDelete={permissions.canDelete}
        onUpdate={(next) => {
          handleUpdateTableActions(next).catch(() => {});
        }}
      />

      <CategorySchemaEditorModal
        open={schemaEditorOpen}
        onClose={() => setSchemaEditorOpen(false)}
        categories={categoryRecords}
        initialCategoryId={schemaEditorCategoryId}
        categorySchemas={categorySchemas}
        isPrimaryAdmin={isPrimaryAdminActive}
        onSaveSchema={async (catId, schema) => {
          await saveCategorySchemaConfig(catId, schema, categorySchemas);
        }}
        onResetSchema={async (catId, categoryRecord) => {
          await resetCategorySchemaToDefault(catId, categoryRecord, categorySchemas);
        }}
      />

      {/* Auto-Logout Inactivity Countdown Warning Dialog */}
      {idleCountdownSeconds !== null && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="idle-warning-title"
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-amber-200/90 bg-white p-6 shadow-2xl dark:border-amber-900/60 dark:bg-slate-900 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-400">
              <Clock className="h-7 w-7 animate-pulse" />
            </div>

            <div className="space-y-1.5">
              <h2
                id="idle-warning-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-white"
              >
                Sesi Anda Akan Berakhir
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Tidak ada aktivitas terdeteksi selama {sessionSecurityConfig.idleTimeoutMinutes} menit. Demi keamanan akun, aplikasi akan logout otomatis dalam:
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/80 py-3 px-4 dark:border-amber-900/50 dark:bg-amber-950/40">
              <span className="font-mono text-3xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                {idleCountdownSeconds}
              </span>
              <span className="ml-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                detik
              </span>
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-center pt-2">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full sm:w-auto rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
              >
                Keluar Sekarang
              </button>
              <button
                type="button"
                autoFocus
                onClick={resetIdleTimer}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 cursor-pointer whitespace-nowrap"
              >
                <Check className="h-4 w-4" />
                <span>Tetap Masuk (Lanjutkan Sesi)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick-Scroll Back-to-Top Floating Button */}
      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="no-print fixed bottom-6 right-6 z-40 inline-flex items-center gap-2 rounded-2xl bg-slate-900/90 dark:bg-sky-600 hover:bg-slate-900 dark:hover:bg-sky-500 text-white px-4 py-2.5 text-xs font-semibold shadow-xl shadow-slate-900/25 transition-all hover:scale-105 active:scale-95 backdrop-blur-md cursor-pointer"
          title="Kembali ke atas daftar"
          aria-label="Kembali ke atas daftar"
        >
          <ArrowUp className="h-4 w-4" />
          <span>Kembali ke Atas</span>
        </button>
      )}

      {/* Application Footer (Fixed bottom, non-scrolling) */}
      <footer className="no-print fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200/80 bg-white/95 py-2.5 px-4 sm:px-8 text-center text-xs text-slate-500 backdrop-blur-md shadow-lg dark:border-slate-800/80 dark:bg-slate-900/95 dark:text-slate-400">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-display font-bold text-slate-800 dark:text-slate-200">
              {letterheadConfig.companyName || 'Sistem Manajemen Inventaris Aset'}
            </span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span>{letterheadConfig.department || 'Manajemen Aset & Inventaris'}</span>
          </div>
          <div className="flex items-center gap-4 text-[11px]">
            <span className="font-mono tabular-nums">
              {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
            <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              Sistem Aktif &amp; Aman
            </span>
          </div>
        </div>
      </footer>
    </div>
    </StatusDefinitionsProvider>
    </CategoryDefinitionsProvider>
  );
}
