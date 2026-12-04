import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Check,
  Database,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FolderKanban,
  History,
  Info,
  LayoutGrid,
  Layers,
  KeyRound,
  Lock,
  Minus,
  PackagePlus,
  Pencil,
  Plus,
  Power,
  QrCode,
  RotateCcw,
  Save,
  Search,
  Sheet,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Table2,
  Tags,
  Trash2,
  User as UserIcon,
  UserCheck,
  UserCircle2,
  UserCog,
  UserPlus,
  X,
} from 'lucide-react';
import {
  batchUpdateCategoryPermissions,
  BOOTSTRAPPED_ADMIN_EMAILS,
  createAccountWithEmailPassword,
  createCustomRole,
  createUserInvite,
  deleteCustomRole,
  deleteUserInvite,
  deleteUserProfile,
  sendAccountPasswordResetEmail,
  updateRoleAuthorization,
  updateUserActiveStatus,
  updateUserInvite,
  updateUserProfileByAdmin,
  updateUserRole,
} from '../lib/firebase';
import {
  APP_MENU_DESCRIPTORS,
  CATEGORY_CAPABILITY_META,
  createCategoryCapabilityFlagsFromRole,
  createDefaultRoleMeta,
  createDefaultRolePermissionsConfig,
  createEmptyCategoryCapabilityFlags,
  DEFAULT_CAPABILITY_DEFINITIONS,
  DEFAULT_ROLE_MENUS,
  FIELD_LIMITS,
  getOrderedRoleIds,
  getRoleMeta,
  isCapabilityEnabledForPolicy,
  isCoreCapabilityKey,
  isCoreUserRole,
  isValidRoleSlug,
  normalizeRolePermissionsConfig,
  normalizeUserCategoryAccessMode,
  normalizeUserCategoryPermissions,
  previewRoleSlug,
  resetCoreRolesToDefault,
  resolveEffectiveCategoryPermissions,
  resolveEffectivePermissions,
  ROLE_MAX_COUNT,
  ROLE_METADATA,
  slugifyRoleKey,
  type AppMenuId,
  type CapabilityDefinition,
  type CategoryAccessMode,
  type CategoryCapabilityFlags,
  type CategoryPermissionCapabilityKey,
  type InventoryCategoryRecord,
  type PrimaryAdminAccount,
  type RoleCapabilityFlags,
  type RoleCapabilityKey,
  type RoleMenuTemplateKey,
  type RoleMenuVisibilityMap,
  type RolePermissionsConfig,
  type UserCategoryPermissionsMap,
  type UserInvite,
  type UserProfile,
  type UserRole,
} from '../types/inventory';
import { buildActiveDeviceCategories } from '../utils/deviceCatalog';
import {
  type TableActionMenuItemConfig,
} from '../utils/tableActionsConfig';
import {
  handleTitleCaseCompositionEnd,
  handleTitleCaseInput,
  toTitleCase,
} from '../utils/textCase';
import { useNotification } from './NotificationProvider';
import { PortalSelectMenu, resolveDeviceCategoryVisual } from './TableMenuControls';

interface UserManagementPanelProps {
  currentUserId: string;
  users: UserProfile[];
  loading: boolean;
  invites?: UserInvite[];
  loadingInvites?: boolean;
  primaryAdmins?: PrimaryAdminAccount[];
  previewRole: UserRole | null;
  onChangePreviewRole: (role: UserRole | null) => void;
  isPrimaryAdmin: boolean;
  rolePermissions: RolePermissionsConfig;
  loadingRolePermissions?: boolean;
  onSaveRolePermissions: (next: RolePermissionsConfig) => Promise<void>;
  tableActions?: TableActionMenuItemConfig[];
  onlyApprovalsView?: boolean;
  categories?: InventoryCategoryRecord[];
  requestedCategorySlug?: { slug: string; tick: number } | null;
}

function getRoleIcon(role: UserRole) {
  if (role === 'admin') return Shield;
  if (role === 'operator') return UserCog;
  if (role === 'viewer') return UserIcon;
  return Layers;
}

const CRUD_KEYS: Array<{
  key: RoleCapabilityKey;
  code: string;
  label: string;
}> = [
  { key: 'canCreate', code: 'C', label: 'Create' },
  { key: 'canView', code: 'R', label: 'Read' },
  { key: 'canEdit', code: 'U', label: 'Update' },
  { key: 'canDelete', code: 'D', label: 'Delete' },
];

type UnifiedAccountRow =
  | {
      kind: 'user';
      id: string;
      email: string;
      displayName: string;
      role: UserRole;
      isActive: boolean;
      categoryAccessMode: CategoryAccessMode;
      categoryPermissions: UserCategoryPermissionsMap;
      department?: string;
      jobTitle?: string;
      phone?: string;
      location?: string;
      user: UserProfile;
    }
  | {
      kind: 'invite';
      id: string;
      email: string;
      displayName: string;
      role: UserRole;
      isActive: boolean;
      categoryAccessMode: CategoryAccessMode;
      categoryPermissions: UserCategoryPermissionsMap;
      department?: string;
      jobTitle?: string;
      invite: UserInvite;
    };

interface CategoryDraftConfig {
  categoryAccessMode: CategoryAccessMode;
  categoryPermissions: UserCategoryPermissionsMap;
}

function buildCategoryAccountKey(kind: 'user' | 'invite', id: string): string {
  return `${kind}:${id}`;
}

function buildConfigSignature(config: RolePermissionsConfig): string {
  return JSON.stringify({
    roles: config.roles,
    roleOrder: config.roleOrder ?? getOrderedRoleIds(config),
    capabilityDefinitions: config.capabilityDefinitions ?? DEFAULT_CAPABILITY_DEFINITIONS,
    roleMeta: config.roleMeta ?? createDefaultRoleMeta(),
  });
}

function slugifyCapabilityKey(input: string): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  if (!cleaned) return `cap_${Date.now().toString(36)}`;
  return `custom_${cleaned}`.slice(0, FIELD_LIMITS.capKeyMax);
}

import { render3DIcon, type Icon3DVariant } from './SidebarSettingsView';

function renderMenuDescriptorIcon(iconName: string, className = 'h-4 w-4') {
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
    case 'QrCode':
      iconNode = <QrCode className={className} />;
      variant = 'indigo';
      break;
    case 'LayoutGrid':
      iconNode = <LayoutGrid className={className} />;
      variant = 'blue';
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
    case 'ArrowLeftRight':
      iconNode = <ArrowLeftRight className={className} />;
      variant = 'sky';
      break;
    case 'Database':
      iconNode = <Database className={className} />;
      variant = 'slate';
      break;
    case 'UserCircle2':
      iconNode = <UserCircle2 className={className} />;
      variant = 'sky';
      break;
    case 'SlidersHorizontal':
    default:
      iconNode = <SlidersHorizontal className={className} />;
      variant = 'slate';
      break;
  }

  return render3DIcon(iconNode, variant, className, 'w-7 h-7');
}

