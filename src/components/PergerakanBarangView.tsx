import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  ArrowLeftRight,
  Package,
  Plus,
  Search,
  Trash2,
  Camera,
  User,
  MapPin,
  Clock,
  ImageIcon,
  Shield,
  X,
  Eye,
  RefreshCw,
  FileText,
  Activity,
  Building,
  Building2,
  ChevronRight,
  Hash,
  UserCheck,
  FileSpreadsheet,
  Send,
  Boxes,
  Lock,
  Unlock,
  LayoutGrid,
  List,
  Printer,
  RotateCcw,
  Tag,
  Table,
  Phone,
  Download,
  Pencil,
  Check,
  SlidersHorizontal,
} from 'lucide-react';
import {
  getDisplayKodeBarang,
  type InventoryItem,
  type ItemMovementRecord,
  type UserProfile,
} from '../types/inventory';
import {
  subscribeToItemMovements,
  createItemMovement,
  deleteItemMovement,
  setInventoryItemMovementPermission,
  bulkSetInventoryItemsMovementPermission,
  syncInventoryLocationFromMovement,
  subscribeToMasterLocations,
  seedDefaultMasterLocations,
  deleteMasterLocation,
} from '../lib/firebase';
import { CameraCaptureModal } from './CameraCaptureModal';
import { QuickLocationTableModal } from './QuickLocationTableModal';
import {
  CustomMultiSelectMenu,
  CustomSelectMenu,
  SearchableAssetSelect,
} from './MovementSelectMenu';
import { compressImageToDataUrl } from '../utils/imageUtils';
import {
  type LocationRecord,
  exportLocationsToCSV,
} from '../utils/locationCatalog';
import { useCategoryDefinitions } from './CategoryContext';
import { resolveDeviceCategoryVisual } from './TableMenuControls';
import { StatusIndicator } from './StatusIndicator';
import {
  matchItemToDeviceCategory,
  type DeviceCategoryDefinition,
} from '../utils/deviceCatalog';
import {
  DEFAULT_APP_MENU_CONTROLS,
  type AppMenuControlsConfig,
} from '../utils/appMenuControls';

interface PergerakanBarangViewProps {
  items: InventoryItem[];
  user: FirebaseUser | null;
  userProfile: UserProfile | null;
  isBootstrappedAdminAccount: boolean;
  realRole: string;
  permissions: {
    canView: boolean;
    canCreate: boolean;
    canEdit: boolean;
    canDelete: boolean;
  };
  appMenuControls?: AppMenuControlsConfig;
  onOpenExcelImport?: (categorySlug?: string) => void;
  notifySuccess: (title: string, message: string) => void;
  notifyError: (title: string, message: string) => void;
}

export type MovementType =
  | 'Transfer / Relokasi'
  | 'Check-In / Penerimaan'
  | 'Handover / Penyerahan'
  | 'Perbaikan / Servis Teknis'
  | 'Audit / Verifikasi Fisik'
  | 'Pengembalian / Retur';

export const MOVEMENT_TYPES: MovementType[] = [
  'Transfer / Relokasi',
  'Check-In / Penerimaan',
  'Handover / Penyerahan',
  'Perbaikan / Servis Teknis',
  'Audit / Verifikasi Fisik',
  'Pengembalian / Retur',
];

export const PHYSICAL_CONDITIONS = [
  'Baik / Siap Pakai',
  'Ada Goresan / Cacat Fisik Ringan',
  'Perlu Pengecekan / Kalibrasi',
  'Rusak / Butuh Servis',
  'Lengkap dengan Aksesoris',
] as const;

export const QUICK_LOCATION_PRESETS = [
  'Gudang Utama',
  'Gudang Transit',
  'Ruang Server 1',
  'Ruang Server 2',
  'Operasional Lapangan',
  'Pos Keamanan Utama',
  'Workshop & Lab Teknis',
  'Kantor Manajemen',
  'Divisi Logistik',
];

type ActiveTab =
  | 'by-category'
  | 'history'
  | 'timeline'
  | 'locations'
  | 'admin-items';

const UNCATEGORIZED_ID = 'lainnya';

