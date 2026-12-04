import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Barcode,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  CopyPlus,
  CreditCard,
  Globe,
  History,
  ImagePlus,
  Layers,
  Loader2,
  Lock,
  MapPin,
  Package,
  Plus,
  QrCode,
  Radio,
  RotateCcw,
  Search,
  Sliders,
  Sparkles,
  Star,
  SwitchCamera,
  Tag,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import {
  checkIpAddressExistsInDatabase,
  checkRadioIdExistsInDatabase,
  checkSerialNumberExistsInDatabase,
  checkSimCardExistsInDatabase,
  getNextSequentialKodeBarangFromDatabase,
  normalizeIpKey,
  normalizeRadioIdKey,
  normalizeSimKey,
  type DuplicateIpMatch,
  type DuplicateRadioIdMatch,
  type DuplicateSerialMatch,
  type DuplicateSimMatch,
} from '../lib/firebase';
import {
  DEFAULT_STATUS_DEFINITIONS,
  FIELD_LIMITS,
  getDisplayKodeBarang,
  isDigunakanStatus,
  isStatusTersediaOrStandby,
  isStatusWithReplacement,
  requiresStatusDescription,
  shouldClearStatusDescription,
  type CategoryCustomFieldDefinition,
  type InventoryFormInput,
  type InventoryItem,
  type InventoryStatus,
} from '../types/inventory';
import { getEffectiveCategorySchema } from '../utils/categorySchemaConfig';
import {
  computeNextSequentialKodeBarang,
  getDeviceCategoryById,
  matchItemToDeviceCategory,
  requiresIdRadioForCategory,
  requiresNetworkSimForCategory,
  resolveKodeBarangPrefix,
  type DeviceCategoryId,
} from '../utils/deviceCatalog';
import {
  compressImageToDataUrl,
  getItemImages,
  loadPresetImageAsDataUrl,
} from '../utils/imageUtils';
import {
  DEFAULT_APP_MENU_CONTROLS,
  type AppMenuControlsConfig,
} from '../utils/appMenuControls';
import { AssetImage } from './AssetImage';
import { CameraCaptureModal } from './CameraCaptureModal';
import { useCategoryDefinitions } from './CategoryContext';
import { useNotification } from './NotificationProvider';
import { BarcodeImage } from './BarcodeImage';
import { QrCodeImage } from './QrCodeImage';
import { resolveStatusMeta, useStatusDefinitions } from './StatusIndicator';
import {
  handleTitleCaseCompositionEnd,
  handleTitleCaseInput,
  toTitleCase,
} from '../utils/textCase';

export interface InventoryModelTemplate {
  namaBarang: string;
  modelBarang: string;
  gambarList?: string[];
  statusBarang?: InventoryStatus;
  isCategoryPreset?: boolean;
  categoryId?: DeviceCategoryId;
}

export interface InventoryFormContentProps {
  variant?: 'modal' | 'page';
  idPrefix?: string;
  active?: boolean;
  editingItem?: InventoryItem | null;
  templateItem?: InventoryModelTemplate | null;
  existingItems: InventoryItem[];
  isAdmin?: boolean;
  canCreate?: boolean;
  canEdit?: boolean;
  allowedCategoryIds?: string[];
  appMenuControls?: AppMenuControlsConfig;
  hideCategoryQuickPicker?: boolean;
  onSelectCategory?: (categoryId: DeviceCategoryId) => void;
  onClose?: () => void;
  onSubmit: (
    data: InventoryFormInput,
    meta?: { keepAddingSameModel?: boolean },
  ) => Promise<void>;
}

interface InventoryFormModalProps {
  open: boolean;
  editingItem: InventoryItem | null;
  templateItem?: InventoryModelTemplate | null;
  existingItems: InventoryItem[];
  isAdmin?: boolean;
  canCreate?: boolean;
  canEdit?: boolean;
  allowedCategoryIds?: string[];
  appMenuControls?: AppMenuControlsConfig;
  onClose: () => void;
  onSubmit: (
    data: InventoryFormInput,
    meta?: { keepAddingSameModel?: boolean },
  ) => Promise<void>;
}

const NEW_ITEM_DRAFT_STORAGE_KEY = 'inventa_new_item_draft_v1';