export function UserManagementPanel({
  currentUserId,
  users,
  loading,
  invites = [],
  loadingInvites = false,
  primaryAdmins = [],
  previewRole,
  onChangePreviewRole,
  isPrimaryAdmin,
  rolePermissions,
  loadingRolePermissions = false,
  onSaveRolePermissions,
  tableActions: _tableActions,
  onlyApprovalsView = false,
  categories = [],
  requestedCategorySlug = null,
}: UserManagementPanelProps) {
  const { notifySuccess, notifyError, notifyWarning } = useNotification();
  const accountSectionRef = useRef<HTMLElement | null>(null);
  const categorySectionRef = useRef<HTMLElement | null>(null);

  const activeDeviceCategories = useMemo(
    () => buildActiveDeviceCategories(categories),
    [categories],
  );

  // Account list filters & busy states
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Manual email approval / activation for unlisted registered accounts
  const [manualEmailInput, setManualEmailInput] = useState('');
  const [manualApprovalLoading, setManualApprovalLoading] = useState(false);

  const handleManualEmailApproval = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = manualEmailInput.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      notifyWarning('Email Tidak Valid', 'Masukkan alamat email akun yang terdaftar dengan benar.');
      return;
    }
    setManualApprovalLoading(true);
    try {
      const matchedUser = users.find((u) => u.email.trim().toLowerCase() === cleanEmail);
      if (matchedUser) {
        await updateUserActiveStatus(matchedUser.uid, true);
        notifySuccess(
          'Akun Berhasil Disetujui!',
          `Akun ${cleanEmail} telah diaktifkan dan dapat mengakses sistem.`,
          { sound: 'create' },
        );
      } else {
        await createUserInvite({
          email: cleanEmail,
          displayName: cleanEmail.split('@')[0],
          role: 'operator',
          isActive: true,
          department: '',
          jobTitle: '',
        });
        notifySuccess(
          'Akun Didaftarkan & Disetujui!',
          `Email ${cleanEmail} telah ditambahkan ke sistem dengan status aktif (Diterima).`,
          { sound: 'create' },
        );
      }
      setManualEmailInput('');
    } catch (err) {
      notifyError(
        'Gagal Menyetujui Akun',
        err instanceof Error ? err.message : 'Terjadi kesalahan.',
      );
    } finally {
      setManualApprovalLoading(false);
    }
  };

  // Create Account / Invite modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createEmail, setCreateEmail] = useState('');
  const [createName, setCreateName] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [createRole, setCreateRole] = useState<UserRole>('operator');
  const [createDepartment, setCreateDepartment] = useState('');
  const [createJobTitle, setCreateJobTitle] = useState('');
  const [createActive, setCreateActive] = useState(true);
  const [createCategoryMode, setCreateCategoryMode] = useState<CategoryAccessMode>('all');
  const [createCategoryPerms, setCreateCategoryPerms] = useState<UserCategoryPermissionsMap>({});
  const [creatingAccount, setCreatingAccount] = useState(false);

  // Read Detail Account modal
  const [detailRow, setDetailRow] = useState<UnifiedAccountRow | null>(null);

  // Update Account / Invite modal
  const [editingRow, setEditingRow] = useState<UnifiedAccountRow | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('viewer');
  const [editDepartment, setEditDepartment] = useState('');
  const [editJobTitle, setEditJobTitle] = useState('');
  const [editIsActive, setEditIsActive] = useState(true);
  const [editCategoryMode, setEditCategoryMode] = useState<CategoryAccessMode>('all');
  const [editCategoryPerms, setEditCategoryPerms] = useState<UserCategoryPermissionsMap>({});
  const [savingEdit, setSavingEdit] = useState(false);

  // Per-Category Manager state
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('');
  const [categoryAccountSearch, setCategoryAccountSearch] = useState('');
  const [categoryModeFilter, setCategoryModeFilter] = useState<'all' | 'restricted' | 'role'>('all');
  const [categoryDrafts, setCategoryDrafts] = useState<Record<string, CategoryDraftConfig>>({});
  const [savingCategoryPerms, setSavingCategoryPerms] = useState(false);

  // Delete Account / Invite modal
  const [deleteRow, setDeleteRow] = useState<UnifiedAccountRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Reject pending self-registered user modal (avoids window.confirm inside iframe)
  const [rejectPendingTarget, setRejectPendingTarget] = useState<UserProfile | null>(null);
  const [rejectingPending, setRejectingPending] = useState(false);

  // Create Custom Level Modal ("Tambah Level")
  const [addLevelOpen, setAddLevelOpen] = useState(false);
  const [newLevelLabel, setNewLevelLabel] = useState('');
  const [newLevelSlug, setNewLevelSlug] = useState('');
  const [newLevelSlugEdited, setNewLevelSlugEdited] = useState(false);
  const [newLevelDesc, setNewLevelDesc] = useState('');
  const [newLevelPreset, setNewLevelPreset] = useState<'readonly' | 'operator' | 'full'>('operator');
  const [newLevelCaps, setNewLevelCaps] = useState<RoleCapabilityFlags>({
    canView: true,
    canCreate: true,
    canEdit: true,
    canChangeStatus: true,
    canDelete: false,
    canManageUsers: false,
    canExport: true,
  });
  const [newLevelCustomCaps, setNewLevelCustomCaps] = useState<string[]>([]);
  const [newLevelMenuTemplate, setNewLevelMenuTemplate] =
    useState<RoleMenuTemplateKey>('operator');
  const [newLevelMenus, setNewLevelMenus] = useState<RoleMenuVisibilityMap>({
    ...DEFAULT_ROLE_MENUS.operator,
  });
  const [showNewLevelMenusDetail, setShowNewLevelMenusDetail] = useState(false);
  const [creatingLevel, setCreatingLevel] = useState(false);

  // Edit Level Modal (metadata + CRUD preset + capabilities + menus)
  const [editingLevel, setEditingLevel] = useState<UserRole | null>(null);
  const [levelLabelInput, setLevelLabelInput] = useState('');
  const [levelDescInput, setLevelDescInput] = useState('');
  const [levelCapDraft, setLevelCapDraft] = useState<RoleCapabilityFlags>({
    ...ROLE_METADATA.viewer,
  });
  const [levelCustomCapsDraft, setLevelCustomCapsDraft] = useState<string[]>([]);
  const [levelMenuDraft, setLevelMenuDraft] = useState<RoleMenuVisibilityMap>({
    ...DEFAULT_ROLE_MENUS.viewer,
  });
  const [savingLevelEdit, setSavingLevelEdit] = useState(false);

  // Delete Custom Level Modal
  const [deleteLevelTarget, setDeleteLevelTarget] = useState<UserRole | null>(null);
  const [reassignTargetRole, setReassignTargetRole] = useState<UserRole>('viewer');
  const [deletingLevel, setDeletingLevel] = useState(false);

  // CRUD Capability Modal (Create / Edit custom or system capability definitions)
  const [capModalMode, setCapModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingCapKey, setEditingCapKey] = useState<string>('');
  const [capLabelInput, setCapLabelInput] = useState('');
  const [capHintInput, setCapHintInput] = useState('');
  const [capRolesInitial, setCapRolesInitial] = useState<Record<string, boolean>>({
    admin: true,
    operator: false,
    viewer: false,
  });
  const [deleteCapTarget, setDeleteCapTarget] = useState<CapabilityDefinition | null>(null);

  // Role permissions draft state
  const normalizedRemote = useMemo(
    () => normalizeRolePermissionsConfig(rolePermissions),
    [rolePermissions],
  );
  const [draftConfig, setDraftConfig] = useState<RolePermissionsConfig>(normalizedRemote);
  const [savingAuth, setSavingAuth] = useState(false);
  const lastRemoteSignatureRef = useRef<string>(buildConfigSignature(normalizedRemote));

  const isDirty = useMemo(
    () => buildConfigSignature(draftConfig) !== buildConfigSignature(normalizedRemote),
    [draftConfig, normalizedRemote],
  );

  useEffect(() => {
    const incomingSig = buildConfigSignature(normalizedRemote);
    if (incomingSig !== lastRemoteSignatureRef.current && !isDirty) {
      lastRemoteSignatureRef.current = incomingSig;
      setDraftConfig(normalizedRemote);
    } else if (!isDirty) {
      lastRemoteSignatureRef.current = incomingSig;
    }
  }, [normalizedRemote, isDirty]);

  const primaryAdminEmailSet = useMemo(() => {
    const set = new Set<string>(BOOTSTRAPPED_ADMIN_EMAILS);
    for (const pa of primaryAdmins) {
      if (pa.isActive && pa.email) {
        set.add(pa.email.trim().toLowerCase());
      }
    }
    return set;
  }, [primaryAdmins]);

  const orderedRoles = useMemo(
    () => getOrderedRoleIds(draftConfig),
    [draftConfig],
  );

  const capabilityDefs = useMemo(
    () =>
      draftConfig.capabilityDefinitions && draftConfig.capabilityDefinitions.length > 0
        ? draftConfig.capabilityDefinitions
        : DEFAULT_CAPABILITY_DEFINITIONS,
    [draftConfig.capabilityDefinitions],
  );

  // Merge registered users + pending invites (deduped by normalized email)
  const unifiedRows = useMemo<UnifiedAccountRow[]>(() => {
    const registeredEmails = new Set(
      users.map((u) => u.email.trim().toLowerCase()),
    );
    const userRows: UnifiedAccountRow[] = users.map((u) => ({
      kind: 'user',
      id: u.uid,
      email: u.email,
      displayName: u.displayName,
      role: u.role,
      isActive: u.isActive,
      categoryAccessMode: normalizeUserCategoryAccessMode(u.categoryAccessMode),
      categoryPermissions: normalizeUserCategoryPermissions(u.categoryPermissions),
      department: u.department,
      jobTitle: u.jobTitle,
      phone: u.phone,
      location: u.location,
      user: u,
    }));
    const inviteRows: UnifiedAccountRow[] = invites
      .filter((inv) => !registeredEmails.has(inv.email.trim().toLowerCase()))
      .map((inv) => ({
        kind: 'invite',
        id: inv.id,
        email: inv.email,
        displayName: inv.displayName,
        role: inv.role,
        isActive: inv.isActive,
        categoryAccessMode: normalizeUserCategoryAccessMode(inv.categoryAccessMode),
        categoryPermissions: normalizeUserCategoryPermissions(inv.categoryPermissions),
        department: inv.department,
        jobTitle: inv.jobTitle,
        invite: inv,
      }));
    return [...userRows, ...inviteRows].sort((a, b) =>
      a.displayName.localeCompare(b.displayName, 'id'),
    );
  }, [users, invites]);

  useEffect(() => {
    if (activeDeviceCategories.length === 0) return;
    setSelectedCategorySlug((prev) => {
      if (prev && activeDeviceCategories.some((c) => c.id === prev)) return prev;
      return activeDeviceCategories[0].id;
    });
  }, [activeDeviceCategories]);

  useEffect(() => {
    if (!requestedCategorySlug?.slug) return;
    const target = activeDeviceCategories.find(
      (c) => c.id === requestedCategorySlug.slug,
    );
    if (target) {
      setSelectedCategorySlug(target.id);
      requestAnimationFrame(() => {
        categorySectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
    }
  }, [requestedCategorySlug, activeDeviceCategories]);

  const savedCategoryMap = useMemo(() => {
    const map: Record<string, CategoryDraftConfig> = {};
    for (const row of unifiedRows) {
      map[buildCategoryAccountKey(row.kind, row.id)] = {
        categoryAccessMode: row.categoryAccessMode,
        categoryPermissions: normalizeUserCategoryPermissions(row.categoryPermissions),
      };
    }
    return map;
  }, [unifiedRows]);

  const dirtyCategoryAccounts = useMemo(() => {
    const dirty: Array<{
      row: UnifiedAccountRow;
      config: CategoryDraftConfig;
    }> = [];
    for (const row of unifiedRows) {
      const key = buildCategoryAccountKey(row.kind, row.id);
      const draft = categoryDrafts[key];
      if (!draft) continue;
      const saved = savedCategoryMap[key];
      if (!saved) continue;
      const draftNormalized: CategoryDraftConfig = {
        categoryAccessMode: draft.categoryAccessMode,
        categoryPermissions:
          draft.categoryAccessMode === 'restricted'
            ? normalizeUserCategoryPermissions(draft.categoryPermissions)
            : {},
      };
      const savedNormalized: CategoryDraftConfig = {
        categoryAccessMode: saved.categoryAccessMode,
        categoryPermissions:
          saved.categoryAccessMode === 'restricted'
            ? normalizeUserCategoryPermissions(saved.categoryPermissions)
            : {},
      };
      if (JSON.stringify(draftNormalized) !== JSON.stringify(savedNormalized)) {
        dirty.push({ row, config: draftNormalized });
      }
    }
    return dirty;
  }, [unifiedRows, categoryDrafts, savedCategoryMap]);

  useEffect(() => {
    setCategoryDrafts((prev) => {
      const next: Record<string, CategoryDraftConfig> = {};
      for (const row of unifiedRows) {
        const key = buildCategoryAccountKey(row.kind, row.id);
        const existing = prev[key];
        const saved = savedCategoryMap[key];
        if (existing && dirtyCategoryAccounts.some((d) => buildCategoryAccountKey(d.row.kind, d.row.id) === key)) {
          next[key] = existing;
        } else {
          next[key] = {
            categoryAccessMode: saved.categoryAccessMode,
            categoryPermissions: { ...saved.categoryPermissions },
          };
        }
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedCategoryMap]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedRows.filter((row) => {
      if (roleFilter !== 'all' && row.role !== roleFilter) return false;
      if (!q) return true;
      return (
        row.displayName.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        (row.department ?? '').toLowerCase().includes(q) ||
        (row.jobTitle ?? '').toLowerCase().includes(q)
      );
    });
  }, [unifiedRows, roleFilter, searchQuery]);

  const roleStats = useMemo(() => {
    const counts: Record<string, { users: number; invites: number; active: number }> = {};
    for (const r of orderedRoles) {
      counts[r] = { users: 0, invites: 0, active: 0 };
    }
    for (const row of unifiedRows) {
      if (!counts[row.role]) {
        counts[row.role] = { users: 0, invites: 0, active: 0 };
      }
      if (row.kind === 'user') {
        counts[row.role].users += 1;
        if (row.isActive) counts[row.role].active += 1;
      } else {
        counts[row.role].invites += 1;
      }
    }
    return counts;
  }, [unifiedRows, orderedRoles]);

  const activeUsersCount = users.filter((u) => u.isActive).length;
  const inactiveUsersCount = users.length - activeUsersCount;
  const pendingInvitesCount = unifiedRows.filter((r) => r.kind === 'invite').length;

  const isCapabilityLocked = (role: UserRole, key: string) =>
    role === 'admin' && (key === 'canView' || key === 'canManageUsers');

  const isMenuLocked = (role: UserRole, menuId: AppMenuId) =>
    role === 'admin' && menuId === 'settings';

  const isLevelModifiedFromDefault = (role: UserRole) => {
    if (!isCoreUserRole(role)) return false;
    const def = createDefaultRolePermissionsConfig();
    const curPolicy = draftConfig.roles[role];
    const defPolicy = def.roles[role];
    if (!curPolicy || !defPolicy) return false;
    const curMeta = getRoleMeta(role, draftConfig);
    const defMeta = getRoleMeta(role, def);
    return (
      JSON.stringify(curPolicy.capabilities) !== JSON.stringify(defPolicy.capabilities) ||
      JSON.stringify(curPolicy.menus) !== JSON.stringify(defPolicy.menus) ||
      (curPolicy.enabledCustomCapabilities?.length ?? 0) > 0 ||
      curMeta.label !== defMeta.label ||
      curMeta.shortDesc !== defMeta.shortDesc
    );
  };

  // --- Handlers: Level & Authorization Config CRUD ---
  const handleToggleAnyCapability = (role: UserRole, capKey: string) => {
    if (!isPrimaryAdmin || isCapabilityLocked(role, capKey)) return;
    setDraftConfig((prev) => {
      const rolePolicy = prev.roles[role];
      if (isCoreCapabilityKey(capKey)) {
        const currentVal = rolePolicy.capabilities[capKey];
        return normalizeRolePermissionsConfig({
          ...prev,
          roles: {
            ...prev.roles,
            [role]: {
              ...rolePolicy,
              capabilities: {
                ...rolePolicy.capabilities,
                [capKey]: !currentVal,
              },
            },
          },
        });
      }
      const existingList = rolePolicy.enabledCustomCapabilities ?? [];
      const exists = existingList.includes(capKey);
      const nextCustom = exists
        ? existingList.filter((k) => k !== capKey)
        : [...existingList, capKey];
      return normalizeRolePermissionsConfig({
        ...prev,
        roles: {
          ...prev.roles,
          [role]: {
            ...rolePolicy,
            enabledCustomCapabilities: nextCustom,
          },
        },
      });
    });
  };

  const handleToggleMenu = (role: UserRole, menuId: AppMenuId) => {
    if (!isPrimaryAdmin || isMenuLocked(role, menuId)) return;
    setDraftConfig((prev) => {
      const currentVal = prev.roles[role].menus[menuId];
      return normalizeRolePermissionsConfig({
        ...prev,
        roles: {
          ...prev.roles,
          [role]: {
            ...prev.roles[role],
            menus: {
              ...prev.roles[role].menus,
              [menuId]: !currentVal,
            },
          },
        },
      });
    });
  };

  const handleSetAllMenusForRole = (role: UserRole, visible: boolean) => {
    if (!isPrimaryAdmin) return;
    setDraftConfig((prev) => {
      const updatedMenus = { ...prev.roles[role].menus };
      for (const desc of APP_MENU_DESCRIPTORS) {
        updatedMenus[desc.id] = isMenuLocked(role, desc.id)
          ? role === 'admin'
            ? true
            : false
          : visible;
      }
      return normalizeRolePermissionsConfig({
        ...prev,
        roles: {
          ...prev.roles,
          [role]: {
            ...prev.roles[role],
            menus: updatedMenus,
          },
        },
      });
    });
  };

  const handleResetSingleLevel = (role: UserRole) => {
    if (!isPrimaryAdmin || !isCoreUserRole(role)) return;
    const defaults = createDefaultRolePermissionsConfig();
    setDraftConfig((prev) =>
      normalizeRolePermissionsConfig({
        ...prev,
        roleMeta: {
          ...(prev.roleMeta ?? createDefaultRoleMeta()),
          [role]: { ...createDefaultRoleMeta()[role] },
        },
        roles: {
          ...prev.roles,
          [role]: {
            capabilities: { ...defaults.roles[role].capabilities },
            menus: { ...DEFAULT_ROLE_MENUS[role] },
            enabledCustomCapabilities: [],
          },
        },
      }),
    );
    notifySuccess(
      'Level Direset ke Default',
      `Konfigurasi ${ROLE_METADATA[role].label} dikembalikan ke setelan awal. Klik "Simpan Otorisasi" untuk menerapkan ke server.`,
    );
  };

  const buildMenusFromTemplate = (
    template: RoleMenuTemplateKey,
  ): RoleMenuVisibilityMap =>
    template === 'all_except_db'
      ? { ...DEFAULT_ROLE_MENUS.admin, database: false, settings: true }
      : { ...DEFAULT_ROLE_MENUS[template] };

  const handleOpenAddLevelModal = () => {
    if (!isPrimaryAdmin) return;
    if (orderedRoles.length >= ROLE_MAX_COUNT) {
      notifyWarning(
        'Batas Maksimal Level',
        `Maksimal ${ROLE_MAX_COUNT} level akses dapat dikonfigurasi dalam sistem.`,
      );
      return;
    }
    setNewLevelLabel('');
    setNewLevelSlug('');
    setNewLevelSlugEdited(false);
    setNewLevelDesc('');
    setNewLevelPreset('operator');
    setNewLevelCaps({
      canView: true,
      canCreate: true,
      canEdit: true,
      canChangeStatus: true,
      canDelete: false,
      canManageUsers: false,
      canExport: true,
    });
    setNewLevelCustomCaps([]);
    setNewLevelMenuTemplate('operator');
    setNewLevelMenus(buildMenusFromTemplate('operator'));
    setShowNewLevelMenusDetail(false);
    setAddLevelOpen(true);
  };

  const handleSelectNewLevelPreset = (preset: 'readonly' | 'operator' | 'full') => {
    setNewLevelPreset(preset);
    if (preset === 'full') {
      setNewLevelCaps({
        canView: true,
        canCreate: true,
        canEdit: true,
        canChangeStatus: true,
        canDelete: true,
        canManageUsers: false,
        canExport: true,
      });
      setNewLevelMenuTemplate('all_except_db');
      setNewLevelMenus(buildMenusFromTemplate('all_except_db'));
    } else if (preset === 'operator') {
      setNewLevelCaps({
        canView: true,
        canCreate: true,
        canEdit: true,
        canChangeStatus: true,
        canDelete: false,
        canManageUsers: false,
        canExport: true,
      });
      setNewLevelMenuTemplate('operator');
      setNewLevelMenus(buildMenusFromTemplate('operator'));
    } else {
      setNewLevelCaps({
        canView: true,
        canCreate: false,
        canEdit: false,
        canChangeStatus: false,
        canDelete: false,
        canManageUsers: false,
        canExport: true,
      });
      setNewLevelMenuTemplate('viewer');
      setNewLevelMenus(buildMenusFromTemplate('viewer'));
    }
  };

  const handleApplyQuickRoleTemplate = (
    template: 'manager' | 'staff' | 'auditor',
  ) => {
    setNewLevelSlugEdited(false);
    if (template === 'manager') {
      setNewLevelLabel('Manager');
      setNewLevelSlug('manager');
      setNewLevelDesc(
        'Mengelola operasional aset secara menyeluruh (CRUD penuh), memantau riwayat, dan mengekspor laporan.',
      );
      handleSelectNewLevelPreset('full');
    } else if (template === 'staff') {
      setNewLevelLabel('Staff');
      setNewLevelSlug('staff');
      setNewLevelDesc(
        'Menambah data barang, memperbarui pengguna/lokasi unit, mengubah status, dan cetak label QR.',
      );
      handleSelectNewLevelPreset('operator');
    } else {
      setNewLevelLabel('Auditor');
      setNewLevelSlug('auditor');
      setNewLevelDesc(
        'Memeriksa daftar inventaris, memindai QR, melihat riwayat audit, dan mengunduh laporan.',
      );
      handleSelectNewLevelPreset('readonly');
    }
  };

  const handleSubmitAddLevel = async (e: FormEvent) => {
    e.preventDefault();
    if (!isPrimaryAdmin || creatingLevel) return;

    const cleanLabel = toTitleCase(newLevelLabel).trim().slice(0, FIELD_LIMITS.roleLabelMax);
    if (!cleanLabel) {
      notifyWarning('Nama Level Diperlukan', 'Masukkan nama role atau level akses baru.');
      return;
    }

    const candidateSlug = (newLevelSlugEdited ? newLevelSlug : slugifyRoleKey(cleanLabel))
      .trim()
      .toLowerCase();

    if (!isValidRoleSlug(candidateSlug)) {
      notifyWarning(
        'ID / Kode Level Tidak Valid',
        'Kode level harus 2–40 karakter dan hanya boleh huruf, angka, garis bawah (_), atau tanda hubung (-).',
      );
      return;
    }

    const existingSlugSet = new Set(orderedRoles.map((r) => r.toLowerCase()));
    if (existingSlugSet.has(candidateSlug)) {
      notifyWarning(
        'ID Level Sudah Terdaftar',
        `Kode level "${candidateSlug}" sudah digunakan. Gunakan nama atau kode lain.`,
      );
      return;
    }

    setCreatingLevel(true);
    try {
      const { roleId, config: nextConfig } = await createCustomRole(
        {
          label: cleanLabel,
          roleKey: candidateSlug,
          shortDesc: toTitleCase(newLevelDesc).trim(),
          capabilities: newLevelCaps,
          menus: newLevelMenus,
          menuTemplate: newLevelMenuTemplate,
          enabledCustomCapabilities: newLevelCustomCaps,
        },
        {
          currentConfig: draftConfig,
          persist: onSaveRolePermissions,
        },
      );
      lastRemoteSignatureRef.current = buildConfigSignature(nextConfig);
      setDraftConfig(nextConfig);
      setAddLevelOpen(false);
      notifySuccess(
        'Level Baru Ditambahkan!',
        `Role "${cleanLabel}" (${roleId}) beserta konfigurasi izin CRUD telah disimpan.`,
        { sound: 'create' },
      );
    } catch (err) {
      notifyError(
        'Gagal Menambah Level',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan level baru.',
      );
    } finally {
      setCreatingLevel(false);
    }
  };

  const handleOpenDeleteLevelModal = (role: UserRole) => {
    if (!isPrimaryAdmin || isCoreUserRole(role)) return;
    setDeleteLevelTarget(role);
    setReassignTargetRole('viewer');
  };

  const handleConfirmDeleteLevel = async () => {
    if (!isPrimaryAdmin || !deleteLevelTarget || isCoreUserRole(deleteLevelTarget) || deletingLevel) {
      return;
    }
    const targetRole = deleteLevelTarget;
    const targetLabel = getRoleMeta(targetRole, draftConfig).label;

    const affectedUsers = users.filter((u) => u.role === targetRole).map((u) => u.uid);
    const affectedInvites = invites.filter((inv) => inv.role === targetRole).map((inv) => inv.id);

    setDeletingLevel(true);
    try {
      const nextConfig = await deleteCustomRole(targetRole, {
        reassignToRole: reassignTargetRole,
        userUids: affectedUsers,
        inviteIds: affectedInvites,
        currentConfig: draftConfig,
        persist: onSaveRolePermissions,
      });
      lastRemoteSignatureRef.current = buildConfigSignature(nextConfig);
      setDraftConfig(nextConfig);
      if (previewRole === targetRole) {
        onChangePreviewRole(null);
      }
      if (roleFilter === targetRole) {
        setRoleFilter('all');
      }
      if (createRole === targetRole) {
        setCreateRole('operator');
      }
      if (editRole === targetRole) {
        setEditRole('viewer');
      }
      setDeleteLevelTarget(null);
      notifySuccess(
        'Level Dihapus!',
        affectedUsers.length + affectedInvites.length > 0
          ? `Level "${targetLabel}" dihapus dan ${affectedUsers.length + affectedInvites.length} akun dipindahkan ke ${getRoleMeta(reassignTargetRole, nextConfig).label}.`
          : `Level "${targetLabel}" berhasil dihapus dari sistem.`,
        { sound: 'delete' },
      );
    } catch (err) {
      notifyError(
        'Gagal Menghapus Level',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menghapus level akses.',
      );
    } finally {
      setDeletingLevel(false);
    }
  };

  const handleOpenEditLevelModal = (role: UserRole) => {
    const meta = getRoleMeta(role, draftConfig);
    const policy = draftConfig.roles[role];
    setEditingLevel(role);
    setLevelLabelInput(meta.label);
    setLevelDescInput(meta.shortDesc);
    setLevelCapDraft(
      policy
        ? { ...policy.capabilities }
        : {
            canView: true,
            canCreate: false,
            canEdit: false,
            canChangeStatus: false,
            canDelete: false,
            canManageUsers: false,
            canExport: true,
          },
    );
    setLevelCustomCapsDraft([...(policy?.enabledCustomCapabilities ?? [])]);
    const initMenus = policy ? { ...policy.menus } : { ...DEFAULT_ROLE_MENUS.viewer };
    setLevelMenuDraft(initMenus);
  };

  const handleApplyLevelModalPreset = (preset: 'full' | 'operator' | 'readonly') => {
    if (!editingLevel) return;
    setLevelCapDraft((prev) => {
      const next = { ...prev };
      if (preset === 'full') {
        next.canView = true;
        next.canCreate = true;
        next.canEdit = true;
        next.canChangeStatus = true;
        next.canDelete = true;
        next.canExport = true;
      } else if (preset === 'operator') {
        next.canView = true;
        next.canCreate = true;
        next.canEdit = true;
        next.canChangeStatus = true;
        next.canDelete = false;
        next.canExport = true;
      } else {
        next.canView = true;
        next.canCreate = false;
        next.canEdit = false;
        next.canChangeStatus = false;
        next.canDelete = false;
        next.canExport = true;
      }
      if (editingLevel === 'admin') {
        next.canView = true;
        next.canManageUsers = true;
      }
      return next;
    });
  };

  const handleSaveLevelMetaModal = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingLevel || !isPrimaryAdmin || savingLevelEdit) return;
    const cleanLabel = toTitleCase(levelLabelInput).trim().slice(0, FIELD_LIMITS.roleLabelMax);
    const cleanDesc = toTitleCase(levelDescInput).trim().slice(0, FIELD_LIMITS.roleShortDescMax);
    if (!cleanLabel || !cleanDesc) {
      notifyWarning('Lengkapi Data Level', 'Nama level dan deskripsi singkat wajib diisi.');
      return;
    }

    setSavingLevelEdit(true);
    try {
      const nextConfig = await updateRoleAuthorization(
        editingLevel,
        {
          label: cleanLabel,
          shortDesc: cleanDesc,
          capabilities: levelCapDraft,
          menus: levelMenuDraft,
          enabledCustomCapabilities: levelCustomCapsDraft,
        },
        {
          currentConfig: draftConfig,
          persist: onSaveRolePermissions,
        },
      );
      lastRemoteSignatureRef.current = buildConfigSignature(nextConfig);
      setDraftConfig(nextConfig);
      setEditingLevel(null);
      notifySuccess(
        'Konfigurasi Level Disimpan!',
        `Perubahan nama dan izin CRUD untuk level "${cleanLabel}" berhasil diterapkan.`,
        { sound: 'update' },
      );
    } catch (err) {
      notifyError(
        'Gagal Menyimpan Level',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan konfigurasi level.',
      );
    } finally {
      setSavingLevelEdit(false);
    }
  };

  const handleOpenCreateCapabilityModal = () => {
    setCapModalMode('create');
    setEditingCapKey('');
    setCapLabelInput('');
    setCapHintInput('');
    const initMap: Record<string, boolean> = {};
    for (const r of orderedRoles) {
      initMap[r] = r === 'admin' || r === 'operator';
    }
    setCapRolesInitial(initMap);
  };

  const handleOpenEditCapabilityModal = (cap: CapabilityDefinition) => {
    setCapModalMode('edit');
    setEditingCapKey(cap.key);
    setCapLabelInput(cap.label);
    setCapHintInput(cap.hint);
  };

  const handleSubmitCapabilityModal = (e: FormEvent) => {
    e.preventDefault();
    if (!isPrimaryAdmin) return;
    const label = toTitleCase(capLabelInput).trim().slice(0, FIELD_LIMITS.capLabelMax);
    const hint = toTitleCase(capHintInput).trim().slice(0, FIELD_LIMITS.capHintMax);
    if (!label) {
      notifyWarning('Nama Hak Aksi Diperlukan', 'Masukkan nama hak aksi yang jelas.');
      return;
    }

    if (capModalMode === 'create') {
      if (capabilityDefs.length >= FIELD_LIMITS.capMaxDefinitions) {
        notifyError('Batas Maksimal', `Maksimal ${FIELD_LIMITS.capMaxDefinitions} hak aksi dapat dikonfigurasi.`);
        return;
      }
      let nextKey = slugifyCapabilityKey(label);
      const existingKeys = new Set(capabilityDefs.map((d) => d.key));
      if (existingKeys.has(nextKey)) {
        nextKey = `${nextKey.slice(0, 38)}_${Date.now().toString(36).slice(-4)}`;
      }
      const nextDefs: CapabilityDefinition[] = [
        ...capabilityDefs,
        {
          key: nextKey,
          label,
          hint: hint || `Hak aksi kustom untuk ${label}`,
          isSystem: false,
        },
      ];
      setDraftConfig((prev) => {
        const nextRoles = { ...prev.roles };
        for (const r of getOrderedRoleIds(prev)) {
          if (!nextRoles[r]) continue;
          const currentCustom = nextRoles[r].enabledCustomCapabilities ?? [];
          nextRoles[r] = {
            ...nextRoles[r],
            enabledCustomCapabilities: capRolesInitial[r]
              ? [...currentCustom, nextKey]
              : currentCustom,
          };
        }
        return normalizeRolePermissionsConfig({
          ...prev,
          capabilityDefinitions: nextDefs,
          roles: nextRoles,
        });
      });
      setCapModalMode(null);
      notifySuccess(
        'Hak Aksi Ditambahkan ke Draft',
        `Hak aksi "${label}" siap disimpan. Klik "Simpan Otorisasi" untuk menerapkan.`,
      );
    } else if (capModalMode === 'edit' && editingCapKey) {
      const nextDefs = capabilityDefs.map((d) =>
        d.key === editingCapKey
          ? { ...d, label, hint: hint || d.hint }
          : d,
      );
      setDraftConfig((prev) =>
        normalizeRolePermissionsConfig({
          ...prev,
          capabilityDefinitions: nextDefs,
        }),
      );
      setCapModalMode(null);
    }
  };

  const handleConfirmDeleteCapability = () => {
    if (!deleteCapTarget || deleteCapTarget.isSystem || !isPrimaryAdmin) {
      setDeleteCapTarget(null);
      return;
    }
    const targetKey = deleteCapTarget.key;
    const nextDefs = capabilityDefs.filter((d) => d.key !== targetKey);
    setDraftConfig((prev) => {
      const nextRoles = { ...prev.roles };
      for (const r of getOrderedRoleIds(prev)) {
        if (!nextRoles[r]) continue;
        nextRoles[r] = {
          ...nextRoles[r],
          enabledCustomCapabilities: (nextRoles[r].enabledCustomCapabilities ?? []).filter(
            (k) => k !== targetKey,
          ),
        };
      }
      return normalizeRolePermissionsConfig({
        ...prev,
        capabilityDefinitions: nextDefs,
        roles: nextRoles,
      });
    });
    setDeleteCapTarget(null);
  };

  const handleResetAuthorizationDefault = () => {
    if (!isPrimaryAdmin) return;
    setDraftConfig((prev) => resetCoreRolesToDefault(prev));
  };

  const handleDiscardDraft = () => {
    setDraftConfig(normalizedRemote);
  };

  const handleSaveAuthorization = async () => {
    if (!isPrimaryAdmin || savingAuth) return;
    setSavingAuth(true);
    try {
      const clean = normalizeRolePermissionsConfig(draftConfig);
      await onSaveRolePermissions(clean);
      lastRemoteSignatureRef.current = buildConfigSignature(clean);
      setDraftConfig(clean);
      notifySuccess(
        'Otorisasi Disimpan!',
        'Hak akses CRUD, nama level, level kustom, dan tampilan menu berhasil disimpan.',
        { sound: 'update' },
      );
    } catch (err) {
      notifyError(
        'Gagal Menyimpan Otorisasi',
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat menyimpan otorisasi level.',
      );
    } finally {
      setSavingAuth(false);
    }
  };

  // --- Helpers & Handlers: Per-Category User Permissions ---
  const buildInitializedRestrictedMap = (
    role: UserRole,
    existingMap?: UserCategoryPermissionsMap,
  ): UserCategoryPermissionsMap => {
    const roleCaps = resolveEffectivePermissions(role, draftConfig, false);
    const baseFlags = createCategoryCapabilityFlagsFromRole(roleCaps);
    const nextMap: UserCategoryPermissionsMap = normalizeUserCategoryPermissions(existingMap);
    for (const cat of activeDeviceCategories) {
      if (!nextMap[cat.id]) {
        nextMap[cat.id] = { ...baseFlags };
      }
    }
    return nextMap;
  };

  const getAccountCategoryDraft = (row: UnifiedAccountRow): CategoryDraftConfig => {
    const key = buildCategoryAccountKey(row.kind, row.id);
    return (
      categoryDrafts[key] ?? {
        categoryAccessMode: row.categoryAccessMode,
        categoryPermissions: normalizeUserCategoryPermissions(row.categoryPermissions),
      }
    );
  };

  const handleSetAccountCategoryModeDraft = (
    row: UnifiedAccountRow,
    mode: CategoryAccessMode,
  ) => {
    if (!isPrimaryAdmin) return;
    if (primaryAdminEmailSet.has(row.email.trim().toLowerCase())) return;
    const key = buildCategoryAccountKey(row.kind, row.id);
    setCategoryDrafts((prev) => {
      const current = prev[key] ?? {
        categoryAccessMode: row.categoryAccessMode,
        categoryPermissions: row.categoryPermissions,
      };
      if (mode === 'all') {
        return {
          ...prev,
          [key]: {
            categoryAccessMode: 'all',
            categoryPermissions: {},
          },
        };
      }
      return {
        ...prev,
        [key]: {
          categoryAccessMode: 'restricted',
          categoryPermissions: buildInitializedRestrictedMap(
            row.role,
            current.categoryPermissions,
          ),
        },
      };
    });
  };

  const handleToggleAccountCategoryFlag = (
    row: UnifiedAccountRow,
    categorySlug: string,
    capKey: CategoryPermissionCapabilityKey,
  ) => {
    if (!isPrimaryAdmin) return;
    if (primaryAdminEmailSet.has(row.email.trim().toLowerCase())) return;
    const roleCaps = resolveEffectivePermissions(row.role, draftConfig, false);
    if (!roleCaps[capKey]) return;

    const key = buildCategoryAccountKey(row.kind, row.id);
    setCategoryDrafts((prev) => {
      const current = prev[key] ?? {
        categoryAccessMode: row.categoryAccessMode,
        categoryPermissions: row.categoryPermissions,
      };
      const baseMap =
        current.categoryAccessMode === 'restricted'
          ? buildInitializedRestrictedMap(row.role, current.categoryPermissions)
          : buildInitializedRestrictedMap(row.role, {});

      const existingFlags =
        baseMap[categorySlug] ?? createCategoryCapabilityFlagsFromRole(roleCaps);
      const nextVal = !existingFlags[capKey];

      let updatedFlags: CategoryCapabilityFlags;
      if (capKey === 'canView') {
        updatedFlags = nextVal
          ? { ...existingFlags, canView: true }
          : createEmptyCategoryCapabilityFlags();
      } else {
        updatedFlags = {
          ...existingFlags,
          canView: nextVal ? true : existingFlags.canView,
          [capKey]: nextVal,
        };
      }

      return {
        ...prev,
        [key]: {
          categoryAccessMode: 'restricted',
          categoryPermissions: {
            ...baseMap,
            [categorySlug]: updatedFlags,
          },
        },
      };
    });
  };

  const handleApplyCategoryRowPreset = (
    row: UnifiedAccountRow,
    categorySlug: string,
    preset: 'reset_all' | 'full_role' | 'view_only' | 'block',
  ) => {
    if (!isPrimaryAdmin) return;
    if (primaryAdminEmailSet.has(row.email.trim().toLowerCase())) return;
    if (preset === 'reset_all') {
      handleSetAccountCategoryModeDraft(row, 'all');
      return;
    }
    const roleCaps = resolveEffectivePermissions(row.role, draftConfig, false);
    const baseRoleFlags = createCategoryCapabilityFlagsFromRole(roleCaps);
    const key = buildCategoryAccountKey(row.kind, row.id);

    setCategoryDrafts((prev) => {
      const current = prev[key] ?? {
        categoryAccessMode: row.categoryAccessMode,
        categoryPermissions: row.categoryPermissions,
      };
      const baseMap =
        current.categoryAccessMode === 'restricted'
          ? buildInitializedRestrictedMap(row.role, current.categoryPermissions)
          : buildInitializedRestrictedMap(row.role, {});

      let nextFlags: CategoryCapabilityFlags;
      if (preset === 'full_role') {
        nextFlags = { ...baseRoleFlags };
      } else if (preset === 'view_only') {
        nextFlags = {
          ...createEmptyCategoryCapabilityFlags(),
          canView: baseRoleFlags.canView,
        };
      } else {
        nextFlags = createEmptyCategoryCapabilityFlags();
      }

      return {
        ...prev,
        [key]: {
          categoryAccessMode: 'restricted',
          categoryPermissions: {
            ...baseMap,
            [categorySlug]: nextFlags,
          },
        },
      };
    });
  };

  const handleDiscardCategoryDrafts = () => {
    const resetMap: Record<string, CategoryDraftConfig> = {};
    for (const row of unifiedRows) {
      const key = buildCategoryAccountKey(row.kind, row.id);
      resetMap[key] = {
        categoryAccessMode: row.categoryAccessMode,
        categoryPermissions: { ...row.categoryPermissions },
      };
    }
    setCategoryDrafts(resetMap);
  };

  const handleSaveCategoryDrafts = async () => {
    if (!isPrimaryAdmin || dirtyCategoryAccounts.length === 0 || savingCategoryPerms) {
      return;
    }
    setSavingCategoryPerms(true);
    try {
      await batchUpdateCategoryPermissions(
        dirtyCategoryAccounts.map(({ row, config }) => ({
          kind: row.kind,
          id: row.id,
          categoryAccessMode: config.categoryAccessMode,
          categoryPermissions: config.categoryPermissions,
        })),
      );
      notifySuccess(
        'Izin Per Kategori Disimpan!',
        `Pembaruan izin kategori untuk ${dirtyCategoryAccounts.length} akun berhasil disimpan dan langsung aktif.`,
        { sound: 'update' },
      );
    } catch (err) {
      notifyError(
        'Gagal Menyimpan Izin Kategori',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan izin kategori.',
      );
    } finally {
      setSavingCategoryPerms(false);
    }
  };

  const summarizeUserCategoryScope = (row: UnifiedAccountRow): string => {
    if (primaryAdminEmailSet.has(row.email.trim().toLowerCase())) {
      return 'Semua Kategori (Penuh)';
    }
    if (row.categoryAccessMode !== 'restricted') {
      return 'Semua Kategori';
    }
    const allowedCount = activeDeviceCategories.filter((cat) =>
      resolveEffectiveCategoryPermissions({
        role: row.role,
        rolePermissions: draftConfig,
        userProfile: {
          categoryAccessMode: row.categoryAccessMode,
          categoryPermissions: row.categoryPermissions,
        },
        categorySlug: cat.id,
        isPrimaryAdminActive: false,
      }).canView,
    ).length;
    return `Terbatas (${allowedCount}/${activeDeviceCategories.length} Kat.)`;
  };

  // --- Handlers: Account & Invite CRUD ---
  const handleOpenCreateAccountModal = (presetRole: UserRole = 'operator') => {
    setCreateEmail('');
    setCreateName('');
    setCreatePassword('');
    setCreateRole(presetRole);
    setCreateDepartment('');
    setCreateJobTitle('');
    setCreateActive(true);
    setCreateCategoryMode('all');
    setCreateCategoryPerms({});
    setCreateOpen(true);
  };

  const handleSubmitCreateAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (!isPrimaryAdmin || creatingAccount) return;
    const cleanEmail = createEmail.trim().toLowerCase();
    const cleanName = toTitleCase(createName).trim();
    const cleanDepartment = toTitleCase(createDepartment).trim();
    const cleanJobTitle = toTitleCase(createJobTitle).trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      notifyWarning('Email Tidak Valid', 'Masukkan alamat email pengguna yang valid.');
      return;
    }
    if (!cleanName) {
      notifyWarning('Nama Lengkap Diperlukan', 'Masukkan nama lengkap pengguna.');
      return;
    }
    if (createPassword.trim() && createPassword.trim().length < 6) {
      notifyWarning('Kata Sandi Terlalu Pendek', 'Kata sandi minimal 6 karakter.');
      return;
    }

    const existingUser = users.find(
      (u) => u.email.trim().toLowerCase() === cleanEmail,
    );
    if (existingUser) {
      notifyWarning(
        'Email Sudah Terdaftar',
        `Akun ${existingUser.email} sudah terdaftar. Gunakan menu Edit pada baris pengguna untuk mengubah levelnya.`,
      );
      return;
    }

    setCreatingAccount(true);
    try {
      const cleanCatPerms =
        createCategoryMode === 'restricted'
          ? normalizeUserCategoryPermissions(createCategoryPerms)
          : {};
      if (createPassword.trim()) {
        await createAccountWithEmailPassword({
          email: cleanEmail,
          password: createPassword.trim(),
          displayName: cleanName,
          role: createRole,
          isActive: createActive,
          department: cleanDepartment,
          jobTitle: cleanJobTitle,
          categoryAccessMode: createCategoryMode,
          categoryPermissions: cleanCatPerms,
        });
      } else {
        await createUserInvite({
          email: cleanEmail,
          displayName: cleanName,
          role: createRole,
          isActive: createActive,
          department: cleanDepartment,
          jobTitle: cleanJobTitle,
          categoryAccessMode: createCategoryMode,
          categoryPermissions: cleanCatPerms,
        });
      }
      setCreateOpen(false);
      notifySuccess(
        'Akun Berhasil Dibuat!',
        `${cleanName} (${cleanEmail}) berhasil didaftarkan dengan level ${getRoleMeta(createRole, draftConfig).label}.`,
        { sound: 'create' },
      );
    } catch (err) {
      notifyError(
        'Gagal Membuat Akun',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat membuat akun.',
      );
    } finally {
      setCreatingAccount(false);
    }
  };

  const handleOpenEdit = (row: UnifiedAccountRow) => {
    setEditingRow(row);
    setEditDisplayName(row.displayName);
    setEditRole(row.role);
    setEditDepartment(row.department ?? '');
    setEditJobTitle(row.jobTitle ?? '');
    setEditIsActive(row.isActive);
    const mode = normalizeUserCategoryAccessMode(row.categoryAccessMode);
    setEditCategoryMode(mode);
    setEditCategoryPerms(
      mode === 'restricted'
        ? buildInitializedRestrictedMap(row.role, row.categoryPermissions)
        : {},
    );
  };

  const handleSaveEditRow = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingRow || savingEdit) return;
    const cleanDisplayName = toTitleCase(editDisplayName).trim();
    const cleanDepartment = toTitleCase(editDepartment).trim();
    const cleanJobTitle = toTitleCase(editJobTitle).trim();
    setSavingEdit(true);
    try {
      const isPrimaryTarget = primaryAdminEmailSet.has(
        editingRow.email.trim().toLowerCase(),
      );
      const nextCatMode: CategoryAccessMode = isPrimaryTarget
        ? 'all'
        : editCategoryMode;
      const nextCatPerms: UserCategoryPermissionsMap =
        nextCatMode === 'restricted'
          ? normalizeUserCategoryPermissions(editCategoryPerms)
          : {};

      if (editingRow.kind === 'user') {
        const isSelfOrPrimary =
          editingRow.user.uid === currentUserId || isPrimaryTarget;
        await updateUserProfileByAdmin(editingRow.user.uid, {
          displayName: cleanDisplayName,
          role: isSelfOrPrimary ? editingRow.role : editRole,
          isActive: isSelfOrPrimary ? true : editIsActive,
          department: cleanDepartment,
          jobTitle: cleanJobTitle,
          categoryAccessMode: nextCatMode,
          categoryPermissions: nextCatPerms,
        });
      } else {
        await updateUserInvite(editingRow.invite.id, {
          displayName: cleanDisplayName,
          role: editRole,
          isActive: editIsActive,
          department: cleanDepartment,
          jobTitle: cleanJobTitle,
          categoryAccessMode: nextCatMode,
          categoryPermissions: nextCatPerms,
        });
      }
      notifySuccess(
        'Data Akun Diperbarui!',
        `Perubahan untuk ${cleanDisplayName} berhasil disimpan.`,
        { sound: 'update' },
      );
      setEditingRow(null);
    } catch (err) {
      notifyError(
        'Gagal Memperbarui Akun',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan perubahan akun.',
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleInlineRoleChange = async (row: UnifiedAccountRow, nextRole: UserRole) => {
    if (row.role === nextRole) return;
    setBusyId(row.id);
    try {
      if (row.kind === 'user') {
        await updateUserRole(row.user.uid, nextRole);
      } else {
        await updateUserInvite(row.invite.id, {
          displayName: row.displayName,
          role: nextRole,
          isActive: row.isActive,
          department: row.department,
          jobTitle: row.jobTitle,
        });
      }
      notifySuccess(
        'Level Diperbarui!',
        `Level akun ${row.displayName} diubah menjadi ${getRoleMeta(nextRole, draftConfig).label}.`,
        { sound: 'update' },
      );
    } catch (err) {
      notifyError(
        'Gagal Memperbarui Level',
        err instanceof Error ? err.message : 'Gagal memperbarui level pengguna.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleRowActive = async (row: UnifiedAccountRow) => {
    const nextActive = !row.isActive;
    setBusyId(row.id);
    try {
      if (row.kind === 'user') {
        await updateUserActiveStatus(row.user.uid, nextActive);
      } else {
        await updateUserInvite(row.invite.id, {
          displayName: row.displayName,
          role: row.role,
          isActive: nextActive,
          department: row.department,
          jobTitle: row.jobTitle,
        });
      }
      notifySuccess(
        nextActive ? 'Akun Diaktifkan!' : 'Akun Dinonaktifkan!',
        nextActive
          ? `${row.displayName} telah diaktifkan kembali.`
          : `${row.displayName} telah dinonaktifkan sementara.`,
        { sound: 'update' },
      );
    } catch (err) {
      notifyError(
        'Gagal Mengubah Status Akun',
        err instanceof Error ? err.message : 'Gagal memperbarui status aktif akun.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteRow = async () => {
    if (!deleteRow) return;
    const isSelf = deleteRow.kind === 'user' && deleteRow.user.uid === currentUserId;
    const isUserPrimaryAdmin = primaryAdminEmailSet.has(
      deleteRow.email.trim().toLowerCase(),
    );
    if (isSelf || isUserPrimaryAdmin) {
      notifyError(
        'Tidak Dapat Menghapus Akun',
        isSelf
          ? 'Anda tidak dapat menghapus akun Anda sendiri yang sedang aktif.'
          : 'Akun Admin Utama dilindungi dan tidak dapat dihapus dari daftar.',
      );
      setDeleteRow(null);
      return;
    }
    const targetName = deleteRow.displayName;
    const targetEmail = deleteRow.email;
    const targetKind = deleteRow.kind;
    setDeleting(true);
    try {
      if (targetKind === 'user') {
        await deleteUserProfile(deleteRow.user.uid);
      } else {
        await deleteUserInvite(deleteRow.invite.id);
      }
      setDeleteRow(null);
      notifySuccess(
        targetKind === 'user' ? 'Akun Terhapus!' : 'Undangan Dihapus!',
        `${targetName} (${targetEmail}) berhasil dihapus dari daftar.`,
        { sound: 'delete' },
      );
    } catch (err) {
      notifyError(
        'Gagal Menghapus',
        err instanceof Error ? err.message : 'Gagal menghapus data dari daftar.',
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleFilterLevelFromCard = (role: UserRole) => {
    setRoleFilter((prev) => (prev === role ? 'all' : role));
    accountSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const pendingApprovalRows = useMemo(() => {
    return users.filter(
      (u) => !u.isActive && !primaryAdminEmailSet.has(u.email.trim().toLowerCase()),
    );
  }, [users, primaryAdminEmailSet]);

  return (
    <div className="space-y-6">
      {/* Panel Khusus: Konfirmasi Pendaftaran Akun Baru (Terima / Tolak) */}
      <section
        id="panel-konfirmasi-akun"
        className="rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-50/90 via-amber-50/50 to-orange-50/70 p-5 shadow-sm dark:border-amber-500/30 dark:from-amber-950/40 dark:via-slate-900 dark:to-orange-950/30"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-amber-200/80 pb-4 dark:border-amber-900/50">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-500/30">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Panel Khusus: Konfirmasi Pendaftaran Akun Baru
                </h2>
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    pendingApprovalRows.length > 0
                      ? 'bg-amber-500 text-white animate-pulse'
                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  }`}
                >
                  {pendingApprovalRows.length > 0
                    ? `${pendingApprovalRows.length} Akun Menunggu Konfirmasi`
                    : '0 Menunggu · Siap'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Otoritas khusus Admin Utama untuk menyetujui (<strong>Terima &amp; Aktifkan</strong>) atau menolak (<strong>Tolak &amp; Hapus</strong>) setiap akun pengguna yang baru mendaftar.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/80 bg-white/80 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:border-amber-700/60 dark:bg-slate-800 dark:text-amber-300">
              <ShieldCheck className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <span>Otoritas Admin Utama</span>
            </span>
          </div>
        </div>

        {pendingApprovalRows.length > 0 ? (
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                Tabel Lengkap Pendaftaran Akun Baru &amp; Registrasi Mandiri ({pendingApprovalRows.length}):
              </p>
            </div>
            <div className="overflow-x-auto rounded-xl border border-amber-200/80 bg-white shadow-xs dark:border-amber-900/50 dark:bg-slate-900">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-amber-200/80 bg-amber-50/90 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-200 font-semibold">
                    <th className="px-4 py-3">Nama &amp; Email Akun</th>
                    <th className="px-4 py-3">Level Akses</th>
                    <th className="px-4 py-3">Departemen / Jabatan</th>
                    <th className="px-4 py-3">Status Pendaftaran</th>
                    <th className="px-4 py-3 text-right">Tindakan Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-amber-100 dark:divide-amber-900/40">
                  {pendingApprovalRows.map((u) => (
                    <tr
                      key={`pending-approval-tr-${u.uid}`}
                      className="hover:bg-amber-50/40 dark:hover:bg-amber-950/20 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 font-bold text-xs dark:bg-amber-900/50 dark:text-amber-300">
                            {u.displayName.slice(0, 2).toUpperCase() || 'US'}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900 dark:text-white">
                              {u.displayName}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {u.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                          {getRoleMeta(u.role, draftConfig).label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {[u.department, u.jobTitle].filter(Boolean).join(' · ') || '-'}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-600 animate-ping" />
                          <span>Menunggu Persetujuan</span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          <button
                            type="button"
                            disabled={busyId === u.uid}
                            onClick={async () => {
                              setBusyId(u.uid);
                              try {
                                await updateUserActiveStatus(u.uid, true);
                                notifySuccess(
                                  'Akun Diterima & Diaktifkan!',
                                  `Akun ${u.displayName} (${u.email}) berhasil disetujui dan kini dapat mengakses sistem inventaris.`,
                                  { sound: 'create' },
                                );
                              } catch (err) {
                                notifyError(
                                  'Gagal Menerima Akun',
                                  err instanceof Error ? err.message : 'Terjadi kesalahan.',
                                );
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer shadow-xs transition-all"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Terima</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === u.uid || rejectingPending}
                            onClick={() => setRejectPendingTarget(u)}
                            className="inline-flex items-center gap-1 rounded-xl border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 cursor-pointer dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/60 transition-colors"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Tolak</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-dashed border-amber-300/80 bg-white/70 p-4 text-center dark:border-amber-900/60 dark:bg-slate-900/50">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Tidak Ada Pendaftaran Baru yang Menunggu Konfirmasi
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Sistem telah aktif: Setiap ada pengguna baru yang mendaftar akun secara mandiri (via Google maupun form pendaftaran Email/Sandi), akun tersebut akan otomatis ditahan dan ditampilkan dalam tabel lengkap ini untuk menunggu persetujuan Anda (<strong>Terima</strong> untuk memberi hak akses atau <strong>Tolak</strong> untuk membatalkannya).
            </p>
          </div>
        )}

        {/* Manual Email Approval Input Box for Any Missing Registered Account */}
        <div className="mt-4 rounded-xl border border-amber-300/80 bg-white/90 p-4 shadow-sm dark:border-amber-900/60 dark:bg-slate-900/80">
          <form onSubmit={handleManualEmailApproval} className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1">
              <label htmlFor="manual-approval-email" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                Setujui / Aktifkan Akun Terdaftar secara Manual via Email:
              </label>
              <div className="relative">
                <input
                  id="manual-approval-email"
                  type="email"
                  value={manualEmailInput}
                  onChange={(e) => setManualEmailInput(e.target.value)}
                  placeholder="Masukkan email akun yang mendaftar namun belum muncul (contoh: user@gmail.com)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
            <div className="sm:self-end">
              <button
                type="submit"
                disabled={manualApprovalLoading || !manualEmailInput.trim()}
                className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer shadow-sm transition-all"
              >
                <UserCheck className="h-4 w-4" />
                <span>{manualApprovalLoading ? 'Memproses...' : 'Setujui & Aktifkan'}</span>
              </button>
            </div>
          </form>
        </div>
      </section>

      {!onlyApprovalsView && (
        <>
      {/* 1. Simulasi Tampilan per Level (Pratinjau UI) */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Simulasi Tampilan per Level
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Uji tampilan tombol dan menu untuk semua level ({orderedRoles.length} level aktif) tanpa keluar dari akun Anda.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
            {orderedRoles.map((role) => {
              const isSelected = role === 'admin' ? previewRole === null : previewRole === role;
              const label = getRoleMeta(role, draftConfig).label;
              return (
                <button
                  key={`preview-btn-${role}`}
                  type="button"
                  onClick={() => onChangePreviewRole(role === 'admin' ? null : role)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:px-3 cursor-pointer ${
                    isSelected
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {role === 'admin' ? `${label} (Asli)` : `Pratinjau ${label}`}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Ringkasan & Menu CRUD Level (Bawaan & Kustom) */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 @[840px]/main:flex-row @[840px]/main:items-center @[840px]/main:justify-between dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Manajemen Level Akses ({orderedRoles.length} Level)
              </h2>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {loadingRolePermissions ? (
                  'Menyinkronkan...'
                ) : isDirty ? (
                  <span className="text-amber-700 dark:text-amber-400 font-semibold">
                    Perubahan belum disimpan
                  </span>
                ) : (
                  <span className="text-emerald-700 dark:text-emerald-400">Tersinkron</span>
                )}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Kelola level bawaan (Admin, Operator, Viewer) maupun tambah level baru, atur hak CRUD, dan tugaskan akun pengguna.
            </p>
          </div>

          {isPrimaryAdmin && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={savingAuth || creatingLevel || orderedRoles.length >= ROLE_MAX_COUNT}
                onClick={handleOpenAddLevelModal}
                title={
                  orderedRoles.length >= ROLE_MAX_COUNT
                    ? `Maksimal ${ROLE_MAX_COUNT} level tercapai`
                    : 'Buat level akses baru dengan hak CRUD & menu kustom'
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-900/50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Level</span>
              </button>
              {isDirty && (
                <>
                  <button
                    type="button"
                    disabled={savingAuth}
                    onClick={handleDiscardDraft}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <span>Batalkan</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingAuth}
                    onClick={handleSaveAuthorization}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{savingAuth ? 'Menyimpan...' : 'Simpan Otorisasi'}</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 p-5 @[820px]/main:grid-cols-3">
          {orderedRoles.map((role) => {
            const RoleIcon = getRoleIcon(role);
            const meta = getRoleMeta(role, draftConfig);
            const policy = draftConfig.roles[role];
            if (!policy) return null;
            const caps = policy.capabilities;
            const stats = roleStats[role] ?? { users: 0, invites: 0, active: 0 };
            const modified = isLevelModifiedFromDefault(role);
            const isCore = isCoreUserRole(role);
            const visibleMenusCount = APP_MENU_DESCRIPTORS.filter(
              (m) => policy.menus[m.id],
            ).length;
            const isFilteredHere = roleFilter === role;

            return (
              <div
                key={`level-card-${role}`}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div>
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                          isCore
                            ? 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                            : 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300'
                        }`}
                      >
                        <RoleIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h3 className="truncate font-display text-sm font-semibold text-slate-900 dark:text-white">
                            {meta.label}
                          </h3>
                          {!isCore && (
                            <span className="font-mono text-[10px] font-medium text-indigo-600 dark:text-indigo-400 shrink-0">
                              Kustom
                            </span>
                          )}
                        </div>
                        <p className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                          {stats.users} akun
                          {stats.invites > 0 ? ` · ${stats.invites} undangan` : ''}
                          {' · '}
                          {visibleMenusCount}/{APP_MENU_DESCRIPTORS.length} menu
                        </p>
                      </div>
                    </div>
                  </div>

                  <p className="mt-2.5 min-h-[34px] text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {meta.shortDesc}
                  </p>

                  {/* Matriks CRUD Status Ringkas (Create / Read / Update / Delete) */}
                  <div className="mt-3.5">
                    <p className="mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Hak Operasi CRUD
                    </p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {CRUD_KEYS.map((item) => {
                        const allowed = caps[item.key];
                        const locked = isCapabilityLocked(role, item.key);
                        const disabled = !isPrimaryAdmin || locked || savingAuth;
                        return (
                          <button
                            key={`${role}-crud-${item.key}`}
                            type="button"
                            disabled={disabled}
                            onClick={() => handleToggleAnyCapability(role, item.key)}
                            title={
                              locked
                                ? `${item.label} wajib aktif untuk ${meta.label}`
                                : `Klik untuk ubah izin ${item.label} pada ${meta.label}`
                            }
                            className={`flex flex-col items-center justify-center rounded-lg border px-1.5 py-2 text-center transition-colors ${
                              locked
                                ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                : allowed
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/50'
                                  : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800'
                            } ${disabled && !locked ? 'opacity-65 cursor-not-allowed' : !locked ? 'cursor-pointer' : ''}`}
                          >
                            <span className="font-mono text-[10px] font-bold">{item.label}</span>
                            <span className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-medium">
                              {locked ? (
                                <Lock className="h-2.5 w-2.5" />
                              ) : allowed ? (
                                <Check className="h-2.5 w-2.5" />
                              ) : (
                                <Minus className="h-2.5 w-2.5" />
                              )}
                              <span>{locked ? 'Wajib' : allowed ? 'Ya' : 'Tidak'}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Menu CRUD pada Level */}
                <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                  {isPrimaryAdmin && (
                    <button
                      type="button"
                      onClick={() => handleOpenCreateAccountModal(role)}
                      title={`Tambah akun atau undangan level ${meta.label}`}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <UserPlus className="h-3 w-3" />
                      <span>Tambah</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleFilterLevelFromCard(role)}
                    title={`Lihat daftar akun level ${meta.label}`}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      isFilteredHere
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Eye className="h-3 w-3" />
                    <span>{isFilteredHere ? 'Semua Akun' : 'Lihat Akun'}</span>
                  </button>
                  {isPrimaryAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleOpenEditLevelModal(role)}
                        title={`Edit nama, deskripsi, dan hak CRUD level ${meta.label}`}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                      {isCore ? (
                        <button
                          type="button"
                          disabled={!modified || savingAuth}
                          onClick={() => handleResetSingleLevel(role)}
                          title={`Reset level ${meta.label} ke pengaturan awal`}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Reset</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={savingAuth || deletingLevel}
                          onClick={() => handleOpenDeleteLevelModal(role)}
                          title={`Hapus level kustom ${meta.label}`}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/50"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
        </>
      )}

      {/* 3. Daftar Akun, Undangan & CRUD Pengguna */}
      <section
        ref={accountSectionRef}
        className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 @[760px]/main:flex-row @[760px]/main:items-center @[760px]/main:justify-between dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Daftar Akun &amp; Penugasan Level
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span>Total: <strong className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{unifiedRows.length}</strong></span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span className="text-emerald-700 dark:text-emerald-400">Aktif: <strong className="font-mono tabular-nums">{activeUsersCount}</strong></span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span className="text-blue-700 dark:text-blue-400">Undangan: <strong className="font-mono tabular-nums">{pendingInvitesCount}</strong></span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span className="text-red-600 dark:text-red-400">Nonaktif: <strong className="font-mono tabular-nums">{inactiveUsersCount}</strong></span>
            </p>
          </div>

          {isPrimaryAdmin && (
            <button
              type="button"
              onClick={() => handleOpenCreateAccountModal(roleFilter === 'all' ? 'operator' : roleFilter)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Tambah Akun</span>
            </button>
          )}
        </div>

        {/* Filter & Search Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-3 @[720px]/main:flex-row @[720px]/main:items-center @[720px]/main:justify-between dark:border-slate-800 dark:bg-slate-800/30">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setRoleFilter('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                roleFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              Semua ({unifiedRows.length})
            </button>
            {orderedRoles.map((r) => {
              const stats = roleStats[r] ?? { users: 0, invites: 0, active: 0 };
              const count = stats.users + stats.invites;
              return (
                <button
                  key={`filter-${r}`}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    roleFilter === r
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {getRoleMeta(r, draftConfig).label} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full @[720px]/main:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => handleTitleCaseInput(e, setSearchQuery)}
              onCompositionEnd={(e) =>
                handleTitleCaseCompositionEnd(e, setSearchQuery)
              }
              onBlur={() => setSearchQuery((prev) => toTitleCase(prev))}
              placeholder="Cari nama, email, jabatan..."
              aria-label="Cari akun pengguna"
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
        </div>

        {loading || loadingInvites ? (
          <div className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            Memuat daftar akun &amp; penugasan level...
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {unifiedRows.length === 0
                ? 'Belum ada akun atau penugasan level terdaftar.'
                : 'Tidak ada akun yang sesuai dengan filter atau pencarian.'}
            </p>
            <div className="mt-3 flex items-center justify-center gap-2">
              {searchQuery || roleFilter !== 'all' ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setRoleFilter('all');
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Reset Filter
                </button>
              ) : null}
              {isPrimaryAdmin && (
                <button
                  type="button"
                  onClick={() =>
                    handleOpenCreateAccountModal(roleFilter === 'all' ? 'operator' : roleFilter)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Tambah Akun</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Compact User Cards (mobile & split-screen panes) */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800 @[760px]/main:hidden">
              {filteredRows.map((row) => {
                const RoleIcon = getRoleIcon(row.role);
                const isSelf = row.kind === 'user' && row.user.uid === currentUserId;
                const isUserPrimaryAdmin = primaryAdminEmailSet.has(
                  row.email.trim().toLowerCase(),
                );
                const isLocked = isSelf || isUserPrimaryAdmin;
                const isBusy = busyId === row.id;
                const roleMeta = getRoleMeta(row.role, draftConfig);
                const selectRoles = orderedRoles.includes(row.role)
                  ? orderedRoles
                  : [...orderedRoles, row.role];

                return (
                  <article
                    key={`mobile-${row.kind}-${row.id}`}
                    className={`space-y-3 p-4 text-xs ${
                      row.isActive ? '' : 'bg-slate-50/70 opacity-90 dark:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          <RoleIcon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {row.displayName}
                            {isSelf && (
                              <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                                (Anda)
                              </span>
                            )}
                          </p>
                          <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {row.email}
                          </p>
                          {(row.jobTitle || row.department) && (
                            <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {[row.jobTitle, row.department].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 text-[11px] font-medium ${
                          row.kind === 'invite'
                            ? 'text-blue-700 dark:text-blue-400'
                            : row.isActive
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {row.kind === 'invite'
                          ? row.isActive
                            ? 'Menunggu Login'
                            : 'Undangan Nonaktif'
                          : row.isActive
                            ? 'Aktif'
                            : 'Nonaktif'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="truncate font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {summarizeUserCategoryScope(row)}
                        </span>
                        <div className="min-w-0 flex-1 flex items-center justify-end">
                          <PortalSelectMenu
                            ariaLabel={`Ubah level ${row.displayName}`}
                            headerLabel="Level Akses"
                            leadingIcon={Shield}
                            size="sm"
                            value={row.role}
                            disabled={isLocked || isBusy}
                            title={roleMeta.shortDesc}
                            onChange={(val) =>
                              handleInlineRoleChange(row, val as UserRole)
                            }
                            options={selectRoles.map((r) => {
                              const m = getRoleMeta(r, draftConfig);
                              return {
                                value: r,
                                label: m.label,
                                hint: m.shortDesc,
                                Icon: getRoleIcon(r),
                              };
                            })}
                          />
                        </div>

                      <div className="inline-flex items-center divide-x divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-800">
                        <button
                          type="button"
                          onClick={() => setDetailRow(row)}
                          className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <Info className="h-3.5 w-3.5" />
                          <span>Detail</span>
                        </button>
                        {!isLocked && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleRowActive(row)}
                            className={`inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium disabled:opacity-50 cursor-pointer ${
                              row.isActive
                                ? 'text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/60'
                                : 'text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/60'
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>{row.isActive ? 'Nonaktif' : 'Aktif'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleOpenEdit(row)}
                          className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-blue-600 hover:bg-blue-50 disabled:opacity-50 cursor-pointer dark:text-blue-400 dark:hover:bg-blue-950/60"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        {!isLocked && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setDeleteRow(row)}
                            title="Hapus akun dari daftar"
                            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 cursor-pointer dark:text-red-400 dark:hover:bg-red-950/60"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop Table (@[760px]/main+) */}
            <div className="hidden overflow-x-auto @[760px]/main:block">
              <table className="w-full border-separate border-spacing-0 text-left text-sm">
                <thead>
                  <tr className="bg-slate-50/80 text-xs font-semibold text-slate-600 [&>th]:border-b [&>th]:border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:[&>th]:border-slate-800">
                    <th className="px-4 py-3 @[920px]/main:px-5">Pengguna</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Level Akses</th>
                    <th className="px-4 py-3">Cakupan Kategori</th>
                    <th className="px-4 py-3 text-right @[920px]/main:px-5">Menu CRUD Akun</th>
                  </tr>
                </thead>
                <tbody className="[&>tr:not(:last-child)>td]:border-b [&>tr:not(:last-child)>td]:border-slate-100 dark:[&>tr:not(:last-child)>td]:border-slate-800">
                  {filteredRows.map((row) => {
                    const RoleIcon = getRoleIcon(row.role);
                    const isSelf = row.kind === 'user' && row.user.uid === currentUserId;
                    const isUserPrimaryAdmin = primaryAdminEmailSet.has(
                      row.email.trim().toLowerCase(),
                    );
                    const isLocked = isSelf || isUserPrimaryAdmin;
                    const isBusy = busyId === row.id;
                    const roleMeta = getRoleMeta(row.role, draftConfig);
                    const selectRoles = orderedRoles.includes(row.role)
                      ? orderedRoles
                      : [...orderedRoles, row.role];
                    const scopeSummary = summarizeUserCategoryScope(row);

                    return (
                      <tr
                        key={`desk-${row.kind}-${row.id}`}
                        className={`transition-colors ${
                          row.isActive
                            ? 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                            : 'bg-slate-50/60 opacity-85 hover:bg-slate-50 dark:bg-slate-900/60 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="px-4 py-3 @[920px]/main:px-5">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              <RoleIcon className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900 dark:text-white">
                                {row.displayName}
                                {isSelf && (
                                  <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                                    (Anda)
                                  </span>
                                )}
                              </p>
                              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                {row.jobTitle || row.department
                                  ? [row.jobTitle, row.department].filter(Boolean).join(' · ')
                                  : roleMeta.shortDesc}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-400">
                          {row.email}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs font-medium">
                          <span
                            className={
                              row.kind === 'invite'
                                ? 'text-blue-700 dark:text-blue-400'
                                : row.isActive
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-red-600 dark:text-red-400'
                            }
                          >
                            {row.kind === 'invite'
                              ? row.isActive
                                ? 'Menunggu Login'
                                : 'Undangan Nonaktif'
                              : row.isActive
                                ? 'Aktif'
                                : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <PortalSelectMenu
                            ariaLabel={`Ubah level ${row.displayName}`}
                            headerLabel="Level Akses"
                            leadingIcon={Shield}
                            size="xs"
                            value={row.role}
                            disabled={isLocked || isBusy}
                            onChange={(val) =>
                              handleInlineRoleChange(row, val as UserRole)
                            }
                            options={selectRoles.map((r) => {
                              const m = getRoleMeta(r, draftConfig);
                              return {
                                value: r,
                                label: m.label,
                                hint: m.shortDesc,
                                Icon: getRoleIcon(r),
                              };
                            })}
                          />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs">
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium ${
                              row.categoryAccessMode === 'restricted' && !isUserPrimaryAdmin
                                ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300'
                                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            <FolderKanban className="h-3 w-3 shrink-0" />
                            <span>{scopeSummary}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap @[920px]/main:px-5">
                          <div className="inline-flex items-center divide-x divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-800">
                            <button
                              type="button"
                              onClick={() => setDetailRow(row)}
                              title="Lihat detail akun & hak akses"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer dark:text-slate-200 dark:hover:bg-slate-700"
                            >
                              <Info className="h-3.5 w-3.5" />
                              <span>Detail</span>
                            </button>
                            {!isLocked && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleRowActive(row)}
                                title={
                                  row.isActive
                                    ? 'Nonaktifkan akun ini'
                                    : 'Aktifkan kembali akun ini'
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer ${
                                  row.isActive
                                    ? 'text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/60'
                                    : 'text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/60'
                                }`}
                              >
                                <Power className="h-3.5 w-3.5" />
                                <span>{row.isActive ? 'Nonaktif' : 'Aktifkan'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleOpenEdit(row)}
                              title="Edit akun & level"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50 disabled:opacity-50 cursor-pointer dark:text-blue-400 dark:hover:bg-blue-950/60"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </button>
                            {!isLocked && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setDeleteRow(row)}
                                title="Hapus akun dari daftar"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50 cursor-pointer dark:text-red-400 dark:hover:bg-red-950/60"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {!onlyApprovalsView && (
        <>
      {/* 4. Matriks Otorisasi Hak Aksi (CRUD) & Menu Sidebar per Level */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:px-5 @[840px]/main:flex-row @[840px]/main:items-center @[840px]/main:justify-between dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Matriks Otorisasi Hak Aksi &amp; Menu per Level
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {loadingRolePermissions ? (
                  'Menyinkronkan...'
                ) : isDirty ? (
                  <span className="font-semibold text-amber-700 dark:text-amber-400">
                    Perubahan belum disimpan
                  </span>
                ) : (
                  <span className="font-medium text-emerald-700 dark:text-emerald-400">
                    Tersinkron
                  </span>
                )}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {isPrimaryAdmin
                ? 'Kelola daftar hak aksi (tambah, edit label, hapus hak kustom) serta tentukan menu sidebar untuk setiap level pengguna.'
                : 'Konfigurasi otorisasi dikendalikan oleh Admin Utama.'}
            </p>
            {rolePermissions.updatedBy && (
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Terakhir diperbarui oleh{' '}
                <strong className="font-medium text-slate-600 dark:text-slate-300">
                  {rolePermissions.updatedBy}
                </strong>
                {rolePermissions.updatedByEmail ? ` (${rolePermissions.updatedByEmail})` : ''}
              </p>
            )}
          </div>

          {isPrimaryAdmin ? (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isDirty && (
                <button
                  type="button"
                  disabled={savingAuth}
                  onClick={handleDiscardDraft}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <span>Batalkan</span>
                </button>
              )}
              <button
                type="button"
                disabled={savingAuth}
                onClick={handleResetAuthorizationDefault}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Default</span>
              </button>
              <button
                type="button"
                disabled={!isDirty || savingAuth}
                onClick={handleSaveAuthorization}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{savingAuth ? 'Menyimpan...' : 'Simpan Otorisasi'}</span>
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 whitespace-nowrap shrink-0 self-start @[840px]/main:self-auto dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <Lock className="h-3.5 w-3.5" />
              <span>Khusus Admin Utama</span>
            </div>
          )}
        </div>

        {/* Bagian 1: Hak Aksi per Level (dengan CRUD Hak Aksi) */}
        <div className="flex flex-col gap-2 border-b border-slate-100 bg-slate-50/50 px-5 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/30">
          <div>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              1. Otorisasi Hak Aksi Data &amp; Operasi ({capabilityDefs.length} aturan)
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Tambah hak aksi baru, ubah nama/keterangan, hapus hak kustom, dan atur izin per level.
            </p>
          </div>
          {isPrimaryAdmin && (
            <button
              type="button"
              disabled={savingAuth || capabilityDefs.length >= FIELD_LIMITS.capMaxDefinitions}
              onClick={handleOpenCreateCapabilityModal}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-900/50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Hak Aksi</span>
            </button>
          )}
        </div>

        {/* Mobile Cards: Otorisasi Hak Aksi (< 760px container) */}
        <div className="divide-y divide-slate-100 @[760px]/main:hidden dark:divide-slate-800">
          {orderedRoles.map((role) => {
            const RoleIcon = getRoleIcon(role);
            const rolePolicy = draftConfig.roles[role];
            if (!rolePolicy) return null;
            const meta = getRoleMeta(role, draftConfig);
            const enabledCount = capabilityDefs.filter((c) =>
              isCapabilityEnabledForPolicy(rolePolicy, c.key),
            ).length;

            return (
              <div key={`mobile-cap-${role}`} className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      <RoleIcon className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        {meta.label}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        {enabledCount}/{capabilityDefs.length} hak aksi aktif
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 @[460px]/main:grid-cols-2">
                  {capabilityDefs.map((col) => {
                    const allowed = isCapabilityEnabledForPolicy(rolePolicy, col.key);
                    const locked = isCapabilityLocked(role, col.key);
                    const disabled = !isPrimaryAdmin || locked || savingAuth;

                    return (
                      <div
                        key={`mobile-cap-${role}-${col.key}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                            {col.label}
                          </p>
                          <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                            {col.hint}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={allowed}
                          aria-label={`${meta.label}: ${col.label}`}
                          disabled={disabled}
                          onClick={() => handleToggleAnyCapability(role, col.key)}
                          className={`inline-flex min-h-[34px] min-w-[76px] shrink-0 items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                            locked
                              ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              : allowed
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/50'
                                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400 dark:hover:bg-slate-800'
                          } ${disabled && !locked ? 'opacity-65 cursor-not-allowed' : !locked ? 'cursor-pointer' : ''}`}
                        >
                          {locked ? (
                            <>
                              <Lock className="h-3 w-3 shrink-0" />
                              <span>Wajib</span>
                            </>
                          ) : allowed ? (
                            <>
                              <Check className="h-3 w-3 shrink-0" />
                              <span>Ya</span>
                            </>
                          ) : (
                            <>
                              <Minus className="h-3 w-3 shrink-0" />
                              <span>Tidak</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Matrix: Hak Aksi per Level */}
        <div className="hidden overflow-x-auto @[760px]/main:block">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                <th className="px-5 py-3 font-semibold whitespace-nowrap">Level</th>
                {capabilityDefs.map((col) => (
                  <th
                    key={col.key}
                    className="px-2.5 py-3 text-center font-semibold whitespace-nowrap"
                    title={col.hint}
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>{col.label}</span>
                      {isPrimaryAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenEditCapabilityModal(col)}
                            title={`Edit label & deskripsi ${col.label}`}
                            className="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer dark:hover:bg-slate-700 dark:hover:text-slate-200"
                          >
                            <Pencil className="h-2.5 w-2.5" />
                          </button>
                          {!col.isSystem && (
                            <button
                              type="button"
                              onClick={() => setDeleteCapTarget(col)}
                              title={`Hapus hak aksi ${col.label}`}
                              className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer dark:hover:bg-red-950/60 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-2.5 w-2.5" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {orderedRoles.map((role) => {
                const RoleIcon = getRoleIcon(role);
                const rolePolicy = draftConfig.roles[role];
                if (!rolePolicy) return null;
                const meta = getRoleMeta(role, draftConfig);
                const enabledCount = capabilityDefs.filter((c) =>
                  isCapabilityEnabledForPolicy(rolePolicy, c.key),
                ).length;

                return (
                  <tr key={role} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          <RoleIcon className="h-3.5 w-3.5" />
                        </span>
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {meta.label}
                          </span>
                          <span className="ml-2 font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {enabledCount}/{capabilityDefs.length}
                          </span>
                        </div>
                      </div>
                    </td>
                    {capabilityDefs.map((col) => {
                      const allowed = isCapabilityEnabledForPolicy(rolePolicy, col.key);
                      const locked = isCapabilityLocked(role, col.key);
                      const disabled = !isPrimaryAdmin || locked || savingAuth;

                      return (
                        <td key={col.key} className="px-2.5 py-2.5 text-center whitespace-nowrap">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={allowed}
                            aria-label={`${meta.label}: ${col.label}`}
                            disabled={disabled}
                            onClick={() => handleToggleAnyCapability(role, col.key)}
                            title={
                              locked
                                ? 'Wajib aktif untuk keamanan Admin Utama'
                                : col.hint
                            }
                            className={`inline-flex min-w-[68px] items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                              locked
                                ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                : allowed
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/50'
                                  : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400 dark:hover:bg-slate-800'
                            } ${disabled && !locked ? 'opacity-65 cursor-not-allowed' : !locked ? 'cursor-pointer' : ''}`}
                          >
                            {locked ? (
                              <>
                                <Lock className="h-3 w-3 shrink-0" />
                                <span>Wajib</span>
                              </>
                            ) : allowed ? (
                              <>
                                <Check className="h-3 w-3 shrink-0" />
                                <span>Ya</span>
                              </>
                            ) : (
                              <>
                                <Minus className="h-3 w-3 shrink-0" />
                                <span>Tidak</span>
                              </>
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Bagian 2: Otorisasi Tampilan Menu Sidebar per Level */}
        <div className="border-y border-slate-100 px-5 py-3.5 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-800/30">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                2. Otorisasi Tampilan Menu Sidebar per Level
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Pilih menu mana saja yang ditampilkan pada sidebar dan dapat dibuka oleh masing-masing level pengguna.
              </p>
            </div>
            {isPrimaryAdmin && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {orderedRoles
                  .filter((r) => r !== 'admin')
                  .map((r) => (
                    <button
                      key={`all-menu-${r}`}
                      type="button"
                      onClick={() => handleSetAllMenusForRole(r, true)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      Semua {getRoleMeta(r, draftConfig).label}
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>

        {/* Mobile Cards: Otorisasi Menu Sidebar (< 720px container) */}
        <div className="divide-y divide-slate-100 @[720px]/main:hidden dark:divide-slate-800">
          {APP_MENU_DESCRIPTORS.map((menu) => (
            <div key={`mobile-menu-${menu.id}`} className="p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                  {renderMenuDescriptorIcon(menu.iconName)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {menu.label}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {menu.description}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {orderedRoles.map((role) => {
                  const isVisible = Boolean(draftConfig.roles[role]?.menus[menu.id]);
                  const locked = isMenuLocked(role, menu.id);
                  const disabled = !isPrimaryAdmin || locked || savingAuth;
                  const roleLabelText = getRoleMeta(role, draftConfig).label;

                  return (
                    <div
                      key={`mobile-menu-${menu.id}-${role}`}
                      className="flex flex-col items-stretch gap-1 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2 text-center dark:border-slate-800 dark:bg-slate-800/50"
                    >
                      <span className="truncate text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        {roleLabelText}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isVisible}
                        aria-label={`${menu.label} untuk ${roleLabelText}`}
                        disabled={disabled}
                        onClick={() => handleToggleMenu(role, menu.id)}
                        className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                          locked
                            ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            : isVisible
                              ? 'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-900/50'
                              : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400 dark:hover:bg-slate-800'
                        } ${disabled && !locked ? 'opacity-65 cursor-not-allowed' : !locked ? 'cursor-pointer' : ''}`}
                      >
                        {locked ? (
                          <>
                            <Lock className="h-3 w-3 shrink-0" />
                            <span>{isVisible ? 'Wajib' : 'Khusus Admin'}</span>
                          </>
                        ) : isVisible ? (
                          <>
                            <Eye className="h-3 w-3 shrink-0" />
                            <span>Tampil</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3 w-3 shrink-0" />
                            <span>Sembunyi</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="hidden overflow-x-auto @[720px]/main:block">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                <th className="px-5 py-3 font-semibold">Menu Aplikasi</th>
                {orderedRoles.map((role) => {
                  const visibleCount = APP_MENU_DESCRIPTORS.filter(
                    (m) => draftConfig.roles[role]?.menus[m.id],
                  ).length;
                  return (
                    <th
                      key={role}
                      className="px-3 py-3 text-center font-semibold whitespace-nowrap"
                    >
                      <span>{getRoleMeta(role, draftConfig).label}</span>
                      <span className="ml-1.5 font-mono text-[10px] font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                        ({visibleCount}/{APP_MENU_DESCRIPTORS.length})
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {APP_MENU_DESCRIPTORS.map((menu) => (
                <tr
                  key={menu.id}
                  className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                >
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3 min-w-[200px]">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                        {renderMenuDescriptorIcon(menu.iconName)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {menu.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {menu.description}
                        </p>
                      </div>
                    </div>
                  </td>

                  {orderedRoles.map((role) => {
                    const isVisible = Boolean(draftConfig.roles[role]?.menus[menu.id]);
                    const locked = isMenuLocked(role, menu.id);
                    const disabled = !isPrimaryAdmin || locked || savingAuth;
                    const roleLabelText = getRoleMeta(role, draftConfig).label;

                    return (
                      <td
                        key={`${menu.id}-${role}`}
                        className="px-3 py-3 text-center whitespace-nowrap"
                      >
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isVisible}
                          aria-label={`${menu.label} untuk ${roleLabelText}`}
                          disabled={disabled}
                          onClick={() => handleToggleMenu(role, menu.id)}
                          title={
                            locked
                              ? role === 'admin'
                                ? 'Menu Pengaturan wajib aktif untuk Admin agar tidak terkunci'
                                : 'Menu Pergerakan Barang khusus untuk Admin'
                              : isVisible
                                ? `Sembunyikan menu ${menu.label} untuk ${roleLabelText}`
                                : `Tampilkan menu ${menu.label} untuk ${roleLabelText}`
                          }
                          className={`inline-flex min-w-[96px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                            locked
                              ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              : isVisible
                                ? 'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-900/50'
                                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400 dark:hover:bg-slate-800'
                          } ${disabled && !locked ? 'opacity-65 cursor-not-allowed' : !locked ? 'cursor-pointer' : ''}`}
                        >
                          {locked ? (
                            <>
                              <Lock className="h-3.5 w-3.5 shrink-0" />
                              <span>{isVisible ? 'Wajib' : 'Menu Tampil'}</span>
                            </>
                          ) : isVisible ? (
                            <>
                              <Eye className="h-3.5 w-3.5 shrink-0" />
                              <span>Tampil</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="h-3.5 w-3.5 shrink-0" />
                              <span>Sembunyi</span>
                            </>
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {isPrimaryAdmin && (
          <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/40">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Catatan: Akun <strong className="font-medium text-slate-700 dark:text-slate-200">Admin Utama</strong> terotorisasi selalu memiliki akses penuh kecuali saat mengaktifkan Mode Pratinjau Level.
            </p>
            <button
              type="button"
              disabled={!isDirty || savingAuth}
              onClick={handleSaveAuthorization}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingAuth ? 'Menyimpan...' : 'Simpan Otorisasi'}</span>
            </button>
          </div>
        )}
      </section>

      {/* 5. Kelola Izin User per Kategori */}
      {(() => {
        const selectedCat =
          activeDeviceCategories.find((c) => c.id === selectedCategorySlug) ??
          activeDeviceCategories[0] ??
          null;
        const selectedCatVisual = selectedCat
          ? resolveDeviceCategoryVisual(selectedCat.id, categories)
          : {
              Icon: FolderKanban,
              iconTone: 'text-blue-600 dark:text-sky-400',
              surfaceTone:
                'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/60 dark:text-sky-300 dark:border-blue-800/70',
            };
        const SelectedCatIcon = selectedCatVisual.Icon;

        const categoryFilteredRows = unifiedRows.filter((row) => {
          const draft = getAccountCategoryDraft(row);
          if (categoryModeFilter === 'restricted' && draft.categoryAccessMode !== 'restricted') {
            return false;
          }
          if (categoryModeFilter === 'role' && draft.categoryAccessMode !== 'all') {
            return false;
          }
          const q = categoryAccountSearch.trim().toLowerCase();
          if (!q) return true;
          return (
            row.displayName.toLowerCase().includes(q) ||
            row.email.toLowerCase().includes(q) ||
            (row.department ?? '').toLowerCase().includes(q) ||
            (row.jobTitle ?? '').toLowerCase().includes(q)
          );
        });

        return (
          <section
            ref={categorySectionRef}
            className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:px-5 @[840px]/main:flex-row @[840px]/main:items-center @[840px]/main:justify-between dark:border-slate-800">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Kelola Izin User per Kategori
                  </h3>
                  {dirtyCategoryAccounts.length > 0 ? (
                    <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                      {dirtyCategoryAccounts.length} akun belum disimpan
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      Tersinkron
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Pilih kategori barang lalu atur izin spesifik setiap user (Lihat, Tambah, Ubah Data, Ubah Status, Hapus, &amp; Ekspor). Izin tetap dibatasi oleh hak dasar Level masing-masing akun.
                </p>
              </div>

              {isPrimaryAdmin && dirtyCategoryAccounts.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={savingCategoryPerms}
                    onClick={handleDiscardCategoryDrafts}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    Batalkan
                  </button>
                  <button
                    type="button"
                    disabled={savingCategoryPerms}
                    onClick={handleSaveCategoryDrafts}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>
                      {savingCategoryPerms
                        ? 'Menyimpan...'
                        : `Simpan Izin Kategori (${dirtyCategoryAccounts.length})`}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {activeDeviceCategories.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                Belum ada kategori barang aktif. Tambahkan kategori melalui menu Kategori Barang terlebih dahulu.
              </div>
            ) : (
              <>
                {/* Category Tabs Strip */}
                <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-800/30">
                  <div className="flex flex-wrap items-center gap-2">
                    {activeDeviceCategories.map((cat) => {
                      const isSelected = selectedCat?.id === cat.id;
                      const catVisual = resolveDeviceCategoryVisual(cat.id, categories);
                      const CatIcon = catVisual.Icon;
                      const viewPermittedCount = unifiedRows.filter((row) => {
                        if (primaryAdminEmailSet.has(row.email.trim().toLowerCase())) {
                          return true;
                        }
                        const draft = getAccountCategoryDraft(row);
                        return resolveEffectiveCategoryPermissions({
                          role: row.role,
                          rolePermissions: draftConfig,
                          userProfile: draft,
                          categorySlug: cat.id,
                          isPrimaryAdminActive: false,
                        }).canView;
                      }).length;

                      return (
                        <button
                          key={`cat-perm-tab-${cat.id}`}
                          type="button"
                          onClick={() => setSelectedCategorySlug(cat.id)}
                          className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-blue-600 bg-blue-50/90 text-blue-900 shadow-xs dark:border-sky-500 dark:bg-blue-950/60 dark:text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span
                            className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${catVisual.surfaceTone}`}
                          >
                            <CatIcon className="h-3.5 w-3.5" />
                          </span>
                          <span className="font-mono text-[11px] font-bold">
                            {cat.qrPrefix}
                          </span>
                          <span>{cat.shortTitle}</span>
                          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                            ({viewPermittedCount}/{unifiedRows.length})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Selected Category Filter Toolbar */}
                {selectedCat && (
                  <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:px-5 @[780px]/main:flex-row @[780px]/main:items-center @[780px]/main:justify-between dark:border-slate-800">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${selectedCatVisual.surfaceTone}`}
                      >
                        <SelectedCatIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          Kategori: {selectedCat.shortTitle}{' '}
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            ({selectedCat.qrPrefix})
                          </span>
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {selectedCat.description ||
                            'Centang izin yang diperbolehkan untuk masing-masing user pada kategori ini.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                        {(
                          [
                            { id: 'all', label: 'Semua' },
                            { id: 'restricted', label: 'Khusus' },
                            { id: 'role', label: 'Ikuti Level' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={`cat-mode-filter-${opt.id}`}
                            type="button"
                            onClick={() => setCategoryModeFilter(opt.id)}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                              categoryModeFilter === opt.id
                                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <div className="relative w-full sm:w-56">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="search"
                          value={categoryAccountSearch}
                          onChange={(e) => setCategoryAccountSearch(e.target.value)}
                          placeholder="Cari user atau email..."
                          aria-label="Cari user pada izin kategori"
                          className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* User Rows for Selected Category */}
                {selectedCat && (
                  categoryFilteredRows.length === 0 ? (
                    <div className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      Tidak ada user yang cocok dengan filter atau pencarian.
                    </div>
                  ) : (
                    <>
                      {/* Mobile Cards */}
                      <div className="divide-y divide-slate-100 @[860px]/main:hidden dark:divide-slate-800">
                        {categoryFilteredRows.map((row) => {
                          const isTargetPrimaryAdmin = primaryAdminEmailSet.has(
                            row.email.trim().toLowerCase(),
                          );
                          const draft = getAccountCategoryDraft(row);
                          const roleCaps = resolveEffectivePermissions(
                            row.role,
                            draftConfig,
                            false,
                          );
                          const effectiveFlags = resolveEffectiveCategoryPermissions({
                            role: row.role,
                            rolePermissions: draftConfig,
                            userProfile: isTargetPrimaryAdmin
                              ? { categoryAccessMode: 'all', categoryPermissions: {} }
                              : draft,
                            categorySlug: selectedCat.id,
                            isPrimaryAdminActive: isTargetPrimaryAdmin,
                          });

                          return (
                            <div
                              key={`cat-m-${row.kind}-${row.id}`}
                              className="p-4 space-y-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                    {row.displayName}
                                  </p>
                                  <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                    {row.email} · {getRoleMeta(row.role, draftConfig).label}
                                  </p>
                                </div>
                                <span
                                  className={`shrink-0 rounded-lg border px-2 py-0.5 text-[10px] font-semibold ${
                                    isTargetPrimaryAdmin
                                      ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-sky-300'
                                      : draft.categoryAccessMode === 'restricted'
                                        ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300'
                                        : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                  }`}
                                >
                                  {isTargetPrimaryAdmin
                                    ? 'Admin Utama'
                                    : draft.categoryAccessMode === 'restricted'
                                      ? 'Khusus Kategori'
                                      : 'Ikuti Level'}
                                </span>
                              </div>

                              <div className="grid grid-cols-3 gap-1.5">
                                {CATEGORY_CAPABILITY_META.map((cap) => {
                                  const roleAllowed = isTargetPrimaryAdmin || roleCaps[cap.key];
                                  const checked = effectiveFlags[cap.key];
                                  const disabled =
                                    !isPrimaryAdmin ||
                                    isTargetPrimaryAdmin ||
                                    !roleAllowed ||
                                    savingCategoryPerms;
                                  return (
                                    <button
                                      key={`cat-m-flag-${row.id}-${cap.key}`}
                                      type="button"
                                      role="switch"
                                      aria-checked={checked}
                                      disabled={disabled}
                                      onClick={() =>
                                        handleToggleAccountCategoryFlag(
                                          row,
                                          selectedCat.id,
                                          cap.key,
                                        )
                                      }
                                      className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                                        !roleAllowed
                                          ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-500'
                                          : checked
                                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                                            : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                                      } ${disabled ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                                    >
                                      {!roleAllowed ? (
                                        <Lock className="h-3 w-3 shrink-0" />
                                      ) : checked ? (
                                        <Check className="h-3 w-3 shrink-0" />
                                      ) : (
                                        <Minus className="h-3 w-3 shrink-0" />
                                      )}
                                      <span className="truncate">{cap.shortLabel}</span>
                                    </button>
                                  );
                                })}
                              </div>

                              {isPrimaryAdmin && !isTargetPrimaryAdmin && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleApplyCategoryRowPreset(
                                        row,
                                        selectedCat.id,
                                        'full_role',
                                      )
                                    }
                                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                  >
                                    Penuh (Sesuai Level)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleApplyCategoryRowPreset(
                                        row,
                                        selectedCat.id,
                                        'view_only',
                                      )
                                    }
                                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                  >
                                    Lihat Saja
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleApplyCategoryRowPreset(
                                        row,
                                        selectedCat.id,
                                        'block',
                                      )
                                    }
                                    className="rounded-lg border border-red-200 bg-red-50/70 px-2 py-1 text-[10px] font-medium text-red-700 hover:bg-red-100 cursor-pointer dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                                  >
                                    Blokir Kategori
                                  </button>
                                  {draft.categoryAccessMode === 'restricted' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleApplyCategoryRowPreset(
                                          row,
                                          selectedCat.id,
                                          'reset_all',
                                        )
                                      }
                                      className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[10px] font-medium text-blue-700 hover:bg-blue-100 cursor-pointer dark:border-blue-800/60 dark:bg-blue-950/40 dark:text-sky-300"
                                    >
                                      Reset Ikuti Level
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Desktop Matrix Table */}
                      <div className="hidden overflow-x-auto @[860px]/main:block">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                              <th className="px-5 py-3 font-semibold">User &amp; Level</th>
                              <th className="px-3 py-3 font-semibold">Mode Akses</th>
                              {CATEGORY_CAPABILITY_META.map((cap) => (
                                <th
                                  key={`cat-col-${cap.key}`}
                                  title={cap.hint}
                                  className="px-2.5 py-3 text-center font-semibold whitespace-nowrap"
                                >
                                  {cap.shortLabel}
                                </th>
                              ))}
                              <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                                Preset Cepat
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {categoryFilteredRows.map((row) => {
                              const isTargetPrimaryAdmin = primaryAdminEmailSet.has(
                                row.email.trim().toLowerCase(),
                              );
                              const draft = getAccountCategoryDraft(row);
                              const roleCaps = resolveEffectivePermissions(
                                row.role,
                                draftConfig,
                                false,
                              );
                              const effectiveFlags = resolveEffectiveCategoryPermissions({
                                role: row.role,
                                rolePermissions: draftConfig,
                                userProfile: isTargetPrimaryAdmin
                                  ? { categoryAccessMode: 'all', categoryPermissions: {} }
                                  : draft,
                                categorySlug: selectedCat.id,
                                isPrimaryAdminActive: isTargetPrimaryAdmin,
                              });
                              const roleLabelText = getRoleMeta(row.role, draftConfig).label;

                              return (
                                <tr
                                  key={`cat-d-${row.kind}-${row.id}`}
                                  className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                                >
                                  <td className="px-5 py-3">
                                    <div className="min-w-[180px]">
                                      <p className="font-semibold text-slate-900 dark:text-white">
                                        {row.displayName}
                                        {row.kind === 'invite' && (
                                          <span className="ml-1.5 text-[10px] font-medium text-blue-600 dark:text-sky-400">
                                            (Undangan)
                                          </span>
                                        )}
                                      </p>
                                      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                        {row.email} · {roleLabelText}
                                      </p>
                                    </div>
                                  </td>
                                  <td className="px-3 py-3 whitespace-nowrap">
                                    {isTargetPrimaryAdmin ? (
                                      <span className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-sky-300">
                                        <ShieldCheck className="h-3 w-3" />
                                        <span>Admin Utama</span>
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={!isPrimaryAdmin || savingCategoryPerms}
                                        onClick={() =>
                                          handleSetAccountCategoryModeDraft(
                                            row,
                                            draft.categoryAccessMode === 'restricted'
                                              ? 'all'
                                              : 'restricted',
                                          )
                                        }
                                        title={
                                          draft.categoryAccessMode === 'restricted'
                                            ? 'Klik untuk kembalikan ke mode Ikuti Level (Semua Kategori)'
                                            : 'Klik untuk atur izin khusus per kategori'
                                        }
                                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-60 ${
                                          draft.categoryAccessMode === 'restricted'
                                            ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300'
                                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                        }`}
                                      >
                                        <span>
                                          {draft.categoryAccessMode === 'restricted'
                                            ? 'Khusus Kategori'
                                            : 'Ikuti Level'}
                                        </span>
                                      </button>
                                    )}
                                  </td>
                                  {CATEGORY_CAPABILITY_META.map((cap) => {
                                    const roleAllowed =
                                      isTargetPrimaryAdmin || roleCaps[cap.key];
                                    const checked = effectiveFlags[cap.key];
                                    const disabled =
                                      !isPrimaryAdmin ||
                                      isTargetPrimaryAdmin ||
                                      !roleAllowed ||
                                      savingCategoryPerms;
                                    return (
                                      <td
                                        key={`cat-d-flag-${row.id}-${cap.key}`}
                                        className="px-2.5 py-3 text-center whitespace-nowrap"
                                      >
                                        <button
                                          type="button"
                                          role="switch"
                                          aria-checked={checked}
                                          aria-label={`${cap.label} kategori ${selectedCat.shortTitle} untuk ${row.displayName}`}
                                          disabled={disabled}
                                          onClick={() =>
                                            handleToggleAccountCategoryFlag(
                                              row,
                                              selectedCat.id,
                                              cap.key,
                                            )
                                          }
                                          title={
                                            isTargetPrimaryAdmin
                                              ? 'Admin Utama selalu memiliki akses penuh ke seluruh kategori'
                                              : !roleAllowed
                                                ? `Hak "${cap.label}" tidak aktif pada level ${roleLabelText}`
                                                : checked
                                                  ? `Cabut izin ${cap.label} di ${selectedCat.shortTitle}`
                                                  : `Beri izin ${cap.label} di ${selectedCat.shortTitle}`
                                          }
                                          className={`inline-flex min-w-[68px] items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                                            isTargetPrimaryAdmin
                                              ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                              : !roleAllowed
                                                ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-500'
                                                : checked
                                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                                                  : 'border-slate-200 bg-white text-slate-400 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500 dark:hover:bg-slate-800'
                                          } ${disabled ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer'}`}
                                        >
                                          {isTargetPrimaryAdmin || !roleAllowed ? (
                                            <Lock className="h-3 w-3 shrink-0" />
                                          ) : checked ? (
                                            <Check className="h-3 w-3 shrink-0" />
                                          ) : (
                                            <Minus className="h-3 w-3 shrink-0" />
                                          )}
                                          <span>
                                            {!roleAllowed
                                              ? 'Level'
                                              : checked
                                                ? 'Izin'
                                                : 'Tidak'}
                                          </span>
                                        </button>
                                      </td>
                                    );
                                  })}
                                  <td className="px-4 py-3 text-right whitespace-nowrap">
                                    {isPrimaryAdmin && !isTargetPrimaryAdmin ? (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          disabled={savingCategoryPerms}
                                          onClick={() =>
                                            handleApplyCategoryRowPreset(
                                              row,
                                              selectedCat.id,
                                              'full_role',
                                            )
                                          }
                                          title="Izinkan semua aksi yang didukung level akun pada kategori ini"
                                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                        >
                                          Penuh
                                        </button>
                                        <button
                                          type="button"
                                          disabled={savingCategoryPerms}
                                          onClick={() =>
                                            handleApplyCategoryRowPreset(
                                              row,
                                              selectedCat.id,
                                              'view_only',
                                            )
                                          }
                                          title="Hanya izinkan melihat kategori ini (tanpa tambah/ubah/hapus/ekspor)"
                                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                        >
                                          Lihat Saja
                                        </button>
                                        <button
                                          type="button"
                                          disabled={savingCategoryPerms}
                                          onClick={() =>
                                            handleApplyCategoryRowPreset(
                                              row,
                                              selectedCat.id,
                                              'block',
                                            )
                                          }
                                          title="Sembunyikan dan blokir kategori ini untuk user ini"
                                          className="rounded-lg border border-red-200 bg-red-50/70 px-2 py-1 text-[10px] font-medium text-red-700 hover:bg-red-100 cursor-pointer dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                                        >
                                          Blokir
                                        </button>
                                      </div>
                                    ) : (
                                      <span className="text-[11px] text-slate-400">—</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )
                )}

                {isPrimaryAdmin && (
                  <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/40">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      User dengan mode <strong className="font-medium text-slate-700 dark:text-slate-200">Ikuti Level</strong> otomatis mengakses seluruh kategori (termasuk kategori baru) sesuai hak levelnya.
                    </p>
                    <button
                      type="button"
                      disabled={dirtyCategoryAccounts.length === 0 || savingCategoryPerms}
                      onClick={handleSaveCategoryDrafts}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>
                        {savingCategoryPerms
                          ? 'Menyimpan...'
                          : `Simpan Izin Kategori${dirtyCategoryAccounts.length > 0 ? ` (${dirtyCategoryAccounts.length})` : ''}`}
                      </span>
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        );
      })()}
        </>
      )}

      {/* Modal 0: Konfirmasi Tolak Pendaftaran Akun Baru */}
      {rejectPendingTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-pending-user-title"
        >
          <div className="max-h-[92dvh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2
              id="reject-pending-user-title"
              className="font-display text-base font-semibold text-slate-900 dark:text-white"
            >
              Tolak Pendaftaran Akun?
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Anda akan menolak dan menghapus permohonan akun{' '}
              <strong className="text-slate-900 dark:text-white">
                {rejectPendingTarget.displayName}
              </strong>{' '}
              (<span className="font-mono text-xs">{rejectPendingTarget.email}</span>).
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
              <button
                type="button"
                disabled={rejectingPending}
                onClick={() => setRejectPendingTarget(null)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={rejectingPending}
                onClick={async () => {
                  const target = rejectPendingTarget;
                  if (!target) return;
                  setRejectingPending(true);
                  setBusyId(target.uid);
                  try {
                    await deleteUserProfile(target.uid);
                    setRejectPendingTarget(null);
                    notifySuccess(
                      'Pendaftaran Ditolak',
                      `Akun ${target.email} telah ditolak dan dihapus dari sistem.`,
                      { sound: 'delete' },
                    );
                  } catch (err) {
                    notifyError(
                      'Gagal Menolak Akun',
                      err instanceof Error ? err.message : 'Terjadi kesalahan.',
                    );
                  } finally {
                    setRejectingPending(false);
                    setBusyId(null);
                  }
                }}
                className="w-full rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2"
              >
                {rejectingPending ? 'Menolak...' : 'Ya, Tolak & Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 1: Tambah Akun / Penugasan Level (CREATE) */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-account-title"
        >
          <form
            onSubmit={handleSubmitCreateAccount}
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="create-account-title"
                  className="font-display text-base font-semibold text-slate-900 dark:text-white"
                >
                  Tambah Akun &amp; Level Akses
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Tetapkan email Google pengguna ke salah satu level akses aktif sebelum mereka masuk pertama kali.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Tutup modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Alamat Email Google <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={createEmail}
                  onChange={(e) => setCreateEmail(e.target.value)}
                  placeholder="nama@perusahaan.com"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nama Lengkap <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={createName}
                  onChange={(e) => handleTitleCaseInput(e, setCreateName)}
                  onCompositionEnd={(e) =>
                    handleTitleCaseCompositionEnd(e, setCreateName)
                  }
                  onBlur={() => setCreateName((prev) => toTitleCase(prev))}
                  placeholder="Nama lengkap pengguna"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Kata Sandi Akun (Opsional — Min. 6 Karakter)
                </label>
                <input
                  type="password"
                  value={createPassword}
                  onChange={(e) => setCreatePassword(e.target.value)}
                  placeholder="Minimal 6 karakter (opsional)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Level Akses
                </label>
                <PortalSelectMenu
                  ariaLabel="Pilih level akses akun baru"
                  headerLabel="Level Akses"
                  leadingIcon={Shield}
                  fullWidth
                  value={createRole}
                  onChange={(val) => setCreateRole(val as UserRole)}
                  options={orderedRoles.map((r) => {
                    const meta = getRoleMeta(r, draftConfig);
                    return {
                      value: r,
                      label: `${meta.label} — ${meta.shortDesc}`,
                      shortLabel: meta.label,
                      hint: meta.shortDesc,
                      Icon: getRoleIcon(r),
                    };
                  })}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Jabatan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={createJobTitle}
                    onChange={(e) => handleTitleCaseInput(e, setCreateJobTitle)}
                    onCompositionEnd={(e) =>
                      handleTitleCaseCompositionEnd(e, setCreateJobTitle)
                    }
                    onBlur={() => setCreateJobTitle((prev) => toTitleCase(prev))}
                    placeholder="Contoh: Staf Gudang"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Departemen (Opsional)
                  </label>
                  <input
                    type="text"
                    value={createDepartment}
                    onChange={(e) => handleTitleCaseInput(e, setCreateDepartment)}
                    onCompositionEnd={(e) =>
                      handleTitleCaseCompositionEnd(e, setCreateDepartment)
                    }
                    onBlur={() => setCreateDepartment((prev) => toTitleCase(prev))}
                    placeholder="Contoh: Operasional IT"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/50">
                <div>
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    Status Akun Awal
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {createActive ? 'Langsung aktif saat masuk' : 'Ditangguhkan sementara'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={createActive}
                  onClick={() => setCreateActive((v) => !v)}
                  className={`rounded-lg border px-3 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    createActive
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-red-200 bg-red-50 text-red-700 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-300'
                  }`}
                >
                  {createActive ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>

              {activeDeviceCategories.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Izin Akses per Kategori
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {createCategoryMode === 'restricted'
                          ? 'Atur izin spesifik per kategori barang'
                          : 'Mengikuti level akses di semua kategori'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (createCategoryMode === 'all') {
                          setCreateCategoryMode('restricted');
                          setCreateCategoryPerms(
                            buildInitializedRestrictedMap(createRole, createCategoryPerms),
                          );
                        } else {
                          setCreateCategoryMode('all');
                        }
                      }}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                        createCategoryMode === 'restricted'
                          ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300'
                          : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      {createCategoryMode === 'restricted' ? 'Khusus Per Kategori' : 'Semua Kategori'}
                    </button>
                  </div>

                  {createCategoryMode === 'restricted' && (
                    <div className="mt-3 space-y-2">
                      {activeDeviceCategories.map((cat) => {
                        const roleCaps = resolveEffectivePermissions(
                          createRole,
                          draftConfig,
                          false,
                        );
                        const flags =
                          createCategoryPerms[cat.id] ??
                          createCategoryCapabilityFlagsFromRole(roleCaps);
                        return (
                          <div
                            key={`create-cat-${cat.id}`}
                            className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900"
                          >
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                                {cat.qrPrefix} · {cat.shortTitle}
                              </span>
                            </div>
                            <div className="grid grid-cols-3 gap-1">
                              {CATEGORY_CAPABILITY_META.map((cap) => {
                                const roleAllowed = roleCaps[cap.key];
                                const checked = roleAllowed && Boolean(flags[cap.key]);
                                return (
                                  <button
                                    key={`create-cat-${cat.id}-${cap.key}`}
                                    type="button"
                                    disabled={!roleAllowed}
                                    onClick={() => {
                                      setCreateCategoryPerms((prev) => {
                                        const cur =
                                          prev[cat.id] ??
                                          createCategoryCapabilityFlagsFromRole(roleCaps);
                                        const nextVal = !cur[cap.key];
                                        const nextFlags =
                                          cap.key === 'canView'
                                            ? nextVal
                                              ? { ...cur, canView: true }
                                              : createEmptyCategoryCapabilityFlags()
                                            : {
                                                ...cur,
                                                canView: nextVal ? true : cur.canView,
                                                [cap.key]: nextVal,
                                              };
                                        return { ...prev, [cat.id]: nextFlags };
                                      });
                                    }}
                                    className={`inline-flex items-center justify-center gap-1 rounded border px-1.5 py-1 text-[10px] font-medium ${
                                      !roleAllowed
                                        ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed dark:border-slate-800 dark:bg-slate-800 dark:text-slate-500'
                                        : checked
                                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 cursor-pointer dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                                          : 'border-slate-200 bg-white text-slate-500 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                                    }`}
                                  >
                                    <span>{cap.shortLabel}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
              <button
                type="button"
                disabled={creatingAccount}
                onClick={() => setCreateOpen(false)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={creatingAccount || !createEmail.trim() || !createName.trim()}
                className="w-full rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2"
              >
                {creatingAccount ? 'Menyimpan...' : 'Simpan Penugasan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 2: Detail Akun & Ringkasan Otorisasi CRUD (READ) */}
      {detailRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-account-title"
        >
          <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="detail-account-title"
                  className="font-display text-base font-semibold text-slate-900 dark:text-white"
                >
                  Detail Akun &amp; Hak Akses Level
                </h2>
                <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                  {detailRow.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Tutup modal detail"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Nama Lengkap</span>
                  <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                    {detailRow.displayName}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Level Akses</span>
                  <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                    {getRoleMeta(detailRow.role, draftConfig).label}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Status Akun</span>
                  <p className="mt-0.5 font-medium text-slate-800 dark:text-slate-200">
                    {detailRow.kind === 'invite'
                      ? detailRow.isActive
                        ? 'Undangan Aktif (Menunggu Login)'
                        : 'Undangan Nonaktif'
                      : detailRow.isActive
                        ? 'Terdaftar · Aktif'
                        : 'Terdaftar · Nonaktif'}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Jabatan / Departemen
                  </span>
                  <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                    {[detailRow.jobTitle, detailRow.department].filter(Boolean).join(' · ') || '—'}
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-2 font-semibold text-slate-800 dark:text-slate-200">
                  Hak Aksi Aktif untuk Level {getRoleMeta(detailRow.role, draftConfig).label}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {capabilityDefs.map((cap) => {
                    const enabled = isCapabilityEnabledForPolicy(
                      draftConfig.roles[detailRow.role],
                      cap.key,
                    );
                    return (
                      <div
                        key={`detail-cap-${cap.key}`}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-1.5 dark:border-slate-800"
                      >
                        <span className="truncate text-slate-700 dark:text-slate-300">
                          {cap.label}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            enabled
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {enabled ? (
                            <>
                              <Check className="h-3 w-3" />
                              <span>Ya</span>
                            </>
                          ) : (
                            <>
                              <Minus className="h-3 w-3" />
                              <span>Tidak</span>
                            </>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-1.5 font-semibold text-slate-800 dark:text-slate-200">
                  Cakupan Akses Kategori
                </p>
                <p className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">
                  {primaryAdminEmailSet.has(detailRow.email.trim().toLowerCase())
                    ? 'Admin Utama — Akses penuh ke semua kategori.'
                    : detailRow.categoryAccessMode === 'restricted'
                      ? 'Diatur Khusus Per Kategori:'
                      : 'Semua Kategori (Mengikuti hak level)'}
                </p>
                {activeDeviceCategories.length > 0 && (
                  <div className="space-y-1.5">
                    {activeDeviceCategories.map((cat) => {
                      const isTargetPrimaryAdmin = primaryAdminEmailSet.has(
                        detailRow.email.trim().toLowerCase(),
                      );
                      const eff = resolveEffectiveCategoryPermissions({
                        role: detailRow.role,
                        rolePermissions: draftConfig,
                        userProfile: {
                          categoryAccessMode: detailRow.categoryAccessMode,
                          categoryPermissions: detailRow.categoryPermissions,
                        },
                        categorySlug: cat.id,
                        isPrimaryAdminActive: isTargetPrimaryAdmin,
                      });
                      const allowedLabels = CATEGORY_CAPABILITY_META.filter(
                        (cap) => eff[cap.key],
                      ).map((cap) => cap.shortLabel);
                      return (
                        <div
                          key={`detail-cat-${cat.id}`}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 dark:border-slate-800"
                        >
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {cat.qrPrefix} · {cat.shortTitle}
                          </span>
                          <span
                            className={`text-[11px] font-medium ${
                              eff.canView
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {eff.canView ? allowedLabels.join(', ') : 'Diblokir'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <p className="mb-1.5 font-semibold text-slate-800 dark:text-slate-200">
                  Menu Sidebar yang Diizinkan
                </p>
                <p className="leading-relaxed text-slate-600 dark:text-slate-300">
                  {APP_MENU_DESCRIPTORS.filter(
                    (m) => draftConfig.roles[detailRow.role].menus[m.id],
                  )
                    .map((m) => m.label)
                    .join(' · ') || 'Tidak ada menu aktif'}
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const row = detailRow;
                  setDetailRow(null);
                  handleOpenEdit(row);
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-blue-600 hover:bg-blue-50 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-blue-400 dark:hover:bg-slate-700"
              >
                Edit Akun
              </button>
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Edit Akun / Undangan Pengguna (UPDATE) */}
      {editingRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-user-title"
        >
          <form
            onSubmit={handleSaveEditRow}
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2
              id="edit-user-title"
              className="font-display text-base font-semibold text-slate-900 dark:text-white"
            >
              {editingRow.kind === 'invite' ? 'Edit Undangan Pengguna' : 'Edit Akun Pengguna'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Ubah profil atau tingkat level akses untuk{' '}
              <span className="font-mono">{editingRow.email}</span>.
            </p>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={editDisplayName}
                  onChange={(e) => handleTitleCaseInput(e, setEditDisplayName)}
                  onCompositionEnd={(e) =>
                    handleTitleCaseCompositionEnd(e, setEditDisplayName)
                  }
                  onBlur={() => setEditDisplayName((prev) => toTitleCase(prev))}
                  placeholder="Nama lengkap pengguna"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Level Akses
                </label>
                <PortalSelectMenu
                  ariaLabel="Ubah level akses akun"
                  headerLabel="Level Akses"
                  leadingIcon={Shield}
                  fullWidth
                  value={editRole}
                  disabled={
                    (editingRow.kind === 'user' && editingRow.user.uid === currentUserId) ||
                    primaryAdminEmailSet.has(editingRow.email.trim().toLowerCase())
                  }
                  onChange={(val) => setEditRole(val as UserRole)}
                  options={orderedRoles.map((r) => {
                    const meta = getRoleMeta(r, draftConfig);
                    return {
                      value: r,
                      label: `${meta.label} — ${meta.shortDesc}`,
                      shortLabel: meta.label,
                      hint: meta.shortDesc,
                      Icon: getRoleIcon(r),
                    };
                  })}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Jabatan
                  </label>
                  <input
                    type="text"
                    value={editJobTitle}
                    onChange={(e) => handleTitleCaseInput(e, setEditJobTitle)}
                    onCompositionEnd={(e) =>
                      handleTitleCaseCompositionEnd(e, setEditJobTitle)
                    }
                    onBlur={() => setEditJobTitle((prev) => toTitleCase(prev))}
                    placeholder="Jabatan"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Departemen
                  </label>
                  <input
                    type="text"
                    value={editDepartment}
                    onChange={(e) => handleTitleCaseInput(e, setEditDepartment)}
                    onCompositionEnd={(e) =>
                      handleTitleCaseCompositionEnd(e, setEditDepartment)
                    }
                    onBlur={() => setEditDepartment((prev) => toTitleCase(prev))}
                    placeholder="Departemen"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Keamanan &amp; Kata Sandi Akun
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2.5">
                  Kirim tautan atur ulang sandi (password reset) ke email <span className="font-mono">{editingRow.email}</span>.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await sendAccountPasswordResetEmail(editingRow.email);
                      notifySuccess(
                        'Tautan Reset Terkirim!',
                        `Email pengaturan ulang kata sandi telah dikirim ke ${editingRow.email}.`,
                        { sound: 'create' },
                      );
                    } catch (err) {
                      notifyError(
                        'Gagal Mengirim Reset Sandi',
                        err instanceof Error ? err.message : 'Terjadi kesalahan.',
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/50"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Kirim Tautan Atur Ulang Sandi</span>
                </button>
              </div>

              {!primaryAdminEmailSet.has(editingRow.email.trim().toLowerCase()) &&
                activeDeviceCategories.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Izin Akses per Kategori
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {editCategoryMode === 'restricted'
                            ? 'Atur izin spesifik per kategori barang'
                            : 'Mengikuti level akses di semua kategori'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (editCategoryMode === 'all') {
                            setEditCategoryMode('restricted');
                            setEditCategoryPerms(
                              buildInitializedRestrictedMap(editRole, editCategoryPerms),
                            );
                          } else {
                            setEditCategoryMode('all');
                          }
                        }}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                          editCategoryMode === 'restricted'
                            ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300'
                            : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        {editCategoryMode === 'restricted'
                          ? 'Khusus Per Kategori'
                          : 'Semua Kategori'}
                      </button>
                    </div>

                    {editCategoryMode === 'restricted' && (
                      <div className="mt-3 space-y-2">
                        {activeDeviceCategories.map((cat) => {
                          const roleCaps = resolveEffectivePermissions(
                            editRole,
                            draftConfig,
                            false,
                          );
                          const flags =
                            editCategoryPerms[cat.id] ??
                            createCategoryCapabilityFlagsFromRole(roleCaps);
                          return (
                            <div
                              key={`edit-cat-${cat.id}`}
                              className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900"
                            >
                              <div className="flex items-center justify-between gap-2 mb-1.5">
                                <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                                  {cat.qrPrefix} · {cat.shortTitle}
                                </span>
                              </div>
                              <div className="grid grid-cols-3 gap-1">
                                {CATEGORY_CAPABILITY_META.map((cap) => {
                                  const roleAllowed = roleCaps[cap.key];
                                  const checked = roleAllowed && Boolean(flags[cap.key]);
                                  return (
                                    <button
                                      key={`edit-cat-${cat.id}-${cap.key}`}
                                      type="button"
                                      disabled={!roleAllowed}
                                      onClick={() => {
                                        setEditCategoryPerms((prev) => {
                                          const cur =
                                            prev[cat.id] ??
                                            createCategoryCapabilityFlagsFromRole(roleCaps);
                                          const nextVal = !cur[cap.key];
                                          const nextFlags =
                                            cap.key === 'canView'
                                              ? nextVal
                                                ? { ...cur, canView: true }
                                                : createEmptyCategoryCapabilityFlags()
                                              : {
                                                  ...cur,
                                                  canView: nextVal ? true : cur.canView,
                                                  [cap.key]: nextVal,
                                                };
                                          return { ...prev, [cat.id]: nextFlags };
                                        });
                                      }}
                                      className={`inline-flex items-center justify-center gap-1 rounded border px-1.5 py-1 text-[10px] font-medium ${
                                        !roleAllowed
                                          ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed dark:border-slate-800 dark:bg-slate-800 dark:text-slate-500'
                                          : checked
                                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 cursor-pointer dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                                            : 'border-slate-200 bg-white text-slate-500 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                                      }`}
                                    >
                                      <span>{cap.shortLabel}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

              {!(
                (editingRow.kind === 'user' && editingRow.user.uid === currentUserId) ||
                primaryAdminEmailSet.has(editingRow.email.trim().toLowerCase())
              ) && (
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/50">
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    Status Akun
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editIsActive}
                    onClick={() => setEditIsActive((v) => !v)}
                    className={`rounded-lg border px-3 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                      editIsActive
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'border-red-200 bg-red-50 text-red-700 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-300'
                    }`}
                  >
                    {editIsActive ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingRow(null)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingEdit || !editDisplayName.trim()}
                className="w-full rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2"
              >
                {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 4: Konfirmasi Hapus Akun / Undangan (DELETE) */}
      {deleteRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-user-title"
        >
          <div className="max-h-[92dvh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2
              id="delete-user-title"
              className="font-display text-base font-semibold text-slate-900 dark:text-white"
            >
              {deleteRow.kind === 'invite' ? 'Hapus Undangan Level?' : 'Hapus Akun dari Daftar?'}
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Anda akan menghapus{' '}
              <strong className="text-slate-900 dark:text-white">
                {deleteRow.displayName}
              </strong>{' '}
              (<span className="font-mono text-xs">{deleteRow.email}</span>).
              {deleteRow.kind === 'user' && (
                <>
                  {' '}
                  Jika ingin memblokir aksesnya agar tidak dapat masuk kembali, pilih{' '}
                  <strong>Nonaktif</strong>.
                </>
              )}
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteRow(null)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDeleteRow}
                className="w-full rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 5: Edit Level (Bawaan / Kustom) & Konfigurasi Izin CRUD */}
      {editingLevel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-level-title"
        >
          <form
            onSubmit={handleSaveLevelMetaModal}
            className="max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="edit-level-title"
                  className="font-display text-base font-semibold text-slate-900 dark:text-white"
                >
                  Edit Level: {getRoleMeta(editingLevel, draftConfig).label}
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Ubah label tampilan, deskripsi, hak operasi CRUD, dan visibilitas menu untuk level ini.
                </p>
              </div>
              <button
                type="button"
                disabled={savingLevelEdit}
                onClick={() => setEditingLevel(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Tutup modal edit level"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nama Tampilan Level
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.roleLabelMax}
                  value={levelLabelInput}
                  onChange={(e) => handleTitleCaseInput(e, setLevelLabelInput)}
                  onCompositionEnd={(e) =>
                    handleTitleCaseCompositionEnd(e, setLevelLabelInput)
                  }
                  onBlur={() => setLevelLabelInput((prev) => toTitleCase(prev))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Deskripsi Singkat Level
                </label>
                <textarea
                  required
                  rows={2}
                  maxLength={FIELD_LIMITS.roleShortDescMax}
                  value={levelDescInput}
                  onChange={(e) => handleTitleCaseInput(e, setLevelDescInput)}
                  onCompositionEnd={(e) =>
                    handleTitleCaseCompositionEnd(e, setLevelDescInput)
                  }
                  onBlur={() => setLevelDescInput((prev) => toTitleCase(prev))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Terapkan Preset Hak CRUD
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => handleApplyLevelModalPreset('full')}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs hover:border-blue-300 hover:bg-blue-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:hover:border-blue-600 dark:hover:bg-blue-950/40"
                  >
                    <p className="font-semibold text-slate-900 dark:text-white">Full CRUD</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      Tambah, Lihat, Ubah, Hapus
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyLevelModalPreset('operator')}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs hover:border-blue-300 hover:bg-blue-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:hover:border-blue-600 dark:hover:bg-blue-950/40"
                  >
                    <p className="font-semibold text-slate-900 dark:text-white">C · R · U</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      Operasional tanpa hapus
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyLevelModalPreset('readonly')}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs hover:border-blue-300 hover:bg-blue-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:hover:border-blue-600 dark:hover:bg-blue-950/40"
                  >
                    <p className="font-semibold text-slate-900 dark:text-white">Read Only</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      Lihat &amp; ekspor saja
                    </p>
                  </button>
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Hak Aksi Aktif ({levelLabelInput.trim() || getRoleMeta(editingLevel, draftConfig).label})
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {capabilityDefs.map((cap) => {
                    const coreKey = isCoreCapabilityKey(cap.key) ? cap.key : null;
                    const allowed = coreKey
                      ? levelCapDraft[coreKey]
                      : levelCustomCapsDraft.includes(cap.key);
                    const locked = isCapabilityLocked(editingLevel, cap.key);
                    return (
                      <button
                        key={`modal-level-cap-${cap.key}`}
                        type="button"
                        disabled={locked}
                        title={cap.hint}
                        onClick={() => {
                          if (locked) return;
                          if (coreKey) {
                            setLevelCapDraft((prev) => ({
                              ...prev,
                              [coreKey]: !prev[coreKey],
                            }));
                          } else {
                            setLevelCustomCapsDraft((prev) =>
                              prev.includes(cap.key)
                                ? prev.filter((k) => k !== cap.key)
                                : [...prev, cap.key],
                            );
                          }
                        }}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                          locked
                            ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            : allowed
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 cursor-pointer dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400'
                        }`}
                      >
                        <span className="truncate">{cap.label}</span>
                        {locked ? (
                          <Lock className="h-3.5 w-3.5 shrink-0" />
                        ) : allowed ? (
                          <Check className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <Minus className="h-3.5 w-3.5 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Menu Sidebar yang Diizinkan
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {APP_MENU_DESCRIPTORS.map((menu) => {
                    const visible = Boolean(levelMenuDraft[menu.id]);
                    const locked = isMenuLocked(editingLevel, menu.id);
                    return (
                      <button
                        key={`modal-level-menu-${menu.id}`}
                        type="button"
                        disabled={locked}
                        onClick={() => {
                          if (locked) return;
                          setLevelMenuDraft((prev) => ({
                            ...prev,
                            [menu.id]: !prev[menu.id],
                          }));
                        }}
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                          locked
                            ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            : visible
                              ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300'
                              : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 cursor-pointer dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400'
                        }`}
                      >
                        <span className="truncate">{menu.label}</span>
                        {locked ? (
                          <div className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                            <Lock className="h-3 w-3 shrink-0" />
                            <span>{visible ? 'Wajib' : 'Menu Tampil'}</span>
                          </div>
                        ) : visible ? (
                          <Eye className="h-3 w-3 shrink-0" />
                        ) : (
                          <EyeOff className="h-3 w-3 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
              <button
                type="button"
                disabled={savingLevelEdit}
                onClick={() => setEditingLevel(null)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingLevelEdit || !levelLabelInput.trim() || !levelDescInput.trim()}
                className="w-full rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2"
              >
                {savingLevelEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 6: Tambah / Edit Hak Aksi (CRUD Capability Definition) */}
      {capModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cap-modal-title"
        >
          <form
            onSubmit={handleSubmitCapabilityModal}
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2
              id="cap-modal-title"
              className="font-display text-base font-semibold text-slate-900 dark:text-white"
            >
              {capModalMode === 'create' ? 'Tambah Hak Aksi Baru' : 'Edit Hak Aksi'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {capModalMode === 'create'
                ? 'Tambahkan aturan hak aksi kustom pada matriks seluruh level.'
                : 'Perbarui label dan keterangan aturan hak aksi.'}
            </p>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nama Hak Aksi <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.capLabelMax}
                  value={capLabelInput}
                  onChange={(e) => handleTitleCaseInput(e, setCapLabelInput)}
                  onCompositionEnd={(e) =>
                    handleTitleCaseCompositionEnd(e, setCapLabelInput)
                  }
                  onBlur={() => setCapLabelInput((prev) => toTitleCase(prev))}
                  placeholder="Contoh: Setujui Mutasi"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Keterangan / Fungsi
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.capHintMax}
                  value={capHintInput}
                  onChange={(e) => handleTitleCaseInput(e, setCapHintInput)}
                  onCompositionEnd={(e) =>
                    handleTitleCaseCompositionEnd(e, setCapHintInput)
                  }
                  onBlur={() => setCapHintInput((prev) => toTitleCase(prev))}
                  placeholder="Deskripsi singkat fungsi hak aksi ini"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              {capModalMode === 'create' && (
                <div>
                  <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                    Aktifkan Awal untuk Level
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {orderedRoles.map((r) => {
                      const active = Boolean(capRolesInitial[r]);
                      return (
                        <button
                          key={`init-cap-${r}`}
                          type="button"
                          onClick={() =>
                            setCapRolesInitial((prev) => ({ ...prev, [r]: !prev[r] }))
                          }
                          className={`flex items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer ${
                            active
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {active ? <Check className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                          <span className="truncate">{getRoleMeta(r, draftConfig).label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
              <button
                type="button"
                onClick={() => setCapModalMode(null)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={!capLabelInput.trim()}
                className="w-full rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2"
              >
                {capModalMode === 'create' ? 'Tambahkan' : 'Perbarui'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 7: Konfirmasi Hapus Hak Aksi Kustom */}
      {deleteCapTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-cap-title"
        >
          <div className="max-h-[92dvh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2
              id="delete-cap-title"
              className="font-display text-base font-semibold text-slate-900 dark:text-white"
            >
              Hapus Hak Aksi Kustom?
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Hak aksi <strong className="text-slate-900 dark:text-white">{deleteCapTarget.label}</strong> akan dihapus dari matriks seluruh level. Jangan lupa klik{' '}
              <strong>Simpan Otorisasi</strong> setelahnya.
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteCapTarget(null)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteCapability}
                className="w-full rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 8: Tambah Level Baru */}
      {addLevelOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-level-title"
        >
          <form
            onSubmit={handleSubmitAddLevel}
            className="max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="add-level-title"
                  className="font-display text-base font-semibold text-slate-900 dark:text-white"
                >
                  Tambah Role / Level Akses Baru
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Tambahkan role baru seperti Manager, Staff, atau Auditor lengkap dengan izin CRUD &amp; akses menu sidebar.
                </p>
              </div>
              <button
                type="button"
                disabled={creatingLevel}
                onClick={() => setAddLevelOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Tutup modal tambah level"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <p className="mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Isi Cepat Contoh Role Umum
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleApplyQuickRoleTemplate('manager')}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-600 dark:hover:bg-blue-950/50"
                  >
                    Manager (Full CRUD)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyQuickRoleTemplate('staff')}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-600 dark:hover:bg-blue-950/50"
                  >
                    Staff (C·R·U)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyQuickRoleTemplate('auditor')}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-600 dark:hover:bg-blue-950/50"
                  >
                    Auditor (Read Only)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Nama Role / Level <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.roleLabelMax}
                    value={newLevelLabel}
                    onChange={(e) =>
                      handleTitleCaseInput(e, (val) => {
                        setNewLevelLabel(val);
                        if (!newLevelSlugEdited) {
                          setNewLevelSlug(previewRoleSlug(val));
                        }
                      })
                    }
                    onCompositionEnd={(e) =>
                      handleTitleCaseCompositionEnd(e, (val) => {
                        setNewLevelLabel(val);
                        if (!newLevelSlugEdited) {
                          setNewLevelSlug(previewRoleSlug(val));
                        }
                      })
                    }
                    onBlur={() => setNewLevelLabel((prev) => toTitleCase(prev))}
                    placeholder="Contoh: Manager / Staff"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    ID / Kode Level <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={newLevelSlug}
                    onChange={(e) => {
                      setNewLevelSlugEdited(true);
                      setNewLevelSlug(
                        e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''),
                      );
                    }}
                    placeholder="manager"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Deskripsi Singkat (Opsional)
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.roleShortDescMax}
                  value={newLevelDesc}
                  onChange={(e) => handleTitleCaseInput(e, setNewLevelDesc)}
                  onCompositionEnd={(e) =>
                    handleTitleCaseCompositionEnd(e, setNewLevelDesc)
                  }
                  onBlur={() => setNewLevelDesc((prev) => toTitleCase(prev))}
                  placeholder="Contoh: Mengelola operasional inventaris, memperbarui aset, dan memantau laporan."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Preset Hak Aksi Awal
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => handleSelectNewLevelPreset('readonly')}
                    className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                      newLevelPreset === 'readonly'
                        ? 'border-blue-600 bg-blue-50 dark:border-blue-500 dark:bg-blue-950/50'
                        : 'border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800'
                    }`}
                  >
                    <p className="font-semibold text-slate-900 dark:text-white">Read Only</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      Lihat &amp; ekspor saja
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectNewLevelPreset('operator')}
                    className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                      newLevelPreset === 'operator'
                        ? 'border-blue-600 bg-blue-50 dark:border-blue-500 dark:bg-blue-950/50'
                        : 'border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800'
                    }`}
                  >
                    <p className="font-semibold text-slate-900 dark:text-white">C · R · U</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      Tambah, lihat, ubah data
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectNewLevelPreset('full')}
                    className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                      newLevelPreset === 'full'
                        ? 'border-blue-600 bg-blue-50 dark:border-blue-500 dark:bg-blue-950/50'
                        : 'border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800'
                    }`}
                  >
                    <p className="font-semibold text-slate-900 dark:text-white">Full CRUD</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      Semua aksi operasional
                    </p>
                  </button>
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Konfigurasi Izin (CRUD &amp; Hak Aksi)
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {capabilityDefs.map((cap) => {
                    const coreKey = isCoreCapabilityKey(cap.key) ? cap.key : null;
                    const enabled = coreKey
                      ? newLevelCaps[coreKey]
                      : newLevelCustomCaps.includes(cap.key);
                    return (
                      <button
                        key={`new-level-cap-${cap.key}`}
                        type="button"
                        title={cap.hint}
                        onClick={() => {
                          if (coreKey) {
                            setNewLevelCaps((prev) => ({
                              ...prev,
                              [coreKey]: !prev[coreKey],
                            }));
                          } else {
                            setNewLevelCustomCaps((prev) =>
                              prev.includes(cap.key)
                                ? prev.filter((k) => k !== cap.key)
                                : [...prev, cap.key],
                            );
                          }
                        }}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                          enabled
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        <span className="truncate">{cap.label}</span>
                        {enabled ? (
                          <Check className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <Minus className="h-3.5 w-3.5 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Template Menu Sidebar Awal
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewLevelMenusDetail((v) => !v)}
                    className="text-[11px] font-medium text-blue-600 hover:underline cursor-pointer dark:text-blue-400"
                  >
                    {showNewLevelMenusDetail ? 'Tutup Rincian Menu' : 'Sesuaikan per Menu'}
                  </button>
                </div>
                <PortalSelectMenu
                  ariaLabel="Template menu sidebar awal"
                  headerLabel="Template Menu Sidebar"
                  leadingIcon={Layers}
                  fullWidth
                  value={newLevelMenuTemplate}
                  onChange={(val) => {
                    const tpl = val as RoleMenuTemplateKey;
                    setNewLevelMenuTemplate(tpl);
                    setNewLevelMenus(buildMenusFromTemplate(tpl));
                  }}
                  options={[
                    {
                      value: 'viewer',
                      label: 'Standar Pantau',
                      hint: 'Dashboard, Tabel, QR, Riwayat, Ekspor',
                      Icon: Eye,
                    },
                    {
                      value: 'operator',
                      label: 'Standar Operasional',
                      hint: 'Semua menu kecuali Backup Database',
                      Icon: UserCog,
                    },
                    {
                      value: 'all_except_db',
                      label: 'Lengkap Operasional & Pengaturan',
                      hint: 'Akses penuh operasional termasuk pengaturan',
                      Icon: ShieldCheck,
                    },
                  ]}
                />

                {showNewLevelMenusDetail && (
                  <div className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                    {APP_MENU_DESCRIPTORS.map((menu) => {
                      const visible = Boolean(newLevelMenus[menu.id]);
                      return (
                        <button
                          key={`new-level-menu-${menu.id}`}
                          type="button"
                          onClick={() =>
                            setNewLevelMenus((prev) => ({
                              ...prev,
                              [menu.id]: !prev[menu.id],
                            }))
                          }
                          className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                            visible
                              ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300'
                              : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          <span className="truncate">{menu.label}</span>
                          {visible ? (
                            <Eye className="h-3 w-3 shrink-0" />
                          ) : (
                            <EyeOff className="h-3 w-3 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Menu sidebar dan izin CRUD tetap dapat diubah kapan saja oleh Admin Utama melalui matriks otorisasi.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
              <button
                type="button"
                disabled={creatingLevel}
                onClick={() => setAddLevelOpen(false)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={creatingLevel || !newLevelLabel.trim()}
                className="w-full rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2"
              >
                {creatingLevel ? 'Menyimpan Level...' : 'Simpan Level Baru'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 9: Konfirmasi Hapus Level Kustom */}
      {deleteLevelTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-level-title"
        >
          {(() => {
            const targetLabel = getRoleMeta(deleteLevelTarget, draftConfig).label;
            const affectedUsersCount = users.filter((u) => u.role === deleteLevelTarget).length;
            const affectedInvitesCount = invites.filter(
              (inv) => inv.role === deleteLevelTarget,
            ).length;
            const totalAffected = affectedUsersCount + affectedInvitesCount;
            const fallbackOptions = orderedRoles.filter((r) => r !== deleteLevelTarget);

            return (
              <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6 dark:border-slate-800 dark:bg-slate-900">
                <h2
                  id="delete-level-title"
                  className="font-display text-base font-semibold text-slate-900 dark:text-white"
                >
                  Hapus Level &ldquo;{targetLabel}&rdquo;?
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Level kustom <strong className="font-semibold text-slate-900 dark:text-white">{targetLabel}</strong>{' '}
                  (<span className="font-mono">{deleteLevelTarget}</span>) akan dihapus permanen dari matriks otorisasi.
                </p>

                {totalAffected > 0 && (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs dark:border-amber-800/70 dark:bg-amber-950/40">
                    <p className="font-medium text-amber-900 dark:text-amber-200">
                      Terdapat {affectedUsersCount} akun terdaftar dan {affectedInvitesCount} undangan yang sedang menggunakan level ini.
                    </p>
                    <label className="mt-2.5 mb-1 block text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      Pindahkan akun &amp; undangan terdampak ke level:
                    </label>
                    <PortalSelectMenu
                      ariaLabel="Pindahkan akun & undangan terdampak ke level"
                      headerLabel="Level Pengganti"
                      leadingIcon={Shield}
                      triggerVariant="amber"
                      fullWidth
                      value={reassignTargetRole}
                      onChange={(val) => setReassignTargetRole(val as UserRole)}
                      options={fallbackOptions.map((r) => {
                        const meta = getRoleMeta(r, draftConfig);
                        return {
                          value: r,
                          label: meta.label,
                          hint: meta.shortDesc,
                          Icon: getRoleIcon(r),
                        };
                      })}
                    />
                  </div>
                )}

                <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
                  <button
                    type="button"
                    disabled={deletingLevel}
                    onClick={() => setDeleteLevelTarget(null)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={deletingLevel}
                    onClick={handleConfirmDeleteLevel}
                    className="w-full rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2"
                  >
                    {deletingLevel ? 'Menghapus...' : 'Ya, Hapus Level'}
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