function getLocalDateTimeInputValue(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

function formatMovementTimestamp(raw?: string): string {
  if (!raw) return '—';
  return raw.replace('T', ' ').slice(0, 16);
}

interface CategoryBucket {
  id: string;
  shortTitle: string;
  fullTitle: string;
  qrPrefix: string;
  items: InventoryItem[];
  totalStock: number;
  tersediaCount: number;
  digunakanCount: number;
  perhatianCount: number;
  unlockedCount: number;
  movementCount: number;
  isFallback: boolean;
}

export const PergerakanBarangView: React.FC<PergerakanBarangViewProps> = ({
  items,
  user,
  userProfile,
  isBootstrappedAdminAccount,
  realRole,
  permissions,
  appMenuControls = DEFAULT_APP_MENU_CONTROLS,
  onOpenExcelImport,
  notifySuccess,
  notifyError,
}) => {
  const mc = appMenuControls;
  const { records: categoryRecords, activeCategories } = useCategoryDefinitions();

  const [movements, setMovements] = useState<ItemMovementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('by-category');

  // Per-Category View State
  const [catSelectedSlugs, setCatSelectedSlugs] = useState<string[]>([]);
  const [catSearchQuery, setCatSearchQuery] = useState('');
  const [catStatusFilter, setCatStatusFilter] = useState<string>('all');
  const [catAccessFilter, setCatAccessFilter] = useState<'all' | 'allowed' | 'locked'>('all');
  const [catLayoutMode, setCatLayoutMode] = useState<'grid' | 'table'>('grid');

  // Log History Filter & Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategories, setFilterCategories] = useState<string[]>([]);
  const [filterType, setFilterType] = useState<string>('all');
  const [filterDateRange, setFilterDateRange] = useState<
    'all' | 'today' | '7days' | '30days' | 'this_month'
  >('all');
  const [filterPhoto, setFilterPhoto] = useState<'all' | 'with_photo' | 'no_photo'>('all');
  const [filterDestination, setFilterDestination] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'name' | 'location'>('newest');

  // Timeline filter
  const [timelineCategoryFilters, setTimelineCategoryFilters] = useState<string[]>([]);

  // Admin Permission Tab Filter State
  const [adminCategoryFilters, setAdminCategoryFilters] = useState<string[]>([]);
  const [adminSearchQuery, setAdminSearchQuery] = useState('');
  const [togglingItemId, setTogglingItemId] = useState<string | null>(null);
  const [bulkToggling, setBulkToggling] = useState(false);

  // Table pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(10);

  // Form Update Pergerakan State
  const [formCategoryFilters, setFormCategoryFilters] = useState<string[]>([]);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [siapa, setSiapa] = useState(
    userProfile?.displayName || user?.displayName || user?.email || '',
  );
  const [penerima, setPenerima] = useState('');
  const [dimana, setDimana] = useState('');
  const [lokasiAsal, setLokasiAsal] = useState('');
  const [kapan, setKapan] = useState(() => getLocalDateTimeInputValue());
  const [kapanAutoSync, setKapanAutoSync] = useState(true);
  const [fotoBukti, setFotoBukti] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [tipeMutasi, setTipeMutasi] = useState<MovementType>('Transfer / Relokasi');
  const [kondisiBarang, setKondisiBarang] = useState<string>('Baik / Siap Pakai');
  const [nomorReferensi, setNomorReferensi] = useState('');
  const [syncMasterPengguna, setSyncMasterPengguna] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Master Locations & Quick Location Table State (Firestore CRUD)
  const [masterLocations, setMasterLocations] = useState<LocationRecord[]>([]);
  const hasAutoSeededLocationsRef = useRef(false);
  const [isLocationTableModalOpen, setIsLocationTableModalOpen] = useState(false);
  const [locationModalEditingRecord, setLocationModalEditingRecord] =
    useState<LocationRecord | null>(null);
  const [locationModalOpenAdd, setLocationModalOpenAdd] = useState(false);
  const [tab5ConfirmDeleteId, setTab5ConfirmDeleteId] = useState<string | null>(null);
  const [tab5DeletingId, setTab5DeletingId] = useState<string | null>(null);
  const [inlineLocSearch, setInlineLocSearch] = useState('');

  // Tab 5: Master Location & Matrix View State
  const [locationTabViewMode, setLocationTabViewMode] = useState<'table' | 'cards'>('table');
  const [locationTabSearchQuery, setLocationTabSearchQuery] = useState('');
  const [locationTabCategoryFilter, setLocationTabCategoryFilter] = useState('Semua');

  // Modals
  const [mutationModalOpen, setMutationModalOpen] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [inspectRecord, setInspectRecord] = useState<ItemMovementRecord | null>(null);
  const [bastModalRecord, setBastModalRecord] = useState<ItemMovementRecord | null>(null);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const isAdminOrMainAdmin = isBootstrappedAdminAccount || realRole === 'admin';
  const canCreateLocation =
    (isAdminOrMainAdmin || permissions.canCreate) && mc.movementAllowLocationCrud;
  const canEditLocation =
    (isAdminOrMainAdmin || permissions.canEdit) && mc.movementAllowLocationCrud;
  const canDeleteLocation =
    (isAdminOrMainAdmin || permissions.canDelete) && mc.movementAllowLocationCrud;

  const generateNewReferenceNumber = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const randNum = Math.floor(1000 + Math.random() * 9000);
    return `MOV-${y}${m}${d}-${randNum}`;
  };

  useEffect(() => {
    setNomorReferensi(generateNewReferenceNumber());
  }, []);

  useEffect(() => {
    if (!mutationModalOpen || !kapanAutoSync) return;

    const syncNow = () => {
      const next = getLocalDateTimeInputValue();
      setKapan((prev) => (prev === next ? prev : next));
    };

    syncNow();
    const intervalId = window.setInterval(syncNow, 15_000);
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncNow();
      }
    };
    window.addEventListener('focus', syncNow);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncNow);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [mutationModalOpen, kapanAutoSync]);

  useEffect(() => {
    const cleanupBastPrint = () => {
      document.body.classList.remove('printing-bast-modal');
    };
    window.addEventListener('afterprint', cleanupBastPrint);
    return () => {
      window.removeEventListener('afterprint', cleanupBastPrint);
      cleanupBastPrint();
    };
  }, []);

  const handlePrintBast = () => {
    document.body.classList.add('printing-bast-modal');
    void document.body.offsetHeight;
    window.print();
  };

  const canAccessMovementData = Boolean(
    user &&
      (isBootstrappedAdminAccount ||
        (Boolean(userProfile?.isActive) && permissions.canView)),
  );

  useEffect(() => {
    if (!canAccessMovementData) {
      setMovements([]);
      setLoading(false);
      return;
    }
    const unsubscribe = subscribeToItemMovements(
      (data) => {
        setMovements(data);
        setLoading(false);
      },
      (err) => {
        console.warn('Gagal memuat histori pergerakan:', err);
        setLoading(false);
      },
    );
    return () => unsubscribe();
  }, [canAccessMovementData]);

  useEffect(() => {
    if (!canAccessMovementData) {
      setMasterLocations([]);
      hasAutoSeededLocationsRef.current = false;
      return;
    }
    const unsubscribe = subscribeToMasterLocations(
      (data) => {
        if (!hasAutoSeededLocationsRef.current && data.length === 0) {
          hasAutoSeededLocationsRef.current = true;
          if (canCreateLocation && user?.uid) {
            seedDefaultMasterLocations(user.uid, []).catch((err) => {
              console.warn('Gagal menyemai data master lokasi awal:', err);
            });
          } else {
            setMasterLocations([]);
          }
          return;
        }
        hasAutoSeededLocationsRef.current = true;
        setMasterLocations(data);
      },
      (err) => {
        console.warn('Gagal memuat master lokasi tujuan:', err);
      },
    );
    return () => unsubscribe();
  }, [canAccessMovementData, user?.uid, canCreateLocation]);

  useEffect(() => {
    if (userProfile?.displayName && !siapa) {
      setSiapa(userProfile.displayName);
    } else if (user?.displayName && !siapa) {
      setSiapa(user.displayName);
    }
  }, [userProfile, user, siapa]);

  useEffect(() => {
    if (!isAdminOrMainAdmin) {
      if (activeTab === 'admin-items') {
        setActiveTab('by-category');
      }
      if (catAccessFilter !== 'all') {
        setCatAccessFilter('all');
      }
    }
  }, [isAdminOrMainAdmin, activeTab, catAccessFilter]);

  useEffect(() => {
    const enabledTabs: ActiveTab[] = [
      ...(mc.movementShowCategoryTab ? (['by-category'] as const) : []),
      ...(mc.movementShowHistoryTab ? (['history'] as const) : []),
      ...(mc.movementShowTimelineTab ? (['timeline'] as const) : []),
      ...(mc.movementShowLocationsTab ? (['locations'] as const) : []),
      ...(isAdminOrMainAdmin && mc.movementShowUserPermissionsTab
        ? (['admin-items'] as const)
        : []),
    ];
    if (enabledTabs.length > 0 && !enabledTabs.includes(activeTab)) {
      setActiveTab(enabledTabs[0]);
    }
  }, [
    activeTab,
    isAdminOrMainAdmin,
    mc.movementShowCategoryTab,
    mc.movementShowHistoryTab,
    mc.movementShowTimelineTab,
    mc.movementShowLocationsTab,
    mc.movementShowUserPermissionsTab,
  ]);


  useEffect(() => {
    if (!mutationModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !cameraModalOpen &&
        !isLocationTableModalOpen &&
        !previewPhotoUrl &&
        !submitting
      ) {
        setMutationModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mutationModalOpen, cameraModalOpen, isLocationTableModalOpen, previewPhotoUrl, submitting]);

  useEffect(() => {
    if (!previewPhotoUrl && !inspectRecord && !bastModalRecord && !deleteConfirmId) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (previewPhotoUrl) {
        setPreviewPhotoUrl(null);
      } else if (deleteConfirmId && !isDeleting) {
        setDeleteConfirmId(null);
      } else if (bastModalRecord) {
        setBastModalRecord(null);
      } else if (inspectRecord) {
        setInspectRecord(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewPhotoUrl, inspectRecord, bastModalRecord, deleteConfirmId, isDeleting]);

  // Reset pagination when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    filterCategories,
    filterType,
    filterDateRange,
    filterPhoto,
    filterDestination,
    sortBy,
    itemsPerPage,
  ]);

  // Fast map of item ID -> resolved category ID + category definition
  const itemCategoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) {
      const matched = matchItemToDeviceCategory(item, activeCategories);
      map.set(item.id, matched ?? UNCATEGORIZED_ID);
    }
    return map;
  }, [items, activeCategories]);

  const itemByIdMap = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const item of items) {
      map.set(item.id, item);
    }
    return map;
  }, [items]);

  // Movement stats per item ID
  const itemMovementSummaryMap = useMemo(() => {
    const map = new Map<
      string,
      { count: number; latestRecord: ItemMovementRecord | null }
    >();
    for (const m of movements) {
      const prev = map.get(m.itemId) ?? { count: 0, latestRecord: null };
      const isNewer =
        !prev.latestRecord || (m.kapan || '') > (prev.latestRecord.kapan || '');
      map.set(m.itemId, {
        count: prev.count + 1,
        latestRecord: isNewer ? m : prev.latestRecord,
      });
    }
    return map;
  }, [movements]);

  const resolveItemCurrentLocation = (item: InventoryItem): string => {
    const directLoc = item.lokasiBarang?.trim();
    if (directLoc) return directLoc;
    const latestDest = itemMovementSummaryMap.get(item.id)?.latestRecord?.dimana?.trim();
    if (latestDest) return latestDest;
    return 'Gudang Utama';
  };

  useEffect(() => {
    if (selectedItemId) {
      const it = items.find((i) => i.id === selectedItemId);
      if (it) {
        setLokasiAsal(resolveItemCurrentLocation(it));
      }
    } else {
      setLokasiAsal('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedItemId]);

  const categoryMetaById = useMemo(() => {
    const map = new Map<string, DeviceCategoryDefinition>();
    for (const cat of activeCategories) {
      map.set(cat.id, cat);
    }
    return map;
  }, [activeCategories]);

  const getCategoryIdForMovement = (m: ItemMovementRecord): string => {
    const masterItem = itemByIdMap.get(m.itemId);
    if (masterItem) {
      return itemCategoryMap.get(masterItem.id) ?? UNCATEGORIZED_ID;
    }
    const matched = matchItemToDeviceCategory(
      {
        namaBarang: m.namaBarang || '',
        modelBarang: '',
        qrcode: '',
        kodeBarang: m.kodeBarang || '',
      },
      activeCategories,
    );
    return matched ?? UNCATEGORIZED_ID;
  };

  const getCategoryDisplayName = (catId: string): string => {
    if (catId === UNCATEGORIZED_ID) return 'Lainnya';
    return categoryMetaById.get(catId)?.shortTitle || catId.toUpperCase();
  };

  // Available items for mutation by current user (non-Admin-Utama only mutates Admin Utama-allowed items)
  const availableItemsForUser = useMemo(() => {
    if (isAdminOrMainAdmin) return items;
    return items.filter((i) => i.allowedForUserMovement === true);
  }, [items, isAdminOrMainAdmin]);

  // Filter visible items and movements for non-admin users (display only permitted data)
  const visibleMovementItems = useMemo(() => {
    if (isAdminOrMainAdmin) return items;
    return items.filter((i) => i.allowedForUserMovement === true);
  }, [items, isAdminOrMainAdmin]);

  const visibleMovements = useMemo(() => {
    if (isAdminOrMainAdmin) return movements;
    return movements.filter((m) => {
      const it = itemByIdMap.get(m.itemId);
      return it && it.allowedForUserMovement === true;
    });
  }, [movements, itemByIdMap, isAdminOrMainAdmin]);

  const canSubmitMovement = isAdminOrMainAdmin || availableItemsForUser.length > 0;

  const formFilteredItems = useMemo(() => {
    if (formCategoryFilters.length === 0) return availableItemsForUser;
    return availableItemsForUser.filter((it) =>
      formCategoryFilters.includes(itemCategoryMap.get(it.id) ?? UNCATEGORIZED_ID),
    );
  }, [availableItemsForUser, formCategoryFilters, itemCategoryMap]);

  // Distinct status list across visible items for per-category view filter
  const availableStatuses = useMemo(() => {
    const set = new Set<string>();
    visibleMovementItems.forEach((it) => {
      if (it.statusBarang?.trim()) set.add(it.statusBarang.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [visibleMovementItems]);

  // Build Category Buckets for "Barang per Kategori"
  const { allCategoryBuckets, filteredCategoryBuckets, totalFilteredCategoryItems } =
    useMemo(() => {
      const groupedAll = new Map<string, InventoryItem[]>();
      const groupedFiltered = new Map<string, InventoryItem[]>();

      const q = catSearchQuery.trim().toLowerCase();

      for (const item of visibleMovementItems) {
        const catId = itemCategoryMap.get(item.id) ?? UNCATEGORIZED_ID;
        const arrAll = groupedAll.get(catId) ?? [];
        arrAll.push(item);
        groupedAll.set(catId, arrAll);

        if (catSelectedSlugs.length > 0 && !catSelectedSlugs.includes(catId)) {
          continue;
        }
        if (
          catStatusFilter !== 'all' &&
          item.statusBarang.trim().toLowerCase() !== catStatusFilter.toLowerCase()
        ) {
          continue;
        }
        if (isAdminOrMainAdmin) {
          const isUnlocked = Boolean(item.allowedForUserMovement);
          if (catAccessFilter === 'allowed' && !isUnlocked) continue;
          if (catAccessFilter === 'locked' && isUnlocked) continue;
        }

        if (q) {
          const matchesSearch =
            item.namaBarang.toLowerCase().includes(q) ||
            item.modelBarang.toLowerCase().includes(q) ||
            (item.kodeBarang || '').toLowerCase().includes(q) ||
            item.snBarang.toLowerCase().includes(q) ||
            (item.pengguna || '').toLowerCase().includes(q) ||
            (item.lokasiBarang || '').toLowerCase().includes(q) ||
            resolveItemCurrentLocation(item).toLowerCase().includes(q) ||
            item.statusBarang.toLowerCase().includes(q);
          if (!matchesSearch) continue;
        }

        const arrFiltered = groupedFiltered.get(catId) ?? [];
        arrFiltered.push(item);
        groupedFiltered.set(catId, arrFiltered);
      }

      const buildBucket = (
        id: string,
        shortTitle: string,
        fullTitle: string,
        qrPrefix: string,
        bucketItems: InventoryItem[],
        isFallback: boolean,
      ): CategoryBucket => {
        let totalStock = 0;
        let tersediaCount = 0;
        let digunakanCount = 0;
        let perhatianCount = 0;
        let unlockedCount = 0;
        let movementCount = 0;

        for (const it of bucketItems) {
          totalStock += Math.max(0, Number(it.jumlahBarang ?? 1));
          if (it.allowedForUserMovement) unlockedCount += 1;
          movementCount += itemMovementSummaryMap.get(it.id)?.count ?? 0;

          const s = (it.statusBarang || '').toLowerCase();
          if (
            s.includes('rusak') ||
            s.includes('hilang') ||
            s.includes('perbaikan') ||
            s.includes('servis')
          ) {
            perhatianCount += 1;
          } else if (s.includes('digunakan') || s.includes('pindah')) {
            digunakanCount += 1;
          } else {
            tersediaCount += 1;
          }
        }

        return {
          id,
          shortTitle,
          fullTitle,
          qrPrefix,
          items: bucketItems,
          totalStock,
          tersediaCount,
          digunakanCount,
          perhatianCount,
          unlockedCount,
          movementCount,
          isFallback,
        };
      };

      const allBuckets: CategoryBucket[] = [];
      const filteredBuckets: CategoryBucket[] = [];
      let totalFiltered = 0;

      for (const cat of activeCategories) {
        const listAll = groupedAll.get(cat.id) ?? [];
        allBuckets.push(
          buildBucket(
            cat.id,
            cat.shortTitle,
            cat.fullTitle || cat.defaultNamaBarang,
            cat.qrPrefix,
            listAll,
            false,
          ),
        );

        const listFiltered = groupedFiltered.get(cat.id) ?? [];
        if (
          listFiltered.length > 0 ||
          (catSelectedSlugs.includes(cat.id) && listAll.length >= 0)
        ) {
          filteredBuckets.push(
            buildBucket(
              cat.id,
              cat.shortTitle,
              cat.fullTitle || cat.defaultNamaBarang,
              cat.qrPrefix,
              listFiltered,
              false,
            ),
          );
          totalFiltered += listFiltered.length;
        }
      }

      const uncategorizedAll = groupedAll.get(UNCATEGORIZED_ID) ?? [];
      if (uncategorizedAll.length > 0) {
        allBuckets.push(
          buildBucket(
            UNCATEGORIZED_ID,
            'Lainnya',
            'Kategori Lainnya / Belum Terpetakan',
            'GEN',
            uncategorizedAll,
            true,
          ),
        );
        const uncategorizedFiltered = groupedFiltered.get(UNCATEGORIZED_ID) ?? [];
        if (
          uncategorizedFiltered.length > 0 ||
          catSelectedSlugs.includes(UNCATEGORIZED_ID)
        ) {
          filteredBuckets.push(
            buildBucket(
              UNCATEGORIZED_ID,
              'Lainnya',
              'Kategori Lainnya / Belum Terpetakan',
              'GEN',
              uncategorizedFiltered,
              true,
            ),
          );
          totalFiltered += uncategorizedFiltered.length;
        }
      }

      return {
        allCategoryBuckets: allBuckets,
        filteredCategoryBuckets: filteredBuckets,
        totalFilteredCategoryItems: totalFiltered,
      };
    }, [
      visibleMovementItems,
      isAdminOrMainAdmin,
      activeCategories,
      itemCategoryMap,
      itemMovementSummaryMap,
      catSelectedSlugs,
      catStatusFilter,
      catAccessFilter,
      catSearchQuery,
    ]);

  // Admin permission tab filtered items
  const adminFilteredItems = useMemo(() => {
    const q = adminSearchQuery.trim().toLowerCase();
    return items.filter((it) => {
      const catId = itemCategoryMap.get(it.id) ?? UNCATEGORIZED_ID;
      if (adminCategoryFilters.length > 0 && !adminCategoryFilters.includes(catId)) {
        return false;
      }
      if (!q) return true;
      return (
        it.namaBarang.toLowerCase().includes(q) ||
        it.modelBarang.toLowerCase().includes(q) ||
        getDisplayKodeBarang(it).toLowerCase().includes(q) ||
        it.snBarang.toLowerCase().includes(q) ||
        (it.pengguna || '').toLowerCase().includes(q) ||
        (it.lokasiBarang || '').toLowerCase().includes(q) ||
        resolveItemCurrentLocation(it).toLowerCase().includes(q)
      );
    });
  }, [items, itemCategoryMap, adminCategoryFilters, adminSearchQuery]);

  const [processingPhotoUpload, setProcessingPhotoUpload] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessingPhotoUpload(true);
    try {
      const compressed = await compressImageToDataUrl(file, {
        maxDataUrlChars: 350000,
        initialMaxDim: 1440,
      });
      setFotoBukti(compressed);
      notifySuccess('Foto Siap', 'Ukuran foto otomatis disesuaikan (maks 2 MB) dan siap disimpan.');
    } catch (err) {
      notifyError(
        'Gagal Memproses Foto',
        err instanceof Error ? err.message : 'File foto bukti tidak dapat diproses.',
      );
    } finally {
      setProcessingPhotoUpload(false);
    }
  };

  const openMutationModal = (
    presetItem?: InventoryItem,
    options?: { destinationName?: string; recipientName?: string },
  ) => {
    if (presetItem) {
      if (!isAdminOrMainAdmin && !presetItem.allowedForUserMovement) {
        notifyError(
          'Akses Dibatasi oleh Admin Utama',
          `Barang "${presetItem.namaBarang}" dikunci oleh Admin Utama dan belum diizinkan untuk mutasi oleh regular user.`,
        );
        return;
      }
      const catId = itemCategoryMap.get(presetItem.id) ?? 'all';
      setFormCategoryFilters(catId === 'all' ? [] : [catId]);
      setSelectedItemId(presetItem.id);
      setLokasiAsal(resolveItemCurrentLocation(presetItem));
    } else {
      setFormCategoryFilters([]);
      setSelectedItemId('');
      setLokasiAsal('');
    }
    setDimana(options?.destinationName ?? '');
    setPenerima(options?.recipientName ?? '');
    setInlineLocSearch('');
    setFotoBukti('');
    setKeterangan('');
    setTipeMutasi('Transfer / Relokasi');
    setKondisiBarang('Baik / Siap Pakai');
    setNomorReferensi(generateNewReferenceNumber());
    setSiapa(
      (prev) =>
        prev ||
        userProfile?.displayName ||
        user?.displayName ||
        user?.email ||
        '',
    );
    setKapan(getLocalDateTimeInputValue());
    setKapanAutoSync(true);
    setMutationModalOpen(true);
  };

  const closeMutationModal = () => {
    if (submitting) return;
    setMutationModalOpen(false);
  };

  const handleStartMutationForItem = (item: InventoryItem) => {
    openMutationModal(item);
  };

  const handleSelectLocation = (
    loc: LocationRecord,
    autoFillPic: boolean = false,
  ) => {
    setDimana(loc.nama);
    if (autoFillPic && loc.pic) {
      setPenerima(loc.pic);
    }
    notifySuccess(
      'Lokasi Tujuan Dipilih',
      `Lokasi tujuan diset ke "${loc.nama}" (${loc.kode}).`,
    );
  };

  const handleStartMutationToLocation = (locName: string, picName?: string) => {
    openMutationModal(undefined, {
      destinationName: locName,
      recipientName: picName?.trim() || '',
    });
    notifySuccess(
      'Form Mutasi Dibuka',
      `Lokasi tujuan otomatis disetel ke "${locName}". Silakan pilih barang yang akan dimutasi.`,
    );
  };

  const openLocationModalBrowse = () => {
    setLocationModalEditingRecord(null);
    setLocationModalOpenAdd(false);
    setIsLocationTableModalOpen(true);
  };

  const openLocationModalAdd = () => {
    setLocationModalEditingRecord(null);
    setLocationModalOpenAdd(true);
    setIsLocationTableModalOpen(true);
  };

  const openLocationModalEdit = (loc: LocationRecord) => {
    setLocationModalOpenAdd(false);
    setLocationModalEditingRecord(loc);
    setIsLocationTableModalOpen(true);
  };

  const handleTab5DeleteLocation = async (loc: LocationRecord) => {
    setTab5DeletingId(loc.id);
    try {
      await deleteMasterLocation(loc.id);
      setTab5ConfirmDeleteId(null);
      notifySuccess(
        'Lokasi Dihapus',
        `Lokasi "${loc.nama}" (${loc.kode}) berhasil dihapus dari master.`,
      );
    } catch (err) {
      notifyError(
        'Gagal Menghapus Lokasi',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menghapus lokasi.',
      );
    } finally {
      setTab5DeletingId(null);
    }
  };

  const handleViewItemHistory = (item: InventoryItem) => {
    setSearchQuery(item.snBarang || item.namaBarang);
    const catId = itemCategoryMap.get(item.id) ?? 'all';
    setFilterCategories(catId === 'all' ? [] : [catId]);
    setFilterType('all');
    setFilterDateRange('all');
    setFilterDestination('all');
    setFilterPhoto('all');
    setActiveTab('history');
  };

  const handleSuntingUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemId) {
      notifyError('Pilih Barang', 'Silakan pilih barang yang akan dicatat pergerakannya.');
      return;
    }

    const targetItem = items.find((i) => i.id === selectedItemId);
    if (!targetItem) {
      notifyError('Barang Tidak Valid', 'Data barang yang dipilih tidak ditemukan dalam master.');
      return;
    }

    if (!isAdminOrMainAdmin && !targetItem.allowedForUserMovement) {
      notifyError(
        'Akses Dibatasi oleh Admin Utama',
        `Barang "${targetItem.namaBarang}" belum diizinkan oleh Admin Utama untuk di-update pergerakannya oleh regular user.`,
      );
      return;
    }

    if (!penerima.trim()) {
      notifyError('Penerima Barang Wajib Diisi', 'Mohon isi nama penerima barang di lokasi tujuan.');
      return;
    }
    if (!dimana.trim()) {
      notifyError('Lokasi Tujuan Wajib', 'Mohon isi lokasi atau ruangan tujuan pergerakan barang.');
      return;
    }
    if (!kapan.trim()) {
      notifyError('Waktu Mutasi Wajib', 'Mohon tentukan tanggal dan waktu pergerakan barang.');
      return;
    }
    if (!fotoBukti.trim()) {
      notifyError('Foto Bukti Wajib', 'Mohon unggah atau ambil foto bukti fisik barang terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    try {
      const refNo = nomorReferensi.trim() || generateNewReferenceNumber();
      const resolvedLokasiAsal =
        lokasiAsal.trim() || resolveItemCurrentLocation(targetItem);
      const resolvedSiapa =
        siapa.trim() || userProfile?.displayName || user?.displayName || user?.email || 'Petugas Sistem';

      await createItemMovement({
        itemId: targetItem.id,
        kodeBarang: getDisplayKodeBarang(targetItem) || targetItem.snBarang,
        namaBarang: (targetItem.namaBarang || 'Aset Inventaris').trim(),
        siapa: resolvedSiapa,
        dimana: dimana.trim(),
        kapan: kapan.trim(),
        fotoBukti,
        keterangan: keterangan.trim(),
        tipeMutasi,
        lokasiAsal: resolvedLokasiAsal,
        nomorReferensi: refNo,
        penerima: penerima.trim(),
        kondisiBarang,
        penggunaBarang: targetItem.pengguna || '',
        syncMasterPengguna,
      });

      let syncWarning: string | null = null;
      if (syncMasterPengguna) {
        try {
          await syncInventoryLocationFromMovement(targetItem, dimana.trim(), {
            previousLocation: resolvedLokasiAsal,
          });
        } catch (syncErr) {
          console.warn('Gagal sinkron lokasi master barang:', syncErr);
          syncWarning =
            syncErr instanceof Error
              ? syncErr.message
              : 'Lokasi master barang gagal diperbarui otomatis.';
        }
      }

      notifySuccess(
        'Pergerakan Berhasil Dicatat',
        `Mutasi "${targetItem.namaBarang}" terdaftar dengan referensi ${refNo}.`,
      );
      if (syncWarning) {
        notifyError(
          'Lokasi Master Belum Tersinkron',
          `Riwayat mutasi tersimpan, namun lokasi master barang belum terbarui: ${syncWarning}`,
        );
      }

      setSelectedItemId('');
      setDimana('');
      setKeterangan('');
      setPenerima('');
      setFotoBukti('');
      setNomorReferensi(generateNewReferenceNumber());
      setKapan(getLocalDateTimeInputValue());
      setKapanAutoSync(true);
      setMutationModalOpen(false);
      setActiveTab('history');
    } catch (err) {
      notifyError(
        'Gagal Menyimpan',
        err instanceof Error ? err.message : 'Terjadi kendala saat menyimpan pergerakan.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteMovement = (id: string) => {
    if (!isAdminOrMainAdmin) {
      notifyError(
        'Akses Ditolak',
        'Hanya Admin Utama yang berwenang menghapus catatan histori pergerakan.',
      );
      return;
    }
    setDeleteConfirmId(id);
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmId) return;
    setIsDeleting(true);
    try {
      await deleteItemMovement(deleteConfirmId);
      notifySuccess('Berhasil Dihapus', 'Catatan histori pergerakan telah dihapus.');
      if (inspectRecord?.id === deleteConfirmId) setInspectRecord(null);
      setDeleteConfirmId(null);
    } catch (err) {
      notifyError(
        'Gagal Menghapus',
        err instanceof Error ? err.message : 'Terjadi kendala saat menghapus data.',
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handleToggleItemUserMovementPermission = async (item: InventoryItem) => {
    if (!isAdminOrMainAdmin) {
      notifyError(
        'Akses Ditolak',
        'Hanya Admin Utama yang berwenang mengatur izin update barang untuk user.',
      );
      return;
    }
    setTogglingItemId(item.id);
    try {
      const nextVal = !item.allowedForUserMovement;
      await setInventoryItemMovementPermission(item.id, nextVal);
      notifySuccess(
        'Izin Diperbarui',
        `"${item.namaBarang}" sekarang ${nextVal ? 'diizinkan' : 'dikunci'} untuk mutasi user.`,
      );
    } catch (err) {
      notifyError(
        'Gagal Memperbarui Izin',
        err instanceof Error ? err.message : 'Terjadi kendala.',
      );
    } finally {
      setTogglingItemId(null);
    }
  };

  const handleBulkToggleItemsPermission = async (
    targetItems: InventoryItem[],
    allow: boolean,
    scopeLabel: string,
  ) => {
    if (!isAdminOrMainAdmin || bulkToggling) return;
    const itemsNeedingChange = targetItems.filter(
      (it) => Boolean(it.allowedForUserMovement) !== allow,
    );
    if (itemsNeedingChange.length === 0) {
      notifySuccess(
        'Sudah Sesuai',
        `Seluruh unit pada ${scopeLabel} sudah dalam status ${allow ? 'diizinkan' : 'dikunci'}.`,
      );
      return;
    }

    setBulkToggling(true);
    try {
      await bulkSetInventoryItemsMovementPermission(
        itemsNeedingChange.map((it) => it.id),
        allow,
      );
      notifySuccess(
        'Izin Massal Disimpan',
        `${itemsNeedingChange.length} unit pada ${scopeLabel} berhasil ${allow ? 'diizinkan' : 'dikunci'} untuk user.`,
      );
    } catch (err) {
      notifyError(
        'Gagal Sinkronisasi Massal',
        err instanceof Error ? err.message : 'Terjadi kendala.',
      );
    } finally {
      setBulkToggling(false);
    }
  };

  const uniqueLocations = useMemo(() => {
    const locSet = new Set<string>();
    visibleMovements.forEach((m) => {
      if (m.dimana) locSet.add(m.dimana.trim());
      if (m.lokasiAsal) locSet.add(m.lokasiAsal.trim());
    });
    return Array.from(locSet).filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [visibleMovements]);

  const filteredMovements = useMemo(() => {
    let result = [...visibleMovements];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (m) =>
          m.namaBarang.toLowerCase().includes(q) ||
          m.siapa.toLowerCase().includes(q) ||
          m.dimana.toLowerCase().includes(q) ||
          (m.lokasiAsal && m.lokasiAsal.toLowerCase().includes(q)) ||
          (m.penerima && m.penerima.toLowerCase().includes(q)) ||
          (m.kodeBarang && m.kodeBarang.toLowerCase().includes(q)) ||
          (m.nomorReferensi && m.nomorReferensi.toLowerCase().includes(q)) ||
          (m.tipeMutasi && m.tipeMutasi.toLowerCase().includes(q)) ||
          (m.keterangan && m.keterangan.toLowerCase().includes(q)),
      );
    }

    if (filterCategories.length > 0) {
      result = result.filter((m) =>
        filterCategories.includes(getCategoryIdForMovement(m)),
      );
    }

    if (filterType !== 'all') {
      result = result.filter(
        (m) => (m.tipeMutasi || 'Transfer / Relokasi') === filterType,
      );
    }

    if (filterDateRange !== 'all') {
      const now = new Date();
      result = result.filter((m) => {
        if (!m.kapan) return false;
        const movDate = new Date(m.kapan);
        if (isNaN(movDate.getTime())) return true;

        if (filterDateRange === 'today') {
          return movDate.toDateString() === now.toDateString();
        }
        if (filterDateRange === '7days') {
          const diffDays = (now.getTime() - movDate.getTime()) / (1000 * 3600 * 24);
          return diffDays >= 0 && diffDays <= 7;
        }
        if (filterDateRange === '30days') {
          const diffDays = (now.getTime() - movDate.getTime()) / (1000 * 3600 * 24);
          return diffDays >= 0 && diffDays <= 30;
        }
        if (filterDateRange === 'this_month') {
          return (
            movDate.getMonth() === now.getMonth() &&
            movDate.getFullYear() === now.getFullYear()
          );
        }
        return true;
      });
    }

    if (filterPhoto === 'with_photo') {
      result = result.filter((m) => Boolean(m.fotoBukti));
    } else if (filterPhoto === 'no_photo') {
      result = result.filter((m) => !m.fotoBukti);
    }

    if (filterDestination !== 'all') {
      result = result.filter((m) => m.dimana === filterDestination);
    }

    result.sort((a, b) => {
      if (sortBy === 'newest') {
        return (b.kapan || '').localeCompare(a.kapan || '');
      }
      if (sortBy === 'oldest') {
        return (a.kapan || '').localeCompare(b.kapan || '');
      }
      if (sortBy === 'name') {
        return a.namaBarang.localeCompare(b.namaBarang);
      }
      if (sortBy === 'location') {
        return (a.dimana || '').localeCompare(b.dimana || '');
      }
      return 0;
    });

    return result;
  }, [
    visibleMovements,
    searchQuery,
    filterCategories,
    filterType,
    filterDateRange,
    filterPhoto,
    filterDestination,
    sortBy,
    itemByIdMap,
    itemCategoryMap,
    activeCategories,
  ]);

  const timelineMovements = useMemo(() => {
    if (timelineCategoryFilters.length === 0) return visibleMovements;
    return visibleMovements.filter((m) =>
      timelineCategoryFilters.includes(getCategoryIdForMovement(m)),
    );
  }, [visibleMovements, timelineCategoryFilters, itemByIdMap, itemCategoryMap, activeCategories]);

  const totalPages = Math.ceil(filteredMovements.length / itemsPerPage) || 1;
  const paginatedMovements = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredMovements.slice(start, start + itemsPerPage);
  }, [filteredMovements, currentPage, itemsPerPage]);

  const metrics = useMemo(() => {
    const total = visibleMovements.length;
    const now = new Date();
    const todayCount = visibleMovements.filter((m) => {
      if (!m.kapan) return false;
      const d = new Date(m.kapan);
      return !isNaN(d.getTime()) && d.toDateString() === now.toDateString();
    }).length;

    const withPhotoCount = visibleMovements.filter((m) => Boolean(m.fotoBukti)).length;
    const photoPercentage = total > 0 ? Math.round((withPhotoCount / total) * 100) : 0;

    const locMap: Record<string, number> = {};
    visibleMovements.forEach((m) => {
      const loc = m.dimana?.trim() || 'Belum Ditentukan';
      locMap[loc] = (locMap[loc] || 0) + 1;
    });
    const sortedLocations = Object.entries(locMap).sort((a, b) => b[1] - a[1]);
    const topLocation = sortedLocations[0]
      ? `${sortedLocations[0][0]} (${sortedLocations[0][1]})`
      : '—';

    const transferCount = visibleMovements.filter(
      (m) => !m.tipeMutasi || m.tipeMutasi === 'Transfer / Relokasi',
    ).length;
    const handoverCount = visibleMovements.filter(
      (m) => m.tipeMutasi === 'Handover / Penyerahan',
    ).length;
    const unlockedCount = items.filter((i) => i.allowedForUserMovement === true).length;
    const activeBucketCount = allCategoryBuckets.filter((b) => b.items.length > 0).length;

    return {
      total,
      todayCount,
      withPhotoCount,
      photoPercentage,
      topLocation,
      uniqueLocationsCount: Object.keys(locMap).length,
      transferCount,
      handoverCount,
      unlockedCount,
      activeBucketCount,
    };
  }, [visibleMovements, items, allCategoryBuckets]);

  const locationMatrix = useMemo(() => {
    const map: Record<
      string,
      {
        totalItems: number;
        lastMoved: string;
        itemsList: string[];
        categories: Set<string>;
      }
    > = {};
    visibleMovements.forEach((m) => {
      const loc = m.dimana?.trim() || 'Gudang Utama';
      if (!map[loc]) {
        map[loc] = {
          totalItems: 0,
          lastMoved: m.kapan || '',
          itemsList: [],
          categories: new Set<string>(),
        };
      }
      map[loc].totalItems += 1;
      if (!map[loc].itemsList.includes(m.namaBarang)) {
        map[loc].itemsList.push(m.namaBarang);
      }
      map[loc].categories.add(getCategoryDisplayName(getCategoryIdForMovement(m)));
      if ((m.kapan || '') > map[loc].lastMoved) {
        map[loc].lastMoved = m.kapan || '';
      }
    });
    return Object.entries(map).sort((a, b) => b[1].totalItems - a[1].totalItems);
  }, [visibleMovements, itemByIdMap, itemCategoryMap, activeCategories]);

  const selectedLocationRecord = useMemo(() => {
    if (!dimana.trim()) return null;
    const q = dimana.trim().toLowerCase();
    return (
      masterLocations.find(
        (l) =>
          l.nama.trim().toLowerCase() === q ||
          (l.kode.trim() !== '' && l.kode.trim().toLowerCase() === q),
      ) || null
    );
  }, [dimana, masterLocations]);

  // Tabel data lokasi lengkap untuk Tab 5 dan pratinjau matriks
  const locationTableRows = useMemo(() => {
    const movementMap = new Map<
      string,
      {
        displayName: string;
        total: number;
        lastMoved: string;
        itemsList: string[];
        categories: Set<string>;
      }
    >();

    visibleMovements.forEach((m) => {
      const locName = m.dimana?.trim() || 'Gudang Utama';
      const normKey = locName.toLowerCase();
      const existing = movementMap.get(normKey) || {
        displayName: locName,
        total: 0,
        lastMoved: '',
        itemsList: [],
        categories: new Set<string>(),
      };
      existing.total += 1;
      if (!existing.itemsList.includes(m.namaBarang)) {
        existing.itemsList.push(m.namaBarang);
      }
      existing.categories.add(getCategoryDisplayName(getCategoryIdForMovement(m)));
      if ((m.kapan || '') > existing.lastMoved) {
        existing.lastMoved = m.kapan || '';
      }
      movementMap.set(normKey, existing);
    });

    const inventoryCountMap = new Map<string, number>();
    const countSourceItems = isAdminOrMainAdmin
      ? items
      : items.filter((it) => it.allowedForUserMovement === true);
    countSourceItems.forEach((it) => {
      const normLoc = resolveItemCurrentLocation(it).trim().toLowerCase();
      inventoryCountMap.set(normLoc, (inventoryCountMap.get(normLoc) || 0) + 1);
    });

    const registeredKeys = new Set<string>();
    masterLocations.forEach((l) => {
      const nLow = l.nama.trim().toLowerCase();
      const cLow = l.kode.trim().toLowerCase();
      if (nLow) registeredKeys.add(nLow);
      if (cLow) registeredKeys.add(cLow);
    });

    const rows: (LocationRecord & {
      totalMutasi: number;
      lastMoved: string;
      itemsList: string[];
      currentItems: number;
    })[] = masterLocations.map((loc) => {
      let totalMutasi = 0;
      let lastMoved = '';
      const itemsList: string[] = [];
      const nLow = loc.nama.trim().toLowerCase();
      const cLow = loc.kode.trim().toLowerCase();

      for (const [kLow, stats] of movementMap.entries()) {
        if (kLow === nLow || (cLow !== '' && kLow === cLow)) {
          totalMutasi += stats.total;
          if (stats.lastMoved > lastMoved) lastMoved = stats.lastMoved;
          stats.itemsList.forEach((name) => {
            if (!itemsList.includes(name)) itemsList.push(name);
          });
        }
      }

      let currentItems = 0;
      for (const [kLow, count] of inventoryCountMap.entries()) {
        if (kLow === nLow || (cLow !== '' && kLow === cLow)) {
          currentItems += count;
        }
      }

      return {
        ...loc,
        totalMutasi,
        lastMoved,
        itemsList,
        currentItems,
      };
    });

    // Masukkan lokasi unik dari riwayat mutasi jika belum terdaftar di master
    movementMap.forEach((stats, normKey) => {
      if (!registeredKeys.has(normKey)) {
        rows.push({
          id: `hist-${stats.displayName}`,
          kode: 'LOK-RIWAYAT',
          nama: stats.displayName,
          kategori: 'Operasional Lapangan',
          gedung: 'Area Tercatat Riwayat',
          lantaiZona: 'Lokasi Riwayat',
          pic: 'Petugas Terkait',
          kontak: '—',
          akses: 'Akses Terbuka',
          kapasitas: '—',
          status: 'Aktif / Siaga',
          deskripsi: 'Titik lokasi yang tercatat dari riwayat transaksi mutasi terdahulu.',
          totalMutasi: stats.total,
          lastMoved: stats.lastMoved,
          itemsList: stats.itemsList,
          currentItems: inventoryCountMap.get(normKey) || 0,
        });
      }
    });

    return rows;
  }, [masterLocations, visibleMovements, items, activeCategories, itemCategoryMap, itemMovementSummaryMap, isAdminOrMainAdmin]);

  const hasActiveHistoryFilters =
    searchQuery.trim() !== '' ||
    filterCategories.length > 0 ||
    filterType !== 'all' ||
    filterDateRange !== 'all' ||
    filterPhoto !== 'all' ||
    filterDestination !== 'all';

  const resetHistoryFilters = () => {
    setSearchQuery('');
    setFilterCategories([]);
    setFilterType('all');
    setFilterDateRange('all');
    setFilterPhoto('all');
    setFilterDestination('all');
    setSortBy('newest');
  };

  const handleExportCSV = () => {
    if (filteredMovements.length === 0) {
      notifyError(
        'Tidak Ada Data',
        'Tidak ada data pergerakan barang yang cocok dengan filter untuk diekspor.',
      );
      return;
    }

    const headers = [
      'No',
      'No. Referensi',
      'Tanggal & Waktu',
      'Kategori',
      'Nama Barang',
      'Kode / Serial Number',
      'Tipe Mutasi',
      'Lokasi Asal',
      'Lokasi Tujuan',
      'Petugas Pelapor',
      'Penerima Barang',
      'Kondisi Fisik',
      'Ada Foto Bukti',
      'Keterangan',
    ];

    const rows = filteredMovements.map((m, idx) => [
      idx + 1,
      m.nomorReferensi || `MOV-${idx + 1}`,
      formatMovementTimestamp(m.kapan),
      `"${getCategoryDisplayName(getCategoryIdForMovement(m)).replace(/"/g, '""')}"`,
      `"${(m.namaBarang || '').replace(/"/g, '""')}"`,
      `"${(m.kodeBarang || '').replace(/"/g, '""')}"`,
      `"${(m.tipeMutasi || 'Transfer / Relokasi').replace(/"/g, '""')}"`,
      `"${(m.lokasiAsal || '-').replace(/"/g, '""')}"`,
      `"${(m.dimana || '').replace(/"/g, '""')}"`,
      `"${(m.siapa || '').replace(/"/g, '""')}"`,
      `"${(m.penerima || '-').replace(/"/g, '""')}"`,
      `"${(m.kondisiBarang || 'Baik / Siap Pakai').replace(/"/g, '""')}"`,
      m.fotoBukti ? 'Ya' : 'Tidak',
      `"${(m.keterangan || '').replace(/"/g, '""')}"`,
    ]);

    const csvText = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const nowDate = new Date();
    const localDateSlug = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;
    link.download = `Rekap_Pergerakan_Barang_${localDateSlug}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
    notifySuccess('Ekspor Berhasil', 'File CSV rekap pergerakan barang berhasil diunduh.');
  };

  const selectedItemObject = useMemo(() => {
    return items.find((i) => i.id === selectedItemId);
  }, [selectedItemId, items]);

  const unlockedPercentage =
    items.length > 0 ? Math.round((metrics.unlockedCount / items.length) * 100) : 0;

  return (
    <div className="w-full space-y-6">
      {/* WORKSPACE HEADER */}
      <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-5 p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-emerald-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-emerald-400">
              <ArrowLeftRight className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  Logistik &amp; Aset
                </span>
                <span aria-hidden="true">/</span>
                <span>
                  {isAdminOrMainAdmin
                    ? 'Otoritas Admin Utama'
                    : `Akses User · ${visibleMovementItems.length} Unit (${availableItemsForUser.length} Izin Mutasi)`}
                </span>
              </div>
              <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 text-balance dark:text-slate-100 sm:text-2xl">
                Pergerakan &amp; Distribusi Barang
              </h1>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Pantau pengelompokan barang per kategori, kelola izin mutasi per unit, dan catat berita acara serah terima aset secara kronologis.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {canSubmitMovement && mc.movementShowRecordButton && (
              <button
                type="button"
                onClick={() => openMutationModal()}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
              >
                <Plus className="h-4 w-4" />
                <span>Catat Mutasi Baru</span>
              </button>
            )}
          </div>
        </div>

        {/* SINGLE-LINE WORKSPACE TAB BAR (NO DUPLICATE CTA) */}
        <div className="border-t border-slate-200 px-4 dark:border-slate-800 sm:px-6">
          <nav
            aria-label="Navigasi Pergerakan Barang"
            className="flex items-center gap-1 overflow-x-auto"
          >
            {mc.movementShowCategoryTab && (
              <button
                type="button"
                onClick={() => setActiveTab('by-category')}
                className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                  activeTab === 'by-category'
                    ? 'border-emerald-600 text-slate-900 dark:border-emerald-400 dark:text-white'
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Boxes className="h-3.5 w-3.5" />
                <span>Barang per Kategori</span>
                <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                  {visibleMovementItems.length}
                </span>
              </button>
            )}

            {mc.movementShowHistoryTab && (
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                  activeTab === 'history'
                    ? 'border-emerald-600 text-slate-900 dark:border-emerald-400 dark:text-white'
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Riwayat Mutasi</span>
                <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                  {visibleMovements.length}
                </span>
              </button>
            )}

            {mc.movementShowTimelineTab && (
              <button
                type="button"
                onClick={() => setActiveTab('timeline')}
                className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                  activeTab === 'timeline'
                    ? 'border-emerald-600 text-slate-900 dark:border-emerald-400 dark:text-white'
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Activity className="h-3.5 w-3.5" />
                <span>Kronologi</span>
              </button>
            )}

            {mc.movementShowLocationsTab && (
              <button
                type="button"
                onClick={() => setActiveTab('locations')}
                className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                  activeTab === 'locations'
                    ? 'border-emerald-600 text-slate-900 dark:border-emerald-400 dark:text-white'
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Building className="h-3.5 w-3.5" />
                <span>Master Lokasi</span>
                <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                  {locationTableRows.length}
                </span>
              </button>
            )}

            {isAdminOrMainAdmin && mc.movementShowUserPermissionsTab && (
              <button
                type="button"
                onClick={() => setActiveTab('admin-items')}
                className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                  activeTab === 'admin-items'
                    ? 'border-emerald-600 text-slate-900 dark:border-emerald-400 dark:text-white'
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                <span>Kelola Izin User</span>
                <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                  {metrics.unlockedCount}/{items.length}
                </span>
              </button>
            )}
          </nav>
        </div>
      </section>

      {/* KPI SUMMARY STRIP */}
      <section
        aria-label="Ringkasan Pergerakan Barang"
        className={`grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 sm:divide-x sm:divide-y-0 ${
          isAdminOrMainAdmin ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
        }`}
      >
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Transaksi Mutasi
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {metrics.total}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">catatan</span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              Transfer{' '}
              <strong className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                {metrics.transferCount}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Handover{' '}
              <strong className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                {metrics.handoverCount}
              </strong>
            </span>
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Cakupan Kategori &amp; Aset
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {metrics.activeBucketCount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              kategori aktif
            </span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            Total{' '}
            <strong className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
              {visibleMovementItems.length}
            </strong>{' '}
            {isAdminOrMainAdmin
              ? 'unit master terkelola'
              : `unit terlihat (${availableItemsForUser.length} izin mutasi)`}
          </div>
        </div>

        {isAdminOrMainAdmin && (
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Akses Mutasi User
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {metrics.unlockedCount}
              </span>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                / {items.length} unit ({unlockedPercentage}%)
              </span>
            </div>
            <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
              Otorisasi unit oleh Admin Utama
            </div>
          </div>
        )}

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Kepatuhan Bukti Foto
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {metrics.photoPercentage}%
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              ({metrics.withPhotoCount}/{metrics.total})
            </span>
          </div>
          <div className="mt-2 truncate text-[11px] text-slate-500 dark:text-slate-400">
            Titik teraktif: {metrics.topLocation}
          </div>
        </div>
      </section>

      {/* TAB 1: BARANG PER KATEGORI */}
      {activeTab === 'by-category' && (
        <section className="space-y-5">
          {/* Filter & Category Switcher Bar */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1 lg:max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={catSearchQuery}
                  onChange={(e) => setCatSearchQuery(e.target.value)}
                  placeholder="Cari nama barang, model, kode, serial number, atau pengguna..."
                  className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-4 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <CustomSelectMenu
                  ariaLabel="Filter Status Barang"
                  prefixLabel="Status"
                  value={catStatusFilter}
                  onChange={setCatStatusFilter}
                  options={[
                    { value: 'all', label: 'Semua Status' },
                    ...availableStatuses.map((st) => ({ value: st, label: st })),
                  ]}
                />

                {isAdminOrMainAdmin && (
                  <CustomSelectMenu
                    ariaLabel="Filter Izin User"
                    prefixLabel="Akses"
                    value={catAccessFilter}
                    onChange={(val) =>
                      setCatAccessFilter(val as 'all' | 'allowed' | 'locked')
                    }
                    options={[
                      { value: 'all', label: 'Semua Akses' },
                      { value: 'allowed', label: 'Diizinkan User' },
                      { value: 'locked', label: 'Terkunci Admin' },
                    ]}
                  />
                )}

                <div
                  role="group"
                  aria-label="Mode Tampilan Kategori"
                  className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => setCatLayoutMode('grid')}
                    className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-xs font-semibold transition-colors ${
                      catLayoutMode === 'grid'
                        ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span>Grid</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatLayoutMode('table')}
                    className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-xs font-semibold transition-colors ${
                      catLayoutMode === 'table'
                        ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    <span>Tabel</span>
                  </button>
                </div>

                {permissions.canCreate && onOpenExcelImport && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenExcelImport(
                        catSelectedSlugs.length === 1 && catSelectedSlugs[0] !== 'lainnya'
                          ? catSelectedSlugs[0]
                          : undefined,
                      )
                    }
                    className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-200 bg-emerald-50/90 px-3 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 cursor-pointer dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950/80"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>Impor Excel</span>
                  </button>
                )}
              </div>
            </div>

            {/* Category Quick Tabs (Multi-select) */}
            <div className="mt-3.5 flex items-center gap-1 overflow-x-auto border-t border-slate-100 pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCatSelectedSlugs([])}
                className={`inline-flex min-h-[34px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  catSelectedSlugs.length === 0
                    ? 'bg-slate-900 text-white dark:bg-emerald-600 dark:text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                }`}
              >
                <span>Semua Kategori</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    catSelectedSlugs.length === 0 ? 'text-slate-300 dark:text-emerald-100' : 'text-slate-400'
                  }`}
                >
                  {visibleMovementItems.length}
                </span>
              </button>

              {allCategoryBuckets.map((bucket) => {
                if (!isAdminOrMainAdmin && bucket.items.length === 0) return null;
                const visual = resolveDeviceCategoryVisual(bucket.id, categoryRecords);
                const CatIcon = bucket.isFallback ? Tag : visual.Icon;
                const isActive = catSelectedSlugs.includes(bucket.id);
                return (
                  <button
                    key={bucket.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() =>
                      setCatSelectedSlugs((prev) =>
                        prev.includes(bucket.id)
                          ? prev.filter((s) => s !== bucket.id)
                          : [...prev, bucket.id],
                      )
                    }
                    className={`inline-flex min-h-[34px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 text-white dark:bg-emerald-600 dark:text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                    }`}
                  >
                    <span
                      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                        isActive
                          ? 'border-white/80 bg-white text-slate-900 dark:text-emerald-700'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {isActive && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                    </span>
                    <CatIcon
                      className={`h-3.5 w-3.5 ${
                        isActive ? 'text-white' : visual.iconTone
                      }`}
                    />
                    <span>{bucket.shortTitle}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        isActive ? 'text-slate-300 dark:text-emerald-100' : 'text-slate-400'
                      }`}
                    >
                      {bucket.items.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category Groups List */}
          {loading && visibleMovementItems.length === 0 ? (
            <div className="space-y-4">
              {[1, 2].map((skeletonIdx) => (
                <div
                  key={skeletonIdx}
                  className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="h-5 w-48 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
                    {[1, 2, 3].map((cardIdx) => (
                      <div
                        key={cardIdx}
                        className="h-36 rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50"
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : visibleMovementItems.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center dark:border-slate-800 dark:bg-slate-900">
              <Boxes className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
              <h2 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                Belum ada data barang inventaris
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                Belum ada unit barang yang tersedia pada cakupan akses Anda untuk ditampilkan pergerakannya.
              </p>
            </div>
          ) : totalFilteredCategoryItems === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center dark:border-slate-800 dark:bg-slate-900">
              <Boxes className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
              <h2 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                Tidak ada barang yang sesuai dengan filter kategori
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                Ubah kata kunci pencarian, status barang, atau pilih kategori lain untuk melihat daftar aset dan status pergerakannya.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCatSelectedSlugs([]);
                  setCatSearchQuery('');
                  setCatStatusFilter('all');
                  setCatAccessFilter('all');
                }}
                className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Filter Kategori</span>
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {filteredCategoryBuckets.map((bucket) => {
                if (bucket.items.length === 0) return null;
                const visual = resolveDeviceCategoryVisual(bucket.id, categoryRecords);
                const CatIcon = bucket.isFallback ? Tag : visual.Icon;

                return (
                  <div
                    key={bucket.id}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                  >
                    {/* Category Group Header */}
                    <div className="flex flex-col gap-4 border-b border-slate-200 bg-slate-50/70 px-5 py-4 dark:border-slate-800 dark:bg-slate-950/40 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex items-start gap-3.5">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${visual.surfaceTone}`}
                        >
                          <CatIcon className={`h-5 w-5 ${visual.iconTone}`} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                              {bucket.fullTitle}
                            </h2>
                            <span className="font-mono text-xs text-slate-400">
                              / {bucket.qrPrefix}
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono tabular-nums">
                              {bucket.items.length} unit
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {bucket.totalStock} stok
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-600 dark:text-emerald-400">
                              Tersedia{' '}
                              <strong className="font-mono tabular-nums">
                                {bucket.tersediaCount}
                              </strong>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-blue-600 dark:text-blue-400">
                              Digunakan{' '}
                              <strong className="font-mono tabular-nums">
                                {bucket.digunakanCount}
                              </strong>
                            </span>
                            {bucket.perhatianCount > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-600 dark:text-amber-400">
                                  Perhatian{' '}
                                  <strong className="font-mono tabular-nums">
                                    {bucket.perhatianCount}
                                  </strong>
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>
                              Riwayat mutasi{' '}
                              <strong className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                                {bucket.movementCount}
                              </strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {isAdminOrMainAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              setAdminCategoryFilters([bucket.id]);
                              setActiveTab('admin-items');
                            }}
                            className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <Shield className="h-3.5 w-3.5 text-slate-400" />
                            <span>Atur Izin</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setFilterCategories([bucket.id]);
                            setSearchQuery('');
                            setActiveTab('history');
                          }}
                          className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <FileText className="h-3.5 w-3.5 text-slate-400" />
                          <span>Log Kategori</span>
                        </button>
                      </div>
                    </div>

                    {/* Grid vs Table Rendering */}
                    {catLayoutMode === 'grid' ? (
                      <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">
                        {bucket.items.map((item) => {
                          const movInfo = itemMovementSummaryMap.get(item.id);
                          const isAllowed = Boolean(item.allowedForUserMovement);
                          const canMoveThisItem = isAdminOrMainAdmin || isAllowed;

                          return (
                            <article
                              key={item.id}
                              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-slate-700"
                            >
                              <div className="p-4">
                                <div className="flex items-start gap-3">
                                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                                    {item.gambar ? (
                                      <img
                                        src={item.gambar}
                                        alt={item.namaBarang}
                                        referrerPolicy="no-referrer"
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      <Package className="h-5 w-5 text-slate-400" />
                                    )}
                                  </div>

                                  <div className="min-w-0 flex-1">
                                    <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                                      {item.namaBarang}
                                    </h3>
                                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                      {item.modelBarang}
                                    </p>
                                    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                      {getDisplayKodeBarang(item) && (
                                        <>
                                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                                            {getDisplayKodeBarang(item)}
                                          </span>
                                          <span aria-hidden="true">·</span>
                                        </>
                                      )}
                                      <span>SN {item.snBarang}</span>
                                    </div>
                                  </div>
                                </div>

                                <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                                  <div>
                                    <dt className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                      Pengguna (Custodian)
                                    </dt>
                                    <dd className="mt-0.5 truncate text-sm font-extrabold text-slate-900 dark:text-white">
                                      {item.pengguna || 'Belum Ditugaskan'}
                                    </dd>
                                    <dd className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                                      Lokasi: {resolveItemCurrentLocation(item)}
                                    </dd>
                                  </div>

                                  <div>
                                    <dt className="text-[11px] text-slate-400">
                                      Status Aset
                                    </dt>
                                    <dd className="mt-0.5">
                                      <StatusIndicator
                                        status={item.statusBarang}
                                        variant="inline"
                                      />
                                    </dd>
                                  </div>

                                  <div>
                                    <dt className="text-[11px] text-slate-400">
                                      Mutasi Tercatat
                                    </dt>
                                    <dd className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-300">
                                      {movInfo && movInfo.count > 0
                                        ? `${movInfo.count}x · ${formatMovementTimestamp(movInfo.latestRecord?.kapan)}`
                                        : 'Belum ada mutasi'}
                                    </dd>
                                  </div>

                                  <div>
                                    <dt className="text-[11px] text-slate-400">
                                      Izin Mutasi User
                                    </dt>
                                    <dd
                                      className={`mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold ${
                                        isAllowed
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-slate-500 dark:text-slate-400'
                                      }`}
                                    >
                                      {isAllowed ? (
                                        <Unlock className="h-3 w-3" />
                                      ) : (
                                        <Lock className="h-3 w-3" />
                                      )}
                                      <span>
                                        {isAllowed ? 'Diizinkan User' : 'Menu Tampil'}
                                      </span>
                                    </dd>
                                  </div>
                                </dl>
                              </div>

                              <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-2.5 dark:border-slate-800">
                                <button
                                  type="button"
                                  onClick={() => handleViewItemHistory(item)}
                                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                  <FileText className="h-3.5 w-3.5 text-slate-400" />
                                  <span>Riwayat</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={!canMoveThisItem}
                                  onClick={() => handleStartMutationForItem(item)}
                                  className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                                    canMoveThisItem
                                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                      : 'cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                                  }`}
                                >
                                  <ArrowLeftRight className="h-3.5 w-3.5" />
                                  <span>
                                    {canMoveThisItem ? 'Mutasi' : 'Terkunci'}
                                  </span>
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                              <th className="px-4 py-2.5">Barang &amp; Model</th>
                              <th className="px-4 py-2.5">Kode / SN</th>
                              <th className="px-4 py-2.5">Pengguna &amp; Lokasi</th>
                              <th className="px-4 py-2.5">Status</th>
                              <th className="px-4 py-2.5">Mutasi</th>
                              <th className="px-4 py-2.5">Izin User</th>
                              <th className="px-4 py-2.5 text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                            {bucket.items.map((item) => {
                              const movInfo = itemMovementSummaryMap.get(item.id);
                              const isAllowed = Boolean(item.allowedForUserMovement);
                              const canMoveThisItem = isAdminOrMainAdmin || isAllowed;

                              return (
                                <tr
                                  key={item.id}
                                  className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                                >
                                  <td className="px-4 py-3">
                                    <div className="flex items-center gap-2.5">
                                      <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                                        {item.gambar ? (
                                          <img
                                            src={item.gambar}
                                            alt={item.namaBarang}
                                            referrerPolicy="no-referrer"
                                            className="h-full w-full object-cover"
                                          />
                                        ) : (
                                          <Package className="h-4 w-4 text-slate-400" />
                                        )}
                                      </div>
                                      <div className="min-w-0">
                                        <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                                          {item.namaBarang}
                                        </div>
                                        <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                          {item.modelBarang}
                                        </div>
                                      </div>
                                    </div>
                                  </td>

                                  <td className="px-4 py-3 font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-300">
                                    <div>{getDisplayKodeBarang(item) || '—'}</div>
                                    <div className="text-slate-500 dark:text-slate-400">
                                      SN: {item.snBarang}
                                    </div>
                                  </td>

                                  <td className="px-4 py-3">
                                    <div className="font-extrabold text-slate-900 dark:text-white">
                                      {item.pengguna || 'Belum Ditugaskan'}
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                      Lokasi: {resolveItemCurrentLocation(item)}
                                    </div>
                                  </td>

                                  <td className="px-4 py-3">
                                    <StatusIndicator
                                      status={item.statusBarang}
                                      variant="inline"
                                    />
                                  </td>

                                  <td className="px-4 py-3 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                                    {movInfo && movInfo.count > 0
                                      ? `${movInfo.count}x (${formatMovementTimestamp(movInfo.latestRecord?.kapan)})`
                                      : 'Belum ada'}
                                  </td>

                                  <td className="px-4 py-3">
                                    <span
                                      className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                                        isAllowed
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-slate-500 dark:text-slate-400'
                                      }`}
                                    >
                                      {isAllowed ? (
                                        <Unlock className="h-3 w-3" />
                                      ) : (
                                        <Lock className="h-3 w-3" />
                                      )}
                                      <span>
                                        {isAllowed ? 'Diizinkan' : 'Dikunci'}
                                      </span>
                                    </span>
                                  </td>

                                  <td className="px-4 py-3 text-right">
                                    <div className="inline-flex items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleViewItemHistory(item)}
                                        className="inline-flex min-h-[32px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                      >
                                        <FileText className="h-3.5 w-3.5 text-slate-400" />
                                        <span>Riwayat</span>
                                      </button>

                                      <button
                                        type="button"
                                        disabled={!canMoveThisItem}
                                        onClick={() => handleStartMutationForItem(item)}
                                        className={`inline-flex min-h-[32px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                                          canMoveThisItem
                                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                            : 'cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                                        }`}
                                      >
                                        <ArrowLeftRight className="h-3.5 w-3.5" />
                                        <span>Mutasi</span>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: TABEL RIWAYAT MUTASI */}
      {activeTab === 'history' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {/* Toolbar & Filters */}
          <div className="space-y-3 border-b border-slate-200 p-4 dark:border-slate-800 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1 lg:max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama barang, SN, petugas, lokasi, atau no. referensi..."
                  className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-4 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {hasActiveHistoryFilters && (
                  <button
                    type="button"
                    onClick={resetHistoryFilters}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset Filter</span>
                  </button>
                )}

                {mc.movementAllowCsvExport && (
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Ekspor CSV</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <CustomMultiSelectMenu
                ariaLabel="Filter Kategori Mutasi"
                prefixLabel="Kategori"
                allLabel="Semua Kategori"
                allMeta={`${visibleMovements.length}`}
                searchable
                searchPlaceholder="Cari kategori..."
                values={filterCategories}
                onChange={setFilterCategories}
                options={allCategoryBuckets.map((b) => ({
                  value: b.id,
                  label: b.shortTitle,
                  meta: `${b.movementCount}`,
                }))}
              />

              <CustomSelectMenu
                ariaLabel="Filter Tipe Mutasi"
                prefixLabel="Tipe"
                value={filterType}
                onChange={setFilterType}
                options={[
                  { value: 'all', label: 'Semua Tipe' },
                  ...MOVEMENT_TYPES.map((t) => ({ value: t, label: t })),
                ]}
              />

              <CustomSelectMenu
                ariaLabel="Filter Periode"
                prefixLabel="Periode"
                value={filterDateRange}
                onChange={(val) =>
                  setFilterDateRange(
                    val as 'all' | 'today' | '7days' | '30days' | 'this_month',
                  )
                }
                options={[
                  { value: 'all', label: 'Semua Waktu' },
                  { value: 'today', label: 'Hari Ini' },
                  { value: '7days', label: '7 Hari Terakhir' },
                  { value: '30days', label: '30 Hari Terakhir' },
                  { value: 'this_month', label: 'Bulan Ini' },
                ]}
              />

              <CustomSelectMenu
                ariaLabel="Filter Lokasi Tujuan"
                prefixLabel="Tujuan"
                searchable
                searchPlaceholder="Cari lokasi..."
                value={filterDestination}
                onChange={setFilterDestination}
                options={[
                  { value: 'all', label: 'Semua Lokasi' },
                  ...uniqueLocations.map((loc) => ({ value: loc, label: loc })),
                ]}
              />

              <CustomSelectMenu
                ariaLabel="Filter Foto Bukti"
                prefixLabel="Foto"
                value={filterPhoto}
                onChange={(val) =>
                  setFilterPhoto(val as 'all' | 'with_photo' | 'no_photo')
                }
                options={[
                  { value: 'all', label: 'Semua' },
                  { value: 'with_photo', label: 'Ada Foto' },
                  { value: 'no_photo', label: 'Tanpa Foto' },
                ]}
              />

              <CustomSelectMenu
                ariaLabel="Urutkan Transaksi"
                prefixLabel="Urut"
                icon={<SlidersHorizontal className="h-3.5 w-3.5" />}
                value={sortBy}
                onChange={(val) =>
                  setSortBy(val as 'newest' | 'oldest' | 'name' | 'location')
                }
                options={[
                  { value: 'newest', label: 'Terbaru' },
                  { value: 'oldest', label: 'Terlama' },
                  { value: 'name', label: 'Nama Barang (A-Z)' },
                  { value: 'location', label: 'Lokasi Tujuan (A-Z)' },
                ]}
              />
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  <th className="px-4 py-3">Ref &amp; Waktu</th>
                  <th className="px-4 py-3">Barang, Kategori &amp; SN</th>
                  <th className="px-4 py-3">Pengguna Aset</th>
                  <th className="px-4 py-3">Tipe Mutasi</th>
                  <th className="px-4 py-3">Rute Pergerakan</th>
                  <th className="px-4 py-3">Petugas &amp; Penerima</th>
                  <th className="px-4 py-3 text-center">Bukti</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={8} className="px-4 py-4">
                        <div className="h-4 w-full rounded bg-slate-100 dark:bg-slate-800" />
                      </td>
                    </tr>
                  ))
                ) : paginatedMovements.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-6 py-14 text-center text-slate-500 dark:text-slate-400"
                    >
                      <ArrowLeftRight className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                      <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                        {hasActiveHistoryFilters
                          ? 'Tidak ada transaksi yang cocok dengan filter'
                          : 'Belum ada catatan pergerakan barang'}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {hasActiveHistoryFilters
                          ? 'Coba reset filter pencarian atau pilih kategori lain.'
                          : 'Mulai catat perpindahan aset untuk membuat histori logistik dan BAST.'}
                      </p>
                      <div className="mt-4 flex items-center justify-center gap-2">
                        {hasActiveHistoryFilters ? (
                          <button
                            type="button"
                            onClick={resetHistoryFilters}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Reset Filter</span>
                          </button>
                        ) : (
                          canSubmitMovement &&
                          mc.movementShowRecordButton && (
                            <button
                              type="button"
                              onClick={() => openMutationModal()}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Catat Mutasi Pertama</span>
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedMovements.map((m) => {
                    const catId = getCategoryIdForMovement(m);
                    const catLabel = getCategoryDisplayName(catId);
                    return (
                      <tr
                        key={m.id}
                        className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-3.5 font-mono tabular-nums">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {m.nomorReferensi || 'MOV-REF'}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {formatMovementTimestamp(m.kapan)}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {m.namaBarang}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-medium text-emerald-700 dark:text-emerald-400">
                              {catLabel}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              SN {m.kodeBarang || '—'}
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="font-extrabold text-slate-900 dark:text-white">
                            {m.penggunaBarang || itemByIdMap.get(m.itemId)?.pengguna || 'Belum Ditugaskan'}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            Custodian / Pemegang
                          </div>
                        </td>

                        <td className="px-4 py-3.5 font-medium text-slate-700 dark:text-slate-300">
                          {m.tipeMutasi || 'Transfer / Relokasi'}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                            <span className="text-slate-500 dark:text-slate-400">
                              {m.lokasiAsal || 'Gudang'}
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              {m.dimana}
                            </span>
                          </div>
                          {m.kondisiBarang && (
                            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              Kondisi: {m.kondisiBarang}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            {m.siapa}
                          </div>
                          {m.penerima && (
                            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              Penerima: {m.penerima}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-center">
                          {m.fotoBukti ? (
                            <button
                              type="button"
                              onClick={() => setPreviewPhotoUrl(m.fotoBukti)}
                              aria-label={`Lihat foto bukti ${m.namaBarang}`}
                              className="inline-flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg border border-slate-200 transition-opacity hover:opacity-80 dark:border-slate-700"
                            >
                              <img
                                src={m.fotoBukti}
                                alt={`Bukti ${m.namaBarang}`}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInspectRecord(m)}
                              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Detail</span>
                            </button>
                            {mc.movementAllowBastPrint && (
                              <button
                                type="button"
                                onClick={() => setBastModalRecord(m)}
                                className="inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950"
                              >
                                <Printer className="h-3.5 w-3.5" />
                                <span>BAST</span>
                              </button>
                            )}
                            {isAdminOrMainAdmin && mc.movementAllowDeleteHistory && (
                              <button
                                type="button"
                                onClick={() => handleDeleteMovement(m.id)}
                                aria-label={`Hapus catatan ${m.nomorReferensi || m.namaBarang}`}
                                className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 transition-colors hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400 dark:hover:bg-red-950/70"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          {filteredMovements.length > 0 && (
            <div className="flex flex-col items-center justify-between gap-4 border-t border-slate-200 px-4 py-3.5 dark:border-slate-800 sm:flex-row sm:px-5">
              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="tabular-nums">
                  Menampilkan {(currentPage - 1) * itemsPerPage + 1}–
                  {Math.min(currentPage * itemsPerPage, filteredMovements.length)} dari{' '}
                  {filteredMovements.length} transaksi
                </span>
                <CustomSelectMenu
                  ariaLabel="Baris per halaman"
                  value={String(itemsPerPage)}
                  onChange={(val) => setItemsPerPage(Number(val))}
                  options={[
                    { value: '10', label: '10 baris / hal' },
                    { value: '25', label: '25 baris / hal' },
                    { value: '50', label: '50 baris / hal' },
                  ]}
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Sebelumnya
                </button>
                <span className="px-2 font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                  {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* MODAL FORM MUTASI */}
      {mutationModalOpen &&
        (() => {
          const modalNode = (
            <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-xs sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="form-mutasi-modal-title"
        >
          <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            {/* Sticky Modal Header */}
            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-400">
                  <ArrowLeftRight className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="form-mutasi-modal-title"
                    className="text-base font-bold tracking-tight text-slate-900 dark:text-white sm:text-lg"
                  >
                    Formulir Pencatatan Mutasi Aset
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Perbarui lokasi barang dari lokasi asal ke lokasi tujuan; nama pengguna aset tetap dipertahankan.
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <div className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-semibold tabular-nums text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 sm:inline-flex">
                  <Hash className="h-3.5 w-3.5 text-slate-400" />
                  <span>{nomorReferensi || 'AUTO-GEN'}</span>
                </div>
                <button
                  type="button"
                  onClick={closeMutationModal}
                  disabled={submitting}
                  aria-label="Tutup form mutasi"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Form Body + Sticky Footer */}
            <form
              onSubmit={handleSuntingUpdateSubmit}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
                {/* Section 1: Identifikasi Aset */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold tracking-tight text-slate-900 dark:text-slate-100">
                      1. Identifikasi Aset &amp; Tipe Mutasi
                    </h3>
                    <span className="font-mono text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                      Tersedia: {availableItemsForUser.length} / {items.length} unit
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Filter Kategori
                      </label>
                      <CustomMultiSelectMenu
                        ariaLabel="Filter Kategori Barang"
                        allLabel="Semua Kategori"
                        allMeta={`${availableItemsForUser.length}`}
                        size="md"
                        fullWidth
                        searchable
                        searchPlaceholder="Cari kategori..."
                        values={formCategoryFilters}
                        onChange={(nextCats) => {
                          setFormCategoryFilters(nextCats);
                          if (
                            selectedItemId &&
                            nextCats.length > 0 &&
                            !nextCats.includes(
                              itemCategoryMap.get(selectedItemId) ?? UNCATEGORIZED_ID,
                            )
                          ) {
                            setSelectedItemId('');
                          }
                        }}
                        options={allCategoryBuckets
                          .filter((b) => (isAdminOrMainAdmin ? b.items.length > 0 : b.unlockedCount > 0))
                          .map((b) => ({
                            value: b.id,
                            label: b.shortTitle,
                            meta: `${
                              isAdminOrMainAdmin ? b.items.length : b.unlockedCount
                            }`,
                          }))}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Pilih Barang Master <span className="text-red-500">*</span>
                      </label>
                      <SearchableAssetSelect
                        items={formFilteredItems}
                        selectedItemId={selectedItemId}
                        onSelect={setSelectedItemId}
                        getCategoryLabel={(it) =>
                          getCategoryDisplayName(
                            itemCategoryMap.get(it.id) ?? UNCATEGORIZED_ID,
                          )
                        }
                        emptyMessage={
                          !isAdminOrMainAdmin
                            ? 'Belum ada barang pada kategori ini yang diizinkan oleh Admin Utama.'
                            : 'Tidak ada barang yang cocok dengan pencarian.'
                        }
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Tipe Mutasi / Pergerakan <span className="text-red-500">*</span>
                    </label>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {MOVEMENT_TYPES.map((type) => {
                        const isSelected = tipeMutasi === type;
                        return (
                          <button
                            key={type}
                            type="button"
                            onClick={() => setTipeMutasi(type)}
                            className={`flex min-h-[40px] items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                              isSelected
                                ? 'border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-200'
                                : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span className="truncate">{type}</span>
                            {isSelected && (
                              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {selectedItemObject && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 dark:border-emerald-800/60 dark:bg-emerald-950/20">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-emerald-200 bg-white dark:border-emerald-800 dark:bg-slate-800">
                          {selectedItemObject.gambar ? (
                            <img
                              src={selectedItemObject.gambar}
                              alt={selectedItemObject.namaBarang}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Package className="h-5 w-5 text-emerald-600" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                            {selectedItemObject.namaBarang}
                          </div>
                          <div className="mt-0.5 text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                            Pengguna: {selectedItemObject.pengguna || 'Belum ditugaskan'}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-600 dark:text-slate-400">
                            <span>
                              {getCategoryDisplayName(
                                itemCategoryMap.get(selectedItemObject.id) ?? UNCATEGORIZED_ID,
                              )}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              SN {selectedItemObject.snBarang}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Lokasi kini: <strong className="text-slate-800 dark:text-slate-200">{resolveItemCurrentLocation(selectedItemObject)}</strong>
                            </span>
                          </div>
                        </div>
                      </div>
                      <StatusIndicator
                        status={selectedItemObject.statusBarang}
                        variant="inline"
                      />
                    </div>
                  )}
                </div>

                {/* Section 2: Rute Lokasi & Waktu Mutasi */}
                <div className="space-y-4 border-t border-slate-200 pt-5 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold tracking-tight text-slate-900 dark:text-slate-100">
                      2. Lokasi Perpindahan Barang (Dari Mana → Ke Mana)
                    </h3>
                    {selectedItemObject && (
                      <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        Nama pengguna tetap dipertahankan: {selectedItemObject.pengguna || 'Belum ditugaskan'}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        <span>Lokasi Asal (Dari Mana)</span>
                      </label>
                      <input
                        type="text"
                        value={lokasiAsal}
                        onChange={(e) => setLokasiAsal(e.target.value)}
                        placeholder="Contoh: Gudang Utama"
                        className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800/80 dark:text-white"
                      />
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                          <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                          <span>
                            Lokasi Tujuan (Ke Mana) <span className="text-red-500">*</span>
                          </span>
                        </label>
                        {mc.movementAllowLocationCrud && (
                          <button
                            type="button"
                            onClick={openLocationModalBrowse}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                          >
                            <Table className="h-3 w-3" />
                            <span>Kelola Master ({masterLocations.length})</span>
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={dimana}
                        onChange={(e) => setDimana(e.target.value)}
                        placeholder="Ketik manual atau pilih dari daftar master di bawah..."
                        className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800/80 dark:text-white"
                        required
                      />
                    </div>
                  </div>

                  {/* Info Card Lokasi Terpilih */}
                  {selectedLocationRecord && (
                    <div className="flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs dark:border-emerald-800/60 dark:bg-emerald-950/30 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                            {selectedLocationRecord.kode}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {selectedLocationRecord.nama}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-600 dark:text-slate-400">
                          <span>
                            {selectedLocationRecord.gedung} ({selectedLocationRecord.lantaiZona})
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            PIC:{' '}
                            <strong className="text-slate-800 dark:text-slate-200">
                              {selectedLocationRecord.pic}
                            </strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{selectedLocationRecord.kontak}</span>
                        </div>
                      </div>

                      {selectedLocationRecord.pic && penerima !== selectedLocationRecord.pic && (
                        <button
                          type="button"
                          onClick={() => {
                            setPenerima(selectedLocationRecord.pic);
                            notifySuccess(
                              'Penerima Disetel',
                              `Nama penerima otomatis diset ke ${selectedLocationRecord.pic}`,
                            );
                          }}
                          className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50 dark:border-emerald-700 dark:bg-slate-800 dark:text-emerald-300"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>Setel PIC ke Penerima</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Unified Destination Quick Picker Grid */}
                  {mc.movementShowLocationQuickPicker && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/30">
                    <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Pilih Cepat Lokasi Tujuan
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1 sm:w-56">
                          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            value={inlineLocSearch}
                            onChange={(e) => setInlineLocSearch(e.target.value)}
                            placeholder="Cari kode, nama, atau PIC..."
                            className="min-h-[32px] w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-hidden dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                        </div>
                        {canCreateLocation && (
                          <button
                            type="button"
                            onClick={openLocationModalAdd}
                            title="Tambah lokasi baru ke master"
                            className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:border-emerald-500 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Baru</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-2">
                      {masterLocations
                        .filter((loc) => {
                          if (!inlineLocSearch.trim()) return true;
                          const q = inlineLocSearch.toLowerCase();
                          return (
                            loc.kode.toLowerCase().includes(q) ||
                            loc.nama.toLowerCase().includes(q) ||
                            loc.gedung.toLowerCase().includes(q) ||
                            loc.pic.toLowerCase().includes(q) ||
                            loc.kategori.toLowerCase().includes(q)
                          );
                        })
                        .map((loc) => {
                          const isSelected =
                            dimana.trim().toLowerCase() === loc.nama.trim().toLowerCase() ||
                            dimana.trim().toLowerCase() === loc.kode.trim().toLowerCase();
                          return (
                            <button
                              key={loc.id}
                              type="button"
                              onClick={() => handleSelectLocation(loc, false)}
                              className={`flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                                isSelected
                                  ? 'border-emerald-600 bg-emerald-50/90 dark:border-emerald-500 dark:bg-emerald-950/50'
                                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-900 dark:hover:border-slate-600'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono text-[10px] font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                                    {loc.kode}
                                  </span>
                                  <span aria-hidden="true" className="text-slate-300">
                                    ·
                                  </span>
                                  <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                    {loc.nama}
                                  </span>
                                </div>
                                <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                                  {loc.gedung} · PIC: {loc.pic}
                                </div>
                              </div>
                              {isSelected && (
                                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              )}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                  )}

                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                      <span>
                        Penerima Barang <span className="text-red-500">*</span>
                      </span>
                    </label>
                    <input
                      type="text"
                      value={penerima}
                      onChange={(e) => setPenerima(e.target.value)}
                      placeholder="Nama penerima di lokasi tujuan..."
                      className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800/80 dark:text-white"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          <span>
                            Waktu Mutasi <span className="text-red-500">*</span>
                          </span>
                        </label>
                        {kapanAutoSync ? (
                          <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                            Otomatis · Live
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setKapan(getLocalDateTimeInputValue());
                              setKapanAutoSync(true);
                            }}
                            className="text-[11px] font-semibold text-emerald-600 hover:underline dark:text-emerald-400 cursor-pointer"
                          >
                            Otomatis Sekarang
                          </button>
                        )}
                      </div>
                      <input
                        type="datetime-local"
                        value={kapan}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) {
                            setKapan(getLocalDateTimeInputValue());
                            setKapanAutoSync(true);
                            return;
                          }
                          setKapan(val);
                          setKapanAutoSync(false);
                        }}
                        className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm tabular-nums text-slate-900 focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800/80 dark:text-white"
                        required
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <Shield className="h-3.5 w-3.5 text-slate-400" />
                        <span>Kondisi Fisik Barang</span>
                      </label>
                      <CustomSelectMenu
                        ariaLabel="Kondisi Fisik Barang"
                        size="md"
                        fullWidth
                        value={kondisiBarang}
                        onChange={setKondisiBarang}
                        options={PHYSICAL_CONDITIONS.map((cond) => ({
                          value: cond,
                          label: cond,
                        }))}
                      />
                    </div>
                  </div>
                </div>

                {/* Section 3: Dokumentasi & Catatan */}
                <div className="space-y-4 border-t border-slate-200 pt-5 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      3. Dokumentasi Bukti Fisik &amp; Catatan
                    </h3>
                    <span className="text-[11px] text-slate-400">Auto-resize maks 2 MB</span>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <Camera className="h-3.5 w-3.5 text-emerald-600" />
                      <span>
                        Foto Bukti Fisik Barang <span className="text-red-500">*</span>
                      </span>
                    </div>

                    <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-800/40 sm:flex-row">
                      {fotoBukti ? (
                        <div className="group relative h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-slate-300 dark:border-slate-600">
                          <img
                            src={fotoBukti}
                            alt="Bukti Mutasi"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={() => setPreviewPhotoUrl(fotoBukti)}
                              aria-label="Perbesar foto bukti"
                              className="rounded-md bg-white/95 p-1.5 text-slate-800 hover:bg-white"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setFotoBukti('')}
                              aria-label="Hapus foto bukti"
                              className="rounded-md bg-red-600 p-1.5 text-white hover:bg-red-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 text-slate-400 dark:border-slate-600">
                          <Camera className="mb-1 h-6 w-6" />
                          <span className="text-[10px]">Belum Ada</span>
                        </div>
                      )}

                      <div className="flex-1 space-y-2.5 text-center sm:text-left">
                        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          Ambil foto langsung dari kamera perangkat atau unggah foto kondisi fisik barang saat diserahterimakan (otomatis disesuaikan maks 2 MB).
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                          <button
                            type="button"
                            disabled={processingPhotoUpload}
                            onClick={() => setCameraModalOpen(true)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <Camera className="h-3.5 w-3.5" />
                            <span>Buka Kamera</span>
                          </button>
                          <button
                            type="button"
                            disabled={processingPhotoUpload}
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            <span>{processingPhotoUpload ? 'Memproses...' : 'Unggah File'}</span>
                          </button>
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                              void handleFileChange(e);
                            }}
                            className="hidden"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Catatan Tambahan / Keterangan Mutasi
                    </label>
                    <textarea
                      value={keterangan}
                      onChange={(e) => setKeterangan(e.target.value)}
                      rows={2}
                      placeholder="Catatan kondisi tambahan, nomor segel, atau alasan mutasi..."
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800/80 dark:text-white"
                    />
                  </div>

                  <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 dark:border-slate-800 dark:bg-slate-800/40 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        id="syncMasterModal"
                        checked={syncMasterPengguna}
                        onChange={(e) => setSyncMasterPengguna(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <label
                        htmlFor="syncMasterModal"
                        className="cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Perbarui lokasi barang master dari{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {lokasiAsal || (selectedItemObject ? resolveItemCurrentLocation(selectedItemObject) : 'Lokasi Asal')}
                        </strong>{' '}
                        ke{' '}
                        <strong className="text-emerald-600 dark:text-emerald-400">
                          {dimana || 'Lokasi Tujuan'}
                        </strong>{' '}
                        <span className="text-slate-500 dark:text-slate-400">
                          (nama pengguna tetap dipertahankan)
                        </span>
                      </label>
                    </div>
                    <span className="shrink-0 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Akses: {isAdminOrMainAdmin ? 'Admin Utama' : 'User / Operator'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Sticky Modal Footer */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/95 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/95 sm:px-6">
                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    <span className="text-red-500">*</span> Wajib diisi
                  </span>
                  <span className="sm:hidden" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono font-semibold tabular-nums sm:hidden">
                    {nomorReferensi || 'AUTO-GEN'}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={closeMutationModal}
                    className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || (!isAdminOrMainAdmin && formFilteredItems.length === 0)}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <span>Menyimpan...</span>
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        <span>Simpan Catatan Mutasi</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
          );
          return typeof document !== 'undefined'
            ? createPortal(modalNode, document.body)
            : modalNode;
        })()}

      {/* TAB 4: KRONOLOGI */}
      {activeTab === 'timeline' && (
        <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Kronologi Pergerakan Aset
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Urutan peristiwa perpindahan aset lengkap dengan rute lokasi, penanggung jawab, dan bukti foto.
              </p>
            </div>

            <CustomMultiSelectMenu
              ariaLabel="Filter Kategori Kronologi"
              prefixLabel="Kategori"
              allLabel="Semua Kategori"
              allMeta={`${visibleMovements.length}`}
              align="right"
              searchable
              searchPlaceholder="Cari kategori..."
              values={timelineCategoryFilters}
              onChange={setTimelineCategoryFilters}
              options={allCategoryBuckets.map((b) => ({
                value: b.id,
                label: b.shortTitle,
                meta: `${b.movementCount}`,
              }))}
            />
          </div>

          {timelineMovements.length === 0 ? (
            <div className="py-14 text-center text-xs text-slate-500 dark:text-slate-400">
              Belum ada catatan kronologi pergerakan untuk kategori ini.
            </div>
          ) : (
            <div className="relative space-y-6 pl-7 before:absolute before:bottom-2 before:left-2.5 before:top-2 before:w-px before:bg-slate-200 dark:before:bg-slate-800 sm:pl-9 sm:before:left-3.5">
              {timelineMovements.map((m, idx) => {
                const catLabel = getCategoryDisplayName(getCategoryIdForMovement(m));
                return (
                  <article key={m.id || idx} className="relative">
                    <div className="absolute -left-[29px] top-1 flex h-6 w-6 items-center justify-center rounded-full border border-emerald-200 bg-emerald-600 font-mono text-[11px] font-bold tabular-nums text-white ring-4 ring-white dark:border-emerald-800 dark:ring-slate-900 sm:-left-[34px]">
                      {idx + 1}
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 sm:p-5">
                      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                        <div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-mono text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                              {m.nomorReferensi || `MOV-${idx + 1}`}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="text-sm font-bold text-slate-900 dark:text-white">
                              {m.namaBarang}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              {catLabel}
                            </span>
                          </div>
                          <div className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                            {formatMovementTimestamp(m.kapan)} · {m.tipeMutasi || 'Transfer / Relokasi'}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {mc.movementAllowBastPrint && (
                            <button
                              type="button"
                              onClick={() => setBastModalRecord(m)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              <span>BAST</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 text-xs dark:border-slate-800 sm:grid-cols-3">
                        <div>
                          <span className="block text-[11px] text-slate-400">
                            Rute Perpindahan
                          </span>
                          <div className="mt-0.5 flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                            <span>{m.lokasiAsal || 'Gudang Utama'}</span>
                            <ChevronRight className="h-3.5 w-3.5 text-emerald-600" />
                            <span className="text-emerald-600 dark:text-emerald-400">
                              {m.dimana}
                            </span>
                          </div>
                        </div>

                        <div>
                          <span className="block text-[11px] text-slate-400">
                            Petugas &amp; Penerima
                          </span>
                          <div className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                            {m.siapa} {m.penerima ? `→ ${m.penerima}` : ''}
                          </div>
                        </div>

                        <div>
                          <span className="block text-[11px] text-slate-400">
                            Kondisi &amp; Bukti
                          </span>
                          <div className="mt-0.5 flex items-center gap-2">
                            <span className="text-slate-700 dark:text-slate-300">
                              {m.kondisiBarang || 'Baik / Siap Pakai'}
                            </span>
                            {m.fotoBukti && (
                              <button
                                type="button"
                                onClick={() => setPreviewPhotoUrl(m.fotoBukti)}
                                className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                              >
                                Lihat Foto
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {m.keterangan && (
                        <p className="mt-2.5 text-xs italic text-slate-600 dark:text-slate-400">
                          “{m.keterangan}”
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 5: MASTER & MATRIKS LOKASI TUJUAN */}
      {activeTab === 'locations' && (() => {
        const locCategories = [
          'Semua',
          ...Array.from(new Set(locationTableRows.map((r) => r.kategori))),
        ];
        const q = locationTabSearchQuery.trim().toLowerCase();
        const filteredRows = locationTableRows.filter((row) => {
          const catMatch =
            locationTabCategoryFilter === 'Semua' ||
            row.kategori === locationTabCategoryFilter;
          if (!catMatch) return false;
          if (!q) return true;
          return (
            row.kode.toLowerCase().includes(q) ||
            row.nama.toLowerCase().includes(q) ||
            row.kategori.toLowerCase().includes(q) ||
            row.gedung.toLowerCase().includes(q) ||
            row.lantaiZona.toLowerCase().includes(q) ||
            row.pic.toLowerCase().includes(q) ||
            row.kontak.toLowerCase().includes(q) ||
            row.akses.toLowerCase().includes(q) ||
            row.deskripsi.toLowerCase().includes(q)
          );
        });

        return (
          <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            {/* Header & Mode Switch */}
            <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-emerald-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-emerald-400">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-emerald-600 dark:text-emerald-400">
                      Master Lokasi
                    </span>
                    <span aria-hidden="true">/</span>
                    <span className="font-mono tabular-nums">
                      {filteredRows.length} Titik Terdaftar
                    </span>
                  </div>
                  <h2 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
                    Tabel Master &amp; Matriks Lokasi Tujuan
                  </h2>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setLocationTabViewMode('table')}
                    className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
                      locationTabViewMode === 'table'
                        ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    <Table className="h-3.5 w-3.5" />
                    <span>Tabel Lengkap</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocationTabViewMode('cards')}
                    className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
                      locationTabViewMode === 'cards'
                        ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span>Matriks Kartu</span>
                  </button>
                </div>

                {canCreateLocation && (
                  <button
                    type="button"
                    onClick={openLocationModalAdd}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Tambah Lokasi</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => exportLocationsToCSV(filteredRows)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Ekspor CSV</span>
                </button>
              </div>
            </div>

            {/* Filter & Search Bar */}
            {locationTabViewMode === 'table' && (
              <div className="space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative flex-1 sm:max-w-md">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={locationTabSearchQuery}
                      onChange={(e) => setLocationTabSearchQuery(e.target.value)}
                      placeholder="Cari kode lokasi, nama tujuan, gedung, PIC, kontak..."
                      className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-4 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  {(locationTabSearchQuery.trim() !== '' ||
                    locationTabCategoryFilter !== 'Semua') && (
                    <button
                      type="button"
                      onClick={() => {
                        setLocationTabSearchQuery('');
                        setLocationTabCategoryFilter('Semua');
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 sm:self-auto"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reset Filter</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1 overflow-x-auto pb-0.5 text-xs">
                  <span className="mr-1 shrink-0 font-medium text-slate-400">Kategori:</span>
                  {locCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setLocationTabCategoryFilter(cat)}
                      className={`min-h-[32px] shrink-0 whitespace-nowrap rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                        locationTabCategoryFilter === cat
                          ? 'bg-slate-900 text-white dark:bg-emerald-600 dark:text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Mode 1: Complete Master Table */}
            {locationTabViewMode === 'table' ? (
              filteredRows.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                  Tidak ada lokasi yang cocok dengan filter pencarian.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 font-bold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                        <th scope="col" className="px-3.5 py-3 whitespace-nowrap">
                          Kode
                        </th>
                        <th scope="col" className="px-4 py-3 min-w-[230px]">
                          Nama Lokasi &amp; Deskripsi
                        </th>
                        <th scope="col" className="px-3.5 py-3 min-w-[150px]">
                          Kategori &amp; Status
                        </th>
                        <th scope="col" className="px-3.5 py-3 min-w-[180px]">
                          Gedung &amp; Lantai/Zona
                        </th>
                        <th scope="col" className="px-3.5 py-3 min-w-[180px]">
                          Penanggung Jawab (PIC)
                        </th>
                        <th scope="col" className="px-3.5 py-3 min-w-[150px]">
                          Akses &amp; Kapasitas
                        </th>
                        <th scope="col" className="px-3.5 py-3 min-w-[120px] text-center">
                          Unit &amp; Mutasi
                        </th>
                        <th scope="col" className="px-4 py-3 text-right min-w-[250px]">
                          Aksi &amp; CRUD
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {filteredRows.map((row) => {
                        const isSyntheticHistoryRow = row.id.startsWith('hist-');
                        const isConfirmingDel = tab5ConfirmDeleteId === row.id;
                        const isDeletingRow = tab5DeletingId === row.id;
                        return (
                          <tr
                            key={row.id}
                            className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                          >
                            <td className="px-3.5 py-3 whitespace-nowrap font-mono text-[11px] font-bold tabular-nums text-slate-800 dark:text-slate-200">
                              {row.kode}
                            </td>

                            <td className="px-4 py-3">
                              <div className="font-bold text-slate-900 dark:text-white">
                                {row.nama}
                              </div>
                              <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                                {row.deskripsi}
                              </div>
                            </td>

                            <td className="px-3.5 py-3">
                              <div className="font-semibold text-slate-800 dark:text-slate-200">
                                {row.kategori}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                {row.status}
                              </div>
                            </td>

                            <td className="px-3.5 py-3">
                              <div className="font-semibold text-slate-800 dark:text-slate-200">
                                {row.gedung}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {row.lantaiZona}
                              </div>
                            </td>

                            <td className="px-3.5 py-3">
                              <div className="flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200">
                                <User className="h-3 w-3 shrink-0 text-slate-400" />
                                <span>{row.pic}</span>
                              </div>
                              <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                <Phone className="h-3 w-3 shrink-0 text-slate-400" />
                                <span className="font-mono">{row.kontak}</span>
                              </div>
                            </td>

                            <td className="px-3.5 py-3">
                              <div className="flex items-center gap-1 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                                <Shield className="h-3 w-3 shrink-0 text-slate-400" />
                                <span>{row.akses}</span>
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                {row.kapasitas}
                              </div>
                            </td>

                            <td className="px-3.5 py-3 text-center">
                              <div className="flex flex-col items-center gap-0.5">
                                <span className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                                  {row.currentItems} unit
                                </span>
                                <span className="font-mono text-[11px] tabular-nums text-emerald-600 dark:text-emerald-400">
                                  {row.totalMutasi} mutasi
                                </span>
                              </div>
                            </td>

                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleStartMutationToLocation(row.nama, row.pic)}
                                  className="inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                >
                                  <ArrowLeftRight className="h-3 w-3" />
                                  <span>Mutasi</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFilterDestination(row.nama);
                                    setSearchQuery('');
                                    setActiveTab('history');
                                  }}
                                  className="inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                  title="Lihat riwayat transaksi ke lokasi ini"
                                >
                                  <FileText className="h-3 w-3 text-slate-400" />
                                  <span>Riwayat</span>
                                </button>

                                {!isSyntheticHistoryRow && canEditLocation && (
                                  <button
                                    type="button"
                                    onClick={() => openLocationModalEdit(row)}
                                    className="inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                    title="Edit data lokasi"
                                  >
                                    <Pencil className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                                  </button>
                                )}

                                {!isSyntheticHistoryRow && canDeleteLocation && (
                                  isConfirmingDel ? (
                                    <div className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-1.5 py-0.5 dark:border-red-900 dark:bg-red-950/60">
                                      <button
                                        type="button"
                                        disabled={isDeletingRow}
                                        onClick={() => handleTab5DeleteLocation(row)}
                                        className="rounded px-1.5 py-0.5 text-[11px] font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:text-red-300 dark:hover:bg-red-900/50"
                                      >
                                        {isDeletingRow ? '...' : 'Hapus'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isDeletingRow}
                                        onClick={() => setTab5ConfirmDeleteId(null)}
                                        className="rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
                                      >
                                        Batal
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setTab5ConfirmDeleteId(row.id)}
                                      className="inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap rounded-lg border border-red-200 bg-white px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/40"
                                      title="Hapus lokasi dari master"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  )
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : (
              /* Mode 2: Matriks Kartu (Historical Movement Matrix) */
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {locationMatrix.length === 0 ? (
                  <div className="col-span-full py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                    Belum ada data mutasi lokasi tercatat.
                  </div>
                ) : (
                  locationMatrix.map(([locName, data]) => (
                    <article
                      key={locName}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                            <MapPin className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            <span>{locName}</span>
                          </h3>
                          <span className="font-mono text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {data.totalItems} mutasi
                          </span>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono tabular-nums">
                            Terakhir: {formatMovementTimestamp(data.lastMoved)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{Array.from(data.categories).join(', ')}</span>
                        </div>

                        <div className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-700 dark:border-slate-800 dark:text-slate-300">
                          <span className="block text-[11px] text-slate-400">
                            Aset Terkait ({data.itemsList.length})
                          </span>
                          <p className="mt-1 leading-relaxed">
                            {data.itemsList.slice(0, 5).join(' · ')}
                            {data.itemsList.length > 5
                              ? ` · +${data.itemsList.length - 5} lainnya`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => {
                            setFilterDestination(locName);
                            setSearchQuery('');
                            setActiveTab('history');
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                        >
                          <span>Lihat Transaksi Lokasi</span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleStartMutationToLocation(locName)}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          <ArrowLeftRight className="h-3 w-3" />
                          <span>Mutasi</span>
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </div>
            )}
          </section>
        );
      })()}

      {/* TAB 6: KELOLA IZIN USER (PER KATEGORI & GLOBAL) */}
      {activeTab === 'admin-items' && isAdminOrMainAdmin && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="space-y-4 border-b border-slate-200 p-5 dark:border-slate-800 sm:p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Pengaturan Izin Mutasi User per Kategori &amp; Unit
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Pilih barang atau kategori mana saja yang diizinkan untuk diperbarui pergerakannya oleh regular user.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={bulkToggling || adminFilteredItems.length === 0}
                  onClick={() =>
                    handleBulkToggleItemsPermission(
                      adminFilteredItems,
                      true,
                      adminCategoryFilters.length === 0
                        ? 'semua kategori'
                        : adminCategoryFilters.length === 1
                          ? `kategori ${getCategoryDisplayName(adminCategoryFilters[0])}`
                          : `${adminCategoryFilters.length} kategori terpilih`,
                    )
                  }
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  <span>
                    {adminCategoryFilters.length === 0
                      ? 'Izinkan Semua'
                      : adminCategoryFilters.length === 1
                        ? `Izinkan ${getCategoryDisplayName(adminCategoryFilters[0])}`
                        : `Izinkan (${adminCategoryFilters.length} Kategori)`}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={bulkToggling || adminFilteredItems.length === 0}
                  onClick={() =>
                    handleBulkToggleItemsPermission(
                      adminFilteredItems,
                      false,
                      adminCategoryFilters.length === 0
                        ? 'semua kategori'
                        : adminCategoryFilters.length === 1
                          ? `kategori ${getCategoryDisplayName(adminCategoryFilters[0])}`
                          : `${adminCategoryFilters.length} kategori terpilih`,
                    )
                  }
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>
                    {adminCategoryFilters.length === 0
                      ? 'Kunci Semua'
                      : adminCategoryFilters.length === 1
                        ? `Kunci ${getCategoryDisplayName(adminCategoryFilters[0])}`
                        : `Kunci (${adminCategoryFilters.length} Kategori)`}
                  </span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setAdminCategoryFilters([])}
                  className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    adminCategoryFilters.length === 0
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-600 dark:bg-emerald-600'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>Semua</span>
                  <span className="font-mono text-[11px] tabular-nums opacity-75">
                    {items.length}
                  </span>
                </button>
                {allCategoryBuckets.map((b) => {
                  const isActive = adminCategoryFilters.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() =>
                        setAdminCategoryFilters((prev) =>
                          prev.includes(b.id)
                            ? prev.filter((id) => id !== b.id)
                            : [...prev, b.id],
                        )
                      }
                      className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-600 dark:bg-emerald-600'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span
                        className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                          isActive
                            ? 'border-white/80 bg-white text-slate-900 dark:text-emerald-700'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {isActive && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                      </span>
                      <span>{b.shortTitle}</span>
                      <span className="font-mono text-[11px] tabular-nums opacity-75">
                        {b.unlockedCount}/{b.items.length}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="relative sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={adminSearchQuery}
                  onChange={(e) => setAdminSearchQuery(e.target.value)}
                  placeholder="Cari unit..."
                  className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-slate-50 pl-8.5 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  <th className="px-4 py-3">Nama Barang &amp; Model</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3">Kode / SN</th>
                  <th className="px-4 py-3">Pengguna &amp; Lokasi</th>
                  <th className="px-4 py-3">Izin User Update</th>
                  <th className="px-4 py-3 text-right">Aksi Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                {adminFilteredItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-12 text-center text-slate-500 dark:text-slate-400"
                    >
                      Tidak ada master barang pada filter kategori ini.
                    </td>
                  </tr>
                ) : (
                  adminFilteredItems.map((it) => {
                    const isAllowed = Boolean(it.allowedForUserMovement);
                    const catId = itemCategoryMap.get(it.id) ?? UNCATEGORIZED_ID;
                    const catLabel = getCategoryDisplayName(catId);
                    return (
                      <tr
                        key={it.id}
                        className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {it.namaBarang}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {it.modelBarang}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 font-medium text-slate-700 dark:text-slate-300">
                          {catLabel}
                        </td>

                        <td className="px-4 py-3.5 font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-300">
                          {getDisplayKodeBarang(it) || it.snBarang}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="font-extrabold text-slate-900 dark:text-white">
                            {it.pengguna || 'Belum Ditugaskan'}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            Lokasi: {resolveItemCurrentLocation(it)}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                              isAllowed
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {isAllowed ? (
                              <Unlock className="h-3.5 w-3.5" />
                            ) : (
                              <Lock className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {isAllowed ? 'Diizinkan User' : 'Dikunci Admin'}
                            </span>
                          </span>
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            disabled={togglingItemId === it.id || bulkToggling}
                            onClick={() => handleToggleItemUserMovementPermission(it)}
                            className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                              isAllowed
                                ? 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300 dark:hover:bg-amber-950'
                                : 'bg-emerald-600 text-white hover:bg-emerald-700'
                            }`}
                          >
                            {togglingItemId === it.id ? (
                              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                            ) : isAllowed ? (
                              <Lock className="h-3.5 w-3.5" />
                            ) : (
                              <Unlock className="h-3.5 w-3.5" />
                            )}
                            <span>{isAllowed ? 'Kunci Akses' : 'Izinkan User'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* MODAL 1: LIGHTBOX PREVIEW FOTO */}
      {previewPhotoUrl &&
        (() => {
          const modalNode = (
            <div
              className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
              onClick={() => setPreviewPhotoUrl(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative w-full max-w-3xl overflow-hidden rounded-xl border border-slate-700 bg-slate-900 p-4 shadow-2xl"
              >
            <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <ImageIcon className="h-4 w-4 text-emerald-400" />
                <span>Bukti Foto Fisik Aset</span>
              </h3>
              <button
                type="button"
                onClick={() => setPreviewPhotoUrl(null)}
                aria-label="Tutup pratinjau foto"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex max-h-[75vh] items-center justify-center">
              <img
                src={previewPhotoUrl}
                alt="Preview Bukti Fisik"
                referrerPolicy="no-referrer"
                className="max-h-[70vh] rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
          );
          return typeof document !== 'undefined'
            ? createPortal(modalNode, document.body)
            : modalNode;
        })()}

      {/* MODAL 2: DETAIL TRANSAKSI */}
      {inspectRecord &&
        (() => {
          const modalNode = (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
              onClick={() => setInspectRecord(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-xl space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
              >
            <div className="flex items-start justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <span className="font-mono text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {inspectRecord.nomorReferensi || 'REF-MOV'}
                </span>
                <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                  Detail Transaksi Pergerakan
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectRecord(null)}
                aria-label="Tutup detail"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <dt className="text-slate-400">Nama Barang</dt>
                <dd className="mt-0.5 font-bold text-slate-900 dark:text-white">
                  {inspectRecord.namaBarang}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Kategori</dt>
                <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                  {getCategoryDisplayName(getCategoryIdForMovement(inspectRecord))}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Pengguna Aset (Custodian)</dt>
                <dd className="mt-0.5 font-extrabold text-emerald-600 dark:text-emerald-400">
                  {inspectRecord.penggunaBarang || itemByIdMap.get(inspectRecord.itemId)?.pengguna || 'Belum Ditugaskan'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Tipe Mutasi</dt>
                <dd className="mt-0.5 font-semibold text-emerald-600 dark:text-emerald-400">
                  {inspectRecord.tipeMutasi || 'Transfer / Relokasi'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Waktu</dt>
                <dd className="mt-0.5 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {formatMovementTimestamp(inspectRecord.kapan)}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-400">Rute Pergerakan</dt>
                <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                  {inspectRecord.lokasiAsal || 'Gudang Utama'} → {inspectRecord.dimana}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Petugas Pelapor</dt>
                <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                  {inspectRecord.siapa}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Penerima</dt>
                <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                  {inspectRecord.penerima || '—'}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-400">Kondisi Fisik</dt>
                <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                  {inspectRecord.kondisiBarang || 'Baik / Siap Pakai'}
                </dd>
              </div>
              {inspectRecord.fotoBukti && (
                <div className="col-span-2">
                  <dt className="text-slate-400">Bukti Foto</dt>
                  <dd className="mt-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewPhotoUrl(inspectRecord.fotoBukti)}
                      className="h-24 w-24 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700"
                    >
                      <img
                        src={inspectRecord.fotoBukti}
                        alt="Bukti transaksi"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  </dd>
                </div>
              )}
              {inspectRecord.keterangan && (
                <div className="col-span-2">
                  <dt className="text-slate-400">Keterangan Tambahan</dt>
                  <dd className="mt-1 rounded-lg border border-slate-200 bg-slate-50 p-3 italic text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                    “{inspectRecord.keterangan}”
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              {mc.movementAllowBastPrint && (
                <button
                  type="button"
                  onClick={() => {
                    const rec = inspectRecord;
                    setInspectRecord(null);
                    setBastModalRecord(rec);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Cetak BAST Resmi</span>
                </button>
              )}
            </div>
          </div>
        </div>
          );
          return typeof document !== 'undefined'
            ? createPortal(modalNode, document.body)
            : modalNode;
        })()}

      {/* MODAL 3: CETAK BAST */}
      {bastModalRecord &&
        (() => {
          const modalNode = (
            <div
              className="bast-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs print:static print:bg-white print:p-0"
              onClick={() => setBastModalRecord(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bast-modal-card w-full max-w-2xl space-y-6 rounded-xl border border-slate-200 bg-white p-8 shadow-2xl print:w-full print:max-w-none print:border-none print:shadow-none dark:border-slate-800 dark:bg-slate-900"
              >
            <div className="no-print flex items-center justify-between border-b border-slate-200 pb-4 print:hidden dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Printer className="h-5 w-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Berita Acara Serah Terima (BAST) Aset
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintBast}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Cetak Dokumen</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBastModalRecord(null)}
                  aria-label="Tutup modal BAST"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="space-y-6 uppercase text-slate-800 print:text-black dark:text-slate-100">
              <div className="border-b-2 border-slate-900 pb-4 text-center dark:border-slate-100">
                <h2 className="text-lg font-bold tracking-wide">
                  BERITA ACARA SERAH TERIMA (BAST)
                </h2>
                <p className="mt-1 font-mono text-xs tabular-nums text-slate-500">
                  Nomor Referensi: {bastModalRecord.nomorReferensi || 'BAST-001'}
                </p>
              </div>

              <p className="text-xs leading-relaxed">
                Pada hari ini, tanggal tersebut di bawah ini, telah dilakukan penyerahan dan pergerakan aset inventaris perusahaan dengan rincian sebagai berikut:
              </p>

              <dl className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-700 dark:bg-slate-800/40">
                <div>
                  <dt className="text-slate-400">Nama Barang</dt>
                  <dd className="mt-0.5 text-sm font-bold">{bastModalRecord.namaBarang}</dd>
                </div>
                <div>
                  <dt className="text-slate-400">Kategori &amp; Serial Number</dt>
                  <dd className="mt-0.5 font-mono font-semibold tabular-nums">
                    {getCategoryDisplayName(getCategoryIdForMovement(bastModalRecord))} ·{' '}
                    {bastModalRecord.kodeBarang || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Tipe Mutasi</dt>
                  <dd className="mt-0.5 font-semibold">
                    {bastModalRecord.tipeMutasi || 'Transfer / Relokasi'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Waktu Mutasi</dt>
                  <dd className="mt-0.5 font-mono tabular-nums">
                    {formatMovementTimestamp(bastModalRecord.kapan)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Lokasi Asal</dt>
                  <dd className="mt-0.5">{bastModalRecord.lokasiAsal || 'Gudang Utama'}</dd>
                </div>
                <div>
                  <dt className="text-slate-400">Lokasi Tujuan</dt>
                  <dd className="mt-0.5 font-bold text-emerald-600 dark:text-emerald-400">
                    {bastModalRecord.dimana}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-slate-400">Kondisi Fisik Saat Serah Terima</dt>
                  <dd className="mt-0.5 font-semibold">
                    {bastModalRecord.kondisiBarang || 'Baik / Siap Pakai'}
                  </dd>
                </div>
              </dl>

              {bastModalRecord.fotoBukti && (
                <div className="space-y-1.5">
                  <span className="block text-xs text-slate-400">
                    Dokumentasi Foto Fisik:
                  </span>
                  <div className="h-36 w-36 overflow-hidden rounded-lg border border-slate-300 dark:border-slate-700">
                    <img
                      src={bastModalRecord.fotoBukti}
                      alt="Bukti BAST"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs">
                <div className="space-y-12">
                  <div>
                    <span className="block text-slate-500">
                      Yang Menyerahkan (Petugas)
                    </span>
                    <strong className="mt-1 block font-semibold">
                      {bastModalRecord.siapa}
                    </strong>
                  </div>
                  <div className="mx-auto w-3/4 border-b border-slate-400" />
                </div>

                <div className="space-y-12">
                  <div>
                    <span className="block text-slate-500">Penerima Barang</span>
                    <strong className="mt-1 block font-semibold">
                      {bastModalRecord.penerima || '(...................................)'}
                    </strong>
                  </div>
                  <div className="mx-auto w-3/4 border-b border-slate-400" />
                </div>
              </div>
            </div>
          </div>
        </div>
          );
          return typeof document !== 'undefined'
            ? createPortal(modalNode, document.body)
            : modalNode;
        })()}

      {/* MODAL 4: KONFIRMASI HAPUS PERGERAKAN */}
      {deleteConfirmId &&
        (() => {
          const modalNode = (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
              onClick={() => {
                if (!isDeleting) setDeleteConfirmId(null);
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
              >
            <div className="flex items-center gap-3 text-red-600">
              <div className="rounded-lg bg-red-50 p-2.5 dark:bg-red-950/60">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Hapus Catatan Mutasi?
                </h3>
                <span className="text-[11px] text-slate-500">
                  Tindakan ini tidak dapat dibatalkan
                </span>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Catatan mutasi ini akan dihapus secara permanen dari riwayat logistik aplikasi.
            </p>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteConfirmId(null)}
                className="min-h-[36px] rounded-lg px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50"
              >
                {isDeleting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
          );
          return typeof document !== 'undefined'
            ? createPortal(modalNode, document.body)
            : modalNode;
        })()}

      {/* CAMERA CAPTURE MODAL */}
      <CameraCaptureModal
        open={cameraModalOpen}
        remainingSlots={1}
        onClose={() => setCameraModalOpen(false)}
        processImage={(blob) =>
          compressImageToDataUrl(blob, {
            maxDataUrlChars: 350000,
            initialMaxDim: 1440,
          })
        }
        onPhotoAccepted={(dataUrl) => {
          setFotoBukti(dataUrl);
          setCameraModalOpen(false);
          notifySuccess(
            'Foto Berhasil',
            'Foto bukti fisik berhasil diambil dari kamera.',
          );
        }}
        onTriggerNativeCamera={() => {
          fileInputRef.current?.click();
        }}
      />

      {/* QUICK LOCATION TABLE MODAL */}
      <QuickLocationTableModal
        isOpen={isLocationTableModalOpen}
        onClose={() => {
          setIsLocationTableModalOpen(false);
          setLocationModalEditingRecord(null);
          setLocationModalOpenAdd(false);
        }}
        locations={masterLocations}
        selectedLocationName={dimana}
        onSelectLocation={handleSelectLocation}
        ownerId={user?.uid || ''}
        canCreate={canCreateLocation}
        canEdit={canEditLocation}
        canDelete={canDeleteLocation}
        initialEditingLocation={locationModalEditingRecord}
        initialOpenAddForm={locationModalOpenAdd}
        notifySuccess={notifySuccess}
        notifyError={notifyError}
      />
    </div>
  );
};