function getLocalTodayDateTime(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const h = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${h}:${min}`;
}

function normalizeLoadedTanggal(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || !FIELD_LIMITS.tanggalPattern.test(trimmed)) {
    return getLocalTodayDateTime();
  }
  if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(trimmed)) {
    return `${trimmed} 00:00`;
  }
  return trimmed.replace('T', ' ');
}

function normalizeSerialKey(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function buildCatalogKey(nama: string, model: string): string {
  return `${nama.trim().replace(/\s+/g, ' ').toLowerCase()}:::${model.trim().replace(/\s+/g, ' ').toLowerCase()}`;
}

function sanitizeIPv4Input(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '').replace(/\.{2,}/g, '.').replace(/^\./, '');
  const parts = cleaned.split('.');
  if (parts.length > 4) {
    return parts.slice(0, 4).join('.');
  }
  return parts.map((part) => part.slice(0, 3)).join('.');
}

function validateIPv4(value: string): { valid: boolean; error: string | null } {
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: true, error: null };
  }
  const octets = trimmed.split('.');
  if (octets.length !== 4 || octets.some((o) => o.length === 0)) {
    return {
      valid: false,
      error: 'Masukkan 4 oktet angka yang dipisahkan titik (contoh: 192.168.1.100).',
    };
  }
  for (let i = 0; i < octets.length; i++) {
    const part = octets[i];
    if (!/^\d{1,3}$/.test(part)) {
      return {
        valid: false,
        error: `Oktet ke-${i + 1} harus berupa angka 0–255.`,
      };
    }
    if (part.length > 1 && part.startsWith('0')) {
      return {
        valid: false,
        error: `Oktet ke-${i + 1} (${part}) tidak boleh diawali angka 0.`,
      };
    }
    const num = Number(part);
    if (num < 0 || num > 255) {
      return {
        valid: false,
        error: `Oktet ke-${i + 1} (${part}) harus bernilai antara 0–255.`,
      };
    }
  }
  return { valid: true, error: null };
}

function clearNewItemDraft() {
  try {
    sessionStorage.removeItem(NEW_ITEM_DRAFT_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function InventoryFormContent({
  variant = 'modal',
  idPrefix = '',
  active = true,
  editingItem = null,
  templateItem = null,
  existingItems,
  isAdmin,
  canCreate = true,
  canEdit = true,
  allowedCategoryIds,
  appMenuControls,
  hideCategoryQuickPicker = false,
  onSelectCategory,
  onClose,
  onSubmit,
}: InventoryFormContentProps) {
  const controls = appMenuControls ?? DEFAULT_APP_MENU_CONTROLS;
  const { notifyError, notifySuccess, notifyWarning } = useNotification();
  const { statuses: statusRecords } = useStatusDefinitions();
  const [selectedDeviceCategoryId, setSelectedDeviceCategoryId] =
    useState<DeviceCategoryId | null>(null);
  const { activeCategories, records: categories, categorySchemas } = useCategoryDefinitions();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const modelInputRef = useRef<HTMLInputElement>(null);
  const kodeBarangInputRef = useRef<HTMLInputElement>(null);
  const ipAddressInputRef = useRef<HTMLInputElement>(null);
  const noSimCardInputRef = useRef<HTMLInputElement>(null);
  const snInputRef = useRef<HTMLInputElement>(null);
  const idRadioInputRef = useRef<HTMLInputElement>(null);
  const photoSectionRef = useRef<HTMLDivElement>(null);
  const formScrollRef = useRef<HTMLFormElement>(null);
  const skipNextTemplateResetRef = useRef(false);
  const submittingRef = useRef(false);
  const activeRef = useRef(active);
  activeRef.current = active;
  const kodeCheckSeqRef = useRef(0);
  const snCheckSeqRef = useRef(0);
  const lastWarnedDuplicateKeyRef = useRef('');
  const latestSnKeyRef = useRef('');
  const submittedSnKeyRef = useRef('');
  const radioIdCheckSeqRef = useRef(0);
  const lastWarnedDuplicateRadioIdKeyRef = useRef('');
  const latestRadioIdKeyRef = useRef('');
  const submittedRadioIdKeyRef = useRef('');
  const ipCheckSeqRef = useRef(0);
  const lastWarnedDuplicateIpKeyRef = useRef('');
  const latestIpKeyRef = useRef('');
  const submittedIpKeyRef = useRef('');
  const simCheckSeqRef = useRef(0);
  const lastWarnedDuplicateSimKeyRef = useRef('');
  const latestSimKeyRef = useRef('');
  const submittedSimKeyRef = useRef('');
  const focusTimerRef = useRef<number | null>(null);

  const scheduleFocus = (fn: () => void, delayMs: number) => {
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current);
    }
    focusTimerRef.current = window.setTimeout(() => {
      focusTimerRef.current = null;
      if (activeRef.current) {
        fn();
      }
    }, delayMs);
  };

  useEffect(() => {
    return () => {
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
    };
  }, []);

  const [cameraModalOpen, setCameraModalOpen] = useState(false);

  const activeStatusOptions = useMemo(() => {
    const base =
      statusRecords.length > 0
        ? [...statusRecords]
            .filter((s) => s.aktif)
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
    if (unique.length === 0) {
      for (const def of DEFAULT_STATUS_DEFINITIONS) {
        unique.push(def.namaStatus);
      }
    }
    return unique;
  }, [statusRecords]);

  const defaultStatusName = useMemo(() => {
    if (activeStatusOptions.includes('Tersedia')) return 'Tersedia';
    return activeStatusOptions[0] ?? 'Tersedia';
  }, [activeStatusOptions]);

  const [entryMode, setEntryMode] = useState<'new' | 'existing'>('new');
  const [selectedTemplateKey, setSelectedTemplateKey] = useState('');
  const [templateSearch, setTemplateSearch] = useState('');
  const [keepAddingSameModel, setKeepAddingSameModel] = useState(false);

  const [namaBarang, setNamaBarang] = useState('');
  const [modelBarang, setModelBarang] = useState('');
  const [kodeBarang, setKodeBarang] = useState('');
  const [kodeBarangTouched, setKodeBarangTouched] = useState(false);
  const [kodeBarangShakeTick, setKodeBarangShakeTick] = useState(0);
  const [ipAddress, setIpAddress] = useState('');
  const [ipAddressTouched, setIpAddressTouched] = useState(false);
  const [ipAddressShakeTick, setIpAddressShakeTick] = useState(0);
  const [dbDuplicateIpItem, setDbDuplicateIpItem] =
    useState<DuplicateIpMatch | null>(null);
  const [checkingDbIp, setCheckingDbIp] = useState(false);
  const [dbVerifiedIpKey, setDbVerifiedIpKey] = useState('');
  const [noSimCard, setNoSimCard] = useState('');
  const [noSimCardTouched, setNoSimCardTouched] = useState(false);
  const [noSimCardShakeTick, setNoSimCardShakeTick] = useState(0);
  const [dbDuplicateSimItem, setDbDuplicateSimItem] =
    useState<DuplicateSimMatch | null>(null);
  const [checkingDbSim, setCheckingDbSim] = useState(false);
  const [dbVerifiedSimKey, setDbVerifiedSimKey] = useState('');
  const [idRadio, setIdRadio] = useState('');
  const [snBarang, setSnBarang] = useState('');
  const [snTouched, setSnTouched] = useState(false);
  const [snShakeTick, setSnShakeTick] = useState(0);
  const [dbDuplicateSnItem, setDbDuplicateSnItem] =
    useState<DuplicateSerialMatch | null>(null);
  const [checkingDbSn, setCheckingDbSn] = useState(false);
  const [dbVerifiedSnKey, setDbVerifiedSnKey] = useState('');
  const [idRadioTouched, setIdRadioTouched] = useState(false);
  const [idRadioShakeTick, setIdRadioShakeTick] = useState(0);
  const [dbDuplicateRadioIdItem, setDbDuplicateRadioIdItem] =
    useState<DuplicateRadioIdMatch | null>(null);
  const [checkingDbRadioId, setCheckingDbRadioId] = useState(false);
  const [dbVerifiedRadioIdKey, setDbVerifiedRadioIdKey] = useState('');
  const [photoTouched, setPhotoTouched] = useState(false);
  const [photoShakeTick, setPhotoShakeTick] = useState(0);
  const [pengguna, setPengguna] = useState('');
  const [lokasiBarang, setLokasiBarang] = useState('');
  const [customAttributes, setCustomAttributes] = useState<Record<string, unknown>>({});
  const [customFieldTouched, setCustomFieldTouched] = useState<Record<string, boolean>>({});
  const [gambarList, setGambarList] = useState<string[]>([]);
  const [confirmingClearPhotos, setConfirmingClearPhotos] = useState(false);
  const [qrcode, setQrcode] = useState('');
  const [qrManuallyEdited, setQrManuallyEdited] = useState(false);
  const [labelCodeMode, setLabelCodeMode] = useState<'qr' | 'barcode'>('qr');
  const [tanggal, setTanggal] = useState(() => getLocalTodayDateTime());
  const [tanggalAutoSync, setTanggalAutoSync] = useState(true);
  const [statusBarang, setStatusBarang] =
    useState<InventoryStatus>(defaultStatusName);
  const [statusTouched, setStatusTouched] = useState(false);
  const [keterangan, setKeterangan] = useState('');
  const [keteranganTouched, setKeteranganTouched] = useState(false);
  const [penggantiAda, setPenggantiAda] = useState(false);
  const [snPengganti, setSnPengganti] = useState('');
  const [snPenggantiSearch, setSnPenggantiSearch] = useState('');
  const [snPenggantiDropdownOpen, setSnPenggantiDropdownOpen] = useState(false);
  const [snPenggantiTouched, setSnPenggantiTouched] = useState(false);
  const snPenggantiDropdownRef = useRef<HTMLDivElement>(null);

  const availableReplacementCandidates = useMemo(() => {
    if (!existingItems || existingItems.length === 0) return [];
    const currentNama = namaBarang.trim().toLowerCase();
    const currentCatId = selectedDeviceCategoryId;

    return existingItems.filter((cand) => {
      if (editingItem && cand.id === editingItem.id) return false;
      if (
        editingItem &&
        cand.snBarang.trim().toLowerCase() === editingItem.snBarang.trim().toLowerCase()
      ) {
        return false;
      }
      if (currentCatId) {
        const candCatId = matchItemToDeviceCategory(cand, activeCategories);
        if (candCatId && candCatId.toLowerCase() !== currentCatId.toLowerCase()) {
          return false;
        }
      } else if (currentNama) {
        const candNama = cand.namaBarang.trim().toLowerCase();
        if (
          candNama !== currentNama &&
          !candNama.includes(currentNama) &&
          !currentNama.includes(candNama)
        ) {
          return false;
        }
      }
      const s = (cand.statusBarang || '').trim().toLowerCase();
      return s.includes('tersedia') || s.includes('standby');
    });
  }, [existingItems, editingItem, namaBarang, selectedDeviceCategoryId, activeCategories]);

  const filteredReplacementCandidates = useMemo(() => {
    const q = snPenggantiSearch.trim().toLowerCase();
    if (!q) return availableReplacementCandidates;
    return availableReplacementCandidates.filter((cand) => {
      return (
        cand.snBarang.toLowerCase().includes(q) ||
        cand.namaBarang.toLowerCase().includes(q) ||
        (cand.modelBarang && cand.modelBarang.toLowerCase().includes(q)) ||
        (cand.lokasiBarang && cand.lokasiBarang.toLowerCase().includes(q))
      );
    });
  }, [availableReplacementCandidates, snPenggantiSearch]);

  const selectedReplacementCandidate = useMemo(() => {
    if (!snPengganti.trim()) return null;
    return (
      availableReplacementCandidates.find(
        (c) => c.snBarang.trim().toLowerCase() === snPengganti.trim().toLowerCase(),
      ) || null
    );
  }, [availableReplacementCandidates, snPengganti]);

  const [modelSuggestionsOpen, setModelSuggestionsOpen] = useState(false);
  const [modelSearchQuery, setModelSearchQuery] = useState('');
  const modelDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!snPenggantiDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        snPenggantiDropdownRef.current &&
        !snPenggantiDropdownRef.current.contains(e.target as Node)
      ) {
        setSnPenggantiDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [snPenggantiDropdownOpen]);

  useEffect(() => {
    if (!modelSuggestionsOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        modelDropdownRef.current &&
        !modelDropdownRef.current.contains(e.target as Node)
      ) {
        setModelSuggestionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [modelSuggestionsOpen]);

  const formStatusOptions = useMemo(() => {
    const list = [...activeStatusOptions];
    const current = editingItem?.statusBarang?.trim() || statusBarang.trim();
    if (
      current &&
      !list.some((s) => s.toLowerCase() === current.toLowerCase())
    ) {
      list.push(current);
    }
    return list;
  }, [activeStatusOptions, editingItem?.statusBarang, statusBarang]);

  const [submitting, setSubmitting] = useState(false);
  const [loadingNextKode, setLoadingNextKode] = useState(false);
  const [kodeRefreshTick, setKodeRefreshTick] = useState(0);
  const [loadingPresetPhoto, setLoadingPresetPhoto] = useState(false);
  const [processingProgress, setProcessingProgress] = useState<string | null>(null);
  const [isDraggingImages, setIsDraggingImages] = useState(false);
  const processingImage = processingProgress !== null || loadingPresetPhoto;

  const selectableCategories = useMemo(() => {
    if (editingItem || !allowedCategoryIds) return activeCategories;
    const allowedSet = new Set(allowedCategoryIds);
    return activeCategories.filter((c) => allowedSet.has(c.id));
  }, [activeCategories, allowedCategoryIds, editingItem]);

  const activeDeviceCategory = useMemo(
    () =>
      selectedDeviceCategoryId
        ? getDeviceCategoryById(selectedDeviceCategoryId, activeCategories)
        : null,
    [selectedDeviceCategoryId, activeCategories],
  );

  const selectedCategoryRecord = useMemo(
    () =>
      selectedDeviceCategoryId
        ? categories.find(
            (c) => c.slug.toLowerCase() === selectedDeviceCategoryId.toLowerCase(),
          ) ?? null
        : null,
    [categories, selectedDeviceCategoryId],
  );

  const hasSavedCategorySchema = useMemo(
    () =>
      Boolean(
        selectedDeviceCategoryId &&
          (categorySchemas?.[selectedDeviceCategoryId.toLowerCase()] ||
            selectedCategoryRecord?.customSchema),
      ),
    [selectedDeviceCategoryId, categorySchemas, selectedCategoryRecord],
  );

  const activeCategorySchema = useMemo(() => {
    if (!selectedDeviceCategoryId || !hasSavedCategorySchema) return null;
    return getEffectiveCategorySchema(
      selectedDeviceCategoryId,
      categorySchemas,
      selectedCategoryRecord,
    );
  }, [
    selectedDeviceCategoryId,
    hasSavedCategorySchema,
    categorySchemas,
    selectedCategoryRecord,
  ]);

  const stdFields = activeCategorySchema?.standardFields ?? null;

  const buildDefaultCustomAttributesForCat = (
    catId: string | null,
  ): Record<string, unknown> => {
    if (!catId) return {};
    const rec =
      categories.find((c) => c.slug.toLowerCase() === catId.toLowerCase()) ??
      null;
    if (!categorySchemas?.[catId.toLowerCase()] && !rec?.customSchema) {
      return {};
    }
    const schema = getEffectiveCategorySchema(catId, categorySchemas, rec);
    const defaults: Record<string, unknown> = {};
    for (const f of schema.customFields) {
      if (f.defaultValue !== undefined) {
        defaults[f.id] = f.defaultValue;
      }
    }
    return defaults;
  };

  const kodePrefix = useMemo(() => {
    if (stdFields) {
      if (!stdFields.kodeBarang.enabled) return '';
      if (stdFields.kodeBarang.prefixOverride?.trim()) {
        return stdFields.kodeBarang.prefixOverride.trim();
      }
    }
    return resolveKodeBarangPrefix(
      {
        selectedCategoryId: selectedDeviceCategoryId,
        namaBarang,
        modelBarang,
        qrcode,
      },
      activeCategories,
    );
  }, [stdFields, selectedDeviceCategoryId, namaBarang, modelBarang, qrcode, activeCategories]);

  const needsKodeBarang = Boolean(kodePrefix);
  const isTersediaOrStandbyStatus = useMemo(
    () => isStatusTersediaOrStandby(statusBarang),
    [statusBarang],
  );
  const effectiveNeedsKodeBarang = needsKodeBarang;
  const defaultNeedsNetworkSim = useMemo(
    () =>
      requiresNetworkSimForCategory(
        {
          selectedCategoryId: selectedDeviceCategoryId,
          namaBarang,
          modelBarang,
          qrcode,
        },
        activeCategories,
      ),
    [selectedDeviceCategoryId, namaBarang, modelBarang, qrcode, activeCategories],
  );
  const showIpField = stdFields ? stdFields.ipAddress.enabled : defaultNeedsNetworkSim;
  const showSimField = stdFields ? stdFields.noSimCard.enabled : defaultNeedsNetworkSim;

  const defaultNeedsIdRadio = useMemo(
    () =>
      requiresIdRadioForCategory(
        {
          selectedCategoryId: selectedDeviceCategoryId,
          namaBarang,
          modelBarang,
          qrcode,
        },
        activeCategories,
      ),
    [selectedDeviceCategoryId, namaBarang, modelBarang, qrcode, activeCategories],
  );
  const needsIdRadio = stdFields ? stdFields.idRadio.enabled : defaultNeedsIdRadio;
  const idRadioRequired = stdFields
    ? stdFields.idRadio.enabled && stdFields.idRadio.required
    : needsIdRadio;
  const showPenggunaField = stdFields ? stdFields.pengguna.enabled : true;
  const penggunaRequired = stdFields
    ? stdFields.pengguna.enabled && stdFields.pengguna.required
    : false;
  const showLokasiField = stdFields
    ? stdFields.lokasi.enabled
    : Boolean(editingItem?.lokasiBarang?.trim());
  const lokasiRequired = stdFields
    ? stdFields.lokasi.enabled && stdFields.lokasi.required
    : false;
  const hasExistingLockedKode = Boolean(
    editingItem &&
      (editingItem.kodeBarang ?? '').trim(),
  );

  const localSuggestedKodeBarang = useMemo(() => {
    if (!kodePrefix) return '';
    if (hasExistingLockedKode) {
      return (editingItem?.kodeBarang ?? '').trim();
    }
    const existingCodes = existingItems
      .filter(
        (item) =>
          item.id !== editingItem?.id,
      )
      .map((item) => item.kodeBarang);
    return computeNextSequentialKodeBarang(kodePrefix, existingCodes);
  }, [kodePrefix, hasExistingLockedKode, editingItem, existingItems]);

  useEffect(() => {
    if (!active) return;

    if (!kodePrefix) {
      kodeCheckSeqRef.current += 1;
      setKodeBarang(hasExistingLockedKode ? (editingItem?.kodeBarang ?? '').trim() : '');
      setLoadingNextKode(false);
      return;
    }

    if (hasExistingLockedKode) {
      kodeCheckSeqRef.current += 1;
      setKodeBarang((editingItem?.kodeBarang ?? '').trim());
      setLoadingNextKode(false);
      return;
    }

    if (localSuggestedKodeBarang) {
      setKodeBarang(localSuggestedKodeBarang);
    }

    const seq = ++kodeCheckSeqRef.current;
    setLoadingNextKode(true);
    void getNextSequentialKodeBarangFromDatabase(
      {
        selectedCategoryId: selectedDeviceCategoryId,
        namaBarang,
        modelBarang,
        qrcode,
      },
      {
        excludeItemId: editingItem?.id,
        isAdmin,
        categories: activeCategories,
      },
    )
      .then((dbNextCode) => {
        if (seq !== kodeCheckSeqRef.current) return;
        if (dbNextCode) {
          setKodeBarang(dbNextCode);
        }
      })
      .catch(() => {
        // Fallback ke kalkulasi lokal existingItems jika offline/gagal query
      })
      .finally(() => {
        if (seq === kodeCheckSeqRef.current) {
          setLoadingNextKode(false);
        }
      });
  }, [
    active,
    kodePrefix,
    isTersediaOrStandbyStatus,
    hasExistingLockedKode,
    localSuggestedKodeBarang,
    selectedDeviceCategoryId,
    namaBarang,
    modelBarang,
    qrcode,
    editingItem?.id,
    editingItem?.kodeBarang,
    isAdmin,
    activeCategories,
    kodeRefreshTick,
  ]);

  const catalogTemplates = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        namaBarang: string;
        modelBarang: string;
        count: number;
        gambarList: string[];
      }
    >();

    for (const item of existingItems) {
      const nama = item.namaBarang.trim();
      const model = item.modelBarang.trim();
      if (!nama || !model) continue;
      const key = buildCatalogKey(nama, model);
      const itemImgs = getItemImages(item);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          namaBarang: nama,
          modelBarang: model,
          count: 1,
          gambarList: itemImgs,
        });
      } else {
        existing.count += 1;
        if (existing.gambarList.length === 0 && itemImgs.length > 0) {
          existing.gambarList = itemImgs;
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const n = a.namaBarang.localeCompare(b.namaBarang, 'id');
      return n !== 0 ? n : a.modelBarang.localeCompare(b.modelBarang, 'id');
    });
  }, [existingItems]);

  const filteredCatalogTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    if (!q) return catalogTemplates;
    return catalogTemplates.filter(
      (t) =>
        t.namaBarang.toLowerCase().includes(q) ||
        t.modelBarang.toLowerCase().includes(q),
    );
  }, [catalogTemplates, templateSearch]);

  const activeCatalogTemplate = useMemo(
    () =>
      catalogTemplates.find((t) => t.key === selectedTemplateKey) ?? null,
    [catalogTemplates, selectedTemplateKey],
  );

  const categoryModelSuggestions = useMemo(() => {
    const cleanNama = namaBarang.trim().toLowerCase();
    const currentCatId = selectedDeviceCategoryId;
    if (!cleanNama && !currentCatId) return [];

    const freqMap = new Map<
      string,
      {
        model: string;
        count: number;
        isPreset: boolean;
        lastUsedDate?: string;
      }
    >();

    // 1. Kumpulkan saran model bawaan kategori (master catalog & category records)
    const presetModels = [
      ...(activeDeviceCategory?.suggestedModels ?? []),
      ...(selectedCategoryRecord?.modelSaran ?? []),
    ];
    for (const p of presetModels) {
      const cleanP = (p || '').trim();
      if (!cleanP) continue;
      const key = cleanP.toLowerCase();
      if (!freqMap.has(key)) {
        freqMap.set(key, {
          model: cleanP,
          count: 0,
          isPreset: true,
        });
      }
    }

    // 2. Hitung frekuensi riwayat penggunaan model di database inventaris untuk kategori ini
    for (const item of existingItems) {
      const m = (item.modelBarang || '').trim();
      if (!m) continue;

      let isMatch = false;
      if (currentCatId) {
        const itemCatId = matchItemToDeviceCategory(item, activeCategories);
        if (itemCatId && itemCatId.toLowerCase() === currentCatId.toLowerCase()) {
          isMatch = true;
        }
      }
      if (!isMatch && cleanNama) {
        const itemNama = (item.namaBarang || '').trim().toLowerCase();
        if (
          itemNama === cleanNama ||
          itemNama.includes(cleanNama) ||
          cleanNama.includes(itemNama)
        ) {
          isMatch = true;
        }
      }

      if (isMatch) {
        const key = m.toLowerCase();
        const existing = freqMap.get(key);
        if (existing) {
          existing.count += 1;
          if (!existing.lastUsedDate && item.tanggal) {
            existing.lastUsedDate = item.tanggal;
          }
        } else {
          freqMap.set(key, {
            model: m,
            count: 1,
            isPreset: false,
            lastUsedDate: item.tanggal,
          });
        }
      }
    }

    // 3. Urutkan berdasarkan riwayat paling sering digunakan (count desc), lalu preset, lalu abjad
    return Array.from(freqMap.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      if (a.isPreset !== b.isPreset) return a.isPreset ? -1 : 1;
      return a.model.localeCompare(b.model, 'id');
    });
  }, [
    existingItems,
    namaBarang,
    selectedDeviceCategoryId,
    activeDeviceCategory,
    selectedCategoryRecord,
    activeCategories,
  ]);

  const filteredModelSuggestions = useMemo(() => {
    const q = modelSearchQuery.trim().toLowerCase();
    if (!q) return categoryModelSuggestions;
    return categoryModelSuggestions.filter((item) =>
      item.model.toLowerCase().includes(q),
    );
  }, [categoryModelSuggestions, modelSearchQuery]);

  const totalCategoryModelItems = useMemo(() => {
    return categoryModelSuggestions.reduce((acc, curr) => acc + curr.count, 0);
  }, [categoryModelSuggestions]);

  const modelPlaceholder = useMemo(() => {
    const lower = namaBarang.trim().toLowerCase();
    if (lower.includes('handy talky') || lower === 'ht') {
      return 'Contoh: Motorola GP338 / Icom IC-V86';
    }
    if (lower.includes('radio rig') || lower === 'rig') {
      return 'Contoh: Motorola GM338 / Icom IC-2300H';
    }
    if (lower === 'hht' || lower.includes('handheld')) {
      return 'Contoh: Zebra TC52 / Honeywell EDA51';
    }
    if (lower.includes('pageer') || lower.includes('pager')) {
      return 'Contoh: Motorola Advisor II / Apollo';
    }
    if (lower === 'vmt' || lower.includes('vehicle')) {
      return 'Contoh: Zebra VC8300 / Advantech DLT-V72';
    }
    return 'Contoh: ThinkPad X1 Carbon Gen 11';
  }, [namaBarang]);

  useEffect(() => {
    if (!active) return;
    if (!editingItem && templateItem && skipNextTemplateResetRef.current) {
      skipNextTemplateResetRef.current = false;
      return;
    }

    if (editingItem) {
      setSelectedDeviceCategoryId(
        matchItemToDeviceCategory(editingItem, activeCategories),
      );
      setEntryMode('new');
      setSelectedTemplateKey('');
      setTemplateSearch('');
      setKeepAddingSameModel(false);
      setNamaBarang(editingItem.namaBarang);
      setModelBarang(editingItem.modelBarang);
      setKodeBarang(editingItem.kodeBarang ?? '');
      setIpAddress(editingItem.ipAddress ?? '');
      setNoSimCard(editingItem.noSimCard ?? '');
      setIdRadio(editingItem.idRadio ?? '');
      setSnBarang(editingItem.snBarang);
      setPengguna(editingItem.pengguna);
      setLokasiBarang(editingItem.lokasiBarang ?? '');
      setCustomAttributes(
        editingItem.customAttributes && typeof editingItem.customAttributes === 'object'
          ? { ...editingItem.customAttributes }
          : {},
      );
      setCustomFieldTouched({});
      setGambarList(getItemImages(editingItem));
      setQrcode(editingItem.qrcode);
      setQrManuallyEdited(true);
      setTanggal(normalizeLoadedTanggal(editingItem.tanggal));
      setTanggalAutoSync(false);
      setStatusBarang(editingItem.statusBarang);
      setKeterangan(
        shouldClearStatusDescription(editingItem.statusBarang)
          ? ''
          : (editingItem.keterangan ?? ''),
      );
      setPenggantiAda(
        shouldClearStatusDescription(editingItem.statusBarang)
          ? false
          : Boolean(editingItem.penggantiAda || editingItem.snPengganti),
      );
      setSnPengganti(
        shouldClearStatusDescription(editingItem.statusBarang)
          ? ''
          : (editingItem.snPengganti ?? ''),
      );
    } else if (templateItem) {
      if (templateItem.isCategoryPreset) {
        const matchedCat =
          templateItem.categoryId ??
          activeCategories.find(
            (c) =>
              c.defaultNamaBarang.toLowerCase() ===
                templateItem.namaBarang.trim().toLowerCase() ||
              c.shortTitle.toLowerCase() ===
                templateItem.namaBarang.trim().toLowerCase(),
          )?.id ??
          null;
        setSelectedDeviceCategoryId(matchedCat);
        setEntryMode('new');
        setSelectedTemplateKey('');
        setTemplateSearch('');
        setKeepAddingSameModel(false);
        setNamaBarang(templateItem.namaBarang);
        setModelBarang(templateItem.modelBarang ?? '');
        setIpAddress('');
        setNoSimCard('');
        setIdRadio('');
        setSnBarang('');
        setPengguna('');
        setLokasiBarang('');
        setCustomAttributes(buildDefaultCustomAttributesForCat(matchedCat));
        setCustomFieldTouched({});
        setGambarList(
          templateItem.gambarList && templateItem.gambarList.length > 0
            ? templateItem.gambarList
            : [],
        );
        setQrcode('');
        setQrManuallyEdited(false);
        setTanggal(getLocalTodayDateTime());
        setTanggalAutoSync(true);
        setStatusBarang(templateItem.statusBarang ?? defaultStatusName);
        setKeterangan('');
        setPenggantiAda(false);
        setSnPengganti('');
        setSnPenggantiSearch('');
        setSnPenggantiDropdownOpen(false);
        setSnPenggantiTouched(false);
        scheduleFocus(() => modelInputRef.current?.focus(), 60);
      } else {
        const resolvedCat =
          templateItem.categoryId ??
          matchItemToDeviceCategory(
            {
              namaBarang: templateItem.namaBarang,
              modelBarang: templateItem.modelBarang,
              qrcode: '',
            },
            activeCategories,
          );
        setSelectedDeviceCategoryId(resolvedCat);
        const tmplKey = buildCatalogKey(templateItem.namaBarang, templateItem.modelBarang);
        setEntryMode('existing');
        setSelectedTemplateKey(tmplKey);
        setTemplateSearch('');
        setKeepAddingSameModel(true);
        setNamaBarang(templateItem.namaBarang);
        setModelBarang(templateItem.modelBarang);
        setIpAddress('');
        setNoSimCard('');
        setIdRadio('');
        setSnBarang('');
        setPengguna('');
        setLokasiBarang('');
        setCustomAttributes(buildDefaultCustomAttributesForCat(resolvedCat));
        setCustomFieldTouched({});
        setGambarList(
          templateItem.gambarList && templateItem.gambarList.length > 0
            ? templateItem.gambarList
            : [],
        );
        setQrcode('');
        setQrManuallyEdited(false);
        setTanggal(getLocalTodayDateTime());
        setTanggalAutoSync(true);
        setStatusBarang(templateItem.statusBarang ?? defaultStatusName);
        setKeterangan('');
        setPenggantiAda(false);
        setSnPengganti('');
        setSnPenggantiSearch('');
        setSnPenggantiDropdownOpen(false);
        setSnPenggantiTouched(false);
        scheduleFocus(() => snInputRef.current?.focus(), 60);
      }
    } else {
      setSelectedDeviceCategoryId(null);
      let restored = false;
      try {
        const rawDraft = sessionStorage.getItem(NEW_ITEM_DRAFT_STORAGE_KEY);
        if (rawDraft) {
          const draft = JSON.parse(rawDraft) as Partial<InventoryFormInput> & {
            entryMode?: 'new' | 'existing';
            selectedTemplateKey?: string;
            tanggalAutoSync?: boolean;
          };
          const draftNama = typeof draft.namaBarang === 'string' ? draft.namaBarang : '';
          const draftModel = typeof draft.modelBarang === 'string' ? draft.modelBarang : '';
          const draftMode =
            draft.entryMode === 'existing' && draftNama && draftModel
              ? 'existing'
              : 'new';
          setEntryMode(draftMode);
          setSelectedTemplateKey(
            draftMode === 'existing'
              ? draft.selectedTemplateKey || buildCatalogKey(draftNama, draftModel)
              : '',
          );
          setTemplateSearch('');
          const matchedDraftCat = draftNama
            ? matchItemToDeviceCategory(
                { namaBarang: draftNama, modelBarang: draftModel, qrcode: '' },
                activeCategories,
              )
            : activeCategories[0]?.id ?? null;
          setSelectedDeviceCategoryId(matchedDraftCat);
          setNamaBarang(
            draftNama || activeCategories[0]?.defaultNamaBarang || '',
          );
          setModelBarang(draftModel);
          setIpAddress(typeof draft.ipAddress === 'string' ? draft.ipAddress : '');
          setNoSimCard(typeof draft.noSimCard === 'string' ? draft.noSimCard : '');
          setIdRadio(typeof draft.idRadio === 'string' ? draft.idRadio : '');
          setSnBarang(typeof draft.snBarang === 'string' ? draft.snBarang : '');
          setPengguna(typeof draft.pengguna === 'string' ? draft.pengguna : '');
          setLokasiBarang(typeof draft.lokasiBarang === 'string' ? draft.lokasiBarang : '');
          setCustomAttributes(
            draft.customAttributes && typeof draft.customAttributes === 'object'
              ? { ...draft.customAttributes }
              : buildDefaultCustomAttributesForCat(matchedDraftCat),
          );
          setCustomFieldTouched({});
          const restoredImages = getItemImages({
            gambar: typeof draft.gambar === 'string' ? draft.gambar : '',
            gambarList: Array.isArray(draft.gambarList) ? draft.gambarList : undefined,
          });
          setGambarList(restoredImages);
          setQrcode(typeof draft.qrcode === 'string' ? draft.qrcode : '');
          setQrManuallyEdited(Boolean(draft.qrcode));
          const draftTanggalAutoSync = draft.tanggalAutoSync !== false;
          setTanggalAutoSync(draftTanggalAutoSync);
          setTanggal(
            !draftTanggalAutoSync &&
              typeof draft.tanggal === 'string' &&
              FIELD_LIMITS.tanggalPattern.test(draft.tanggal)
              ? normalizeLoadedTanggal(draft.tanggal)
              : getLocalTodayDateTime(),
          );
          const restoredStatus =
            typeof draft.statusBarang === 'string' &&
            draft.statusBarang.trim().length > 0 &&
            draft.statusBarang.trim().length <= FIELD_LIMITS.statusNamaMax
              ? draft.statusBarang.trim()
              : defaultStatusName;
          setStatusBarang(restoredStatus);
          setKeterangan(
            shouldClearStatusDescription(restoredStatus)
              ? ''
              : typeof draft.keterangan === 'string'
                ? draft.keterangan
                : '',
          );
          const clearDraftPengganti = shouldClearStatusDescription(restoredStatus);
          const draftPenggantiAda =
            !clearDraftPengganti && Boolean(draft.penggantiAda || draft.snPengganti);
          setPenggantiAda(draftPenggantiAda);
          setSnPengganti(
            draftPenggantiAda && typeof draft.snPengganti === 'string'
              ? draft.snPengganti
              : '',
          );
          setSnPenggantiSearch('');
          setSnPenggantiDropdownOpen(false);
          setSnPenggantiTouched(false);
          restored = true;
        }
      } catch {
        // ignore parse/storage errors
      }
      if (!restored) {
        const defaultCat = activeCategories[0] ?? null;
        setSelectedDeviceCategoryId(defaultCat?.id ?? null);
        setEntryMode('new');
        setSelectedTemplateKey('');
        setTemplateSearch('');
        setKeepAddingSameModel(false);
        setNamaBarang(defaultCat?.defaultNamaBarang ?? '');
        setModelBarang('');
        setIpAddress('');
        setNoSimCard('');
        setIdRadio('');
        setSnBarang('');
        setPengguna('');
        setLokasiBarang('');
        setCustomAttributes(buildDefaultCustomAttributesForCat(defaultCat?.id ?? null));
        setCustomFieldTouched({});
        setGambarList([]);
        setQrcode('');
        setQrManuallyEdited(false);
        setTanggal(getLocalTodayDateTime());
        setTanggalAutoSync(true);
        setStatusBarang(defaultStatusName);
        setKeterangan('');
        setPenggantiAda(false);
        setSnPengganti('');
        setSnPenggantiSearch('');
        setSnPenggantiDropdownOpen(false);
        setSnPenggantiTouched(false);
      }
    }
    setKodeBarangTouched(false);
    setKodeBarangShakeTick(0);
    setIpAddressTouched(false);
    setIpAddressShakeTick(0);
    ipCheckSeqRef.current += 1;
    setDbDuplicateIpItem(null);
    setCheckingDbIp(false);
    setDbVerifiedIpKey('');
    lastWarnedDuplicateIpKeyRef.current = '';
    submittedIpKeyRef.current = '';
    setNoSimCardTouched(false);
    setNoSimCardShakeTick(0);
    simCheckSeqRef.current += 1;
    setDbDuplicateSimItem(null);
    setCheckingDbSim(false);
    setDbVerifiedSimKey('');
    lastWarnedDuplicateSimKeyRef.current = '';
    submittedSimKeyRef.current = '';
    setSnTouched(false);
    setSnShakeTick(0);
    snCheckSeqRef.current += 1;
    setDbDuplicateSnItem(null);
    setCheckingDbSn(false);
    setDbVerifiedSnKey('');
    lastWarnedDuplicateKeyRef.current = '';
    submittedSnKeyRef.current = '';
    setIdRadioTouched(false);
    setIdRadioShakeTick(0);
    radioIdCheckSeqRef.current += 1;
    setDbDuplicateRadioIdItem(null);
    setCheckingDbRadioId(false);
    setDbVerifiedRadioIdKey('');
    lastWarnedDuplicateRadioIdKeyRef.current = '';
    submittedRadioIdKeyRef.current = '';
    setPhotoTouched(false);
    setPhotoShakeTick(0);
    setStatusTouched(false);
    setKeteranganTouched(false);
    setIsDraggingImages(false);
  }, [active, editingItem, templateItem]);

  useEffect(() => {
    if (!active || editingItem || !tanggalAutoSync) return;

    const syncToToday = () => {
      const today = getLocalTodayDateTime();
      setTanggal((prev) => (prev === today ? prev : today));
    };

    syncToToday();

    let midnightTimer: number | null = null;
    const scheduleMidnightSync = () => {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1,
      );
      const msUntilMidnight = Math.max(1000, nextMidnight.getTime() - now.getTime());
      midnightTimer = window.setTimeout(() => {
        syncToToday();
        scheduleMidnightSync();
      }, msUntilMidnight);
    };

    scheduleMidnightSync();
    const intervalId = window.setInterval(syncToToday, 30_000);
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncToToday();
      }
    };
    window.addEventListener('focus', syncToToday);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      if (midnightTimer !== null) {
        window.clearTimeout(midnightTimer);
      }
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncToToday);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [active, editingItem, tanggalAutoSync]);

  useEffect(() => {
    if (!active || editingItem || templateItem) return;
    if (!namaBarang && activeCategories.length > 0) {
      const defaultCat = activeCategories[0];
      setSelectedDeviceCategoryId(defaultCat.id);
      setNamaBarang(defaultCat.defaultNamaBarang);
    }
  }, [active, editingItem, templateItem, namaBarang, activeCategories]);

  useEffect(() => {
    if (!active || editingItem || templateItem || statusTouched) return;
    setStatusBarang(defaultStatusName);
  }, [active, editingItem, templateItem, statusTouched, defaultStatusName]);

  useEffect(() => {
    if (variant !== 'modal' || !active || editingItem) return;
    try {
      const hasContent =
        namaBarang.trim().length > 0 ||
        modelBarang.trim().length > 0 ||
        kodeBarang.trim().length > 0 ||
        ipAddress.trim().length > 0 ||
        noSimCard.trim().length > 0 ||
        idRadio.trim().length > 0 ||
        snBarang.trim().length > 0 ||
        pengguna.trim().length > 0 ||
        lokasiBarang.trim().length > 0 ||
        Object.keys(customAttributes).length > 0 ||
        keterangan.trim().length > 0 ||
        penggantiAda ||
        snPengganti.trim().length > 0;
      if (!hasContent) {
        clearNewItemDraft();
        return;
      }
      sessionStorage.setItem(
        NEW_ITEM_DRAFT_STORAGE_KEY,
        JSON.stringify({
          entryMode,
          selectedTemplateKey,
          namaBarang,
          modelBarang,
          kodeBarang,
          ipAddress,
          noSimCard,
          idRadio,
          snBarang,
          pengguna,
          lokasiBarang,
          customAttributes,
          gambar: gambarList[0] ?? '',
          gambarList,
          qrcode,
          tanggal,
          tanggalAutoSync,
          statusBarang,
          keterangan: shouldClearStatusDescription(statusBarang) ? '' : keterangan,
          penggantiAda: shouldClearStatusDescription(statusBarang) ? false : penggantiAda,
          snPengganti:
            shouldClearStatusDescription(statusBarang) || !penggantiAda ? '' : snPengganti,
        }),
      );
    } catch {
      // ignore storage errors
    }
  }, [
    variant,
    active,
    editingItem,
    entryMode,
    selectedTemplateKey,
    namaBarang,
    modelBarang,
    kodeBarang,
    ipAddress,
    noSimCard,
    idRadio,
    snBarang,
    pengguna,
    lokasiBarang,
    customAttributes,
    gambarList,
    qrcode,
    tanggal,
    tanggalAutoSync,
    statusBarang,
    keterangan,
    penggantiAda,
    snPengganti,
  ]);

  useEffect(() => {
    if (variant !== 'modal' || !active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [variant, active, submitting, onClose]);

  const trimmedKodeBarang = kodeBarang.trim().replace(/\s+/g, ' ');
  const kodeBarangEmptyError =
    effectiveNeedsKodeBarang && kodeBarangTouched && trimmedKodeBarang.length === 0 && !localSuggestedKodeBarang;

  const trimmedIpAddress = ipAddress.trim();
  const ipValidation = useMemo(() => validateIPv4(trimmedIpAddress), [trimmedIpAddress]);
  const hasOctetOutOfRange = useMemo(
    () =>
      trimmedIpAddress
        .split('.')
        .some((part) => part.length > 0 && (Number(part) > 255 || (part.length > 1 && part.startsWith('0')))),
    [trimmedIpAddress],
  );

  const trimmedSn = snBarang.trim().replace(/\s+/g, ' ');
  const normalizedSnKey = normalizeSerialKey(snBarang);
  latestSnKeyRef.current = normalizedSnKey;
  const isSubmittingCurrentSn =
    submitting ||
    (Boolean(normalizedSnKey) && submittedSnKeyRef.current === normalizedSnKey);

  const localDuplicateSnItem = useMemo<DuplicateSerialMatch | null>(() => {
    if (!normalizedSnKey || isSubmittingCurrentSn) return null;
    const found =
      existingItems.find(
        (item) =>
          item.id !== editingItem?.id &&
          normalizeSerialKey(item.snBarang) === normalizedSnKey,
      ) ?? null;
    if (!found) return null;
    return {
      id: found.id,
      namaBarang: found.namaBarang,
      modelBarang: found.modelBarang,
      ...(found.kodeBarang ? { kodeBarang: found.kodeBarang } : {}),
      snBarang: found.snBarang,
      statusBarang: found.statusBarang,
      pengguna: found.pengguna,
    };
  }, [existingItems, editingItem, normalizedSnKey, isSubmittingCurrentSn]);

  const verifiedDbDuplicateSnItem =
    !isSubmittingCurrentSn &&
    dbDuplicateSnItem &&
    dbVerifiedSnKey === normalizedSnKey &&
    normalizeSerialKey(dbDuplicateSnItem.snBarang) === normalizedSnKey &&
    dbDuplicateSnItem.id !== editingItem?.id
      ? dbDuplicateSnItem
      : null;

  const duplicateSnItem = localDuplicateSnItem ?? verifiedDbDuplicateSnItem;

  const warnDuplicateSerialOnce = (
    match: DuplicateSerialMatch,
    snDisplay: string,
    key: string,
  ) => {
    if (!activeRef.current || submittingRef.current) return;
    if (!key || submittedSnKeyRef.current === key) return;
    if (latestSnKeyRef.current !== key) return;
    if (match.id === editingItem?.id) return;
    if (normalizeSerialKey(match.snBarang) !== key) return;
    if (lastWarnedDuplicateKeyRef.current === key) return;
    lastWarnedDuplicateKeyRef.current = key;
    setSnShakeTick((t) => t + 1);
    const modelPart = match.modelBarang ? ` (${match.modelBarang})` : '';
    notifyWarning(
      'Peringatan: Nomor Seri (SN) Duplikat!',
      `SN "${snDisplay}" sudah terdaftar di database pada "${match.namaBarang}"${modelPart} · Status: ${match.statusBarang}. Gunakan Nomor Seri yang berbeda.`,
    );
  };

  const verifySerialInDatabase = async (
    rawSn: string,
    opts?: { notifyOnDuplicate?: boolean },
  ): Promise<DuplicateSerialMatch | null> => {
    const clean = rawSn.trim().replace(/\s+/g, ' ');
    const key = normalizeSerialKey(rawSn);
    if (!key || !activeRef.current || submittingRef.current || submittedSnKeyRef.current === key) {
      if (!key) {
        setDbDuplicateSnItem(null);
        setDbVerifiedSnKey('');
        setCheckingDbSn(false);
      }
      return null;
    }

    const seq = ++snCheckSeqRef.current;
    setCheckingDbSn(true);
    try {
      const match = await checkSerialNumberExistsInDatabase(clean, {
        excludeItemId: editingItem?.id,
        isAdmin,
      });
      if (
        seq !== snCheckSeqRef.current ||
        latestSnKeyRef.current !== key ||
        !activeRef.current ||
        submittingRef.current ||
        submittedSnKeyRef.current === key
      ) {
        return null;
      }
      const verifiedMatch =
        match && normalizeSerialKey(match.snBarang) === key ? match : null;
      setDbDuplicateSnItem(verifiedMatch);
      setDbVerifiedSnKey(key);
      if (verifiedMatch && opts?.notifyOnDuplicate) {
        warnDuplicateSerialOnce(verifiedMatch, clean, key);
      }
      return verifiedMatch;
    } catch {
      return null;
    } finally {
      if (seq === snCheckSeqRef.current) {
        setCheckingDbSn(false);
      }
    }
  };

  useEffect(() => {
    if (!active) {
      snCheckSeqRef.current += 1;
      setCheckingDbSn(false);
      return;
    }
    if (submitting || submittingRef.current) {
      snCheckSeqRef.current += 1;
      setCheckingDbSn(false);
      return;
    }
    if (!normalizedSnKey) {
      snCheckSeqRef.current += 1;
      setDbDuplicateSnItem(null);
      setDbVerifiedSnKey('');
      setCheckingDbSn(false);
      lastWarnedDuplicateKeyRef.current = '';
      return;
    }
    if (submittedSnKeyRef.current === normalizedSnKey) {
      return;
    }

    if (localDuplicateSnItem) {
      setDbDuplicateSnItem(localDuplicateSnItem);
      setDbVerifiedSnKey(normalizedSnKey);
      setCheckingDbSn(false);
      const timer = window.setTimeout(() => {
        warnDuplicateSerialOnce(localDuplicateSnItem, trimmedSn, normalizedSnKey);
      }, 320);
      return () => window.clearTimeout(timer);
    }

    if (dbVerifiedSnKey !== normalizedSnKey) {
      setDbDuplicateSnItem(null);
    }

    const timer = window.setTimeout(() => {
      void verifySerialInDatabase(snBarang, { notifyOnDuplicate: true });
    }, 380);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, submitting, normalizedSnKey, editingItem?.id, localDuplicateSnItem]);

  const snEmptyError = snTouched && trimmedSn.length === 0;
  const snHasError = Boolean(duplicateSnItem) || snEmptyError;
  const snIsValid = trimmedSn.length > 0 && !duplicateSnItem && !checkingDbSn;

  const trimmedIdRadio = idRadio.trim().replace(/\s+/g, ' ');
  const normalizedRadioIdKey = normalizeRadioIdKey(idRadio);
  latestRadioIdKeyRef.current = normalizedRadioIdKey;
  const isSubmittingCurrentRadioId =
    submitting ||
    (Boolean(normalizedRadioIdKey) && submittedRadioIdKeyRef.current === normalizedRadioIdKey);

  const localDuplicateRadioIdItem = useMemo<DuplicateRadioIdMatch | null>(() => {
    if (!needsIdRadio || !normalizedRadioIdKey || isSubmittingCurrentRadioId) return null;
    const found =
      existingItems.find(
        (item) =>
          item.id !== editingItem?.id &&
          normalizeRadioIdKey(item.idRadio ?? '') === normalizedRadioIdKey,
      ) ?? null;
    if (!found) return null;
    return {
      id: found.id,
      namaBarang: found.namaBarang,
      modelBarang: found.modelBarang,
      ...(found.kodeBarang ? { kodeBarang: found.kodeBarang } : {}),
      snBarang: found.snBarang,
      idRadio: found.idRadio ?? trimmedIdRadio,
      statusBarang: found.statusBarang,
      pengguna: found.pengguna,
    };
  }, [needsIdRadio, existingItems, editingItem, normalizedRadioIdKey, isSubmittingCurrentRadioId, trimmedIdRadio]);

  const verifiedDbDuplicateRadioIdItem =
    needsIdRadio &&
    !isSubmittingCurrentRadioId &&
    dbDuplicateRadioIdItem &&
    dbVerifiedRadioIdKey === normalizedRadioIdKey &&
    normalizeRadioIdKey(dbDuplicateRadioIdItem.idRadio) === normalizedRadioIdKey &&
    dbDuplicateRadioIdItem.id !== editingItem?.id
      ? dbDuplicateRadioIdItem
      : null;

  const duplicateRadioIdItem = localDuplicateRadioIdItem ?? verifiedDbDuplicateRadioIdItem;

  const warnDuplicateRadioIdOnce = (
    match: DuplicateRadioIdMatch,
    radioIdDisplay: string,
    key: string,
  ) => {
    if (!activeRef.current || submittingRef.current) return;
    if (!needsIdRadio) return;
    if (!key || submittedRadioIdKeyRef.current === key) return;
    if (latestRadioIdKeyRef.current !== key) return;
    if (match.id === editingItem?.id) return;
    if (normalizeRadioIdKey(match.idRadio) !== key) return;
    if (lastWarnedDuplicateRadioIdKeyRef.current === key) return;
    lastWarnedDuplicateRadioIdKeyRef.current = key;
    setIdRadioShakeTick((t) => t + 1);
    const modelPart = match.modelBarang ? ` (${match.modelBarang})` : '';
    notifyWarning(
      'Peringatan: ID Radio Duplikat!',
      `ID Radio "${radioIdDisplay}" sudah terdaftar di database pada "${match.namaBarang}"${modelPart} · Status: ${match.statusBarang}. Gunakan ID Radio yang berbeda.`,
    );
  };

  const verifyRadioIdInDatabase = async (
    rawRadioId: string,
    opts?: { notifyOnDuplicate?: boolean },
  ): Promise<DuplicateRadioIdMatch | null> => {
    const clean = rawRadioId.trim().replace(/\s+/g, ' ');
    const key = normalizeRadioIdKey(rawRadioId);
    if (
      !needsIdRadio ||
      !key ||
      !activeRef.current ||
      submittingRef.current ||
      submittedRadioIdKeyRef.current === key
    ) {
      if (!key || !needsIdRadio) {
        setDbDuplicateRadioIdItem(null);
        setDbVerifiedRadioIdKey('');
        setCheckingDbRadioId(false);
      }
      return null;
    }

    const seq = ++radioIdCheckSeqRef.current;
    setCheckingDbRadioId(true);
    try {
      const match = await checkRadioIdExistsInDatabase(clean, {
        excludeItemId: editingItem?.id,
        isAdmin,
      });
      if (
        seq !== radioIdCheckSeqRef.current ||
        latestRadioIdKeyRef.current !== key ||
        !activeRef.current ||
        submittingRef.current ||
        submittedRadioIdKeyRef.current === key
      ) {
        return null;
      }
      const verifiedMatch =
        match && normalizeRadioIdKey(match.idRadio) === key ? match : null;
      setDbDuplicateRadioIdItem(verifiedMatch);
      setDbVerifiedRadioIdKey(key);
      if (verifiedMatch && opts?.notifyOnDuplicate) {
        warnDuplicateRadioIdOnce(verifiedMatch, clean, key);
      }
      return verifiedMatch;
    } catch {
      return null;
    } finally {
      if (seq === radioIdCheckSeqRef.current) {
        setCheckingDbRadioId(false);
      }
    }
  };

  useEffect(() => {
    if (!active || !needsIdRadio) {
      radioIdCheckSeqRef.current += 1;
      setCheckingDbRadioId(false);
      if (!needsIdRadio) {
        setDbDuplicateRadioIdItem(null);
        setDbVerifiedRadioIdKey('');
        lastWarnedDuplicateRadioIdKeyRef.current = '';
      }
      return;
    }
    if (submitting || submittingRef.current) {
      radioIdCheckSeqRef.current += 1;
      setCheckingDbRadioId(false);
      return;
    }
    if (!normalizedRadioIdKey) {
      radioIdCheckSeqRef.current += 1;
      setDbDuplicateRadioIdItem(null);
      setDbVerifiedRadioIdKey('');
      setCheckingDbRadioId(false);
      lastWarnedDuplicateRadioIdKeyRef.current = '';
      return;
    }
    if (submittedRadioIdKeyRef.current === normalizedRadioIdKey) {
      return;
    }

    if (localDuplicateRadioIdItem) {
      setDbDuplicateRadioIdItem(localDuplicateRadioIdItem);
      setDbVerifiedRadioIdKey(normalizedRadioIdKey);
      setCheckingDbRadioId(false);
      const timer = window.setTimeout(() => {
        warnDuplicateRadioIdOnce(localDuplicateRadioIdItem, trimmedIdRadio, normalizedRadioIdKey);
      }, 320);
      return () => window.clearTimeout(timer);
    }

    if (dbVerifiedRadioIdKey !== normalizedRadioIdKey) {
      setDbDuplicateRadioIdItem(null);
    }

    const timer = window.setTimeout(() => {
      void verifyRadioIdInDatabase(idRadio, { notifyOnDuplicate: true });
    }, 380);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, needsIdRadio, submitting, normalizedRadioIdKey, editingItem?.id, localDuplicateRadioIdItem]);

  const idRadioEmptyError =
    needsIdRadio && idRadioRequired && idRadioTouched && trimmedIdRadio.length === 0;
  const idRadioHasError = needsIdRadio && (Boolean(duplicateRadioIdItem) || idRadioEmptyError);
  const idRadioIsValid =
    needsIdRadio &&
    trimmedIdRadio.length > 0 &&
    !duplicateRadioIdItem &&
    !checkingDbRadioId;

  // --- IP Address Duplicate Checking ---
  const normalizedIpKey = normalizeIpKey(ipAddress);
  latestIpKeyRef.current = normalizedIpKey;
  const isSubmittingCurrentIp =
    submitting ||
    (Boolean(normalizedIpKey) && submittedIpKeyRef.current === normalizedIpKey);

  const localDuplicateIpItem = useMemo<DuplicateIpMatch | null>(() => {
    if (!showIpField || !normalizedIpKey || isSubmittingCurrentIp) return null;
    const found =
      existingItems.find(
        (item) =>
          item.id !== editingItem?.id &&
          normalizeIpKey(item.ipAddress ?? '') === normalizedIpKey,
      ) ?? null;
    if (!found) return null;
    return {
      id: found.id,
      namaBarang: found.namaBarang,
      modelBarang: found.modelBarang,
      ...(found.kodeBarang ? { kodeBarang: found.kodeBarang } : {}),
      ...(found.snBarang ? { snBarang: found.snBarang } : {}),
      ipAddress: found.ipAddress ?? '',
      statusBarang: found.statusBarang,
      pengguna: found.pengguna,
    };
  }, [showIpField, existingItems, editingItem, normalizedIpKey, isSubmittingCurrentIp]);

  const verifiedDbDuplicateIpItem =
    showIpField &&
    !isSubmittingCurrentIp &&
    dbDuplicateIpItem &&
    dbVerifiedIpKey === normalizedIpKey &&
    normalizeIpKey(dbDuplicateIpItem.ipAddress) === normalizedIpKey &&
    dbDuplicateIpItem.id !== editingItem?.id
      ? dbDuplicateIpItem
      : null;

  const duplicateIpItem = localDuplicateIpItem ?? verifiedDbDuplicateIpItem;

  const warnDuplicateIpOnce = (
    match: DuplicateIpMatch,
    ipDisplay: string,
    key: string,
  ) => {
    if (!activeRef.current || submittingRef.current) return;
    if (!showIpField) return;
    if (!key || submittedIpKeyRef.current === key) return;
    if (latestIpKeyRef.current !== key) return;
    if (match.id === editingItem?.id) return;
    if (normalizeIpKey(match.ipAddress) !== key) return;
    if (lastWarnedDuplicateIpKeyRef.current === key) return;
    lastWarnedDuplicateIpKeyRef.current = key;
    setIpAddressShakeTick((t) => t + 1);
    const modelPart = match.modelBarang ? ` (${match.modelBarang})` : '';
    notifyWarning(
      'Peringatan: IP Address Duplikat!',
      `IP Address "${ipDisplay}" sudah terdaftar di database pada "${match.namaBarang}"${modelPart} · Status: ${match.statusBarang}. Gunakan IP Address yang berbeda.`,
    );
  };

  const verifyIpInDatabase = async (
    rawIp: string,
    opts?: { notifyOnDuplicate?: boolean },
  ): Promise<DuplicateIpMatch | null> => {
    const clean = rawIp.trim();
    const key = normalizeIpKey(rawIp);
    if (
      !showIpField ||
      !key ||
      !activeRef.current ||
      submittingRef.current ||
      submittedIpKeyRef.current === key
    ) {
      if (!key || !showIpField) {
        setDbDuplicateIpItem(null);
        setDbVerifiedIpKey('');
        setCheckingDbIp(false);
      }
      return null;
    }

    const seq = ++ipCheckSeqRef.current;
    setCheckingDbIp(true);
    try {
      const match = await checkIpAddressExistsInDatabase(clean, {
        excludeItemId: editingItem?.id,
        isAdmin,
      });
      if (
        seq !== ipCheckSeqRef.current ||
        latestIpKeyRef.current !== key ||
        !activeRef.current ||
        submittingRef.current ||
        submittedIpKeyRef.current === key
      ) {
        return null;
      }
      const verifiedMatch =
        match && normalizeIpKey(match.ipAddress) === key ? match : null;
      setDbDuplicateIpItem(verifiedMatch);
      setDbVerifiedIpKey(key);
      if (verifiedMatch && opts?.notifyOnDuplicate) {
        warnDuplicateIpOnce(verifiedMatch, clean, key);
      }
      return verifiedMatch;
    } catch {
      return null;
    } finally {
      if (seq === ipCheckSeqRef.current) {
        setCheckingDbIp(false);
      }
    }
  };

  useEffect(() => {
    if (!active || !showIpField) {
      ipCheckSeqRef.current += 1;
      setCheckingDbIp(false);
      if (!showIpField) {
        setDbDuplicateIpItem(null);
        setDbVerifiedIpKey('');
        lastWarnedDuplicateIpKeyRef.current = '';
      }
      return;
    }
    if (submitting || submittingRef.current) {
      ipCheckSeqRef.current += 1;
      setCheckingDbIp(false);
      return;
    }
    if (!normalizedIpKey || !ipValidation.valid) {
      ipCheckSeqRef.current += 1;
      setDbDuplicateIpItem(null);
      setDbVerifiedIpKey('');
      setCheckingDbIp(false);
      lastWarnedDuplicateIpKeyRef.current = '';
      return;
    }
    if (submittedIpKeyRef.current === normalizedIpKey) {
      return;
    }

    if (localDuplicateIpItem) {
      setDbDuplicateIpItem(localDuplicateIpItem);
      setDbVerifiedIpKey(normalizedIpKey);
      setCheckingDbIp(false);
      const timer = window.setTimeout(() => {
        warnDuplicateIpOnce(localDuplicateIpItem, trimmedIpAddress, normalizedIpKey);
      }, 320);
      return () => window.clearTimeout(timer);
    }

    if (dbVerifiedIpKey !== normalizedIpKey) {
      setDbDuplicateIpItem(null);
    }

    const timer = window.setTimeout(() => {
      void verifyIpInDatabase(ipAddress, { notifyOnDuplicate: true });
    }, 380);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, showIpField, submitting, normalizedIpKey, editingItem?.id, localDuplicateIpItem, ipValidation.valid]);

  const ipHasDuplicateError = showIpField && Boolean(duplicateIpItem);
  const showIpAddressError =
    showIpField &&
    trimmedIpAddress.length > 0 &&
    (ipHasDuplicateError || hasOctetOutOfRange || (ipAddressTouched && !ipValidation.valid));
  const showIpAddressValid =
    showIpField &&
    trimmedIpAddress.length > 0 &&
    ipValidation.valid &&
    !duplicateIpItem &&
    !checkingDbIp;

  // --- No SIM Card Duplicate Checking ---
  const trimmedNoSimCard = noSimCard.trim();
  const normalizedSimKey = normalizeSimKey(noSimCard);
  latestSimKeyRef.current = normalizedSimKey;
  const isSubmittingCurrentSim =
    submitting ||
    (Boolean(normalizedSimKey) && submittedSimKeyRef.current === normalizedSimKey);

  const localDuplicateSimItem = useMemo<DuplicateSimMatch | null>(() => {
    if (!showSimField || !normalizedSimKey || isSubmittingCurrentSim) return null;
    const found =
      existingItems.find(
        (item) =>
          item.id !== editingItem?.id &&
          normalizeSimKey(item.noSimCard ?? '') === normalizedSimKey,
      ) ?? null;
    if (!found) return null;
    return {
      id: found.id,
      namaBarang: found.namaBarang,
      modelBarang: found.modelBarang,
      ...(found.kodeBarang ? { kodeBarang: found.kodeBarang } : {}),
      ...(found.snBarang ? { snBarang: found.snBarang } : {}),
      noSimCard: found.noSimCard ?? '',
      statusBarang: found.statusBarang,
      pengguna: found.pengguna,
    };
  }, [showSimField, existingItems, editingItem, normalizedSimKey, isSubmittingCurrentSim]);

  const verifiedDbDuplicateSimItem =
    showSimField &&
    !isSubmittingCurrentSim &&
    dbDuplicateSimItem &&
    dbVerifiedSimKey === normalizedSimKey &&
    normalizeSimKey(dbDuplicateSimItem.noSimCard) === normalizedSimKey &&
    dbDuplicateSimItem.id !== editingItem?.id
      ? dbDuplicateSimItem
      : null;

  const duplicateSimItem = localDuplicateSimItem ?? verifiedDbDuplicateSimItem;

  const warnDuplicateSimOnce = (
    match: DuplicateSimMatch,
    simDisplay: string,
    key: string,
  ) => {
    if (!activeRef.current || submittingRef.current) return;
    if (!showSimField) return;
    if (!key || submittedSimKeyRef.current === key) return;
    if (latestSimKeyRef.current !== key) return;
    if (match.id === editingItem?.id) return;
    if (normalizeSimKey(match.noSimCard) !== key) return;
    if (lastWarnedDuplicateSimKeyRef.current === key) return;
    lastWarnedDuplicateSimKeyRef.current = key;
    setNoSimCardShakeTick((t) => t + 1);
    const modelPart = match.modelBarang ? ` (${match.modelBarang})` : '';
    notifyWarning(
      'Peringatan: Nomor SIM Card Duplikat!',
      `Nomor SIM Card "${simDisplay}" sudah terdaftar di database pada "${match.namaBarang}"${modelPart} · Status: ${match.statusBarang}. Gunakan Nomor SIM Card yang berbeda.`,
    );
  };

  const verifySimInDatabase = async (
    rawSim: string,
    opts?: { notifyOnDuplicate?: boolean },
  ): Promise<DuplicateSimMatch | null> => {
    const clean = rawSim.trim();
    const key = normalizeSimKey(rawSim);
    if (
      !showSimField ||
      !key ||
      !activeRef.current ||
      submittingRef.current ||
      submittedSimKeyRef.current === key
    ) {
      if (!key || !showSimField) {
        setDbDuplicateSimItem(null);
        setDbVerifiedSimKey('');
        setCheckingDbSim(false);
      }
      return null;
    }

    const seq = ++simCheckSeqRef.current;
    setCheckingDbSim(true);
    try {
      const match = await checkSimCardExistsInDatabase(clean, {
        excludeItemId: editingItem?.id,
        isAdmin,
      });
      if (
        seq !== simCheckSeqRef.current ||
        latestSimKeyRef.current !== key ||
        !activeRef.current ||
        submittingRef.current ||
        submittedSimKeyRef.current === key
      ) {
        return null;
      }
      const verifiedMatch =
        match && normalizeSimKey(match.noSimCard) === key ? match : null;
      setDbDuplicateSimItem(verifiedMatch);
      setDbVerifiedSimKey(key);
      if (verifiedMatch && opts?.notifyOnDuplicate) {
        warnDuplicateSimOnce(verifiedMatch, clean, key);
      }
      return verifiedMatch;
    } catch {
      return null;
    } finally {
      if (seq === simCheckSeqRef.current) {
        setCheckingDbSim(false);
      }
    }
  };

  useEffect(() => {
    if (!active || !showSimField) {
      simCheckSeqRef.current += 1;
      setCheckingDbSim(false);
      if (!showSimField) {
        setDbDuplicateSimItem(null);
        setDbVerifiedSimKey('');
        lastWarnedDuplicateSimKeyRef.current = '';
      }
      return;
    }
    if (submitting || submittingRef.current) {
      simCheckSeqRef.current += 1;
      setCheckingDbSim(false);
      return;
    }
    if (!normalizedSimKey) {
      simCheckSeqRef.current += 1;
      setDbDuplicateSimItem(null);
      setDbVerifiedSimKey('');
      setCheckingDbSim(false);
      lastWarnedDuplicateSimKeyRef.current = '';
      return;
    }
    if (submittedSimKeyRef.current === normalizedSimKey) {
      return;
    }

    if (localDuplicateSimItem) {
      setDbDuplicateSimItem(localDuplicateSimItem);
      setDbVerifiedSimKey(normalizedSimKey);
      setCheckingDbSim(false);
      const timer = window.setTimeout(() => {
        warnDuplicateSimOnce(localDuplicateSimItem, trimmedNoSimCard, normalizedSimKey);
      }, 320);
      return () => window.clearTimeout(timer);
    }

    if (dbVerifiedSimKey !== normalizedSimKey) {
      setDbDuplicateSimItem(null);
    }

    const timer = window.setTimeout(() => {
      void verifySimInDatabase(noSimCard, { notifyOnDuplicate: true });
    }, 380);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, showSimField, submitting, normalizedSimKey, editingItem?.id, localDuplicateSimItem]);

  const simHasDuplicateError = showSimField && Boolean(duplicateSimItem);
  const simIsValid =
    showSimField &&
    trimmedNoSimCard.length > 0 &&
    !duplicateSimItem &&
    !checkingDbSim;

  const handleSelectCatalogTemplate = (tmpl: {
    key: string;
    namaBarang: string;
    modelBarang: string;
    gambarList: string[];
  }) => {
    setEntryMode('existing');
    setSelectedTemplateKey(tmpl.key);
    setNamaBarang(tmpl.namaBarang);
    setModelBarang(tmpl.modelBarang);
    setSelectedDeviceCategoryId(
      matchItemToDeviceCategory(
        { namaBarang: tmpl.namaBarang, modelBarang: tmpl.modelBarang, qrcode: '' },
        activeCategories,
      ),
    );
    setKodeRefreshTick((t) => t + 1);
    setKodeBarangTouched(false);
    setKodeBarangShakeTick(0);
    setGambarList([]);
    setPhotoTouched(false);
    setPhotoShakeTick(0);
    scheduleFocus(() => snInputRef.current?.focus(), 40);
  };

  const handleSwitchEntryMode = (nextMode: 'new' | 'existing') => {
    setEntryMode(nextMode);
    if (nextMode === 'new') {
      if (selectedTemplateKey) {
        const defaultCat =
          templateItem?.isCategoryPreset && templateItem.categoryId
            ? getDeviceCategoryById(templateItem.categoryId, activeCategories)
            : (activeCategories[0] ?? null);
        setSelectedTemplateKey('');
        setSelectedDeviceCategoryId(defaultCat?.id ?? null);
        setNamaBarang(defaultCat?.defaultNamaBarang ?? '');
        setModelBarang('');
        setKodeRefreshTick((t) => t + 1);
        setKodeBarangTouched(false);
        setKodeBarangShakeTick(0);
      }
    } else if (catalogTemplates.length > 0) {
      const exactMatch = catalogTemplates.find(
        (t) => t.key === buildCatalogKey(namaBarang, modelBarang),
      );
      const target = exactMatch ?? activeCatalogTemplate ?? catalogTemplates[0];
      if (target) {
        handleSelectCatalogTemplate(target);
      }
    }
  };

  const activeQrPrefix = activeDeviceCategory?.qrPrefix ?? 'INV';

  const handleApplyDeviceCategory = (catId: DeviceCategoryId) => {
    const cat = getDeviceCategoryById(catId, activeCategories);
    setSelectedDeviceCategoryId(cat.id);
    setEntryMode('new');
    setSelectedTemplateKey('');
    setNamaBarang(cat.defaultNamaBarang);
    setCustomAttributes(buildDefaultCustomAttributesForCat(cat.id));
    setCustomFieldTouched({});
    setKodeBarangTouched(false);
    setKodeBarangShakeTick(0);
    const catRec =
      categories.find((c) => c.slug.toLowerCase() === cat.id.toLowerCase()) ??
      null;
    const catSchema =
      categorySchemas?.[cat.id.toLowerCase()] || catRec?.customSchema
        ? getEffectiveCategorySchema(cat.id, categorySchemas, catRec)
        : null;
    const catHasKode = catSchema
      ? catSchema.standardFields.kodeBarang.enabled
      : Boolean(
          resolveKodeBarangPrefix(
            { selectedCategoryId: cat.id, namaBarang: cat.defaultNamaBarang },
            activeCategories,
          ),
        );
    if (!catHasKode) {
      setKodeBarang('');
    }
    if (!qrManuallyEdited && snBarang.trim()) {
      setQrcode(`${cat.qrPrefix}|${snBarang.trim()}`);
    }
    setModelSuggestionsOpen(false);
    setModelSearchQuery('');
    if (onSelectCategory) {
      skipNextTemplateResetRef.current = true;
      onSelectCategory(cat.id);
    }
  };

  const handleResetInlineForm = () => {
    setModelSuggestionsOpen(false);
    setModelSearchQuery('');
    const presetCat =
      templateItem?.categoryId ??
      selectedDeviceCategoryId ??
      activeCategories[0]?.id ??
      null;
    if (presetCat) {
      const cat = getDeviceCategoryById(presetCat, activeCategories);
      setSelectedDeviceCategoryId(cat.id);
      setNamaBarang(cat.defaultNamaBarang);
    } else {
      setSelectedDeviceCategoryId(null);
      setNamaBarang('');
    }
    setEntryMode('new');
    setSelectedTemplateKey('');
    setTemplateSearch('');
    setModelBarang('');
    setKodeRefreshTick((t) => t + 1);
    setKodeBarangTouched(false);
    setKodeBarangShakeTick(0);
    setIpAddress('');
    setIpAddressTouched(false);
    setIpAddressShakeTick(0);
    ipCheckSeqRef.current += 1;
    setDbDuplicateIpItem(null);
    setCheckingDbIp(false);
    setDbVerifiedIpKey('');
    lastWarnedDuplicateIpKeyRef.current = '';
    submittedIpKeyRef.current = '';
    setNoSimCard('');
    setNoSimCardTouched(false);
    setNoSimCardShakeTick(0);
    simCheckSeqRef.current += 1;
    setDbDuplicateSimItem(null);
    setCheckingDbSim(false);
    setDbVerifiedSimKey('');
    lastWarnedDuplicateSimKeyRef.current = '';
    submittedSimKeyRef.current = '';
    setIdRadio('');
    setIdRadioTouched(false);
    setIdRadioShakeTick(0);
    radioIdCheckSeqRef.current += 1;
    setDbDuplicateRadioIdItem(null);
    setCheckingDbRadioId(false);
    setDbVerifiedRadioIdKey('');
    lastWarnedDuplicateRadioIdKeyRef.current = '';
    submittedRadioIdKeyRef.current = '';
    setSnBarang('');
    setSnTouched(false);
    setSnShakeTick(0);
    snCheckSeqRef.current += 1;
    setDbDuplicateSnItem(null);
    setCheckingDbSn(false);
    setDbVerifiedSnKey('');
    lastWarnedDuplicateKeyRef.current = '';
    submittedSnKeyRef.current = '';
    setPengguna('');
    setLokasiBarang('');
    setCustomAttributes(buildDefaultCustomAttributesForCat(presetCat));
    setCustomFieldTouched({});
    setGambarList([]);
    setPhotoTouched(false);
    setPhotoShakeTick(0);
    setQrcode('');
    setQrManuallyEdited(false);
    setTanggal(getLocalTodayDateTime());
    setTanggalAutoSync(true);
    setStatusBarang(defaultStatusName);
    setKeterangan('');
    setKeteranganTouched(false);
  };

  const handleUseCategoryPresetPhoto = async () => {
    if (!activeDeviceCategory) return;
    if (gambarList.length >= FIELD_LIMITS.maxImagesPerItem) {
      notifyWarning(
        'Batas Foto Tercapai',
        `Maksimal ${FIELD_LIMITS.maxImagesPerItem} gambar per barang.`,
      );
      return;
    }
    setLoadingPresetPhoto(true);
    try {
      const dataUrl = await loadPresetImageAsDataUrl(activeDeviceCategory.imageSrc);
      setGambarList((prev) => {
        if (prev.includes(dataUrl) || prev.length >= FIELD_LIMITS.maxImagesPerItem) {
          return prev;
        }
        return [dataUrl, ...prev];
      });
      setPhotoTouched(false);
      notifySuccess(
        'Foto Standar Terpasang',
        `Foto referensi ${activeDeviceCategory.shortTitle} berhasil dilampirkan.`,
      );
    } catch {
      notifyError('Gagal Memuat Foto Referensi', 'Silakan unggah foto dari kamera atau galeri.');
    } finally {
      setLoadingPresetPhoto(false);
    }
  };

  const handleSnChange = (value: string) => {
    const nextKey = normalizeSerialKey(value);
    if (nextKey !== normalizedSnKey) {
      snCheckSeqRef.current += 1;
      submittedSnKeyRef.current = '';
      lastWarnedDuplicateKeyRef.current = '';
      setDbDuplicateSnItem(null);
      setDbVerifiedSnKey('');
      setCheckingDbSn(false);
    }
    setSnBarang(value);
    if (!snTouched && value.length > 0) {
      setSnTouched(true);
    }
    if (!qrManuallyEdited) {
      const clean = value.trim();
      setQrcode(clean ? `${activeQrPrefix}|${clean}` : '');
    }
  };

  const handleIdRadioChange = (value: string) => {
    const nextKey = normalizeRadioIdKey(value);
    if (nextKey !== normalizedRadioIdKey) {
      radioIdCheckSeqRef.current += 1;
      submittedRadioIdKeyRef.current = '';
      lastWarnedDuplicateRadioIdKeyRef.current = '';
      setDbDuplicateRadioIdItem(null);
      setDbVerifiedRadioIdKey('');
      setCheckingDbRadioId(false);
    }
    setIdRadio(value);
    if (!idRadioTouched && value.length > 0) {
      setIdRadioTouched(true);
    }
  };

  const handleIpAddressChange = (value: string) => {
    const sanitized = sanitizeIPv4Input(value);
    const nextKey = normalizeIpKey(sanitized);
    if (nextKey !== normalizedIpKey) {
      ipCheckSeqRef.current += 1;
      submittedIpKeyRef.current = '';
      lastWarnedDuplicateIpKeyRef.current = '';
      setDbDuplicateIpItem(null);
      setDbVerifiedIpKey('');
      setCheckingDbIp(false);
    }
    setIpAddress(sanitized);
    if (!ipAddressTouched && sanitized.length > 0) {
      setIpAddressTouched(true);
    }
  };

  const handleNoSimCardChange = (value: string) => {
    const nextKey = normalizeSimKey(value);
    if (nextKey !== normalizedSimKey) {
      simCheckSeqRef.current += 1;
      submittedSimKeyRef.current = '';
      lastWarnedDuplicateSimKeyRef.current = '';
      setDbDuplicateSimItem(null);
      setDbVerifiedSimKey('');
      setCheckingDbSim(false);
    }
    setNoSimCard(value);
    if (!noSimCardTouched && value.length > 0) {
      setNoSimCardTouched(true);
    }
  };

  const handleFilesChange = async (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const remainingSlots = Math.max(0, FIELD_LIMITS.maxImagesPerItem - gambarList.length);

    if (remainingSlots === 0) {
      notifyWarning(
        'Batas Foto Tercapai',
        `Maksimal ${FIELD_LIMITS.maxImagesPerItem} gambar per barang. Hapus salah satu foto terlebih dahulu untuk menambah gambar baru.`,
      );
      return;
    }

    const acceptedFiles = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      notifyWarning(
        'Sebagian Gambar Dilewati',
        `Hanya ${remainingSlots} gambar pertama yang diproses karena batas maksimal adalah ${FIELD_LIMITS.maxImagesPerItem} gambar per barang.`,
      );
    }

    const compressedBatch: string[] = [];
    const failedErrors: string[] = [];

    for (let idx = 0; idx < acceptedFiles.length; idx++) {
      setProcessingProgress(
        acceptedFiles.length > 1
          ? `Memproses (${idx + 1}/${acceptedFiles.length})...`
          : 'Memproses...',
      );
      try {
        const compressed = await compressImageToDataUrl(acceptedFiles[idx]);
        compressedBatch.push(compressed);
      } catch (err) {
        failedErrors.push(
          err instanceof Error ? err.message : 'Gagal memproses gambar.',
        );
      }
    }

    setProcessingProgress(null);

    if (compressedBatch.length > 0) {
      setGambarList((prev) => {
        const next = [...prev];
        for (const img of compressedBatch) {
          if (!next.includes(img) && next.length < FIELD_LIMITS.maxImagesPerItem) {
            next.push(img);
          }
        }
        return next;
      });
      setPhotoTouched(false);
      notifySuccess(
        'Foto Ditambahkan',
        `${compressedBatch.length} foto berhasil diproses dan ditambahkan ke dokumentasi.`,
      );
    }

    if (failedErrors.length > 0) {
      notifyError('Sebagian Gambar Gagal Diproses', failedErrors[0]);
    }
  };

  const handleTriggerNativeCamera = () => {
    if (gambarList.length >= FIELD_LIMITS.maxImagesPerItem) {
      notifyWarning(
        'Batas Foto Tercapai',
        `Maksimal ${FIELD_LIMITS.maxImagesPerItem} gambar per barang. Hapus salah satu foto terlebih dahulu untuk menambah gambar baru.`,
      );
      return;
    }
    cameraInputRef.current?.click();
  };

  const handleOpenLiveCamera = () => {
    if (gambarList.length >= FIELD_LIMITS.maxImagesPerItem) {
      notifyWarning(
        'Batas Foto Tercapai',
        `Maksimal ${FIELD_LIMITS.maxImagesPerItem} gambar per barang. Hapus salah satu foto terlebih dahulu untuk menambah gambar baru.`,
      );
      return;
    }
    setCameraModalOpen(true);
  };

  const handleAcceptCameraPhoto = (dataUrl: string) => {
    setGambarList((prev) => {
      if (prev.length < FIELD_LIMITS.maxImagesPerItem && !prev.includes(dataUrl)) {
        return [...prev, dataUrl];
      }
      return prev;
    });
    setPhotoTouched(false);
  };

  const handleSetPrimaryImage = (index: number) => {
    setGambarList((prev) => {
      if (index <= 0 || index >= prev.length) return prev;
      const target = prev[index];
      return [target, ...prev.filter((_, i) => i !== index)];
    });
  };

  const handleRemoveImage = (index: number) => {
    setGambarList((prev) => prev.filter((_, i) => i !== index));
  };

  const handleDropImages = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingImages(false);
    if (processingImage) return;
    void handleFilesChange(e.dataTransfer.files);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || submitting) return;
    setSnTouched(true);
    if (needsIdRadio) {
      setIdRadioTouched(true);
    }
    if (effectiveNeedsKodeBarang || needsKodeBarang) {
      setKodeBarangTouched(true);
    }

    if (!editingItem && entryMode === 'existing' && (!namaBarang.trim() || !modelBarang.trim())) {
      notifyWarning(
        'Pilih Barang & Model',
        'Pilih nama barang dan model dari daftar yang sudah ada, atau beralih ke Input Barang & Model Baru.',
      );
      return;
    }

    if (!namaBarang.trim()) {
      notifyWarning(
        'Nama Barang Wajib Diisi',
        'Untuk barang baru, Nama Barang wajib diisi sebelum menyimpan data.',
      );
      return;
    }
    if (!modelBarang.trim()) {
      notifyWarning(
        'Model Barang Wajib Diisi',
        'Untuk barang baru, Model Barang wajib diisi sebelum menyimpan data.',
      );
      return;
    }
    if (effectiveNeedsKodeBarang && !trimmedKodeBarang && !localSuggestedKodeBarang) {
      setKodeBarangShakeTick((t) => t + 1);
      kodeBarangInputRef.current?.focus();
      notifyWarning(
        'Kode Barang Wajib Diisi',
        `Untuk status barang "${statusBarang}", Kode Barang wajib diisi dan tidak boleh kosong.`,
        {
          onDismiss: () => kodeBarangInputRef.current?.focus(),
        },
      );
      return;
    }
    if (!trimmedSn) {
      setSnShakeTick((t) => t + 1);
      notifyWarning(
        'SN Barang Wajib Diisi',
        'SN Barang wajib diisi secara manual dan tidak boleh kosong.',
        {
          onDismiss: () => snInputRef.current?.focus(),
        },
      );
      return;
    }
    let activeDuplicate = duplicateSnItem;
    if (!activeDuplicate && dbVerifiedSnKey !== normalizedSnKey) {
      const freshMatch = await checkSerialNumberExistsInDatabase(trimmedSn, {
        excludeItemId: editingItem?.id,
        isAdmin,
      }).catch(() => null);
      if (
        freshMatch &&
        freshMatch.id !== editingItem?.id &&
        normalizeSerialKey(freshMatch.snBarang) === normalizedSnKey
      ) {
        activeDuplicate = freshMatch;
        setDbDuplicateSnItem(freshMatch);
        setDbVerifiedSnKey(normalizedSnKey);
      } else {
        setDbDuplicateSnItem(null);
        setDbVerifiedSnKey(normalizedSnKey);
      }
    }
    if (activeDuplicate) {
      setSnShakeTick((t) => t + 1);
      lastWarnedDuplicateKeyRef.current = normalizedSnKey;
      const modelSuffix = activeDuplicate.modelBarang
        ? ` (${activeDuplicate.modelBarang})`
        : '';
      notifyError(
        'SN Barang Sudah Terdaftar di Database!',
        `SN Barang "${trimmedSn}" sudah terdaftar pada "${activeDuplicate.namaBarang}"${modelSuffix}. Gunakan nomor seri lain yang unik.`,
        {
          onDismiss: () => snInputRef.current?.focus(),
        },
      );
      snInputRef.current?.focus();
      return;
    }
    if (needsIdRadio) {
      if (idRadioRequired && !trimmedIdRadio) {
        setIdRadioShakeTick((t) => t + 1);
        idRadioInputRef.current?.focus();
        notifyWarning(
          `${stdFields?.idRadio.label || 'ID Radio'} Wajib Diisi`,
          `${stdFields?.idRadio.label || 'ID Radio'} wajib diisi untuk kategori ini dan tidak boleh kosong.`,
          {
            onDismiss: () => idRadioInputRef.current?.focus(),
          },
        );
        return;
      }
      if (trimmedIdRadio) {
        let activeDuplicateRadioId = duplicateRadioIdItem;
        if (!activeDuplicateRadioId && dbVerifiedRadioIdKey !== normalizedRadioIdKey) {
          const freshRadioMatch = await checkRadioIdExistsInDatabase(trimmedIdRadio, {
            excludeItemId: editingItem?.id,
            isAdmin,
          }).catch(() => null);
          if (
            freshRadioMatch &&
            freshRadioMatch.id !== editingItem?.id &&
            normalizeRadioIdKey(freshRadioMatch.idRadio) === normalizedRadioIdKey
          ) {
            activeDuplicateRadioId = freshRadioMatch;
            setDbDuplicateRadioIdItem(freshRadioMatch);
            setDbVerifiedRadioIdKey(normalizedRadioIdKey);
          } else {
            setDbDuplicateRadioIdItem(null);
            setDbVerifiedRadioIdKey(normalizedRadioIdKey);
          }
        }
        if (activeDuplicateRadioId) {
          setIdRadioShakeTick((t) => t + 1);
          lastWarnedDuplicateRadioIdKeyRef.current = normalizedRadioIdKey;
          const modelSuffix = activeDuplicateRadioId.modelBarang
            ? ` (${activeDuplicateRadioId.modelBarang})`
            : '';
          notifyError(
            'ID Radio Sudah Terdaftar di Database!',
            `ID Radio "${trimmedIdRadio}" sudah terdaftar pada "${activeDuplicateRadioId.namaBarang}"${modelSuffix}. Gunakan ID Radio lain yang unik.`,
            {
              onDismiss: () => idRadioInputRef.current?.focus(),
            },
          );
          idRadioInputRef.current?.focus();
          return;
        }
      }
    }
    if (showIpField && trimmedIpAddress) {
      if (!ipValidation.valid) {
        setIpAddressTouched(true);
        setIpAddressShakeTick((t) => t + 1);
        ipAddressInputRef.current?.focus();
        notifyWarning(
          'Format IP Address Tidak Valid',
          ipValidation.error ?? 'IP Address harus menggunakan format IPv4 yang valid (contoh: 192.168.1.100).',
          {
            onDismiss: () => ipAddressInputRef.current?.focus(),
          },
        );
        return;
      }

      let activeDuplicateIp = duplicateIpItem;
      if (!activeDuplicateIp && dbVerifiedIpKey !== normalizedIpKey) {
        const freshIpMatch = await checkIpAddressExistsInDatabase(trimmedIpAddress, {
          excludeItemId: editingItem?.id,
          isAdmin,
        }).catch(() => null);
        if (
          freshIpMatch &&
          freshIpMatch.id !== editingItem?.id &&
          normalizeIpKey(freshIpMatch.ipAddress) === normalizedIpKey
        ) {
          activeDuplicateIp = freshIpMatch;
          setDbDuplicateIpItem(freshIpMatch);
          setDbVerifiedIpKey(normalizedIpKey);
        } else {
          setDbDuplicateIpItem(null);
          setDbVerifiedIpKey(normalizedIpKey);
        }
      }
      if (activeDuplicateIp) {
        setIpAddressTouched(true);
        setIpAddressShakeTick((t) => t + 1);
        lastWarnedDuplicateIpKeyRef.current = normalizedIpKey;
        const modelSuffix = activeDuplicateIp.modelBarang
          ? ` (${activeDuplicateIp.modelBarang})`
          : '';
        notifyError(
          'IP Address Sudah Terdaftar di Database!',
          `IP Address "${trimmedIpAddress}" sudah terdaftar pada "${activeDuplicateIp.namaBarang}"${modelSuffix}. Gunakan IP Address lain yang unik.`,
          {
            onDismiss: () => ipAddressInputRef.current?.focus(),
          },
        );
        ipAddressInputRef.current?.focus();
        return;
      }
    }
    if (showSimField && trimmedNoSimCard) {
      let activeDuplicateSim = duplicateSimItem;
      if (!activeDuplicateSim && dbVerifiedSimKey !== normalizedSimKey) {
        const freshSimMatch = await checkSimCardExistsInDatabase(trimmedNoSimCard, {
          excludeItemId: editingItem?.id,
          isAdmin,
        }).catch(() => null);
        if (
          freshSimMatch &&
          freshSimMatch.id !== editingItem?.id &&
          normalizeSimKey(freshSimMatch.noSimCard) === normalizedSimKey
        ) {
          activeDuplicateSim = freshSimMatch;
          setDbDuplicateSimItem(freshSimMatch);
          setDbVerifiedSimKey(normalizedSimKey);
        } else {
          setDbDuplicateSimItem(null);
          setDbVerifiedSimKey(normalizedSimKey);
        }
      }
      if (activeDuplicateSim) {
        setNoSimCardTouched(true);
        setNoSimCardShakeTick((t) => t + 1);
        lastWarnedDuplicateSimKeyRef.current = normalizedSimKey;
        const modelSuffix = activeDuplicateSim.modelBarang
          ? ` (${activeDuplicateSim.modelBarang})`
          : '';
        notifyError(
          'Nomor SIM Card Sudah Terdaftar di Database!',
          `Nomor SIM Card "${trimmedNoSimCard}" sudah terdaftar pada "${activeDuplicateSim.namaBarang}"${modelSuffix}. Gunakan nomor SIM Card lain yang unik.`,
          {
            onDismiss: () => noSimCardInputRef.current?.focus(),
          },
        );
        noSimCardInputRef.current?.focus();
        return;
      }
    }
    if (!qrcode.trim()) {
      notifyWarning(
        'Kode QR Wajib Diisi',
        'Kode QR wajib diisi sebelum menyimpan data.',
      );
      return;
    }
    if (!FIELD_LIMITS.tanggalPattern.test(tanggal)) {
      notifyWarning(
        'Format Tanggal Salah',
        'Format tanggal harus menggunakan pola YYYY-MM-DD HH:mm.',
      );
      return;
    }

    const needsStatusDesc = requiresStatusDescription(statusBarang);
    const isDigunakan = isDigunakanStatus(statusBarang);

    if (!needsStatusDesc && !isDigunakan && (gambarList.length === 0 || !gambarList[0]?.trim())) {
      setPhotoTouched(true);
      setPhotoShakeTick((t) => t + 1);
      photoSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      notifyWarning(
        'Foto Dokumentasi Wajib Diunggah',
        'Dokumentasi foto fisik barang wajib dilampirkan (minimal 1 foto). Ambil foto langsung dari Kamera HP atau pilih dari Galeri.',
      );
      return;
    }

    if (needsStatusDesc && !keterangan.trim()) {
      setKeteranganTouched(true);
      notifyWarning(
        'Keterangan Barang Wajib Diisi',
        `Untuk status barang "${statusBarang}", harap isi Keterangan / Deskripsi Barang terlebih dahulu.`,
      );
      return;
    }

    if (isStatusWithReplacement(statusBarang) && penggantiAda && !snPengganti.trim()) {
      setSnPenggantiTouched(true);
      notifyWarning(
        'Nomor SN Pengganti Wajib Diisi',
        `Karena unit pengganti diset "Ada" untuk status "${statusBarang}", harap pilih atau isi No. SN pengganti terlebih dahulu.`,
      );
      return;
    }

    const cleanStatus = statusBarang.trim().toLowerCase();
    const isDigunakanOrPindah =
      cleanStatus === 'digunakan' ||
      cleanStatus.includes('digunakan');

    if (showPenggunaField && penggunaRequired && !pengguna.trim()) {
      notifyWarning(
        `${stdFields?.pengguna.label || 'Pengguna'} Wajib Diisi`,
        `Kolom "${stdFields?.pengguna.label || 'Pengguna'}" diwajibkan oleh skema kategori ini.`,
      );
      return;
    }

    if (showLokasiField && lokasiRequired && !lokasiBarang.trim()) {
      notifyWarning(
        `${stdFields?.lokasi.label || 'Lokasi / Penempatan'} Wajib Diisi`,
        `Kolom "${stdFields?.lokasi.label || 'Lokasi / Penempatan'}" diwajibkan oleh skema kategori ini.`,
      );
      return;
    }

    const activeCustomFields = activeCategorySchema?.customFields ?? [];
    for (const cf of activeCustomFields) {
      const rawVal = customAttributes[cf.id];
      const isEmpty =
        cf.type === 'multiselect'
          ? !Array.isArray(rawVal) || rawVal.length === 0
          : cf.type === 'boolean'
            ? typeof rawVal !== 'boolean'
            : rawVal === undefined ||
              rawVal === null ||
              (typeof rawVal === 'string' && rawVal.trim().length === 0);
      if (cf.required && isEmpty) {
        setCustomFieldTouched((prev) => ({ ...prev, [cf.id]: true }));
        notifyWarning(
          `${cf.label} Wajib Diisi`,
          `Field kustom "${cf.label}" wajib diisi sebelum menyimpan data.`,
        );
        return;
      }
      if (cf.type === 'url' && typeof rawVal === 'string' && rawVal.trim().length > 0) {
        if (!/^https?:\/\/\S+/i.test(rawVal.trim())) {
          setCustomFieldTouched((prev) => ({ ...prev, [cf.id]: true }));
          notifyWarning(
            `Format URL Tidak Valid`,
            `Field "${cf.label}" harus diawali http:// atau https://.`,
          );
          return;
        }
      }
    }

    if (isDigunakanOrPindah) {
      if (showPenggunaField && !pengguna.trim()) {
        notifyWarning(
          'Nama Pengguna Wajib Diisi',
          `Untuk status barang "${statusBarang}", field Nama Pengguna wajib diisi dan tidak boleh kosong sebelum form bisa disimpan.`,
        );
        return;
      }
      const isPindah = !isDigunakanStatus(statusBarang);
      if (isPindah && (gambarList.length === 0 || !gambarList[0]?.trim())) {
        setPhotoTouched(true);
        setPhotoShakeTick((t) => t + 1);
        photoSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        notifyWarning(
          'Foto Dokumentasi Wajib Diunggah',
          `Untuk status barang "${statusBarang}", unggahan foto barang wajib diisi dan tidak boleh kosong sebelum form bisa disimpan.`,
        );
        return;
      }
    }

    snCheckSeqRef.current += 1;
    submittedSnKeyRef.current = normalizedSnKey;
    radioIdCheckSeqRef.current += 1;
    submittedRadioIdKeyRef.current = needsIdRadio ? normalizedRadioIdKey : '';
    ipCheckSeqRef.current += 1;
    submittedIpKeyRef.current = showIpField ? normalizedIpKey : '';
    simCheckSeqRef.current += 1;
    submittedSimKeyRef.current = showSimField ? normalizedSimKey : '';
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const cleanNama = namaBarang.trim();
      const cleanModel = toTitleCase(modelBarang.trim());
      const cleanPengguna = showPenggunaField ? toTitleCase(pengguna.trim()) : '';
      const cleanLokasi = showLokasiField
        ? toTitleCase(lokasiBarang.trim())
        : (editingItem?.lokasiBarang ?? '');
      const cleanKeterangan = shouldClearStatusDescription(statusBarang)
        ? ''
        : toTitleCase(keterangan.trim());
      const cleanCustomAttrs: Record<string, unknown> = {};
      for (const cf of activeCustomFields) {
        const val = customAttributes[cf.id];
        if (val === undefined || val === null) continue;
        if (typeof val === 'string') {
          const trimmed = val.trim();
          if (trimmed) cleanCustomAttrs[cf.id] = trimmed;
        } else if (typeof val === 'number') {
          if (Number.isFinite(val)) cleanCustomAttrs[cf.id] = val;
        } else if (typeof val === 'boolean') {
          cleanCustomAttrs[cf.id] = val;
        } else if (Array.isArray(val)) {
          const arr = val.map((x) => String(x ?? '').trim()).filter(Boolean);
          if (arr.length > 0) cleanCustomAttrs[cf.id] = arr;
        }
      }
      let resolvedKodeBarang = '';
      if (effectiveNeedsKodeBarang || trimmedKodeBarang) {
        if (hasExistingLockedKode) {
          resolvedKodeBarang = (editingItem?.kodeBarang ?? '').trim();
        } else {
          try {
            const freshKode = await getNextSequentialKodeBarangFromDatabase(
              {
                selectedCategoryId: selectedDeviceCategoryId,
                namaBarang: cleanNama,
                modelBarang: cleanModel,
                qrcode: qrcode.trim(),
              },
              {
                excludeItemId: editingItem?.id,
                isAdmin,
                categories: activeCategories,
              },
            );
            resolvedKodeBarang =
              freshKode || trimmedKodeBarang || localSuggestedKodeBarang;
          } catch {
            resolvedKodeBarang = trimmedKodeBarang || localSuggestedKodeBarang;
          }
          if (resolvedKodeBarang) {
            setKodeBarang(resolvedKodeBarang);
          }
        }
      }
      await onSubmit(
        {
          namaBarang: cleanNama,
          modelBarang: cleanModel,
          kodeBarang: effectiveNeedsKodeBarang
            ? resolvedKodeBarang
            : trimmedKodeBarang,
          ipAddress: showIpField ? ipAddress.trim() : '',
          noSimCard: showSimField ? noSimCard.trim() : '',
          idRadio: needsIdRadio ? trimmedIdRadio : '',
          snBarang: trimmedSn,
          pengguna: cleanPengguna,
          lokasiBarang: cleanLokasi,
          customAttributes: cleanCustomAttrs,
          gambar: gambarList[0] ?? '',
          gambarList,
          qrcode: qrcode.trim(),
          tanggal,
          statusBarang,
          keterangan: cleanKeterangan,
          penggantiAda: isStatusWithReplacement(statusBarang) ? penggantiAda : false,
          snPengganti:
            isStatusWithReplacement(statusBarang) && penggantiAda
              ? snPengganti.trim()
              : '',
          jumlahBarang: editingItem?.jumlahBarang ?? 1,
          minStok: editingItem?.minStok ?? 1,
          allowedForUserMovement: Boolean(editingItem?.allowedForUserMovement),
        },
        { keepAddingSameModel },
      );

      if (!editingItem && keepAddingSameModel) {
        const tmplKey = buildCatalogKey(cleanNama, cleanModel);
        setEntryMode('existing');
        setSelectedTemplateKey(tmplKey);
        setKodeRefreshTick((t) => t + 1);
        setKodeBarangTouched(false);
        setKodeBarangShakeTick(0);
        setIpAddress('');
        setIpAddressTouched(false);
        setIpAddressShakeTick(0);
        ipCheckSeqRef.current += 1;
        setDbDuplicateIpItem(null);
        setCheckingDbIp(false);
        setDbVerifiedIpKey('');
        lastWarnedDuplicateIpKeyRef.current = '';
        submittedIpKeyRef.current = '';
        setNoSimCard('');
        setNoSimCardTouched(false);
        setNoSimCardShakeTick(0);
        simCheckSeqRef.current += 1;
        setDbDuplicateSimItem(null);
        setCheckingDbSim(false);
        setDbVerifiedSimKey('');
        lastWarnedDuplicateSimKeyRef.current = '';
        submittedSimKeyRef.current = '';
        setIdRadio('');
        setIdRadioTouched(false);
        setIdRadioShakeTick(0);
        radioIdCheckSeqRef.current += 1;
        setDbDuplicateRadioIdItem(null);
        setCheckingDbRadioId(false);
        setDbVerifiedRadioIdKey('');
        lastWarnedDuplicateRadioIdKeyRef.current = '';
        submittedRadioIdKeyRef.current = '';
        setSnBarang('');
        setQrcode('');
        setQrManuallyEdited(false);
        if (tanggalAutoSync) {
          setTanggal(getLocalTodayDateTime());
        }
        setPengguna('');
        setLokasiBarang('');
        setCustomAttributes(buildDefaultCustomAttributesForCat(selectedDeviceCategoryId));
        setCustomFieldTouched({});
        setKeterangan('');
        setKeteranganTouched(false);
        setPenggantiAda(false);
        setSnPengganti('');
        setSnPenggantiSearch('');
        setSnPenggantiDropdownOpen(false);
        setSnPenggantiTouched(false);
        setGambarList([]);
        setPhotoTouched(false);
        setPhotoShakeTick(0);
        setSnTouched(false);
        setSnShakeTick(0);
        snCheckSeqRef.current += 1;
        setDbDuplicateSnItem(null);
        setCheckingDbSn(false);
        setDbVerifiedSnKey('');
        lastWarnedDuplicateKeyRef.current = '';
        submittedSnKeyRef.current = '';
        if (variant === 'modal') {
          clearNewItemDraft();
        }
        notifySuccess(
          'Unit Tersimpan',
          `${cleanNama} (${cleanModel}) · SN ${trimmedSn} berhasil disimpan. Masukkan SN unit berikutnya.`,
          { sound: 'create' },
        );
        scheduleFocus(() => snInputRef.current?.focus(), 40);
      } else if (variant === 'page') {
        handleResetInlineForm();
      } else {
        if (!editingItem) {
          clearNewItemDraft();
        }
        onClose?.();
      }
    } catch (err) {
      submittedSnKeyRef.current = '';
      submittedRadioIdKeyRef.current = '';
      submittedIpKeyRef.current = '';
      submittedSimKeyRef.current = '';
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan data inventaris.';
      const lowerMsg = msg.toLowerCase();
      const isIdRadioDup =
        lowerMsg.includes('id radio') && lowerMsg.includes('sudah terdaftar');
      const isIpDup =
        lowerMsg.includes('ip address') && lowerMsg.includes('sudah terdaftar');
      const isSimDup =
        (lowerMsg.includes('sim card') || lowerMsg.includes('nomor sim')) &&
        lowerMsg.includes('sudah terdaftar');
      const isSnDup =
        !isIdRadioDup && !isIpDup && !isSimDup && lowerMsg.includes('sudah terdaftar');
      if (isIdRadioDup) {
        setIdRadioShakeTick((t) => t + 1);
      } else if (isIpDup) {
        setIpAddressShakeTick((t) => t + 1);
      } else if (isSimDup) {
        setNoSimCardShakeTick((t) => t + 1);
      } else if (isSnDup) {
        setSnShakeTick((t) => t + 1);
      }
      notifyError('Gagal Menyimpan Barang', msg, {
        onDismiss: () => {
          if (isIdRadioDup) {
            idRadioInputRef.current?.focus();
          } else if (isIpDup) {
            ipAddressInputRef.current?.focus();
          } else if (isSimDup) {
            noSimCardInputRef.current?.focus();
          } else if (isSnDup) {
            snInputRef.current?.focus();
          }
        },
      });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const renderStatusMeta = (st: InventoryStatus) => {
    const resolved = resolveStatusMeta(st, statusRecords);
    return {
      icon: resolved.Icon,
      activeClass: resolved.style.activeButtonClass,
      iconClass: resolved.style.iconClass,
    };
  };

  const formHeaderAndBody = (
    <>
      {/* Header */}
      <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 px-5 py-4 sm:px-7 sm:py-5 dark:border-slate-800">
        <div className="flex min-w-0 items-start gap-3.5">
          <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-blue-700 sm:flex dark:border-slate-700 dark:bg-slate-800 dark:text-sky-400">
            <Package className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2
              id={`${idPrefix}inventory-form-title`}
              className="font-display text-lg font-semibold tracking-tight text-slate-900 sm:text-xl dark:text-white"
              style={{ textWrap: 'balance' }}
            >
              {editingItem
                ? 'Ubah Data Barang'
                : templateItem?.isCategoryPreset
                  ? `Input Barang — ${templateItem.namaBarang}`
                  : 'Tambah Barang Inventaris'}
            </h2>
            <p className="mt-0.5 truncate text-xs text-slate-500 sm:text-[13px] dark:text-slate-400">
              {!editingItem &&
              entryMode === 'existing' &&
              namaBarang.trim() &&
              modelBarang.trim() ? (
                <>
                  Unit baru untuk{' '}
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {namaBarang}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span>{modelBarang}</span>
                </>
              ) : !editingItem && templateItem?.isCategoryPreset ? (
                <>
                  Kategori{' '}
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {templateItem.namaBarang}
                  </span>{' '}
                  terisi otomatis — lengkapi model, nomor seri unik, foto, dan kode QR.
                </>
              ) : (
                'Lengkapi identitas aset, nomor seri unik, penugasan, foto, dan kode QR.'
              )}
            </p>
          </div>
        </div>

        {variant === 'modal' && onClose && (
          <button
            type="button"
            onClick={() => {
              if (!submitting) onClose();
            }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-transparent text-slate-400 transition-colors hover:border-slate-200 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
            aria-label="Tutup formulir"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Form Body */}
      <form
        ref={formScrollRef}
        noValidate
        onSubmit={handleSubmit}
        className={
          variant === 'modal'
            ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
            : 'flex flex-col'
        }
      >
        <div
          className={
            variant === 'modal'
              ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain'
              : ''
          }
        >
                <div className="grid grid-cols-1 lg:grid-cols-12">
                  {/* Left Main Column: Identity, SN, Assignment & Status */}
                  <div className="space-y-6 p-5 sm:p-7 lg:col-span-7">
                    {/* Entry Mode Selector */}
                    {!editingItem && catalogTemplates.length > 0 && controls.inputAllowTemplateReuse && (
                      <div className="space-y-3 border-b border-slate-200/80 pb-5 dark:border-slate-800">
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                              01. Metode Pencatatan
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Pilih barang yang sudah ada agar tidak perlu mengetik ulang nama &amp; model.
                            </p>
                          </div>

                          <div
                            role="tablist"
                            aria-label="Metode input nama dan model barang"
                            className="inline-flex shrink-0 items-center gap-1 self-start rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 shadow-2xs sm:self-auto dark:border-slate-700/80 dark:bg-slate-950/80"
                          >
                            <button
                              type="button"
                              role="tab"
                              aria-selected={entryMode === 'new'}
                              onClick={() => handleSwitchEntryMode('new')}
                              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                                entryMode === 'new'
                                  ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-sky-300 dark:ring-slate-700'
                                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200'
                              }`}
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Input Baru</span>
                            </button>
                            <button
                              type="button"
                              role="tab"
                              aria-selected={entryMode === 'existing'}
                              onClick={() => handleSwitchEntryMode('existing')}
                              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                                entryMode === 'existing'
                                  ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-sky-300 dark:ring-slate-700'
                                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200'
                              }`}
                            >
                              <Layers className="h-3.5 w-3.5" />
                              <span>Model Sama</span>
                              <span
                                className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                                  entryMode === 'existing'
                                    ? 'bg-blue-50 text-blue-700 dark:bg-sky-950/70 dark:text-sky-300'
                                    : 'bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                                }`}
                              >
                                {catalogTemplates.length}
                              </span>
                            </button>
                          </div>
                        </div>

                        {entryMode === 'existing' && (
                          <div className="space-y-2.5 pt-1">
                            <div className="relative">
                              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-400" />
                              <input
                                type="search"
                                value={templateSearch}
                                onChange={(e) => handleTitleCaseInput(e, setTemplateSearch)}
                                onCompositionEnd={(e) => handleTitleCaseCompositionEnd(e, setTemplateSearch)}
                                placeholder="Cari nama barang atau model terdaftar..."
                                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-sky-400 dark:focus:bg-slate-900 dark:focus:ring-sky-400/20"
                              />
                            </div>

                            <div className="max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/50">
                              {filteredCatalogTemplates.length === 0 ? (
                                <p className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                                  Tidak ada model yang cocok. Gunakan tab{' '}
                                  <strong className="text-slate-700 dark:text-slate-200">
                                    Input Baru
                                  </strong>{' '}
                                  untuk barang berbeda.
                                </p>
                              ) : (
                                filteredCatalogTemplates.map((tmpl) => {
                                  const selected =
                                    buildCatalogKey(namaBarang, modelBarang) ===
                                    tmpl.key;
                                  return (
                                    <button
                                      key={tmpl.key}
                                      type="button"
                                      onClick={() =>
                                        handleSelectCatalogTemplate(tmpl)
                                      }
                                      className={`flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors cursor-pointer ${
                                        selected
                                          ? 'bg-blue-50/80 dark:bg-sky-950/45'
                                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                                      }`}
                                    >
                                      <div className="flex min-w-0 items-center gap-3">
                                        <AssetImage
                                          src={tmpl.gambarList[0] ?? ''}
                                          alt={tmpl.namaBarang}
                                          className="h-9 w-9 shrink-0 rounded-lg border border-slate-200/80 dark:border-slate-700"
                                        />
                                        <div className="min-w-0">
                                          <p
                                            className={`truncate text-xs font-semibold ${
                                              selected
                                                ? 'text-blue-800 dark:text-sky-300'
                                                : 'text-slate-900 dark:text-slate-100'
                                            }`}
                                          >
                                            {tmpl.namaBarang}
                                          </p>
                                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                            {tmpl.modelBarang}
                                          </p>
                                        </div>
                                      </div>

                                      <div className="flex shrink-0 items-center gap-2">
                                        <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                          {tmpl.count} unit
                                        </span>
                                        {selected && (
                                          <Check
                                            className="h-4 w-4 text-blue-600 dark:text-sky-400"
                                            aria-hidden="true"
                                          />
                                        )}
                                      </div>
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Section: Identity & Serial */}
                    <div className="space-y-4">
                      {(!editingItem && catalogTemplates.length > 0 && controls.inputAllowTemplateReuse) ? null : (
                        <div>
                          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                            01. Identitas &amp; Nomor Seri
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Setiap aset diidentifikasi melalui nama, model, dan nomor seri unik.
                          </p>
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {!editingItem &&
                        entryMode === 'existing' &&
                        namaBarang.trim() &&
                        modelBarang.trim() ? (
                          <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200/80 bg-blue-50/60 px-3.5 py-3 dark:border-sky-800/60 dark:bg-sky-950/35">
                            <div className="flex min-w-0 items-center gap-3">
                              <AssetImage
                                src={gambarList[0] ?? ''}
                                alt={namaBarang}
                                className="h-11 w-11 shrink-0 rounded-lg border border-blue-200/80 bg-white dark:border-sky-800 dark:bg-slate-900"
                              />
                              <div className="min-w-0">
                                <p className="text-[11px] font-medium text-blue-700 dark:text-sky-300">
                                  Nama &amp; model otomatis terisi dari katalog
                                </p>
                                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                  {namaBarang}{' '}
                                  <span className="font-normal text-slate-500 dark:text-slate-400">
                                    · {modelBarang}
                                  </span>
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleSwitchEntryMode('new')}
                              className="inline-flex min-h-[34px] shrink-0 items-center rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50 whitespace-nowrap dark:border-sky-800 dark:bg-slate-900 dark:text-sky-300 dark:hover:bg-sky-950/70 cursor-pointer"
                            >
                              Ubah ke Input Baru
                            </button>
                          </div>
                        ) : (
                          <>
                            {!editingItem && !hideCategoryQuickPicker && selectableCategories.length > 0 && (
                              <div className="sm:col-span-2">
                                <span className="mb-1.5 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                                  Pilih Jenis / Kategori Barang Cepat
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                  {selectableCategories.map((cat) => {
                                    const activePreset =
                                      selectedDeviceCategoryId === cat.id ||
                                      namaBarang.trim().toLowerCase() ===
                                        cat.defaultNamaBarang.toLowerCase() ||
                                      namaBarang.trim().toLowerCase() ===
                                        cat.shortTitle.toLowerCase();
                                    return (
                                      <button
                                        key={cat.id}
                                        type="button"
                                        onClick={() => {
                                          handleApplyDeviceCategory(cat.id);
                                          scheduleFocus(() => modelInputRef.current?.focus(), 30);
                                        }}
                                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                                          activePreset
                                            ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-300'
                                            : 'border-slate-200 bg-slate-50/80 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-slate-800'
                                        }`}
                                      >
                                        <span className="font-mono text-[10px] opacity-75">
                                          {cat.orderNumber}.
                                        </span>
                                        <span>{cat.shortTitle}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            <div>
                              <div className="mb-1.5 flex items-center justify-between gap-2">
                                <label
                                  htmlFor={`${idPrefix}namaBarang`}
                                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                                >
                                  Nama Barang <span className="text-red-600 dark:text-red-400">*</span>
                                </label>
                                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                  <span>Terkunci</span>
                                </span>
                              </div>
                              <div className="relative">
                                <input
                                  id={`${idPrefix}namaBarang`}
                                  type="text"
                                  required
                                  readOnly
                                  aria-readonly="true"
                                  maxLength={FIELD_LIMITS.namaBarangMax}
                                  value={namaBarang}
                                  placeholder={
                                    activeDeviceCategory?.defaultNamaBarang ??
                                    'Pilih kategori barang di atas'
                                  }
                                  title="Input Nama Barang dikunci dan tidak dapat diedit secara manual"
                                  className="h-[42px] w-full cursor-not-allowed select-none rounded-xl border border-slate-200/90 bg-slate-100/90 pl-3.5 pr-9 text-sm font-medium text-slate-600 focus:outline-none dark:border-slate-700/80 dark:bg-slate-800/75 dark:text-slate-300"
                                />
                                <Lock
                                  className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-400"
                                  aria-hidden="true"
                                />
                              </div>
                              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                {editingItem
                                  ? 'Nama barang dikunci dan tidak dapat diubah.'
                                  : 'Input dikunci — pilih kategori cepat di atas untuk mengganti jenis barang.'}
                              </p>
                            </div>

                            <div>
                              <div className="mb-1.5 flex items-center justify-between gap-2">
                                <label
                                  htmlFor={`${idPrefix}modelBarang`}
                                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                                >
                                  {stdFields?.modelBarang.label || 'Model Barang'}{' '}
                                  <span className="text-red-600 dark:text-red-400">*</span>
                                </label>
                                {categoryModelSuggestions.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setModelSuggestionsOpen((prev) => !prev);
                                      setModelSearchQuery('');
                                    }}
                                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                                      modelSuggestionsOpen
                                        ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-sky-300'
                                        : 'text-blue-600 hover:bg-blue-50 dark:text-sky-400 dark:hover:bg-sky-950/50'
                                    }`}
                                    title="Buka pilihan saran model berdasarkan riwayat penggunaan pada kategori ini"
                                  >
                                    <Sparkles className="h-3 w-3" />
                                    <span>Saran Model ({categoryModelSuggestions.length})</span>
                                    <ChevronDown
                                      className={`h-3 w-3 transition-transform duration-200 ${
                                        modelSuggestionsOpen ? 'rotate-180' : ''
                                      }`}
                                    />
                                  </button>
                                )}
                              </div>

                              <div ref={modelDropdownRef} className="relative">
                                <div className="relative flex items-center">
                                  <input
                                    ref={modelInputRef}
                                    id={`${idPrefix}modelBarang`}
                                    type="text"
                                    required
                                    maxLength={FIELD_LIMITS.modelBarangMax}
                                    value={modelBarang}
                                    onChange={(e) => {
                                      handleTitleCaseInput(e, setModelBarang);
                                      if (!modelSuggestionsOpen && categoryModelSuggestions.length > 0) {
                                        setModelSuggestionsOpen(true);
                                      }
                                    }}
                                    onCompositionEnd={(e) => handleTitleCaseCompositionEnd(e, setModelBarang)}
                                    onBlur={() => setModelBarang((prev) => toTitleCase(prev))}
                                    placeholder={stdFields?.modelBarang.placeholder || modelPlaceholder}
                                    className="h-[42px] w-full rounded-xl border border-slate-200 bg-white pl-3.5 pr-20 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-sky-400 dark:focus:ring-sky-400/20"
                                  />
                                  <div className="absolute right-1.5 flex items-center gap-1">
                                    {modelBarang && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setModelBarang('');
                                          modelInputRef.current?.focus();
                                        }}
                                        className="rounded p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                        title="Kosongkan input model"
                                      >
                                        <X className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                    {categoryModelSuggestions.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setModelSuggestionsOpen((prev) => !prev);
                                          setModelSearchQuery('');
                                        }}
                                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                          modelSuggestionsOpen
                                            ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-sky-300'
                                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                                        }`}
                                        title="Pilih dari saran model yang sering digunakan"
                                      >
                                        <History className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                                        <ChevronDown
                                          className={`h-3 w-3 text-slate-400 transition-transform duration-200 ${
                                            modelSuggestionsOpen ? 'rotate-180' : ''
                                          }`}
                                        />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* Dropdown Menu 'Saran Model' */}
                                {modelSuggestionsOpen && categoryModelSuggestions.length > 0 && (
                                  <div className="absolute left-0 right-0 z-30 mt-1 max-h-80 overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-2xl dark:border-slate-700 dark:bg-slate-900 flex flex-col">
                                    {/* Dropdown Header */}
                                    <div className="mb-2 px-1 pb-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                          <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
                                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                            Saran Model {namaBarang || activeDeviceCategory?.shortTitle || ''}
                                          </span>
                                        </div>
                                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                                          Diurutkan berdasarkan riwayat model paling sering digunakan
                                        </p>
                                      </div>
                                      <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-mono font-bold text-blue-700 dark:bg-blue-950/60 dark:text-sky-300">
                                        {categoryModelSuggestions.length} model
                                      </span>
                                    </div>

                                    {/* Live Search inside Dropdown if > 3 models */}
                                    {categoryModelSuggestions.length > 3 && (
                                      <div className="relative mb-2">
                                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                                        <input
                                          type="text"
                                          value={modelSearchQuery}
                                          onChange={(e) => setModelSearchQuery(e.target.value)}
                                          placeholder="Cari model pada kategori ini..."
                                          className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-400"
                                        />
                                        {modelSearchQuery && (
                                          <button
                                            type="button"
                                            onClick={() => setModelSearchQuery('')}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                          >
                                            <X className="h-3 w-3" />
                                          </button>
                                        )}
                                      </div>
                                    )}

                                    {/* List of Models */}
                                    <div className="max-h-52 overflow-y-auto space-y-1 pr-1 overscroll-contain">
                                      {filteredModelSuggestions.length > 0 ? (
                                        filteredModelSuggestions.map((sugg, idx) => {
                                          const isSelected =
                                            modelBarang.trim().toLowerCase() === sugg.model.toLowerCase();
                                          const isTopUsed = sugg.count > 0 && idx === 0;

                                          return (
                                            <button
                                              key={`sugg-${sugg.model}`}
                                              type="button"
                                              onClick={() => {
                                                setModelBarang(sugg.model);
                                                setModelSuggestionsOpen(false);
                                                setModelSearchQuery('');
                                                scheduleFocus(() => snInputRef.current?.focus(), 40);
                                              }}
                                              className={`group w-full rounded-lg px-2.5 py-2 text-left transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                                                isSelected
                                                  ? 'bg-blue-50 text-blue-900 dark:bg-blue-950/70 dark:text-sky-200 ring-1 ring-blue-500/30'
                                                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-200'
                                              }`}
                                            >
                                              <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                  <span className="font-semibold text-xs tracking-tight text-slate-900 dark:text-white">
                                                    {sugg.model}
                                                  </span>
                                                  {isTopUsed && (
                                                    <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                                                      🔥 Paling Sering
                                                    </span>
                                                  )}
                                                  {sugg.isPreset && (
                                                    <span className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                                      ⭐ Saran Kategori
                                                    </span>
                                                  )}
                                                </div>
                                                <div className="mt-0.5 flex items-center gap-2 text-[10.5px] text-slate-500 dark:text-slate-400">
                                                  {sugg.count > 0 ? (
                                                    <span>
                                                      Digunakan pada <strong className="font-semibold text-slate-700 dark:text-slate-300">{sugg.count} unit</strong>
                                                      {totalCategoryModelItems > 0
                                                        ? ` (${Math.round((sugg.count / totalCategoryModelItems) * 100)}%)`
                                                        : ''}
                                                    </span>
                                                  ) : (
                                                    <span>Belum ada unit terdaftar dengan model ini</span>
                                                  )}
                                                </div>
                                              </div>

                                              <div className="shrink-0 flex items-center gap-1">
                                                {isSelected ? (
                                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-sky-400">
                                                    <Check className="h-4 w-4" />
                                                    <span>Dipilih</span>
                                                  </span>
                                                ) : (
                                                  <span className="text-[11px] font-medium opacity-0 group-hover:opacity-100 transition-opacity text-blue-600 dark:text-sky-400">
                                                    Gunakan
                                                  </span>
                                                )}
                                              </div>
                                            </button>
                                          );
                                        })
                                      ) : (
                                        <div className="py-4 px-2 text-center text-xs text-slate-500 dark:text-slate-400">
                                          <p>Tidak ada saran yang cocok dengan "{modelSearchQuery}".</p>
                                          {modelSearchQuery.trim() && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setModelBarang(toTitleCase(modelSearchQuery.trim()));
                                                setModelSuggestionsOpen(false);
                                                setModelSearchQuery('');
                                              }}
                                              className="mt-2 inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:bg-sky-950/60 dark:text-sky-300 cursor-pointer"
                                            >
                                              <Plus className="h-3 w-3" />
                                              <span>Gunakan "{toTitleCase(modelSearchQuery.trim())}"</span>
                                            </button>
                                          )}
                                        </div>
                                      )}
                                    </div>

                                    {/* Dropdown Footer */}
                                    <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-400">
                                      <span>Ketik manual jika model belum ada di daftar</span>
                                      <button
                                        type="button"
                                        onClick={() => setModelSuggestionsOpen(false)}
                                        className="text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 font-medium cursor-pointer"
                                      >
                                        Tutup
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>

                              {/* Quick chips directly under input for 1-click convenience */}
                              {categoryModelSuggestions.length > 0 && (
                                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                    <History className="h-2.5 w-2.5 text-blue-500 dark:text-sky-400" />
                                    Sering digunakan:
                                  </span>
                                  {categoryModelSuggestions.slice(0, 4).map((sugg) => {
                                    const isSelected =
                                      modelBarang.trim().toLowerCase() === sugg.model.toLowerCase();
                                    return (
                                      <button
                                        key={`chip-${sugg.model}`}
                                        type="button"
                                        onClick={() => {
                                          setModelBarang(sugg.model);
                                          scheduleFocus(() => snInputRef.current?.focus(), 30);
                                        }}
                                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                                          isSelected
                                            ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-300 font-semibold'
                                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800'
                                        }`}
                                        title={`${sugg.model} (${sugg.count > 0 ? `${sugg.count} unit` : 'Saran kategori'})`}
                                      >
                                        <span>{sugg.model}</span>
                                        {sugg.count > 0 && (
                                          <span
                                            className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] tabular-nums ${
                                              isSelected
                                                ? 'bg-blue-200/80 text-blue-800 dark:bg-blue-900 dark:text-sky-200 font-bold'
                                                : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                                            }`}
                                          >
                                            {sugg.count}
                                          </span>
                                        )}
                                      </button>
                                    );
                                  })}
                                  {categoryModelSuggestions.length > 4 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setModelSuggestionsOpen(true);
                                        setModelSearchQuery('');
                                      }}
                                      className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-blue-600 hover:text-blue-700 dark:text-sky-400 dark:hover:text-sky-300 underline cursor-pointer"
                                    >
                                      +{categoryModelSuggestions.length - 4} lainnya
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </>
                        )}

                        {needsKodeBarang && (
                          <div className="sm:col-span-2">
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                              <label
                                htmlFor={`${idPrefix}kodeBarang`}
                                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                              >
                                {stdFields?.kodeBarang.label || 'Kode Barang'}{' '}
                                <span className="text-red-600 dark:text-red-400">*</span>
                              </label>
                              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                <span>Otomatis &amp; Terkunci</span>
                              </span>
                            </div>
                            <div className="relative">
                              <Tag
                                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-400"
                                aria-hidden="true"
                              />
                              <input
                                ref={kodeBarangInputRef}
                                id={`${idPrefix}kodeBarang`}
                                type="text"
                                required
                                readOnly
                                aria-readonly="true"
                                maxLength={FIELD_LIMITS.kodeBarangMax}
                                value={kodeBarang}
                                aria-invalid={kodeBarangEmptyError}
                                aria-describedby={`${idPrefix}kodeBarang-feedback`}
                                title="Kode Barang dibuat otomatis secara berurutan dan dikunci agar tidak dapat diedit"
                                placeholder="Menghasilkan Kode Barang otomatis..."
                                className="h-[42px] w-full cursor-not-allowed select-none rounded-xl border border-slate-200/90 bg-slate-100/90 pl-10 pr-10 font-mono text-sm font-semibold text-slate-700 focus:outline-none dark:border-slate-700/80 dark:bg-slate-800/75 dark:text-slate-200"
                              />
                              {loadingNextKode ? (
                                <Loader2
                                  className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-blue-600 dark:text-sky-400"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Lock
                                  className="pointer-events-none absolute right-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-400"
                                  aria-hidden="true"
                                />
                              )}
                            </div>

                            <div id={`${idPrefix}kodeBarang-feedback`} className="mt-1.5">
                              {kodeBarangEmptyError ? (
                                <motion.p
                                  key={`kode-empty-${kodeBarangShakeTick}`}
                                  initial={{ opacity: 0 }}
                                  animate={{
                                    opacity: 1,
                                    x: kodeBarangShakeTick > 0 ? [0, -5, 5, -3, 3, 0] : 0,
                                  }}
                                  transition={{ duration: 0.22 }}
                                  role="alert"
                                  className="flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400"
                                >
                                  <AlertTriangle
                                    className="h-3.5 w-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    Kode Barang otomatis wajib tersedia untuk kategori HHT, Pager (Pageer), dan VMT.
                                  </span>
                                </motion.p>
                              ) : (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {hasExistingLockedKode
                                    ? 'Kode Barang dikunci permanen dan tidak dapat diedit.'
                                    : 'Dibuat otomatis berurutan (contoh: HHT001, Pageer001, VMT001) dan dikunci agar tidak ganda atau lompat angka.'}
                                </p>
                              )}
                            </div>
                          </div>
                        )}

                        <div className="sm:col-span-2">
                          <label
                            htmlFor={`${idPrefix}snBarang`}
                            className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            {stdFields?.serialNumber.label || 'SN Barang (Serial Number)'}{' '}
                            <span className="text-red-600 dark:text-red-400">*</span>
                          </label>
                          <div className="relative">
                            <input
                              ref={snInputRef}
                              id={`${idPrefix}snBarang`}
                              type="text"
                              maxLength={FIELD_LIMITS.snBarangMax}
                              value={snBarang}
                              onChange={(e) => handleSnChange(e.target.value)}
                              onBlur={() => {
                                setSnTouched(true);
                                if (
                                  submittingRef.current ||
                                  submitting ||
                                  !trimmedSn ||
                                  submittedSnKeyRef.current === normalizedSnKey
                                ) {
                                  return;
                                }
                                if (dbVerifiedSnKey !== normalizedSnKey) {
                                  void verifySerialInDatabase(snBarang, {
                                    notifyOnDuplicate: true,
                                  });
                                } else if (duplicateSnItem && normalizedSnKey) {
                                  warnDuplicateSerialOnce(
                                    duplicateSnItem,
                                    trimmedSn,
                                    normalizedSnKey,
                                  );
                                }
                              }}
                              aria-invalid={snHasError}
                              aria-describedby={`${idPrefix}snBarang-feedback`}
                              placeholder={
                                stdFields?.serialNumber.placeholder ||
                                'Masukkan nomor seri unit (wajib unik)'
                              }
                              className={`h-[42px] w-full rounded-xl border bg-white pl-3.5 pr-10 font-mono text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-400 ${
                                snHasError
                                  ? 'border-red-500 focus:border-red-600 focus:ring-red-500/15 dark:border-red-500/80 dark:focus:ring-red-500/20'
                                  : snIsValid
                                    ? 'border-emerald-500/80 focus:border-emerald-600 focus:ring-emerald-500/15 dark:border-emerald-500/70 dark:focus:ring-emerald-500/20'
                                    : 'border-slate-200 focus:border-blue-600 focus:ring-blue-600/15 dark:border-slate-700 dark:focus:border-sky-400 dark:focus:ring-sky-400/20'
                              }`}
                            />
                            {snHasError ? (
                              <AlertTriangle
                                className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-red-500"
                                aria-hidden="true"
                              />
                            ) : checkingDbSn ? (
                              <Loader2
                                className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-blue-600 dark:text-sky-400"
                                aria-hidden="true"
                              />
                            ) : snIsValid ? (
                              <CheckCircle2
                                className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600 dark:text-emerald-400"
                                aria-hidden="true"
                              />
                            ) : null}
                          </div>

                          <div id={`${idPrefix}snBarang-feedback`} className="mt-1.5">
                            <AnimatePresence mode="wait">
                              {duplicateSnItem ? (
                                <motion.div
                                  key={`dup-${duplicateSnItem.id}-${snShakeTick}`}
                                  initial={{ opacity: 0, x: snShakeTick > 0 ? -6 : 0 }}
                                  animate={{
                                    opacity: 1,
                                    x: snShakeTick > 0 ? [0, -5, 5, -3, 3, 0] : 0,
                                  }}
                                  exit={{ opacity: 0 }}
                                  transition={{ duration: 0.24 }}
                                  role="alert"
                                  aria-live="assertive"
                                  className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-200"
                                >
                                  <p className="flex items-center gap-1.5 font-semibold text-red-900 dark:text-red-100">
                                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
                                    <span>
                                      Peringatan Duplikat Database: Nomor Seri (SN) Sudah Terdaftar
                                    </span>
                                  </p>
                                  <p className="mt-1 leading-relaxed">
                                    SN{' '}
                                    <span className="font-mono font-semibold">
                                      {trimmedSn}
                                    </span>{' '}
                                    sudah digunakan oleh{' '}
                                    <strong>{duplicateSnItem.namaBarang}</strong>
                                    {duplicateSnItem.modelBarang
                                      ? ` (${duplicateSnItem.modelBarang})`
                                      : ''}
                                    {getDisplayKodeBarang(duplicateSnItem)
                                      ? ` · Kode: ${getDisplayKodeBarang(duplicateSnItem)}`
                                      : ''}
                                    {' · '}Status: {duplicateSnItem.statusBarang}
                                    {duplicateSnItem.pengguna
                                      ? ` · Pengguna: ${duplicateSnItem.pengguna}`
                                      : ''}
                                    . Input SN tidak boleh duplikat.
                                  </p>
                                </motion.div>
                              ) : snEmptyError ? (
                                <motion.p
                                  key={`empty-${snShakeTick}`}
                                  initial={{ opacity: 0 }}
                                  animate={{
                                    opacity: 1,
                                    x: snShakeTick > 0 ? [0, -5, 5, -3, 3, 0] : 0,
                                  }}
                                  exit={{ opacity: 0 }}
                                  transition={{ duration: 0.22 }}
                                  role="alert"
                                  className="flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400"
                                >
                                  <AlertTriangle
                                    className="h-3.5 w-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    Nomor Seri (SN) wajib diisi secara manual dan
                                    tidak boleh kosong.
                                  </span>
                                </motion.p>
                              ) : checkingDbSn ? (
                                <motion.p
                                  key="checking-db"
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  exit={{ opacity: 0 }}
                                  className="flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-sky-400"
                                >
                                  <Loader2
                                    className="h-3.5 w-3.5 shrink-0 animate-spin"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    Memeriksa nomor seri <span className="font-mono">{trimmedSn}</span> di database...
                                  </span>
                                </motion.p>
                              ) : snIsValid ? (
                                <motion.p
                                  key="valid"
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  exit={{ opacity: 0 }}
                                  className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"
                                >
                                  <CheckCircle2
                                    className="h-3.5 w-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    SN <span className="font-mono">{trimmedSn}</span>{' '}
                                    tersedia dan belum terdaftar di database.
                                  </span>
                                </motion.p>
                              ) : (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Setiap unit wajib memiliki nomor seri unik dan
                                  diperiksa otomatis ke database.
                                </p>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>

                        {showIpField && (
                            <div className={showSimField ? '' : 'sm:col-span-2'}>
                              <label
                                htmlFor={`${idPrefix}ipAddress`}
                                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                              >
                                {stdFields?.ipAddress.label || 'IP Address'}{' '}
                                <span className="text-[11px] font-normal text-slate-400">(IPv4)</span>
                              </label>
                              <motion.div
                                key={`ip-wrap-${ipAddressShakeTick}`}
                                animate={{
                                  x: ipAddressShakeTick > 0 ? [0, -5, 5, -3, 3, 0] : 0,
                                }}
                                transition={{ duration: 0.24 }}
                                className="relative"
                              >
                                <Globe
                                  className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${
                                    showIpAddressError
                                      ? 'text-red-500 dark:text-red-400'
                                      : showIpAddressValid
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-slate-400 dark:text-slate-400'
                                  }`}
                                  aria-hidden="true"
                                />
                                <input
                                  ref={ipAddressInputRef}
                                  id={`${idPrefix}ipAddress`}
                                  type="text"
                                  inputMode="decimal"
                                  maxLength={15}
                                  value={ipAddress}
                                  onChange={(e) => handleIpAddressChange(e.target.value)}
                                  onBlur={() => {
                                    setIpAddressTouched(true);
                                    if (
                                      submittingRef.current ||
                                      submitting ||
                                      !trimmedIpAddress ||
                                      !ipValidation.valid ||
                                      submittedIpKeyRef.current === normalizedIpKey
                                    ) {
                                      return;
                                    }
                                    if (dbVerifiedIpKey !== normalizedIpKey) {
                                      void verifyIpInDatabase(ipAddress, { notifyOnDuplicate: true });
                                    } else if (duplicateIpItem && normalizedIpKey) {
                                      warnDuplicateIpOnce(duplicateIpItem, trimmedIpAddress, normalizedIpKey);
                                    }
                                  }}
                                  aria-invalid={showIpAddressError}
                                  aria-describedby={`${idPrefix}ipAddress-feedback`}
                                  placeholder={
                                    stdFields?.ipAddress.placeholder || 'Contoh: 192.168.1.100'
                                  }
                                  className={`h-[42px] w-full rounded-xl border bg-white pl-10 pr-10 font-mono text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-400 ${
                                    showIpAddressError
                                      ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20 dark:border-red-500/80'
                                      : showIpAddressValid
                                        ? 'border-emerald-500 focus:border-emerald-600 focus:ring-emerald-500/20 dark:border-emerald-500/70'
                                        : 'border-slate-200 focus:border-blue-600 focus:ring-blue-600/15 dark:border-slate-700 dark:focus:border-sky-400 dark:focus:ring-sky-400/20'
                                  }`}
                                />
                                {duplicateIpItem ? (
                                  <AlertTriangle
                                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-red-500"
                                    aria-hidden="true"
                                  />
                                ) : checkingDbIp ? (
                                  <Loader2
                                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-blue-600 dark:text-sky-400"
                                    aria-hidden="true"
                                  />
                                ) : showIpAddressValid ? (
                                  <CheckCircle2
                                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600 dark:text-emerald-400"
                                    aria-hidden="true"
                                  />
                                ) : showIpAddressError ? (
                                  <AlertTriangle
                                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-red-500 dark:text-red-400"
                                    aria-hidden="true"
                                  />
                                ) : null}
                              </motion.div>

                              <div id={`${idPrefix}ipAddress-feedback`} className="mt-1.5">
                                <AnimatePresence mode="wait">
                                  {duplicateIpItem ? (
                                    <motion.div
                                      key={`dup-ip-${duplicateIpItem.id}-${ipAddressShakeTick}`}
                                      initial={{ opacity: 0, x: ipAddressShakeTick > 0 ? -6 : 0 }}
                                      animate={{
                                        opacity: 1,
                                        x: ipAddressShakeTick > 0 ? [0, -5, 5, -3, 3, 0] : 0,
                                      }}
                                      exit={{ opacity: 0 }}
                                      transition={{ duration: 0.24 }}
                                      role="alert"
                                      aria-live="assertive"
                                      className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-200"
                                    >
                                      <p className="flex items-center gap-1.5 font-semibold text-red-900 dark:text-red-100">
                                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
                                        <span>
                                          Peringatan Duplikat Database: IP Address Sudah Terdaftar
                                        </span>
                                      </p>
                                      <p className="mt-1 leading-relaxed">
                                        IP Address{' '}
                                        <span className="font-mono font-semibold">
                                          {trimmedIpAddress}
                                        </span>{' '}
                                        sudah digunakan oleh{' '}
                                        <strong>{duplicateIpItem.namaBarang}</strong>
                                        {duplicateIpItem.modelBarang
                                          ? ` (${duplicateIpItem.modelBarang})`
                                          : ''}
                                        {getDisplayKodeBarang(duplicateIpItem)
                                          ? ` · Kode: ${getDisplayKodeBarang(duplicateIpItem)}`
                                          : ''}
                                        {' · '}Status: {duplicateIpItem.statusBarang}
                                        {duplicateIpItem.pengguna
                                          ? ` · Pengguna: ${duplicateIpItem.pengguna}`
                                          : ''}
                                        . Input IP Address tidak boleh duplikat.
                                      </p>
                                    </motion.div>
                                  ) : checkingDbIp ? (
                                    <motion.p
                                      key="checking-db-ip"
                                      initial={{ opacity: 0 }}
                                      animate={{ opacity: 1 }}
                                      exit={{ opacity: 0 }}
                                      className="flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-sky-400"
                                    >
                                      <Loader2
                                        className="h-3.5 w-3.5 shrink-0 animate-spin"
                                        aria-hidden="true"
                                      />
                                      <span>
                                        Memeriksa IP <span className="font-mono">{trimmedIpAddress}</span> di database...
                                      </span>
                                    </motion.p>
                                  ) : showIpAddressError ? (
                                    <p role="alert" className="flex items-center gap-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                                      <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                                      <span>{ipValidation.error ?? 'Format IPv4 tidak valid.'}</span>
                                    </p>
                                  ) : showIpAddressValid ? (
                                    <motion.p
                                      key="valid-ip"
                                      initial={{ opacity: 0 }}
                                      animate={{ opacity: 1 }}
                                      exit={{ opacity: 0 }}
                                      className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"
                                    >
                                      <CheckCircle2
                                        className="h-3.5 w-3.5 shrink-0"
                                        aria-hidden="true"
                                      />
                                      <span>
                                        IP <span className="font-mono">{trimmedIpAddress}</span> valid &amp; belum terdaftar.
                                      </span>
                                    </motion.p>
                                  ) : (
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                      Hanya menerima format IPv4 (0.0.0.0 – 255.255.255.255).
                                    </p>
                                  )}
                                </AnimatePresence>
                              </div>
                            </div>
                        )}

                        {showSimField && (
                            <div className={showIpField ? '' : 'sm:col-span-2'}>
                              <label
                                htmlFor={`${idPrefix}noSimCard`}
                                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                              >
                                {stdFields?.noSimCard.label || 'Nomor SIM Card'}
                              </label>
                              <motion.div
                                key={`sim-wrap-${noSimCardShakeTick}`}
                                animate={{
                                  x: noSimCardShakeTick > 0 ? [0, -5, 5, -3, 3, 0] : 0,
                                }}
                                transition={{ duration: 0.24 }}
                                className="relative"
                              >
                                <CreditCard
                                  className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${
                                    simHasDuplicateError
                                      ? 'text-red-500 dark:text-red-400'
                                      : simIsValid
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-slate-400 dark:text-slate-400'
                                  }`}
                                  aria-hidden="true"
                                />
                                <input
                                  ref={noSimCardInputRef}
                                  id={`${idPrefix}noSimCard`}
                                  type="text"
                                  maxLength={FIELD_LIMITS.noSimCardMax}
                                  value={noSimCard}
                                  onChange={(e) => handleNoSimCardChange(e.target.value)}
                                  onBlur={() => {
                                    setNoSimCardTouched(true);
                                    if (
                                      submittingRef.current ||
                                      submitting ||
                                      !trimmedNoSimCard ||
                                      submittedSimKeyRef.current === normalizedSimKey
                                    ) {
                                      return;
                                    }
                                    if (dbVerifiedSimKey !== normalizedSimKey) {
                                      void verifySimInDatabase(noSimCard, { notifyOnDuplicate: true });
                                    } else if (duplicateSimItem && normalizedSimKey) {
                                      warnDuplicateSimOnce(duplicateSimItem, trimmedNoSimCard, normalizedSimKey);
                                    }
                                  }}
                                  aria-invalid={simHasDuplicateError}
                                  aria-describedby={`${idPrefix}noSimCard-feedback`}
                                  placeholder={
                                    stdFields?.noSimCard.placeholder || 'Contoh: 081234567890 / ICCID'
                                  }
                                  className={`h-[42px] w-full rounded-xl border bg-white pl-10 pr-10 font-mono text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-400 ${
                                    simHasDuplicateError
                                      ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20 dark:border-red-500/80'
                                      : simIsValid
                                        ? 'border-emerald-500 focus:border-emerald-600 focus:ring-emerald-500/20 dark:border-emerald-500/70'
                                        : 'border-slate-200 focus:border-blue-600 focus:ring-blue-600/15 dark:border-slate-700 dark:focus:border-sky-400 dark:focus:ring-sky-400/20'
                                  }`}
                                />
                                {simHasDuplicateError ? (
                                  <AlertTriangle
                                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-red-500"
                                    aria-hidden="true"
                                  />
                                ) : checkingDbSim ? (
                                  <Loader2
                                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-blue-600 dark:text-sky-400"
                                    aria-hidden="true"
                                  />
                                ) : simIsValid ? (
                                  <CheckCircle2
                                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600 dark:text-emerald-400"
                                    aria-hidden="true"
                                  />
                                ) : null}
                              </motion.div>

                              <div id={`${idPrefix}noSimCard-feedback`} className="mt-1.5">
                                <AnimatePresence mode="wait">
                                  {duplicateSimItem ? (
                                    <motion.div
                                      key={`dup-sim-${duplicateSimItem.id}-${noSimCardShakeTick}`}
                                      initial={{ opacity: 0, x: noSimCardShakeTick > 0 ? -6 : 0 }}
                                      animate={{
                                        opacity: 1,
                                        x: noSimCardShakeTick > 0 ? [0, -5, 5, -3, 3, 0] : 0,
                                      }}
                                      exit={{ opacity: 0 }}
                                      transition={{ duration: 0.24 }}
                                      role="alert"
                                      aria-live="assertive"
                                      className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-200"
                                    >
                                      <p className="flex items-center gap-1.5 font-semibold text-red-900 dark:text-red-100">
                                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
                                        <span>
                                          Peringatan Duplikat Database: Nomor SIM Card Sudah Terdaftar
                                        </span>
                                      </p>
                                      <p className="mt-1 leading-relaxed">
                                        Nomor SIM Card{' '}
                                        <span className="font-mono font-semibold">
                                          {trimmedNoSimCard}
                                        </span>{' '}
                                        sudah digunakan oleh{' '}
                                        <strong>{duplicateSimItem.namaBarang}</strong>
                                        {duplicateSimItem.modelBarang
                                          ? ` (${duplicateSimItem.modelBarang})`
                                          : ''}
                                        {getDisplayKodeBarang(duplicateSimItem)
                                          ? ` · Kode: ${getDisplayKodeBarang(duplicateSimItem)}`
                                          : ''}
                                        {' · '}Status: {duplicateSimItem.statusBarang}
                                        {duplicateSimItem.pengguna
                                          ? ` · Pengguna: ${duplicateSimItem.pengguna}`
                                          : ''}
                                        . Input Nomor SIM Card tidak boleh duplikat.
                                      </p>
                                    </motion.div>
                                  ) : checkingDbSim ? (
                                    <motion.p
                                      key="checking-db-sim"
                                      initial={{ opacity: 0 }}
                                      animate={{ opacity: 1 }}
                                      exit={{ opacity: 0 }}
                                      className="flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-sky-400"
                                    >
                                      <Loader2
                                        className="h-3.5 w-3.5 shrink-0 animate-spin"
                                        aria-hidden="true"
                                      />
                                      <span>
                                        Memeriksa SIM <span className="font-mono">{trimmedNoSimCard}</span> di database...
                                      </span>
                                    </motion.p>
                                  ) : simIsValid ? (
                                    <motion.p
                                      key="valid-sim"
                                      initial={{ opacity: 0 }}
                                      animate={{ opacity: 1 }}
                                      exit={{ opacity: 0 }}
                                      className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"
                                    >
                                      <CheckCircle2
                                        className="h-3.5 w-3.5 shrink-0"
                                        aria-hidden="true"
                                      />
                                      <span>
                                        Nomor SIM <span className="font-mono">{trimmedNoSimCard}</span> tersedia &amp; siap digunakan.
                                      </span>
                                    </motion.p>
                                  ) : (
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                      Opsional. Masukkan nomor GSM/ICCID SIM Card jika perangkat menggunakan seluler.
                                    </p>
                                  )}
                                </AnimatePresence>
                              </div>
                            </div>
                        )}

                        {needsIdRadio && (
                          <div className="sm:col-span-2">
                            <label
                              htmlFor={`${idPrefix}idRadio`}
                              className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                            >
                              {stdFields?.idRadio.label || 'ID Radio'}{' '}
                              {idRadioRequired ? (
                                <span className="text-red-600 dark:text-red-400">*</span>
                              ) : (
                                <span className="text-[11px] font-normal text-slate-400">
                                  (Opsional)
                                </span>
                              )}
                            </label>
                            <div className="relative">
                              <Radio
                                className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${
                                  idRadioHasError
                                    ? 'text-red-500 dark:text-red-400'
                                    : idRadioIsValid
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-slate-400 dark:text-slate-400'
                                }`}
                                aria-hidden="true"
                              />
                              <input
                                ref={idRadioInputRef}
                                id={`${idPrefix}idRadio`}
                                type="text"
                                required={idRadioRequired}
                                maxLength={FIELD_LIMITS.idRadioMax}
                                value={idRadio}
                                onChange={(e) => handleIdRadioChange(e.target.value)}
                                onBlur={() => {
                                  setIdRadioTouched(true);
                                  if (
                                    submittingRef.current ||
                                    submitting ||
                                    !trimmedIdRadio ||
                                    submittedRadioIdKeyRef.current === normalizedRadioIdKey
                                  ) {
                                    return;
                                  }
                                  if (dbVerifiedRadioIdKey !== normalizedRadioIdKey) {
                                    void verifyRadioIdInDatabase(idRadio, {
                                      notifyOnDuplicate: true,
                                    });
                                  } else if (duplicateRadioIdItem && normalizedRadioIdKey) {
                                    warnDuplicateRadioIdOnce(
                                      duplicateRadioIdItem,
                                      trimmedIdRadio,
                                      normalizedRadioIdKey,
                                    );
                                  }
                                }}
                                aria-invalid={idRadioHasError}
                                aria-describedby={`${idPrefix}idRadio-feedback`}
                                placeholder={
                                  stdFields?.idRadio.placeholder ||
                                  'Masukkan ID Radio (contoh: RAD-001 / 1024)'
                                }
                                className={`h-[42px] w-full rounded-xl border bg-white pl-10 pr-10 font-mono text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-400 ${
                                  idRadioHasError
                                    ? 'border-red-500 focus:border-red-600 focus:ring-red-500/15 dark:border-red-500/80 dark:focus:ring-red-500/20'
                                    : idRadioIsValid
                                      ? 'border-emerald-500/80 focus:border-emerald-600 focus:ring-emerald-500/15 dark:border-emerald-500/70 dark:focus:ring-emerald-500/20'
                                      : 'border-slate-200 focus:border-blue-600 focus:ring-blue-600/15 dark:border-slate-700 dark:focus:border-sky-400 dark:focus:ring-sky-400/20'
                                }`}
                              />
                              {idRadioHasError ? (
                                <AlertTriangle
                                  className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-red-500"
                                  aria-hidden="true"
                                />
                              ) : checkingDbRadioId ? (
                                <Loader2
                                  className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-blue-600 dark:text-sky-400"
                                  aria-hidden="true"
                                />
                              ) : idRadioIsValid ? (
                                <CheckCircle2
                                  className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600 dark:text-emerald-400"
                                  aria-hidden="true"
                                />
                              ) : null}
                            </div>

                            <div id={`${idPrefix}idRadio-feedback`} className="mt-1.5">
                              <AnimatePresence mode="wait">
                                {duplicateRadioIdItem ? (
                                  <motion.div
                                    key={`dup-radio-${duplicateRadioIdItem.id}-${idRadioShakeTick}`}
                                    initial={{ opacity: 0, x: idRadioShakeTick > 0 ? -6 : 0 }}
                                    animate={{
                                      opacity: 1,
                                      x: idRadioShakeTick > 0 ? [0, -5, 5, -3, 3, 0] : 0,
                                    }}
                                    exit={{ opacity: 0 }}
                                    transition={{ duration: 0.24 }}
                                    role="alert"
                                    aria-live="assertive"
                                    className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-200"
                                  >
                                    <p className="flex items-center gap-1.5 font-semibold text-red-900 dark:text-red-100">
                                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
                                      <span>
                                        Peringatan Duplikat Database: ID Radio Sudah Terdaftar
                                      </span>
                                    </p>
                                    <p className="mt-1 leading-relaxed">
                                      ID Radio{' '}
                                      <span className="font-mono font-semibold">
                                        {trimmedIdRadio}
                                      </span>{' '}
                                      sudah digunakan oleh{' '}
                                      <strong>{duplicateRadioIdItem.namaBarang}</strong>
                                      {duplicateRadioIdItem.modelBarang
                                        ? ` (${duplicateRadioIdItem.modelBarang})`
                                        : ''}
                                      {getDisplayKodeBarang(duplicateRadioIdItem)
                                        ? ` · Kode: ${getDisplayKodeBarang(duplicateRadioIdItem)}`
                                        : ''}
                                      {' · '}Status: {duplicateRadioIdItem.statusBarang}
                                      {duplicateRadioIdItem.pengguna
                                        ? ` · Pengguna: ${duplicateRadioIdItem.pengguna}`
                                        : ''}
                                      . Input ID Radio tidak boleh duplikat.
                                    </p>
                                  </motion.div>
                                ) : idRadioEmptyError ? (
                                  <motion.p
                                    key={`empty-radio-${idRadioShakeTick}`}
                                    initial={{ opacity: 0 }}
                                    animate={{
                                      opacity: 1,
                                      x: idRadioShakeTick > 0 ? [0, -5, 5, -3, 3, 0] : 0,
                                    }}
                                    exit={{ opacity: 0 }}
                                    transition={{ duration: 0.22 }}
                                    role="alert"
                                    className="flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400"
                                  >
                                    <AlertTriangle
                                      className="h-3.5 w-3.5 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span>
                                      ID Radio wajib diisi untuk perangkat Radio HT / Radio RIG dan
                                      tidak boleh kosong.
                                    </span>
                                  </motion.p>
                                ) : checkingDbRadioId ? (
                                  <motion.p
                                    key="checking-db-radio"
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    exit={{ opacity: 0 }}
                                    className="flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-sky-400"
                                  >
                                    <Loader2
                                      className="h-3.5 w-3.5 shrink-0 animate-spin"
                                      aria-hidden="true"
                                    />
                                    <span>
                                      Memeriksa ID Radio <span className="font-mono">{trimmedIdRadio}</span> di database...
                                    </span>
                                  </motion.p>
                                ) : idRadioIsValid ? (
                                  <motion.p
                                    key="valid-radio"
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    exit={{ opacity: 0 }}
                                    className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"
                                  >
                                    <CheckCircle2
                                      className="h-3.5 w-3.5 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span>
                                      ID Radio <span className="font-mono">{trimmedIdRadio}</span>{' '}
                                      tersedia dan belum terdaftar di database.
                                    </span>
                                  </motion.p>
                                ) : (
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    ID Radio wajib diisi, unik, dan diperiksa otomatis ke database
                                    untuk perangkat Radio HT &amp; Radio RIG.
                                  </p>
                                )}
                              </AnimatePresence>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Section: Assignment & Status */}
                    <div className="space-y-4 border-t border-slate-200/80 pt-5 dark:border-slate-800">
                      <div>
                        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                          02. Penugasan &amp; Status Unit
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Tentukan penanggung jawab, tanggal pencatatan, dan kondisi unit saat ini.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {showPenggunaField && (
                          <div className="sm:col-span-2">
                            <div className="mb-1.5 flex min-h-[22px] items-center justify-between">
                              <label
                                htmlFor={`${idPrefix}pengguna`}
                                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                              >
                                {stdFields?.pengguna.label || 'Pengguna / Penanggung Jawab'}
                                {penggunaRequired && (
                                  <span className="ml-0.5 text-red-600 dark:text-red-400">*</span>
                                )}
                              </label>
                              {!penggunaRequired && (
                                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                  Opsional
                                </span>
                              )}
                            </div>
                            <div className="relative">
                              <User
                                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-400"
                                aria-hidden="true"
                              />
                              <input
                                id={`${idPrefix}pengguna`}
                                type="text"
                                required={penggunaRequired}
                                maxLength={FIELD_LIMITS.penggunaMax}
                                value={pengguna}
                                onChange={(e) => handleTitleCaseInput(e, setPengguna)}
                                onCompositionEnd={(e) => handleTitleCaseCompositionEnd(e, setPengguna)}
                                onBlur={() => setPengguna((prev) => toTitleCase(prev))}
                                placeholder={
                                  stdFields?.pengguna.placeholder ||
                                  'Nama karyawan atau divisi (opsional)'
                                }
                                className="h-[42px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-sky-400 dark:focus:ring-sky-400/20"
                              />
                            </div>
                            <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                              Personel atau tim yang bertanggung jawab atas unit ini.
                            </p>
                          </div>
                        )}

                        {showLokasiField && (
                          <div className="sm:col-span-2">
                            <div className="mb-1.5 flex min-h-[22px] items-center justify-between">
                                <label
                                htmlFor={`${idPrefix}lokasiBarang`}
                                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                              >
                                {stdFields?.lokasi.label || 'Lokasi / Penempatan'}
                                {lokasiRequired && (
                                  <span className="ml-0.5 text-red-600 dark:text-red-400">*</span>
                                )}
                              </label>
                              {!lokasiRequired && (
                                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                  Opsional
                                </span>
                              )}
                            </div>
                            <div className="relative">
                              <MapPin
                                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-400"
                                aria-hidden="true"
                              />
                              <input
                                id={`${idPrefix}lokasiBarang`}
                                type="text"
                                required={lokasiRequired}
                                maxLength={120}
                                value={lokasiBarang}
                                onChange={(e) => handleTitleCaseInput(e, setLokasiBarang)}
                                onCompositionEnd={(e) =>
                                  handleTitleCaseCompositionEnd(e, setLokasiBarang)
                                }
                                onBlur={() => setLokasiBarang((prev) => toTitleCase(prev))}
                                placeholder={
                                  stdFields?.lokasi.placeholder ||
                                  'Contoh: Pos Utama, Ruang Server, Gate Timur'
                                }
                                className="h-[42px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-sky-400 dark:focus:ring-sky-400/20"
                              />
                            </div>
                          </div>
                        )}

                        <div className="sm:col-span-2">
                          <div className="mb-1.5 flex min-h-[22px] items-center justify-between gap-2">
                            <label
                              htmlFor={`${idPrefix}tanggal`}
                              className="block text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap"
                            >
                              Tanggal Pencatatan <span className="text-red-600 dark:text-red-400">*</span>
                            </label>
                            {!editingItem && tanggalAutoSync ? (
                              <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30 whitespace-nowrap">
                                <span className="relative flex h-1.5 w-1.5">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                                </span>
                                Otomatis · Waktu Sekarang
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setTanggal(getLocalTodayDateTime());
                                  if (!editingItem) {
                                    setTanggalAutoSync(true);
                                  }
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 hover:underline dark:text-sky-400 cursor-pointer whitespace-nowrap"
                              >
                                {editingItem ? 'Set Waktu Sekarang' : 'Gunakan Waktu Sekarang'}
                              </button>
                            )}
                          </div>
                          <div className="relative">
                            <Calendar
                              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-400"
                              aria-hidden="true"
                            />
                            <input
                              id={`${idPrefix}tanggal`}
                              type="datetime-local"
                              value={tanggal.replace(' ', 'T')}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (!val) {
                                  setTanggal(getLocalTodayDateTime());
                                  if (!editingItem) {
                                    setTanggalAutoSync(true);
                                  }
                                  return;
                                }
                                setTanggal(val.replace('T', ' '));
                                if (!editingItem) {
                                  setTanggalAutoSync(false);
                                }
                              }}
                              className="h-[42px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 font-mono text-sm text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 [color-scheme:light] dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:[color-scheme:dark] dark:focus:border-sky-400 dark:focus:ring-sky-400/20"
                            />
                          </div>
                          <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                            {!editingItem && tanggalAutoSync
                              ? 'Waktu diperbarui otomatis mengikuti waktu saat ini.'
                              : 'Waktu pencatatan diisi manual sesuai tanggal yang dipilih.'}
                          </p>
                        </div>

                        <div className="sm:col-span-2">
                          <span
                            id={`${idPrefix}statusBarang-label`}
                            className="mb-2 block text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            Status Barang <span className="text-red-600 dark:text-red-400">*</span>
                          </span>
                          <div
                            role="radiogroup"
                            aria-labelledby={`${idPrefix}statusBarang-label`}
                            className="flex flex-wrap gap-2"
                          >
                            {formStatusOptions.map((st) => {
                              const active = statusBarang === st;
                              const meta = renderStatusMeta(st);
                              const Icon = meta.icon;
                              return (
                                <button
                                  key={st}
                                  type="button"
                                  role="radio"
                                  aria-checked={active}
                                  onClick={() => {
                                    setStatusTouched(true);
                                    setStatusBarang(st);
                                    if (shouldClearStatusDescription(st)) {
                                      setKeterangan('');
                                      setKeteranganTouched(false);
                                    }
                                  }}
                                  className={`inline-flex min-h-[40px] flex-1 basis-[calc(50%-0.25rem)] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all whitespace-nowrap sm:basis-auto cursor-pointer ${
                                    active
                                      ? meta.activeClass
                                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-slate-800/60 dark:hover:text-slate-200'
                                  }`}
                                >
                                  <Icon
                                    className={`h-3.5 w-3.5 shrink-0 ${
                                      active
                                        ? meta.iconClass
                                        : 'text-slate-400 dark:text-slate-400'
                                    }`}
                                    aria-hidden="true"
                                  />
                                  <span>{st}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {requiresStatusDescription(statusBarang) && (
                          <div className="sm:col-span-2 space-y-3.5 rounded-xl border border-amber-200/90 bg-amber-50/50 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/20">
                            {/* Menu Toggle Switch Pengganti Ada/Tidak Ada (khusus status Perbaikan, Rusak, Hilang) */}
                            {isStatusWithReplacement(statusBarang) && (
                              <div className="rounded-xl border border-amber-200/80 bg-white/80 p-3.5 transition-all dark:border-slate-800 dark:bg-slate-900/70">
                                <div className="flex items-center justify-between gap-3">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <ArrowRightLeft className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                        Unit Pengganti
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                      Tersedia unit pengganti untuk barang {statusBarang.toLowerCase()} ini?
                                    </p>
                                  </div>

                                  {/* Toggle Switch */}
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPenggantiAda(false);
                                        setSnPengganti('');
                                        setSnPenggantiSearch('');
                                        setSnPenggantiDropdownOpen(false);
                                        setSnPenggantiTouched(false);
                                      }}
                                      className={`text-xs cursor-pointer select-none transition-colors ${
                                        !penggantiAda
                                          ? 'font-semibold text-slate-900 dark:text-white'
                                          : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                                      }`}
                                    >
                                      Tidak Ada
                                    </button>
                                    <button
                                      type="button"
                                      role="switch"
                                      aria-checked={penggantiAda}
                                      onClick={() => {
                                        setPenggantiAda((prev) => {
                                          const next = !prev;
                                          if (!next) {
                                            setSnPengganti('');
                                            setSnPenggantiSearch('');
                                            setSnPenggantiDropdownOpen(false);
                                            setSnPenggantiTouched(false);
                                          }
                                          return next;
                                        });
                                      }}
                                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 ${
                                        penggantiAda
                                          ? 'bg-blue-600'
                                          : 'bg-slate-300 dark:bg-slate-700'
                                      }`}
                                    >
                                      <span
                                        aria-hidden="true"
                                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                                          penggantiAda ? 'translate-x-5' : 'translate-x-0'
                                        }`}
                                      />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setPenggantiAda(true)}
                                      className={`text-xs cursor-pointer select-none transition-colors ${
                                        penggantiAda
                                          ? 'font-semibold text-blue-600 dark:text-sky-400'
                                          : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                                      }`}
                                    >
                                      Ada
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Input SN Pengganti: Hanya muncul jika pengganti "Ada" */}
                            {isStatusWithReplacement(statusBarang) && penggantiAda && (
                              <div className="space-y-2 rounded-xl border border-blue-200 bg-white/90 p-3 shadow-xs dark:border-blue-900/60 dark:bg-slate-900/80">
                                <div className="flex items-center justify-between gap-2">
                                  <label
                                    htmlFor={`${idPrefix}snPengganti`}
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
                                  >
                                    <Tag className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                                    <span>
                                      No. SN Pengganti{' '}
                                      <span className="text-red-600 dark:text-red-400">*</span>
                                    </span>
                                  </label>
                                  <span className="text-[11px] font-medium text-blue-700 dark:text-sky-300">
                                    {availableReplacementCandidates.length} Unit Tersedia/Standby
                                  </span>
                                </div>

                                {selectedReplacementCandidate && (
                                  <div className="flex items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50/60 p-2.5 dark:border-blue-800 dark:bg-blue-950/30">
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-2">
                                        <span className="font-mono text-xs font-bold text-blue-700 dark:text-sky-300">
                                          SN: {selectedReplacementCandidate.snBarang}
                                        </span>
                                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                                          {selectedReplacementCandidate.statusBarang}
                                        </span>
                                      </div>
                                      <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                                        {selectedReplacementCandidate.namaBarang} · {selectedReplacementCandidate.modelBarang}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSnPengganti('');
                                        setSnPenggantiSearch('');
                                        setSnPenggantiDropdownOpen(true);
                                      }}
                                      className="shrink-0 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                                    >
                                      Ganti
                                    </button>
                                  </div>
                                )}

                                <div ref={snPenggantiDropdownRef} className="relative">
                                  <div className="relative flex items-center">
                                    <input
                                      id={`${idPrefix}snPengganti`}
                                      type="text"
                                      required
                                      value={snPengganti}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setSnPengganti(val);
                                        setSnPenggantiSearch(val);
                                        setSnPenggantiDropdownOpen(true);
                                      }}
                                      onFocus={() => setSnPenggantiDropdownOpen(true)}
                                      onBlur={() => setSnPenggantiTouched(true)}
                                      placeholder={
                                        availableReplacementCandidates.length > 0
                                          ? 'Pilih atau cari SN dari status Tersedia / Standby...'
                                          : 'Ketik No. SN Pengganti...'
                                      }
                                      className={`w-full rounded-xl border bg-white py-2 pl-3.5 pr-20 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 dark:bg-slate-950/70 dark:text-white dark:placeholder:text-slate-500 ${
                                        snPenggantiTouched && !snPengganti.trim()
                                          ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20 dark:border-red-500/80'
                                          : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20 dark:border-slate-700 dark:focus:border-sky-400'
                                      }`}
                                    />
                                    <div className="absolute right-1.5 flex items-center gap-1">
                                      {snPengganti && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setSnPengganti('');
                                            setSnPenggantiSearch('');
                                          }}
                                          className="rounded p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                          title="Hapus"
                                        >
                                          <X className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => setSnPenggantiDropdownOpen((prev) => !prev)}
                                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                                        title="Daftar unit Tersedia/Standby"
                                      >
                                        <Search className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </div>

                                  {snPenggantiDropdownOpen && (
                                    <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                                      {filteredReplacementCandidates.length > 0 ? (
                                        <div className="space-y-1">
                                          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                            Pilih SN Pengganti (Tersedia / Standby)
                                          </div>
                                          {filteredReplacementCandidates.map((cand) => {
                                            const isSelected =
                                              snPengganti.trim().toLowerCase() ===
                                              cand.snBarang.trim().toLowerCase();
                                            return (
                                              <button
                                                key={cand.id}
                                                type="button"
                                                onClick={() => {
                                                  setSnPengganti(cand.snBarang);
                                                  setSnPenggantiSearch('');
                                                  setSnPenggantiDropdownOpen(false);
                                                  setSnPenggantiTouched(true);
                                                }}
                                                className={`w-full text-left rounded-lg p-2 transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                                                  isSelected
                                                    ? 'bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-blue-200'
                                                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/80'
                                                }`}
                                              >
                                                <div className="min-w-0 flex-1">
                                                  <div className="flex items-center gap-1.5">
                                                    <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                                                      {cand.snBarang}
                                                    </span>
                                                    <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                                      {cand.statusBarang}
                                                    </span>
                                                  </div>
                                                  <p className="truncate text-[11px] text-slate-600 dark:text-slate-300">
                                                    {cand.namaBarang} · {cand.modelBarang}
                                                  </p>
                                                </div>
                                                {isSelected && (
                                                  <Check className="h-4 w-4 text-blue-600 dark:text-sky-400 shrink-0" />
                                                )}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      ) : (
                                        <div className="p-3 text-center text-xs text-slate-500 dark:text-slate-400">
                                          {availableReplacementCandidates.length === 0
                                            ? `Tidak ada unit berstatus "Tersedia" atau "Standby" di tabel "${namaBarang || 'ini'}". Anda dapat mengetik No. SN secara manual.`
                                            : `Tidak ada data cocok dengan "${snPenggantiSearch}".`}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}

                            <div>
                              <div className="mb-1.5 flex items-center justify-between gap-2">
                                <label
                                  htmlFor={`${idPrefix}keterangan`}
                                  className="block text-xs font-semibold text-slate-800 dark:text-slate-100"
                                >
                                  Keterangan / Deskripsi Barang ({statusBarang}){' '}
                                  <span className="text-red-600 dark:text-red-400">*</span>
                                </label>
                                <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                  {keterangan.length}/{FIELD_LIMITS.keteranganMax}
                                </span>
                              </div>
                              <textarea
                                id={`${idPrefix}keterangan`}
                                rows={3}
                                maxLength={FIELD_LIMITS.keteranganMax}
                                value={keterangan}
                                onChange={(e) => handleTitleCaseInput(e, setKeterangan)}
                                onCompositionEnd={(e) => handleTitleCaseCompositionEnd(e, setKeterangan)}
                                onBlur={() => {
                                  setKeterangan((prev) => toTitleCase(prev));
                                  setKeteranganTouched(true);
                                }}
                                placeholder={`Tuliskan keterangan / deskripsi kondisi barang berstatus ${statusBarang}...`}
                                aria-invalid={keteranganTouched && !keterangan.trim()}
                                className={`w-full resize-y rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 dark:bg-slate-950/70 dark:text-slate-100 dark:placeholder:text-slate-500 ${
                                  keteranganTouched && !keterangan.trim()
                                    ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20 dark:border-red-500/80'
                                    : 'border-slate-200 focus:border-blue-600 focus:ring-blue-600/15 dark:border-slate-700 dark:focus:border-sky-400 dark:focus:ring-sky-400/20'
                                }`}
                              />
                              {keteranganTouched && !keterangan.trim() ? (
                                <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                  Keterangan / deskripsi barang wajib diisi untuk status {statusBarang}.
                                </p>
                              ) : (
                                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                  Catat kronologi, kerusakan, atau detail kondisi unit. Unggah foto bersifat opsional untuk status ini.
                                </p>
                              )}
                            </div>
                          </div>
                        )}

                        {!requiresStatusDescription(statusBarang) && isDigunakanStatus(statusBarang) && (
                          <div className="sm:col-span-2 space-y-2 rounded-xl border border-blue-200/90 bg-blue-50/50 p-3.5 dark:border-blue-900/60 dark:bg-blue-950/20">
                            <div className="mb-1 flex items-center justify-between gap-2">
                              <label
                                htmlFor={`${idPrefix}keterangan`}
                                className="block text-xs font-semibold text-slate-800 dark:text-slate-100"
                              >
                                Catatan Penggunaan / Penugasan (Opsional)
                              </label>
                              <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                {keterangan.length}/{FIELD_LIMITS.keteranganMax}
                              </span>
                            </div>
                            <textarea
                              id={`${idPrefix}keterangan`}
                              rows={2}
                              maxLength={FIELD_LIMITS.keteranganMax}
                              value={keterangan}
                              onChange={(e) => handleTitleCaseInput(e, setKeterangan)}
                              onCompositionEnd={(e) => handleTitleCaseCompositionEnd(e, setKeterangan)}
                              onBlur={() => setKeterangan((prev) => toTitleCase(prev))}
                              placeholder="Tuliskan catatan peruntukan atau detail penugasan unit saat digunakan (opsional)..."
                              className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-400 dark:focus:ring-sky-400/20"
                            />
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Catatan peruntukan unit atau keperluan kerja personel yang bertugas.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {activeCategorySchema && activeCategorySchema.customFields.length > 0 && (
                      <div className="space-y-4 border-t border-slate-200/80 pt-5 dark:border-slate-800">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="flex items-center gap-1.5 font-display text-sm font-semibold text-slate-900 dark:text-white">
                              <Sliders className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                              <span>03. Spesifikasi &amp; Kolom Kustom Kategori</span>
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Atribut khusus untuk kategori {activeDeviceCategory?.shortTitle ?? namaBarang}.
                            </p>
                          </div>
                          <span className="shrink-0 rounded-lg border border-blue-200/80 bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-sky-300">
                            {activeCategorySchema.customFields.length} field
                          </span>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          {activeCategorySchema.customFields.map(
                            (cf: CategoryCustomFieldDefinition) => {
                              const rawVal = customAttributes[cf.id];
                              const touched = Boolean(customFieldTouched[cf.id]);
                              const isFullWidth =
                                cf.type === 'textarea' ||
                                cf.type === 'multiselect' ||
                                cf.type === 'boolean';
                              const setVal = (nextVal: unknown) => {
                                setCustomAttributes((prev) => ({
                                  ...prev,
                                  [cf.id]: nextVal,
                                }));
                                setCustomFieldTouched((prev) => ({
                                  ...prev,
                                  [cf.id]: true,
                                }));
                              };
                              const isEmptyError =
                                touched &&
                                cf.required &&
                                (cf.type === 'multiselect'
                                  ? !Array.isArray(rawVal) || rawVal.length === 0
                                  : cf.type === 'boolean'
                                    ? typeof rawVal !== 'boolean'
                                    : rawVal === undefined ||
                                      rawVal === null ||
                                      String(rawVal).trim().length === 0);

                              return (
                                <div
                                  key={cf.id}
                                  className={isFullWidth ? 'sm:col-span-2' : ''}
                                >
                                  <div className="mb-1.5 flex items-center justify-between gap-2">
                                    <label
                                      htmlFor={`${idPrefix}cf-${cf.id}`}
                                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                                    >
                                      {cf.label}
                                      {cf.unit ? (
                                        <span className="ml-1 font-mono text-[11px] text-slate-400">
                                          ({cf.unit})
                                        </span>
                                      ) : null}
                                      {cf.required && (
                                        <span className="ml-0.5 text-red-600 dark:text-red-400">
                                          *
                                        </span>
                                      )}
                                    </label>
                                    {!cf.required && (
                                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                        Opsional
                                      </span>
                                    )}
                                  </div>

                                  {cf.type === 'textarea' ? (
                                    <textarea
                                      id={`${idPrefix}cf-${cf.id}`}
                                      rows={3}
                                      required={cf.required}
                                      maxLength={600}
                                      value={typeof rawVal === 'string' ? rawVal : ''}
                                      onChange={(e) => setVal(e.target.value)}
                                      placeholder={cf.placeholder || `Masukkan ${cf.label}...`}
                                      className={`w-full resize-y rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-400 ${
                                        isEmptyError
                                          ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20'
                                          : 'border-slate-200 focus:border-blue-600 focus:ring-blue-600/15 dark:border-slate-700 dark:focus:border-sky-400 dark:focus:ring-sky-400/20'
                                      }`}
                                    />
                                  ) : cf.type === 'select' || cf.type === 'badge_select' ? (
                                    <select
                                      id={`${idPrefix}cf-${cf.id}`}
                                      required={cf.required}
                                      value={typeof rawVal === 'string' ? rawVal : ''}
                                      onChange={(e) => setVal(e.target.value)}
                                      className={`h-[42px] w-full rounded-xl border bg-white px-3.5 text-sm text-slate-900 transition-colors focus:outline-none focus:ring-2 dark:bg-slate-950/60 dark:text-slate-100 ${
                                        isEmptyError
                                          ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20'
                                          : 'border-slate-200 focus:border-blue-600 focus:ring-blue-600/15 dark:border-slate-700 dark:focus:border-sky-400 dark:focus:ring-sky-400/20'
                                      }`}
                                    >
                                      <option value="">
                                        {cf.placeholder || `-- Pilih ${cf.label} --`}
                                      </option>
                                      {(cf.options ?? []).map((opt) => (
                                        <option key={opt} value={opt}>
                                          {opt}
                                        </option>
                                      ))}
                                    </select>
                                  ) : cf.type === 'multiselect' ? (
                                    <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-950/60">
                                      {(cf.options ?? []).length === 0 ? (
                                        <span className="text-xs text-slate-400">
                                          Belum ada pilihan opsi.
                                        </span>
                                      ) : (
                                        (cf.options ?? []).map((opt) => {
                                          const currentArr = Array.isArray(rawVal)
                                            ? rawVal.map(String)
                                            : [];
                                          const checked = currentArr.includes(opt);
                                          return (
                                            <button
                                              key={opt}
                                              type="button"
                                              onClick={() => {
                                                const nextArr = checked
                                                  ? currentArr.filter((x) => x !== opt)
                                                  : [...currentArr, opt];
                                                setVal(nextArr);
                                              }}
                                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                                checked
                                                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-300'
                                                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                              }`}
                                            >
                                              {checked && <Check className="h-3 w-3" />}
                                              <span>{opt}</span>
                                            </button>
                                          );
                                        })
                                      )}
                                    </div>
                                  ) : cf.type === 'boolean' ? (
                                    <label
                                      htmlFor={`${idPrefix}cf-${cf.id}`}
                                      className="flex h-[42px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 text-xs cursor-pointer dark:border-slate-700 dark:bg-slate-950/60"
                                    >
                                      <span className="font-medium text-slate-700 dark:text-slate-200">
                                        {rawVal === true ? 'Ya / Aktif' : 'Tidak / Nonaktif'}
                                      </span>
                                      <input
                                        id={`${idPrefix}cf-${cf.id}`}
                                        type="checkbox"
                                        checked={Boolean(rawVal)}
                                        onChange={(e) => setVal(e.target.checked)}
                                        className="h-4 w-4 accent-blue-600 rounded"
                                      />
                                    </label>
                                  ) : (
                                    <input
                                      id={`${idPrefix}cf-${cf.id}`}
                                      type={
                                        cf.type === 'number' || cf.type === 'currency'
                                          ? 'number'
                                          : cf.type === 'date'
                                            ? 'date'
                                            : cf.type === 'url'
                                              ? 'url'
                                              : 'text'
                                      }
                                      step={cf.type === 'number' ? 'any' : undefined}
                                      required={cf.required}
                                      maxLength={cf.type === 'number' || cf.type === 'currency' ? undefined : 240}
                                      value={
                                        typeof rawVal === 'number'
                                          ? String(rawVal)
                                          : typeof rawVal === 'string'
                                            ? rawVal
                                            : ''
                                      }
                                      onChange={(e) => {
                                        if (cf.type === 'number' || cf.type === 'currency') {
                                          const num = e.target.value === '' ? undefined : Number(e.target.value);
                                          setVal(num !== undefined && Number.isFinite(num) ? num : '');
                                        } else {
                                          setVal(e.target.value);
                                        }
                                      }}
                                      placeholder={
                                        cf.placeholder ||
                                        (cf.type === 'url'
                                          ? 'https://...'
                                          : cf.type === 'currency'
                                            ? 'Contoh: 2500000'
                                            : `Masukkan ${cf.label}...`)
                                      }
                                      className={`h-[42px] w-full rounded-xl border bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-400 ${
                                        cf.type === 'number' || cf.type === 'currency' || cf.type === 'date'
                                          ? 'font-mono'
                                          : ''
                                      } ${
                                        isEmptyError
                                          ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20'
                                          : 'border-slate-200 focus:border-blue-600 focus:ring-blue-600/15 dark:border-slate-700 dark:focus:border-sky-400 dark:focus:ring-sky-400/20'
                                      }`}
                                    />
                                  )}

                                  {isEmptyError ? (
                                    <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                                      {cf.label} wajib diisi.
                                    </p>
                                  ) : cf.hint ? (
                                    <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                                      {cf.hint}
                                    </p>
                                  ) : null}
                                </div>
                              );
                            },
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right Studio Column: Live QR Preview & Asset Photos */}
                  <div className="space-y-6 border-t border-slate-200/80 bg-slate-50/75 p-5 sm:p-7 lg:col-span-5 lg:border-t-0 lg:border-l dark:border-slate-800 dark:bg-slate-950/45">
                    {/* Live Label QR Preview */}
                    {controls.inputShowQrPreview ? (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                            Label &amp; Kode QR
                          </h3>
                          {qrManuallyEdited && trimmedSn && (
                            <button
                              type="button"
                              onClick={() => {
                                setQrManuallyEdited(false);
                                setQrcode(`${activeQrPrefix}|${trimmedSn}`);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline dark:text-sky-400 cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Reset ke SN</span>
                            </button>
                          )}
                        </div>

                        {/* 2 Tampilan Tab Switcher: QR Code & Barcode */}
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-100/90 p-1 dark:bg-slate-800/80">
                          <div className="flex flex-1 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setLabelCodeMode('qr')}
                              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                                labelCodeMode === 'qr'
                                  ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-sky-300'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                              }`}
                            >
                              <QrCode className="h-3.5 w-3.5" />
                              <span>QR Code</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setLabelCodeMode('barcode')}
                              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                                labelCodeMode === 'barcode'
                                  ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-sky-300'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                              }`}
                            >
                              <Barcode className="h-3.5 w-3.5" />
                              <span>Barcode</span>
                            </button>
                          </div>
                        </div>

                        {/* Dynamic Asset Label Preview Strip: QR Code or Barcode */}
                        {labelCodeMode === 'qr' ? (
                          <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 shadow-2xs">
                            <div className="shrink-0 rounded-lg border border-slate-200 bg-white p-1.5 dark:border-slate-700">
                              <QrCodeImage value={qrcode || snBarang} size={76} />
                            </div>
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="inline-block rounded bg-blue-50 px-1.5 py-0.2 font-mono text-[9px] font-bold text-blue-700 uppercase dark:bg-blue-950 dark:text-sky-300">
                                  Format QR Code
                                </span>
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate font-mono">
                                  {activeQrPrefix}
                                </span>
                              </div>
                              <p className="truncate font-display text-sm font-semibold text-slate-900 dark:text-white">
                                {namaBarang.trim() || 'Nama Barang'}
                              </p>
                              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                {modelBarang.trim() || 'Model belum diisi'}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                <span className="font-mono font-medium text-slate-700 tabular-nums dark:text-slate-300">
                                  {trimmedSn || 'SN-BARANG'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{statusBarang}</span>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 shadow-2xs">
                            <div className="flex items-center justify-between gap-1 border-b border-slate-100 pb-1.5 dark:border-slate-800">
                              <span className="inline-block rounded bg-indigo-50 px-1.5 py-0.2 font-mono text-[9px] font-bold text-indigo-700 uppercase dark:bg-indigo-950 dark:text-indigo-300">
                                Format Barcode (Code 128)
                              </span>
                              <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                                {statusBarang}
                              </span>
                            </div>
                            <div className="flex flex-col items-center justify-center rounded-lg border border-slate-100 bg-slate-50/70 p-2 dark:border-slate-800 dark:bg-slate-950/40">
                              <BarcodeImage
                                value={trimmedSn || qrcode || 'SN-BARANG'}
                                height={44}
                                width={1.3}
                                displayValue={true}
                                fontSize={10}
                              />
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                                {namaBarang.trim() || 'Nama Barang'} {modelBarang.trim() ? `· ${modelBarang.trim()}` : ''}
                              </span>
                              <span className="font-mono text-[10px] text-slate-400 shrink-0">1D Linear</span>
                            </div>
                          </div>
                        )}

                        <div>
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <label
                              htmlFor={`${idPrefix}qrcode`}
                              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                            >
                              {labelCodeMode === 'qr' ? 'Nilai Kode QR' : 'Nilai Barcode / Kode Aset'}{' '}
                              <span className="text-red-600 dark:text-red-400">*</span>
                            </label>
                            <span className="text-[10.5px] font-mono text-slate-400">
                              {labelCodeMode === 'qr' ? 'Matriks 2D' : 'Linier 1D'}
                            </span>
                          </div>
                          <div className="relative">
                            {labelCodeMode === 'qr' ? (
                              <QrCode
                                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-400"
                                aria-hidden="true"
                              />
                            ) : (
                              <Barcode
                                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-400"
                                aria-hidden="true"
                              />
                            )}
                            <input
                              id={`${idPrefix}qrcode`}
                              type="text"
                              maxLength={FIELD_LIMITS.qrcodeMax}
                              value={qrcode}
                              onChange={(e) => {
                                setQrManuallyEdited(true);
                                setQrcode(e.target.value);
                              }}
                              placeholder={labelCodeMode === 'qr' ? 'INV|SN-INV-2026-0001' : 'SN-INV-2026-0001'}
                              className="h-[40px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-sky-400 dark:focus:ring-sky-400/20"
                            />
                          </div>
                          <p className="mt-1.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                            {labelCodeMode === 'qr'
                              ? 'Otomatis mengikuti SN barang dan siap dicetak menjadi stiker aset matriks QR.'
                              : 'Otomatis mengikuti SN barang dan siap dipindai menggunakan scanner barcode 1D.'}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <QrCode className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                          <span>Kode QR diatur otomatis:</span>
                        </div>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white">{qrcode || `${activeQrPrefix}|${trimmedSn || 'SN'}`}</span>
                      </div>
                    )}

                    {/* Photo Documentation */}
                    <div ref={photoSectionRef} className="space-y-3 border-t border-slate-200/80 pt-5 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                            Dokumentasi Foto{' '}
                            {!requiresStatusDescription(statusBarang) && (
                              <span className="text-red-600 dark:text-red-400">*</span>
                            )}
                          </span>
                          {gambarList.length === 0 ? (
                            requiresStatusDescription(statusBarang) ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700">
                                Opsional ({statusBarang})
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-0.5 font-mono text-[10px] font-bold text-red-700 ring-1 ring-red-200 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-900">
                                Wajib Diunggah
                              </span>
                            )
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900">
                              <Check className="h-3 w-3" />
                              <span>{gambarList.length} Foto Terlampir</span>
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          {gambarList.length}/{FIELD_LIMITS.maxImagesPerItem} foto · Auto-resize maks 2 MB
                        </span>
                      </div>

                      {/* Hidden input for gallery / multi-file selection */}
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          void handleFilesChange(e.target.files);
                          e.target.value = '';
                        }}
                      />

                      {/* Hidden input specifically for native smartphone camera capture */}
                      <input
                        ref={cameraInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          void handleFilesChange(e.target.files);
                          e.target.value = '';
                        }}
                      />

                      <motion.div
                        key={`photo-dropzone-${photoShakeTick}`}
                        animate={{
                          x: photoShakeTick > 0 ? [0, -6, 6, -4, 4, -2, 2, 0] : 0,
                        }}
                        transition={{ duration: 0.3 }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (!processingImage) setIsDraggingImages(true);
                        }}
                        onDragLeave={(e) => {
                          e.preventDefault();
                          setIsDraggingImages(false);
                        }}
                        onDrop={handleDropImages}
                        className={`rounded-xl border border-dashed p-3.5 transition-all ${
                          photoTouched && gambarList.length === 0
                            ? 'border-red-500 bg-red-50/60 ring-2 ring-red-500/25 dark:border-red-500 dark:bg-red-950/30 dark:ring-red-500/20'
                            : isDraggingImages
                              ? 'border-blue-500 bg-blue-50/70 dark:border-sky-400 dark:bg-sky-950/40'
                              : 'border-slate-300 bg-white/80 dark:border-slate-700 dark:bg-slate-900/60'
                        }`}
                      >
                        {gambarList.length > 0 ? (
                          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                            {gambarList.map((imgSrc, idx) => (
                              <div
                                key={`${idx}-${imgSrc.slice(0, 32)}`}
                                className={`group relative overflow-hidden rounded-lg border bg-white p-0.5 dark:bg-slate-900 ${
                                  idx === 0
                                    ? 'border-blue-500 ring-1 ring-blue-500/30 dark:border-sky-400 dark:ring-sky-400/30'
                                    : 'border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                <AssetImage
                                  src={imgSrc}
                                  alt={`${namaBarang || 'Foto barang'} ${idx + 1}`}
                                  className="h-16 w-full"
                                />
                                {idx === 0 ? (
                                  <span className="absolute bottom-1 left-1 rounded bg-slate-900/85 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                                    Utama
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleSetPrimaryImage(idx)}
                                    title="Jadikan foto utama"
                                    className="absolute bottom-1 left-1 rounded bg-slate-900/75 px-1.5 py-0.5 text-[9px] font-medium text-white opacity-90 transition-opacity hover:bg-blue-700 sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                                  >
                                    <span className="inline-flex items-center gap-0.5">
                                      <Star className="h-2.5 w-2.5" />
                                      Utama
                                    </span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveImage(idx)}
                                  title="Hapus foto ini"
                                  aria-label={`Hapus foto ${idx + 1}`}
                                  className="absolute top-1 right-1 rounded-full bg-slate-900/80 p-1 text-white transition-colors hover:bg-red-600 cursor-pointer"
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                              </div>
                            ))}
                            {gambarList.length < FIELD_LIMITS.maxImagesPerItem && (
                              <>
                                {controls.inputAllowCamera && (
                                  <button
                                    type="button"
                                    disabled={processingImage}
                                    onClick={handleTriggerNativeCamera}
                                    title="Ambil foto berikutnya dari kamera smartphone"
                                    className="flex h-[68px] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-blue-400 bg-blue-50/70 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-100/80 hover:border-blue-600 disabled:opacity-50 dark:border-blue-600/70 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-900/50 cursor-pointer"
                                  >
                                    <Camera className="h-4 w-4" />
                                    <span>+ Kamera</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={processingImage}
                                  onClick={() => fileInputRef.current?.click()}
                                  title="Tambah foto dari galeri / file"
                                  className="flex h-[68px] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 text-[11px] font-medium text-slate-500 transition-colors hover:border-blue-500 hover:text-blue-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400 dark:hover:border-sky-400 dark:hover:text-sky-300 cursor-pointer"
                                >
                                  <ImagePlus className="h-4 w-4" />
                                  <span>+ Galeri</span>
                                </button>
                              </>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-3 py-1">
                            <div className={`grid gap-2.5 ${controls.inputAllowCamera ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                              {/* Direct Smartphone Camera Button Card */}
                              {controls.inputAllowCamera && (
                                <button
                                  type="button"
                                  disabled={processingImage}
                                  onClick={handleTriggerNativeCamera}
                                  className="group flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-blue-400/90 bg-gradient-to-b from-blue-50/90 to-blue-50/50 p-4 text-center transition-all hover:border-blue-600 hover:bg-blue-100/70 active:scale-[0.99] dark:border-blue-600/70 dark:from-blue-950/50 dark:to-blue-950/20 dark:hover:border-blue-400 cursor-pointer"
                                >
                                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white shadow-md shadow-blue-600/25 transition-transform group-hover:scale-105">
                                    <Camera className="h-5 w-5" />
                                  </div>
                                  <div>
                                    <span className="block text-xs font-bold text-blue-950 dark:text-blue-200">
                                      Kamera Smartphone
                                    </span>
                                    <span className="mt-0.5 block text-[11px] text-blue-800/80 dark:text-blue-300/80">
                                      Potret langsung dengan kamera HP
                                    </span>
                                  </div>
                                </button>
                              )}

                              {/* Gallery / File Upload Card */}
                              <button
                                type="button"
                                disabled={processingImage}
                                onClick={() => fileInputRef.current?.click()}
                                className="group flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50/70 p-4 text-center transition-all hover:border-slate-400 hover:bg-slate-100/80 active:scale-[0.99] dark:border-slate-700 dark:bg-slate-800/40 dark:hover:border-slate-600 cursor-pointer"
                              >
                                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-200 text-slate-700 transition-transform group-hover:scale-105 dark:bg-slate-700 dark:text-slate-200">
                                  <Upload className="h-5 w-5" />
                                </div>
                                <div>
                                  <span className="block text-xs font-bold text-slate-900 dark:text-white">
                                    Pilih dari Galeri / File
                                  </span>
                                  <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
                                    Unggah foto dari penyimpanan
                                  </span>
                                </div>
                              </button>
                            </div>

                            {controls.inputAllowCamera && (
                              <div className="flex items-center justify-center pt-1 text-center">
                                <button
                                  type="button"
                                  disabled={processingImage}
                                  onClick={handleOpenLiveCamera}
                                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 hover:text-blue-700 transition-colors dark:text-slate-400 dark:hover:text-sky-300 cursor-pointer"
                                >
                                  <SwitchCamera className="h-3.5 w-3.5 text-blue-500 dark:text-sky-400" />
                                  <span>Atau buka Live Viewfinder Kamera (Webcam / Layar Penuh)</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {photoTouched && gambarList.length === 0 && (
                          <div className="mt-2.5 rounded-lg border border-red-200 bg-red-50/90 p-2 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                            <span className="font-bold">Foto Wajib:</span> Harap ambil foto dengan Kamera HP atau pilih foto dari galeri terlebih dahulu sebelum menyimpan data barang.
                          </div>
                        )}

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {controls.inputAllowCamera && (
                            <>
                              <button
                                type="button"
                                disabled={
                                  processingImage ||
                                  gambarList.length >= FIELD_LIMITS.maxImagesPerItem
                                }
                                onClick={handleTriggerNativeCamera}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap cursor-pointer"
                              >
                                <Camera className="h-3.5 w-3.5" />
                                <span>Kamera HP</span>
                              </button>

                              <button
                                type="button"
                                disabled={
                                  processingImage ||
                                  gambarList.length >= FIELD_LIMITS.maxImagesPerItem
                                }
                                onClick={handleOpenLiveCamera}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/80 px-2.5 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-900/60 cursor-pointer"
                              >
                                <SwitchCamera className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Live Kamera</span>
                                <span className="sm:hidden">Live</span>
                              </button>
                            </>
                          )}

                          {activeDeviceCategory &&
                            gambarList.length < FIELD_LIMITS.maxImagesPerItem && (
                              <button
                                type="button"
                                disabled={processingImage}
                                onClick={handleUseCategoryPresetPhoto}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/90 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 cursor-pointer"
                              >
                                <Sparkles className="h-3.5 w-3.5" />
                                <span>
                                  {loadingPresetPhoto
                                    ? 'Memuat...'
                                    : `Foto Standar ${activeDeviceCategory.qrPrefix}`}
                                </span>
                              </button>
                            )}

                          <button
                            type="button"
                            disabled={
                              processingImage ||
                              gambarList.length >= FIELD_LIMITS.maxImagesPerItem
                            }
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            <span>
                              {processingProgress ?? 'Pilih Galeri'}
                            </span>
                          </button>

                          {gambarList.length > 0 && (
                            <div className="flex items-center gap-1.5">
                              {confirmingClearPhotos ? (
                                <div className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/80 dark:text-red-200 shadow-sm">
                                  <span className="font-semibold">Yakin hapus semua?</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setGambarList([]);
                                      setConfirmingClearPhotos(false);
                                    }}
                                    className="rounded bg-red-600 px-2.5 py-1 font-semibold text-white hover:bg-red-700 cursor-pointer shadow-xs transition-colors"
                                  >
                                    Ya, Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmingClearPhotos(false)}
                                    className="rounded bg-slate-200 px-2 py-1 font-medium text-slate-700 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600 cursor-pointer transition-colors"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmingClearPhotos(true)}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-red-900 dark:hover:bg-red-950/60 dark:hover:text-red-400 cursor-pointer shadow-2xs"
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-red-500" />
                                  <span>Hapus Semua (Dobel Hapus)</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </motion.div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex flex-col gap-3 border-t border-slate-200/80 bg-slate-50/60 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-7 sm:py-4 dark:border-slate-800 dark:bg-slate-900/95">
                {!editingItem && controls.inputAllowKeepAdding ? (
                  <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2.5 text-xs text-slate-600 select-none dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={keepAddingSameModel}
                      onChange={(e) => setKeepAddingSameModel(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600/25 dark:border-slate-600 dark:bg-slate-800"
                    />
                    <span className="inline-flex items-center gap-1.5">
                      <CopyPlus className="h-3.5 w-3.5 text-slate-400 dark:text-slate-400" />
                      <span>Lanjut tambah unit lagi (nama &amp; model tetap)</span>
                    </span>
                  </label>
                ) : (
                  <div />
                )}

                <div className="flex items-center justify-end gap-2.5">
                  {variant === 'page' ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleResetInlineForm}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      Reset Form
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (!editingItem) {
                          clearNewItemDraft();
                        }
                        onClose?.();
                      }}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      Batal
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={(editingItem ? !canEdit : !canCreate) || submitting || processingImage}
                    className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
                  >
                    {submitting
                      ? 'Menyimpan...'
                      : editingItem
                        ? 'Simpan Perubahan'
                        : keepAddingSameModel
                          ? 'Simpan & Lanjut Unit'
                          : 'Simpan Barang'}
                  </button>
                </div>
              </div>
            </form>
    </>
  );

  return (
    <>
      {variant === 'page' ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-slate-900 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
          {formHeaderAndBody}
        </div>
      ) : (
        formHeaderAndBody
      )}

      {/* Live Viewfinder Camera Capture Modal */}
      <CameraCaptureModal
        open={cameraModalOpen}
        remainingSlots={Math.max(0, FIELD_LIMITS.maxImagesPerItem - gambarList.length)}
        onClose={() => setCameraModalOpen(false)}
        onPhotoAccepted={handleAcceptCameraPhoto}
        onTriggerNativeCamera={handleTriggerNativeCamera}
      />
    </>
  );
}

export function InventoryFormModal({
  open,
  editingItem,
  templateItem = null,
  existingItems,
  isAdmin,
  canCreate = true,
  canEdit = true,
  allowedCategoryIds,
  appMenuControls,
  onClose,
  onSubmit,
}: InventoryFormModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="inventory-form-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="inventory-form-title"
        >
          <motion.div
            key="inventory-form-panel"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          >
            <InventoryFormContent
              variant="modal"
              active={open}
              editingItem={editingItem}
              templateItem={templateItem}
              existingItems={existingItems}
              isAdmin={isAdmin}
              canCreate={canCreate}
              canEdit={canEdit}
              allowedCategoryIds={allowedCategoryIds}
              appMenuControls={appMenuControls}
              onClose={onClose}
              onSubmit={onSubmit}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
