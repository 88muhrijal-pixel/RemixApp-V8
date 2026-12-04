import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  enableIndexedDbPersistence,
  getDoc,
  getDocFromCache,
  getDocFromServer,
  getDocs,
  getDocsFromCache,
  getDocsFromServer,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  onSnapshotsInSync,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  type Query,
  type QuerySnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  createDefaultRoleMeta,
  DEFAULT_CATEGORY_DEFINITIONS,
  DEFAULT_ROLE_MENUS,
  DEFAULT_ROLE_PERMISSIONS,
  DEFAULT_STATUS_DEFINITIONS,
  FIELD_LIMITS,
  FirestoreErrorInfo,
  getOrderedRoleIds,
  getRoleMeta,
  HistoryFieldChanged,
  InventoryBackupHistory,
  InventoryBackupItem,
  InventoryBackupPayload,
  InventoryFormInput,
  InventoryHistoryEntry,
  InventoryItem,
  InventoryStatus,
  InventoryStatusFormInput,
  InventoryStatusRecord,
  isCoreUserRole,
  isStatusTersediaOrStandby,
  isValidRoleSlug,
  normalizeRolePermissionsConfig,
  normalizeUserCategoryAccessMode,
  normalizeUserCategoryPermissions,
  OperationType,
  RestoreDatabaseResult,
  RestoreMode,
  ROLE_MAX_COUNT,
  shouldClearStatusDescription,
  slugifyRoleKey,
  STATUS_COLOR_KEYS,
  STATUS_ICON_KEYS,
  type CategoryAccessMode,
  type CreateCustomRoleInput,
  type CreatePrimaryAdminInput,
  type InventoryCategoryFormInput,
  type InventoryCategoryRecord,
  type PrimaryAdminAccount,
  type RoleAuthorizationPolicy,
  type RoleMenuVisibilityMap,
  type RolePermissionsConfig,
  type StatusColorKey,
  type StatusIconKey,
  type UpdateRoleAuthorizationInput,
  type UserCategoryPermissionsMap,
  type UserInvite,
  type UserInviteInput,
  type UserProfile,
  type UserProfileUpdateInput,
  type UserRole,
  type ItemMovementRecord,
} from '../types/inventory';
import { getItemImages, PRESET_ASSET_IMAGES } from '../utils/imageUtils';
import {
  DEFAULT_DASHBOARD_LAYOUT,
  normalizeDashboardLayoutConfig,
  setLastPersistedDashboardWidgetIds,
  type DashboardLayoutConfig,
} from '../utils/dashboardLayout';
import {
  DEFAULT_SIDEBAR_LAYOUT,
  normalizeSidebarLayoutConfig,
  type SidebarLayoutConfig,
} from '../utils/sidebarLayout';
import {
  DEFAULT_APP_MENU_CONTROLS,
  normalizeAppMenuControlsConfig,
  type AppMenuControlsConfig,
} from '../utils/appMenuControls';
import {
  DEFAULT_SESSION_SECURITY_CONFIG,
  normalizeSessionSecurityConfig,
  type SessionSecurityConfig,
} from '../utils/sessionSecurityConfig';
import {
  computeNextBackupAt,
  DEFAULT_BACKUP_SCHEDULE,
  normalizeBackupScheduleConfig,
  saveCachedBackupSchedule,
  setOverdueAutoNotifiedDay,
  type BackupScheduleConfig,
} from '../utils/backupSchedule';
import {
  computeNextSequentialKodeBarang,
  requiresIdRadioForCategory,
  resolveKodeBarangPrefix,
  type DeviceCategoryDefinition,
} from '../utils/deviceCatalog';
import {
  DEFAULT_LETTERHEAD_CONFIG,
  normalizeLetterheadConfig,
  type CompanyLetterheadConfig,
} from '../utils/pdfExport';
import {
  createDefaultCategorySchema,
  loadCategorySchemasFromCache,
  normalizeCategorySchemaConfig,
  saveCategorySchemasToCache,
  type CategorySchemaConfig,
} from '../utils/categorySchemaConfig';
import {
  DEFAULT_MASTER_LOCATIONS,
  LOCATION_STATUS_LIST,
  type LocationFormInput,
  type LocationRecord,
  type LocationStatus,
} from '../utils/locationCatalog';
import { toTitleCase, toUppercaseText } from '../utils/textCase';

const app = initializeApp(firebaseConfig);

function createPersistentFirestore(): Firestore {
  const databaseId = firebaseConfig.firestoreDatabaseId;
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return getFirestore(app, databaseId);
  }

  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      databaseId,
    );
  } catch {
    const fallbackDb = getFirestore(app, databaseId);
    void enableIndexedDbPersistence(fallbackDb).catch((err: unknown) => {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code !== 'failed-precondition' && code !== 'unimplemented') {
        console.warn('Firestore IndexedDB persistence unavailable:', err);
      }
    });
    return fallbackDb;
  }
}

export const db = createPersistentFirestore();
export const auth = getAuth(app);

let hasTestedConnection = false;

async function testConnection() {
  if (isOfflineMode() || !auth.currentUser) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      !isOfflineMode() &&
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.warn('Firestore berjalan menggunakan cache lokal (offline).');
    }
  }
}

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
] as const;

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

// In-memory only OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedWorkspaceAccessToken: string | null = null;
const workspaceTokenListeners = new Set<(token: string | null) => void>();

function setWorkspaceAccessToken(token: string | null) {
  cachedWorkspaceAccessToken = token;
  workspaceTokenListeners.forEach((listener) => listener(token));
}

export function getWorkspaceAccessToken(): string | null {
  return cachedWorkspaceAccessToken;
}

export function clearWorkspaceAccessToken() {
  setWorkspaceAccessToken(null);
}

export function subscribeWorkspaceAccessToken(
  listener: (token: string | null) => void,
): () => void {
  workspaceTokenListeners.add(listener);
  listener(cachedWorkspaceAccessToken);
  return () => {
    workspaceTokenListeners.delete(listener);
  };
}

onAuthStateChanged(auth, (currentUser) => {
  if (!currentUser) {
    hasTestedConnection = false;
    setWorkspaceAccessToken(null);
    ownPrimaryAdminEmail = null;
    activeDesignatedPrimaryAdminEmails.clear();
  } else if (!hasTestedConnection) {
    hasTestedConnection = true;
    void testConnection();
  }
});

export const INVENTORY_COLLECTION = 'inventory_items';
export const HISTORY_SUBCOLLECTION = 'history';
export const ACTIVITY_LOGS_COLLECTION = 'inventory_activity_logs';
export const STATUSES_COLLECTION = 'inventory_statuses';
export const CATEGORIES_COLLECTION = 'inventory_categories';
export const USERS_COLLECTION = 'users';
export const USER_INVITES_COLLECTION = 'user_invites';
export const PRIMARY_ADMINS_COLLECTION = 'primary_admins';
export const APP_SETTINGS_COLLECTION = 'app_settings';
export const ROLE_PERMISSIONS_DOC_ID = 'role_permissions';
export const DASHBOARD_LAYOUT_DOC_ID = 'dashboard_layout';
export const SIDEBAR_LAYOUT_DOC_ID = 'sidebar_layout';
export const APP_MENU_CONTROLS_DOC_ID = 'app_menu_controls';
export const BACKUP_SCHEDULE_DOC_ID = 'backup_schedule';
export const SESSION_SECURITY_DOC_ID = 'session_security';
export const LETTERHEAD_CONFIG_DOC_ID = 'letterhead_config';
export const CATEGORY_SCHEMAS_DOC_ID = 'category_schemas';
export const BOOTSTRAPPED_ADMIN_EMAIL = '07rijal@gmail.com';
export const BOOTSTRAPPED_ADMIN_EMAILS = [
  '07rijal@gmail.com',
  'muhrijal.ittpknm@gmail.com',
  't1.ittpknm@gmail.com',
  'rijaltpb.pi4@gmail.com',
] as const;

export function isBootstrappedAdminEmail(email?: string | null): boolean {
  const lower = (email ?? '').trim().toLowerCase();
  if (!lower) return false;
  return (BOOTSTRAPPED_ADMIN_EMAILS as readonly string[]).includes(lower);
}

export function toTimestampMillis(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof value === 'object') {
    const ts = value as {
      toMillis?: unknown;
      seconds?: unknown;
      nanoseconds?: unknown;
    };
    if (typeof ts.toMillis === 'function') {
      const ms = (ts.toMillis as () => number)();
      return Number.isFinite(ms) ? ms : 0;
    }
    if (typeof ts.seconds === 'number' && Number.isFinite(ts.seconds)) {
      const ns =
        typeof ts.nanoseconds === 'number' && Number.isFinite(ts.nanoseconds)
          ? ts.nanoseconds
          : 0;
      return ts.seconds * 1000 + Math.floor(ns / 1_000_000);
    }
  }
  return 0;
}

const activeDesignatedPrimaryAdminEmails = new Set<string>();
let ownPrimaryAdminEmail: string | null = null;

export function isEmailPrimaryAdmin(email?: string | null): boolean {
  const lower = (email ?? '').trim().toLowerCase();
  if (!lower) return false;
  if (isBootstrappedAdminEmail(lower)) return true;
  if (ownPrimaryAdminEmail === lower) return true;
  return activeDesignatedPrimaryAdminEmails.has(lower);
}

export function isCurrentUserPrimaryAdmin(): boolean {
  return isEmailPrimaryAdmin(auth.currentUser?.email);
}

export function buildInviteDocId(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
}

export function isOfflineMode(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export function subscribeToFirestoreSync(
  onSynced: () => void,
): Unsubscribe {
  return onSnapshotsInSync(db, () => {
    onSynced();
  });
}

export async function getDocsOfflineAware<T = DocumentData>(
  q: Query<T>,
): Promise<QuerySnapshot<T>> {
  if (isOfflineMode()) {
    try {
      return await getDocsFromCache(q);
    } catch {
      return await getDocs(q);
    }
  }
  try {
    return await getDocs(q);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'unavailable' || isOfflineMode()) {
      return await getDocsFromCache(q);
    }
    throw err;
  }
}

export async function getDocOfflineAware<T = DocumentData>(
  ref: DocumentReference<T>,
): Promise<DocumentSnapshot<T>> {
  if (isOfflineMode()) {
    try {
      return await getDocFromCache(ref);
    } catch {
      return await getDoc(ref);
    }
  }
  try {
    return await getDoc(ref);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'unavailable' || isOfflineMode()) {
      return await getDocFromCache(ref);
    }
    throw err;
  }
}

export async function commitWithOfflineSupport(
  commitPromise: Promise<void>,
): Promise<'synced' | 'queued'> {
  if (isOfflineMode()) {
    commitPromise.catch((err) => {
      console.warn('Sinkronisasi tertunda gagal saat kembali online:', err);
    });
    await new Promise((resolve) => setTimeout(resolve, 60));
    return 'queued';
  }

  let cleanupListener: (() => void) | undefined;
  const offlineRace = new Promise<'queued'>((resolve) => {
    if (typeof window === 'undefined') return;
    const onOffline = () => resolve('queued');
    window.addEventListener('offline', onOffline, { once: true });
    cleanupListener = () => window.removeEventListener('offline', onOffline);
  });

  try {
    const result = await Promise.race([
      commitPromise.then(() => 'synced' as const),
      offlineRace,
    ]);
    if (result === 'queued') {
      commitPromise.catch((err) => {
        console.warn('Sinkronisasi tertunda gagal saat kembali online:', err);
      });
    }
    return result;
  } finally {
    cleanupListener?.();
  }
}

export function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo = logFirestoreError(error, operationType, path);
  throw new Error(JSON.stringify(errInfo));
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function connectGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string;
}> {
  const workspaceProvider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    workspaceProvider.addScope(scope);
  }
  const currentUser = auth.currentUser;
  const params: Record<string, string> = {
    prompt: 'consent',
    include_granted_scopes: 'true',
  };
  if (currentUser?.email) {
    params.login_hint = currentUser.email;
  }
  workspaceProvider.setCustomParameters(params);

  let result;
  if (!currentUser) {
    result = await signInWithPopup(auth, workspaceProvider);
  } else {
    const hasGoogle = currentUser.providerData.some(
      (p) => p.providerId === 'google.com',
    );
    if (hasGoogle) {
      try {
        result = await reauthenticateWithPopup(currentUser, workspaceProvider);
      } catch (reauthErr) {
        const code =
          reauthErr && typeof reauthErr === 'object' && 'code' in reauthErr
            ? String((reauthErr as { code?: unknown }).code)
            : '';
        if (code === 'auth/user-mismatch') {
          result = await signInWithPopup(auth, workspaceProvider);
        } else {
          throw reauthErr;
        }
      }
    } else {
      try {
        result = await linkWithPopup(currentUser, workspaceProvider);
      } catch (err) {
        const code =
          err && typeof err === 'object' && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        if (code === 'auth/credential-already-in-use') {
          throw new Error(
            'Akun Google tersebut sudah terdaftar sebagai akun terpisah. Silakan keluar dan masuk langsung dengan Google, atau pilih akun Google lain untuk ditautkan.',
          );
        }
        throw err;
      }
    }
  }

  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error(
      'Token akses Google Workspace tidak diterima. Pastikan izin Google Sheets & Drive disetujui pada jendela popup.',
    );
  }
  setWorkspaceAccessToken(credential.accessToken);
  return { user: result.user, accessToken: credential.accessToken };
}

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function registerWithEmail(
  displayName: string,
  email: string,
  password: string,
) {
  let credential;
  try {
    credential = await createUserWithEmailAndPassword(
      auth,
      email.trim(),
      password,
    );
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'auth/email-already-in-use') {
      try {
        credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      } catch {
        throw new Error(
          'auth/email-already-in-use: Email sudah terdaftar dengan kata sandi berbeda. Silakan masuk melalui tab Masuk atau gunakan Lupa Sandi.',
        );
      }
    } else {
      throw err;
    }
  }

  const cleanName = toTitleCase(displayName.trim()).slice(0, 120);
  if (cleanName) {
    await updateProfile(credential.user, { displayName: cleanName }).catch(() => {});
  }
  await sendEmailVerification(credential.user).catch(() => {});

  const ref = doc(db, USERS_COLLECTION, credential.user.uid);
  const safeEmail = email.trim().toLowerCase();
  if (!credential.user.emailVerified) {
    return credential;
  }
  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      let initialRole: UserRole = resolveInitialRoleForEmail(safeEmail);
      let initialIsActive = isBootstrappedAdminEmail(safeEmail);
      let initialDisplayName = cleanName || safeEmail;
      let initialDepartment = '';
      let initialJobTitle = '';
      let initialCategoryAccessMode: CategoryAccessMode = 'all';
      let hasInviteCategoryMode = false;
      let hasInviteCategoryPermissions = false;
      let rawInviteCategoryPermissions: Record<string, unknown> | null = null;

      if (safeEmail && !initialIsActive) {
        let resolvedFromPrimaryAdmin = false;
        const inviteDocId = buildInviteDocId(safeEmail);
        if (inviteDocId) {
          try {
            const primarySnap = await getDoc(
              doc(db, PRIMARY_ADMINS_COLLECTION, inviteDocId),
            );
            if (primarySnap.exists()) {
              const p = primarySnap.data();
              const pEmail = String(p.email ?? '').trim().toLowerCase();
              if (pEmail === safeEmail && p.isActive !== false) {
                ownPrimaryAdminEmail = safeEmail;
                initialRole = 'admin';
                initialIsActive = true;
                resolvedFromPrimaryAdmin = true;
                const pName = toTitleCase(String(p.displayName ?? '').trim());
                if (pName && !cleanName) {
                  initialDisplayName = pName.slice(0, FIELD_LIMITS.userDisplayNameMax);
                }
                if (typeof p.department === 'string' && p.department.trim()) {
                  initialDepartment = toTitleCase(p.department.trim()).slice(0, FIELD_LIMITS.userDepartmentMax);
                }
                if (typeof p.jobTitle === 'string' && p.jobTitle.trim()) {
                  initialJobTitle = toTitleCase(p.jobTitle.trim()).slice(0, FIELD_LIMITS.userJobTitleMax);
                }
              }
            }
          } catch {
            // Continue to invite lookup
          }
        }

        if (!resolvedFromPrimaryAdmin && inviteDocId) {
          try {
            const inviteSnap = await getDoc(
              doc(db, USER_INVITES_COLLECTION, inviteDocId),
            );
            if (inviteSnap.exists()) {
              const inv = inviteSnap.data();
              const invEmail = String(inv.email ?? '').trim().toLowerCase();
              if (invEmail === safeEmail) {
                if (isValidRoleSlug(inv.role)) {
                  initialRole = inv.role.trim();
                }
                initialIsActive = inv.isActive !== false;
                const invName = toTitleCase(String(inv.displayName ?? '').trim());
                if (invName && !cleanName) {
                  initialDisplayName = invName.slice(0, FIELD_LIMITS.userDisplayNameMax);
                }
                if (typeof inv.department === 'string' && inv.department.trim()) {
                  initialDepartment = toTitleCase(inv.department.trim()).slice(0, FIELD_LIMITS.userDepartmentMax);
                }
                if (typeof inv.jobTitle === 'string' && inv.jobTitle.trim()) {
                  initialJobTitle = toTitleCase(inv.jobTitle.trim()).slice(0, FIELD_LIMITS.userJobTitleMax);
                }
                if (inv.categoryAccessMode === 'all' || inv.categoryAccessMode === 'restricted') {
                  hasInviteCategoryMode = true;
                  initialCategoryAccessMode = inv.categoryAccessMode;
                }
                if (
                  inv.categoryPermissions &&
                  typeof inv.categoryPermissions === 'object' &&
                  !Array.isArray(inv.categoryPermissions)
                ) {
                  hasInviteCategoryPermissions = true;
                  rawInviteCategoryPermissions = inv.categoryPermissions as Record<string, unknown>;
                }
              }
            }
          } catch {
            // Default to inactive viewer pending admin approval
          }
        }
      }

      await setDoc(ref, {
        uid: credential.user.uid,
        email: safeEmail,
        displayName: initialDisplayName,
        role: initialRole,
        isActive: initialIsActive,
        ...(hasInviteCategoryMode ? { categoryAccessMode: initialCategoryAccessMode } : {}),
        ...(hasInviteCategoryPermissions && rawInviteCategoryPermissions
          ? { categoryPermissions: rawInviteCategoryPermissions }
          : {}),
        ...(initialDepartment ? { department: initialDepartment } : {}),
        ...(initialJobTitle ? { jobTitle: initialJobTitle } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn('Gagal mencatat profil pendaftaran email di Firestore:', err);
  }

  return credential;
}

export async function resendVerificationEmail(user: User) {
  return sendEmailVerification(user);
}

export async function signOutAccount() {
  setWorkspaceAccessToken(null);
  return signOut(auth);
}

export function getAuthProviderStatus(currentUser: User | null) {
  const providerIds = (currentUser?.providerData ?? []).map(
    (p) => p.providerId,
  );
  return {
    providerIds,
    hasPassword: providerIds.includes('password'),
    hasGoogle: providerIds.includes('google.com'),
  };
}

export async function changeAccountPassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.email) {
    throw new Error('Sesi akun tidak ditemukan. Silakan masuk ulang.');
  }
  const credential = EmailAuthProvider.credential(
    currentUser.email,
    currentPassword,
  );
  await reauthenticateWithCredential(currentUser, credential);
  await updatePassword(currentUser, newPassword);
}

export async function setPasswordForGoogleAccount(
  newPassword: string,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.email) {
    throw new Error('Sesi akun tidak ditemukan. Silakan masuk ulang.');
  }
  const credential = EmailAuthProvider.credential(
    currentUser.email,
    newPassword,
  );
  try {
    await linkWithCredential(currentUser, credential);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'auth/requires-recent-login') {
      await reauthenticateWithPopup(currentUser, googleProvider);
      await linkWithCredential(currentUser, credential);
      return;
    }
    throw err;
  }
}

export async function sendAccountPasswordResetEmail(
  email: string,
): Promise<void> {
  const cleanEmail = email.trim();
  if (!cleanEmail) {
    throw new Error('Alamat email akun tidak ditemukan.');
  }
  await sendPasswordResetEmail(auth, cleanEmail);
}

export function resolveInitialRoleForEmail(email?: string | null): UserRole {
  return isEmailPrimaryAdmin(email) ? 'admin' : 'viewer';
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const ref = doc(db, USERS_COLLECTION, user.uid);
  const fallbackRole = resolveInitialRoleForEmail(user.email);
  const safeEmail = (user.email ?? '').trim().slice(0, 160);
  const safeName = (user.displayName || safeEmail || 'Pengguna Inventa')
    .trim()
    .slice(0, 120);



  let snap: DocumentSnapshot<DocumentData>;
  try {
    snap = await getDocOfflineAware(ref);
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (isOfflineMode() || code === 'unavailable' || msg.includes('offline')) {
      return {
        uid: user.uid,
        email: safeEmail,
        displayName: safeName,
        role: fallbackRole,
        isActive: true,
      };
    }
    handleFirestoreError(
      error,
      OperationType.GET,
      `${USERS_COLLECTION}/${user.uid}`,
    );
  }

  try {
    if (snap.exists()) {
      const d = snap.data();
      const normalizedEmail = safeEmail.toLowerCase();
      let isActivePrimaryAdmin = isBootstrappedAdminEmail(normalizedEmail);
      if (!isActivePrimaryAdmin && normalizedEmail) {
        const adminDocId = buildInviteDocId(normalizedEmail);
        if (adminDocId) {
          try {
            const primarySnap = await getDocOfflineAware(
              doc(db, PRIMARY_ADMINS_COLLECTION, adminDocId),
            );
            if (primarySnap.exists()) {
              const p = primarySnap.data();
              const pEmail = String(p.email ?? '').trim().toLowerCase();
              if (pEmail === normalizedEmail && p.isActive !== false) {
                ownPrimaryAdminEmail = normalizedEmail;
                isActivePrimaryAdmin = true;
              }
            }
          } catch {
            // Ignore primary_admins lookup failure if unauthorized
          }
        }
      }

      let role: UserRole = isValidRoleSlug(d.role)
        ? d.role.trim()
        : fallbackRole;
      let isActive = d.isActive !== false;

      if (isActivePrimaryAdmin && (role !== 'admin' || !isActive)) {
        role = 'admin';
        isActive = true;
        try {
          await updateUserDocWithLegacyRepair(user.uid, {
            role: 'admin',
            isActive: true,
            updatedAt: serverTimestamp(),
          });
        } catch (syncErr) {
          console.warn('Gagal menyinkronkan status Admin Utama pada profil pengguna:', syncErr);
        }
      }

      const categoryAccessMode: CategoryAccessMode = isActivePrimaryAdmin
        ? 'all'
        : normalizeUserCategoryAccessMode(d.categoryAccessMode);
      const categoryPermissions: UserCategoryPermissionsMap = isActivePrimaryAdmin
        ? {}
        : normalizeUserCategoryPermissions(d.categoryPermissions);

      return {
        uid: String(d.uid ?? user.uid),
        email: String(d.email ?? safeEmail),
        displayName: String(d.displayName ?? safeName),
        role,
        isActive,
        categoryAccessMode,
        categoryPermissions,
        ...(typeof d.phone === 'string' && d.phone ? { phone: d.phone } : {}),
        ...(typeof d.department === 'string' && d.department ? { department: d.department } : {}),
        ...(typeof d.jobTitle === 'string' && d.jobTitle ? { jobTitle: d.jobTitle } : {}),
        ...(typeof d.location === 'string' && d.location ? { location: d.location } : {}),
        ...(typeof d.bio === 'string' && d.bio ? { bio: d.bio } : {}),
        ...(typeof d.photoDataUrl === 'string' && d.photoDataUrl ? { photoDataUrl: d.photoDataUrl } : {}),
        createdAt: d.createdAt ?? null,
        updatedAt: d.updatedAt ?? null,
      };
    }

    const normalizedEmail = safeEmail.toLowerCase();
    let initialRole: UserRole = fallbackRole;
    let initialIsActive = isBootstrappedAdminEmail(normalizedEmail);
    let initialDisplayName = safeName;
    let initialDepartment = '';
    let initialJobTitle = '';
    let initialCategoryAccessMode: CategoryAccessMode = 'all';
    let initialCategoryPermissions: UserCategoryPermissionsMap = {};
    let hasInviteCategoryMode = false;
    let hasInviteCategoryPermissions = false;
    let rawInviteCategoryPermissions: Record<string, unknown> | null = null;

    if (normalizedEmail && !isBootstrappedAdminEmail(normalizedEmail)) {
      let resolvedFromPrimaryAdmin = false;
      const adminDocId = buildInviteDocId(normalizedEmail);
      if (adminDocId) {
        try {
          const primarySnap = await getDocOfflineAware(
            doc(db, PRIMARY_ADMINS_COLLECTION, adminDocId),
          );
          if (primarySnap.exists()) {
            const p = primarySnap.data();
            const pEmail = String(p.email ?? '').trim().toLowerCase();
            if (pEmail === normalizedEmail && p.isActive !== false) {
              ownPrimaryAdminEmail = normalizedEmail;
              initialRole = 'admin';
              initialIsActive = true;
              resolvedFromPrimaryAdmin = true;
              const pName = String(p.displayName ?? '').trim();
              if (pName) {
                initialDisplayName = pName.slice(0, FIELD_LIMITS.userDisplayNameMax);
              }
              if (typeof p.department === 'string' && p.department.trim()) {
                initialDepartment = p.department
                  .trim()
                  .slice(0, FIELD_LIMITS.userDepartmentMax);
              }
              if (typeof p.jobTitle === 'string' && p.jobTitle.trim()) {
                initialJobTitle = p.jobTitle
                  .trim()
                  .slice(0, FIELD_LIMITS.userJobTitleMax);
              }
            }
          }
        } catch {
          // Continue to invite lookup if not designated primary admin
        }
      }

      if (!resolvedFromPrimaryAdmin && adminDocId) {
        try {
          const inviteSnap = await getDocOfflineAware(
            doc(db, USER_INVITES_COLLECTION, adminDocId),
          );
          if (inviteSnap.exists()) {
            const inv = inviteSnap.data();
            const invEmail = String(inv.email ?? '').trim().toLowerCase();
            if (invEmail === normalizedEmail) {
              if (isValidRoleSlug(inv.role)) {
                initialRole = inv.role.trim();
              }
              initialIsActive = inv.isActive !== false;
              const invName = String(inv.displayName ?? '').trim();
              if (invName) initialDisplayName = invName.slice(0, FIELD_LIMITS.userDisplayNameMax);
              if (typeof inv.department === 'string' && inv.department.trim()) {
                initialDepartment = inv.department.trim().slice(0, FIELD_LIMITS.userDepartmentMax);
              }
              if (typeof inv.jobTitle === 'string' && inv.jobTitle.trim()) {
                initialJobTitle = inv.jobTitle.trim().slice(0, FIELD_LIMITS.userJobTitleMax);
              }
              if (inv.categoryAccessMode === 'all' || inv.categoryAccessMode === 'restricted') {
                hasInviteCategoryMode = true;
                initialCategoryAccessMode = inv.categoryAccessMode;
              }
              if (
                inv.categoryPermissions &&
                typeof inv.categoryPermissions === 'object' &&
                !Array.isArray(inv.categoryPermissions)
              ) {
                hasInviteCategoryPermissions = true;
                rawInviteCategoryPermissions = inv.categoryPermissions as Record<string, unknown>;
                initialCategoryPermissions = normalizeUserCategoryPermissions(
                  inv.categoryPermissions,
                );
              }
            }
          }
        } catch {
          // Fallback silently to default viewer role if no readable invite exists
        }
      }
    }

    await commitWithOfflineSupport(
      setDoc(ref, {
        uid: user.uid,
        email: safeEmail,
        displayName: initialDisplayName,
        role: initialRole,
        isActive: initialIsActive,
        ...(hasInviteCategoryMode ? { categoryAccessMode: initialCategoryAccessMode } : {}),
        ...(hasInviteCategoryPermissions && rawInviteCategoryPermissions
          ? { categoryPermissions: rawInviteCategoryPermissions }
          : {}),
        ...(initialDepartment ? { department: initialDepartment } : {}),
        ...(initialJobTitle ? { jobTitle: initialJobTitle } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    return {
      uid: user.uid,
      email: safeEmail,
      displayName: initialDisplayName,
      role: initialRole,
      isActive: initialIsActive,
      categoryAccessMode: initialCategoryAccessMode,
      categoryPermissions: initialCategoryPermissions,
      ...(initialDepartment ? { department: initialDepartment } : {}),
      ...(initialJobTitle ? { jobTitle: initialJobTitle } : {}),
    };
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (isOfflineMode() || code === 'unavailable' || msg.includes('offline')) {
      return {
        uid: user.uid,
        email: safeEmail,
        displayName: safeName,
        role: fallbackRole,
        isActive: true,
      };
    }
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `${USERS_COLLECTION}/${user.uid}`,
    );
  }
}

export function subscribeToUserProfile(
  uid: string,
  fallbackEmail: string | null | undefined,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!auth.currentUser || !uid) {
    onData(null);
    return () => {};
  }
  const ref = doc(db, USERS_COLLECTION, uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      const role: UserRole = isValidRoleSlug(d.role)
        ? d.role.trim()
        : resolveInitialRoleForEmail(fallbackEmail);
      onData({
        uid: String(d.uid ?? uid),
        email: String(d.email ?? fallbackEmail ?? ''),
        displayName: String(d.displayName ?? 'Pengguna Inventa'),
        role,
        isActive: d.isActive !== false,
        categoryAccessMode: normalizeUserCategoryAccessMode(d.categoryAccessMode),
        categoryPermissions: normalizeUserCategoryPermissions(d.categoryPermissions),
        qrCardsOrder: Array.isArray(d.qrCardsOrder) ? d.qrCardsOrder : undefined,
        ...(typeof d.phone === 'string' ? { phone: d.phone } : {}),
        ...(typeof d.department === 'string' ? { department: d.department } : {}),
        ...(typeof d.jobTitle === 'string' ? { jobTitle: d.jobTitle } : {}),
        ...(typeof d.location === 'string' ? { location: d.location } : {}),
        ...(typeof d.bio === 'string' ? { bio: d.bio } : {}),
        ...(typeof d.photoDataUrl === 'string' ? { photoDataUrl: d.photoDataUrl } : {}),
        createdAt: d.createdAt ?? null,
        updatedAt: d.updatedAt ?? null,
      });
    },
    (error) => {
      if (!auth.currentUser) return;
      logFirestoreError(error, OperationType.GET, `${USERS_COLLECTION}/${uid}`);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
  );
}

export function subscribeToAllUsers(
  onData: (users: UserProfile[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!auth.currentUser) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, USERS_COLLECTION));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: UserProfile[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const role: UserRole = isValidRoleSlug(d.role)
          ? d.role.trim()
          : 'viewer';
        return {
          uid: String(d.uid ?? docSnap.id),
          email: String(d.email ?? ''),
          displayName: String(d.displayName ?? 'Pengguna'),
          role,
          isActive: d.isActive !== false,
          categoryAccessMode: normalizeUserCategoryAccessMode(d.categoryAccessMode),
          categoryPermissions: normalizeUserCategoryPermissions(d.categoryPermissions),
          ...(typeof d.phone === 'string' && d.phone ? { phone: d.phone } : {}),
          ...(typeof d.department === 'string' && d.department ? { department: d.department } : {}),
          ...(typeof d.jobTitle === 'string' && d.jobTitle ? { jobTitle: d.jobTitle } : {}),
          ...(typeof d.location === 'string' && d.location ? { location: d.location } : {}),
          ...(typeof d.bio === 'string' && d.bio ? { bio: d.bio } : {}),
          ...(typeof d.photoDataUrl === 'string' && d.photoDataUrl ? { photoDataUrl: d.photoDataUrl } : {}),
          createdAt: d.createdAt ?? null,
          updatedAt: d.updatedAt ?? null,
        };
      });
      list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'id'));
      onData(list);
    },
    (error) => {
      if (!auth.currentUser) return;
      logFirestoreError(error, OperationType.LIST, USERS_COLLECTION);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
  );
}

export async function updateOwnUserProfile(
  uid: string,
  input: UserProfileUpdateInput,
): Promise<'synced' | 'queued'> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid) {
    throw new Error('Sesi akun terverifikasi tidak ditemukan. Silakan masuk ulang.');
  }

  const displayName = toTitleCase(input.displayName.trim()).slice(0, FIELD_LIMITS.userDisplayNameMax);
  if (!displayName) {
    throw new Error('Nama lengkap wajib diisi dan tidak boleh kosong.');
  }

  const phone = input.phone.trim().slice(0, FIELD_LIMITS.userPhoneMax);
  const department = toTitleCase(input.department.trim()).slice(0, FIELD_LIMITS.userDepartmentMax);
  const jobTitle = toTitleCase(input.jobTitle.trim()).slice(0, FIELD_LIMITS.userJobTitleMax);
  const location = toTitleCase(input.location.trim()).slice(0, FIELD_LIMITS.userLocationMax);
  const bio = toTitleCase(input.bio.trim()).slice(0, FIELD_LIMITS.userBioMax);
  const photoDataUrl = input.photoDataUrl.trim();
  if (photoDataUrl.length > FIELD_LIMITS.userPhotoMax) {
    throw new Error('Ukuran foto profil melebihi batas maksimal yang diizinkan.');
  }

  const ref = doc(db, USERS_COLLECTION, uid);
  const path = `${USERS_COLLECTION}/${uid}`;

  try {
    const syncState = await commitWithOfflineSupport(
      updateDoc(ref, {
        displayName,
        phone,
        department,
        jobTitle,
        location,
        bio,
        photoDataUrl,
        updatedAt: serverTimestamp(),
      }),
    );

    if ((currentUser.displayName ?? '').trim() !== displayName) {
      await updateProfile(currentUser, { displayName }).catch((err) => {
        console.warn('Gagal menyinkronkan displayName ke Firebase Auth:', err);
      });
    }

    return syncState;
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'permission-denied') {
      await updateUserDocWithLegacyRepair(uid, {
        displayName,
        phone,
        department,
        jobTitle,
        location,
        bio,
        photoDataUrl,
        updatedAt: serverTimestamp(),
      });
      if ((currentUser.displayName ?? '').trim() !== displayName) {
        await updateProfile(currentUser, { displayName }).catch((err) => {
          console.warn('Gagal menyinkronkan displayName ke Firebase Auth:', err);
        });
      }
      return 'synced';
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserQrCardsOrder(
  targetUid: string,
  order: string[],
): Promise<void> {
  const safeOrder = order
    .map((id) => String(id ?? '').trim().slice(0, 128))
    .filter((id) => id.length > 0)
    .slice(0, 500);
  await updateUserDocWithLegacyRepair(targetUid, {
    qrCardsOrder: safeOrder,
    updatedAt: serverTimestamp(),
  });
}

function isFirestoreTimestampLike(val: unknown): boolean {
  return (
    Boolean(val) &&
    typeof val === 'object' &&
    typeof (val as { toMillis?: unknown }).toMillis === 'function'
  );
}

async function updateUserDocWithLegacyRepair(
  targetUid: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const ref = doc(db, USERS_COLLECTION, targetUid);
  const path = `${USERS_COLLECTION}/${targetUid}`;
  try {
    await commitWithOfflineSupport(updateDoc(ref, payload));
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'permission-denied') {
      try {
        const snap = await getDocOfflineAware(ref);
        if (snap.exists()) {
          const existing = snap.data();
          const hasValidExistingEmail =
            typeof existing.email === 'string' &&
            existing.email.length >= 3 &&
            existing.email.length <= 160 &&
            existing.email.trim().length >= 3;
          const rawEmail = hasValidExistingEmail
            ? (existing.email as string)
            : targetUid === auth.currentUser?.uid && auth.currentUser?.email
              ? auth.currentUser.email.trim().slice(0, 160)
              : `${targetUid}@placeholder.local`.slice(0, 160);

          const hasValidExistingName =
            typeof existing.displayName === 'string' &&
            existing.displayName.length >= 1 &&
            existing.displayName.length <= FIELD_LIMITS.userDisplayNameMax;
          const cleanName =
            typeof payload.displayName === 'string' && payload.displayName.trim()
              ? payload.displayName.trim().slice(0, FIELD_LIMITS.userDisplayNameMax)
              : hasValidExistingName
                ? (existing.displayName as string)
                : rawEmail.trim().slice(0, FIELD_LIMITS.userDisplayNameMax) || 'Pengguna';

          const rawRole =
            typeof payload.role === 'string' && isValidRoleSlug(payload.role.trim())
              ? payload.role.trim()
              : typeof existing.role === 'string' && isValidRoleSlug(existing.role)
                ? existing.role
                : typeof existing.role === 'string' && isValidRoleSlug(existing.role.trim())
                  ? existing.role.trim()
                  : 'viewer';
          const normalizedEmail = rawEmail.trim().toLowerCase();
          const isProtectedRoot = isBootstrappedAdminEmail(normalizedEmail);
          const cleanRole = isProtectedRoot ? 'admin' : rawRole;
          const cleanIsActive: boolean = isProtectedRoot
            ? true
            : typeof payload.isActive === 'boolean'
              ? payload.isActive
              : existing.isActive !== false;
          const cleanCatMode = isProtectedRoot
            ? existing.categoryAccessMode === 'all' || existing.categoryAccessMode === null
              ? existing.categoryAccessMode
              : 'all'
            : payload.categoryAccessMode !== undefined
              ? normalizeUserCategoryAccessMode(payload.categoryAccessMode)
              : existing.categoryAccessMode === 'all' || existing.categoryAccessMode === 'restricted'
                ? existing.categoryAccessMode
                : undefined;
          const cleanCatPerms =
            payload.categoryPermissions !== undefined
              ? cleanCatMode === 'all'
                ? {}
                : normalizeUserCategoryPermissions(payload.categoryPermissions)
              : existing.categoryPermissions === null
                ? null
                : existing.categoryPermissions &&
                    typeof existing.categoryPermissions === 'object' &&
                    !Array.isArray(existing.categoryPermissions)
                  ? existing.categoryPermissions
                  : undefined;

          const cleanDoc: Record<string, unknown> = {
            uid:
              typeof existing.uid === 'string' && existing.uid === targetUid
                ? existing.uid
                : targetUid,
            email: rawEmail,
            displayName: cleanName,
            role: cleanRole,
            createdAt: isFirestoreTimestampLike(existing.createdAt)
              ? existing.createdAt
              : serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (cleanIsActive !== undefined) {
            cleanDoc.isActive = cleanIsActive;
          }
          if (cleanCatMode !== undefined) {
            cleanDoc.categoryAccessMode = cleanCatMode;
          }
          if (cleanCatPerms !== undefined) {
            cleanDoc.categoryPermissions = cleanCatPerms;
          }
          const optStringFields: Array<{ key: string; max: number }> = [
            { key: 'phone', max: FIELD_LIMITS.userPhoneMax },
            { key: 'department', max: FIELD_LIMITS.userDepartmentMax },
            { key: 'jobTitle', max: FIELD_LIMITS.userJobTitleMax },
            { key: 'location', max: FIELD_LIMITS.userLocationMax },
            { key: 'bio', max: FIELD_LIMITS.userBioMax },
          ];
          for (const { key, max } of optStringFields) {
            if (payload[key] !== undefined) {
              if (typeof payload[key] === 'string') {
                cleanDoc[key] = (payload[key] as string).slice(0, max);
              }
            } else if (key in existing) {
              if (existing[key] === null) {
                cleanDoc[key] = null;
              } else if (typeof existing[key] === 'string' && existing[key].length <= max) {
                cleanDoc[key] = existing[key];
              }
            }
          }
          if (payload.photoDataUrl !== undefined) {
            if (
              typeof payload.photoDataUrl === 'string' &&
              payload.photoDataUrl.length <= FIELD_LIMITS.userPhotoMax
            ) {
              cleanDoc.photoDataUrl = payload.photoDataUrl;
            }
          } else if ('photoDataUrl' in existing) {
            if (existing.photoDataUrl === null) {
              cleanDoc.photoDataUrl = null;
            } else if (
              typeof existing.photoDataUrl === 'string' &&
              existing.photoDataUrl.length <= FIELD_LIMITS.userPhotoMax
            ) {
              cleanDoc.photoDataUrl = existing.photoDataUrl;
            }
          }
          if (payload.qrCardsOrder !== undefined) {
            if (Array.isArray(payload.qrCardsOrder)) {
              cleanDoc.qrCardsOrder = (payload.qrCardsOrder as unknown[])
                .map((v) => String(v ?? '').trim().slice(0, 128))
                .filter((v) => v.length > 0)
                .slice(0, 500);
            }
          } else if ('qrCardsOrder' in existing) {
            if (existing.qrCardsOrder === null) {
              cleanDoc.qrCardsOrder = null;
            } else if (Array.isArray(existing.qrCardsOrder)) {
              cleanDoc.qrCardsOrder = (existing.qrCardsOrder as unknown[])
                .map((v) => String(v ?? '').trim().slice(0, 128))
                .filter((v) => v.length > 0)
                .slice(0, 500);
            }
          }

          await commitWithOfflineSupport(setDoc(ref, cleanDoc));
          return;
        }
      } catch {
        // Fall through to structured error reporting
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserRole(
  targetUid: string,
  nextRole: UserRole,
): Promise<void> {
  const cleanRole = typeof nextRole === 'string' ? nextRole.trim() : '';
  if (!isValidRoleSlug(cleanRole)) {
    throw new Error('Level pengguna tidak valid.');
  }
  await updateUserDocWithLegacyRepair(targetUid, {
    role: cleanRole,
    updatedAt: serverTimestamp(),
  });
}

export async function updateUserProfileByAdmin(
  targetUid: string,
  input: {
    displayName: string;
    role: UserRole;
    isActive?: boolean;
    department?: string;
    jobTitle?: string;
    categoryAccessMode?: CategoryAccessMode;
    categoryPermissions?: UserCategoryPermissionsMap;
  },
): Promise<void> {
  const displayName = toTitleCase(input.displayName.trim()).slice(0, FIELD_LIMITS.userDisplayNameMax);
  if (!displayName) {
    throw new Error('Nama lengkap pengguna wajib diisi.');
  }
  const cleanRole = typeof input.role === 'string' ? input.role.trim() : '';
  if (!isValidRoleSlug(cleanRole)) {
    throw new Error('Level pengguna tidak valid.');
  }
  const payload: Record<string, unknown> = {
    displayName,
    role: cleanRole,
    updatedAt: serverTimestamp(),
  };
  if (typeof input.isActive === 'boolean') {
    payload.isActive = input.isActive;
  }
  if (typeof input.department === 'string') {
    payload.department = toTitleCase(input.department.trim()).slice(0, FIELD_LIMITS.userDepartmentMax);
  }
  if (typeof input.jobTitle === 'string') {
    payload.jobTitle = toTitleCase(input.jobTitle.trim()).slice(0, FIELD_LIMITS.userJobTitleMax);
  }
  if (input.categoryAccessMode !== undefined) {
    const cleanMode = normalizeUserCategoryAccessMode(input.categoryAccessMode);
    payload.categoryAccessMode = cleanMode;
    if (cleanMode === 'restricted') {
      payload.categoryPermissions = normalizeUserCategoryPermissions(input.categoryPermissions);
    } else if (input.categoryPermissions !== undefined) {
      payload.categoryPermissions = {};
    }
  } else if (input.categoryPermissions !== undefined) {
    payload.categoryPermissions = normalizeUserCategoryPermissions(input.categoryPermissions);
  }
  await updateUserDocWithLegacyRepair(targetUid, payload);
}

export async function updateUserActiveStatus(
  targetUid: string,
  isActive: boolean,
): Promise<void> {
  await updateUserDocWithLegacyRepair(targetUid, {
    isActive,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteUserProfile(targetUid: string): Promise<void> {
  const ref = doc(db, USERS_COLLECTION, targetUid);
  let userEmail = '';
  try {
    const snap = await getDocOfflineAware(ref);
    if (snap.exists()) {
      userEmail = String(snap.data().email ?? '').trim().toLowerCase();
    }
    await commitWithOfflineSupport(deleteDoc(ref));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${USERS_COLLECTION}/${targetUid}`,
    );
  }

  if (userEmail) {
    try {
      const primaryQuery = query(collection(db, PRIMARY_ADMINS_COLLECTION));
      const primarySnap = await getDocsOfflineAware(primaryQuery);
      const batch = writeBatch(db);
      let found = false;
      primarySnap.docs.forEach((docSnap) => {
        const data = docSnap.data();
        const email = String(data.email ?? '').trim().toLowerCase();
        if (email === userEmail && !isBootstrappedAdminEmail(email)) {
          batch.delete(docSnap.ref);
          found = true;
        }
      });
      if (found) {
        await commitWithOfflineSupport(batch.commit());
      }
    } catch (e) {
      console.warn('Gagal membersihkan primary_admin terkait saat deleteUserProfile:', e);
    }
  }
}

export function subscribeToUserInvites(
  onData: (invites: UserInvite[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!auth.currentUser) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, USER_INVITES_COLLECTION));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: UserInvite[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const role: UserRole = isValidRoleSlug(d.role)
          ? d.role.trim()
          : 'viewer';
        return {
          id: docSnap.id,
          email: String(d.email ?? ''),
          displayName: String(d.displayName ?? 'Pengguna Undangan'),
          role,
          isActive: d.isActive !== false,
          categoryAccessMode: normalizeUserCategoryAccessMode(d.categoryAccessMode),
          categoryPermissions: normalizeUserCategoryPermissions(d.categoryPermissions),
          ...(typeof d.department === 'string' && d.department ? { department: d.department } : {}),
          ...(typeof d.jobTitle === 'string' && d.jobTitle ? { jobTitle: d.jobTitle } : {}),
          ...(typeof d.createdBy === 'string' && d.createdBy ? { createdBy: d.createdBy } : {}),
          ...(typeof d.createdByEmail === 'string' && d.createdByEmail
            ? { createdByEmail: d.createdByEmail }
            : {}),
          createdAt: d.createdAt ?? null,
          updatedAt: d.updatedAt ?? null,
        };
      });
      list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'id'));
      onData(list);
    },
    (error) => {
      if (!auth.currentUser) return;
      logFirestoreError(error, OperationType.LIST, USER_INVITES_COLLECTION);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
  );
}

export async function createUserInvite(
  input: UserInviteInput,
): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser || !isEmailPrimaryAdmin(currentUser.email)) {
    throw new Error('Hanya Admin Utama yang dapat menambah penugasan level akun.');
  }

  const cleanEmail = input.email.trim().toLowerCase().slice(0, 120);
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Format alamat email Google tidak valid.');
  }
  if (isEmailPrimaryAdmin(cleanEmail)) {
    throw new Error('Email tersebut sudah terdaftar sebagai Admin Utama.');
  }
  const cleanName = toTitleCase(input.displayName.trim()).slice(0, FIELD_LIMITS.userDisplayNameMax);
  if (!cleanName) {
    throw new Error('Nama lengkap wajib diisi.');
  }
  const cleanRole = typeof input.role === 'string' ? input.role.trim() : '';
  if (!isValidRoleSlug(cleanRole)) {
    throw new Error('Level akses tidak valid.');
  }

  const inviteId = buildInviteDocId(cleanEmail);
  if (!inviteId) {
    throw new Error('Email tidak dapat diproses menjadi ID undangan.');
  }

  const ref = doc(db, USER_INVITES_COLLECTION, inviteId);
  const path = `${USER_INVITES_COLLECTION}/${inviteId}`;

  try {
    const existingSnap = await getDocOfflineAware(ref);
    if (existingSnap.exists()) {
      throw new Error(`Email ${cleanEmail} sudah ada di daftar undangan level.`);
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('sudah ada')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }

  const actor = getCurrentActor();
  const cleanDepartment = toTitleCase((input.department ?? '').trim()).slice(0, FIELD_LIMITS.userDepartmentMax);
  const cleanJobTitle = toTitleCase((input.jobTitle ?? '').trim()).slice(0, FIELD_LIMITS.userJobTitleMax);
  const cleanCategoryMode = normalizeUserCategoryAccessMode(input.categoryAccessMode);
  const cleanCategoryPerms =
    cleanCategoryMode === 'restricted'
      ? normalizeUserCategoryPermissions(input.categoryPermissions)
      : {};

  try {
    await commitWithOfflineSupport(
      setDoc(ref, {
        email: cleanEmail,
        displayName: cleanName,
        role: cleanRole,
        isActive: input.isActive !== false,
        categoryAccessMode: cleanCategoryMode,
        categoryPermissions: cleanCategoryPerms,
        department: cleanDepartment,
        jobTitle: cleanJobTitle,
        createdBy: (actor.changedBy || 'Admin Utama').slice(0, FIELD_LIMITS.changedByMax),
        createdByEmail: actor.changedByEmail.slice(0, FIELD_LIMITS.changedByMax),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return inviteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserInvite(
  inviteId: string,
  input: {
    displayName: string;
    role: UserRole;
    isActive: boolean;
    department?: string;
    jobTitle?: string;
    categoryAccessMode?: CategoryAccessMode;
    categoryPermissions?: UserCategoryPermissionsMap;
  },
): Promise<void> {
  const cleanName = toTitleCase(input.displayName.trim()).slice(0, FIELD_LIMITS.userDisplayNameMax);
  if (!cleanName) {
    throw new Error('Nama lengkap wajib diisi.');
  }
  const cleanRole = typeof input.role === 'string' ? input.role.trim() : '';
  if (!isValidRoleSlug(cleanRole)) {
    throw new Error('Level akses tidak valid.');
  }
  const ref = doc(db, USER_INVITES_COLLECTION, inviteId);
  const path = `${USER_INVITES_COLLECTION}/${inviteId}`;
  const payload: Record<string, unknown> = {
    displayName: cleanName,
    role: cleanRole,
    isActive: input.isActive,
    department: toTitleCase((input.department ?? '').trim()).slice(0, FIELD_LIMITS.userDepartmentMax),
    jobTitle: toTitleCase((input.jobTitle ?? '').trim()).slice(0, FIELD_LIMITS.userJobTitleMax),
    updatedAt: serverTimestamp(),
  };
  if (input.categoryAccessMode !== undefined) {
    const cleanMode = normalizeUserCategoryAccessMode(input.categoryAccessMode);
    payload.categoryAccessMode = cleanMode;
    if (cleanMode === 'restricted') {
      payload.categoryPermissions = normalizeUserCategoryPermissions(input.categoryPermissions);
    } else if (input.categoryPermissions !== undefined) {
      payload.categoryPermissions = {};
    }
  } else if (input.categoryPermissions !== undefined) {
    payload.categoryPermissions = normalizeUserCategoryPermissions(input.categoryPermissions);
  }

  try {
    await commitWithOfflineSupport(updateDoc(ref, payload));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function batchUpdateCategoryPermissions(
  updates: Array<{
    kind: 'user' | 'invite';
    id: string;
    categoryAccessMode: CategoryAccessMode;
    categoryPermissions: UserCategoryPermissionsMap;
  }>,
): Promise<void> {
  if (!updates.length) return;
  const CHUNK_SIZE = 400;
  for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
    const chunk = updates.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const item of chunk) {
      const colName = item.kind === 'user' ? USERS_COLLECTION : USER_INVITES_COLLECTION;
      const ref = doc(db, colName, item.id);
      const cleanMode = normalizeUserCategoryAccessMode(item.categoryAccessMode);
      const cleanPerms =
        cleanMode === 'restricted'
          ? normalizeUserCategoryPermissions(item.categoryPermissions)
          : {};
      batch.update(ref, {
        categoryAccessMode: cleanMode,
        categoryPermissions: cleanPerms,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await commitWithOfflineSupport(batch.commit());
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'permission-denied') {
        try {
          for (const item of chunk) {
            const cleanMode = normalizeUserCategoryAccessMode(item.categoryAccessMode);
            const cleanPerms =
              cleanMode === 'restricted'
                ? normalizeUserCategoryPermissions(item.categoryPermissions)
                : {};
            const itemPayload = {
              categoryAccessMode: cleanMode,
              categoryPermissions: cleanPerms,
              updatedAt: serverTimestamp(),
            };
            if (item.kind === 'user') {
              await updateUserDocWithLegacyRepair(item.id, itemPayload);
            } else {
              await commitWithOfflineSupport(
                updateDoc(doc(db, USER_INVITES_COLLECTION, item.id), itemPayload),
              );
            }
          }
          continue;
        } catch {
          // Fall through to original error reporting
        }
      }
      const first = chunk[0];
      const firstPath = first
        ? `${first.kind === 'user' ? USERS_COLLECTION : USER_INVITES_COLLECTION}/${first.id}`
        : USERS_COLLECTION;
      handleFirestoreError(error, OperationType.UPDATE, firstPath);
    }
  }
}

export async function deleteUserInvite(inviteId: string): Promise<void> {
  const ref = doc(db, USER_INVITES_COLLECTION, inviteId);
  try {
    await commitWithOfflineSupport(deleteDoc(ref));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${USER_INVITES_COLLECTION}/${inviteId}`,
    );
  }
}

export function subscribeToOwnPrimaryAdminStatus(
  email: string,
  onStatusChange: (isActivePrimaryAdmin: boolean) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    ownPrimaryAdminEmail = null;
    onStatusChange(false);
    return () => {};
  }
  if (isBootstrappedAdminEmail(cleanEmail)) {
    ownPrimaryAdminEmail = cleanEmail;
    onStatusChange(true);
    return () => {};
  }

  const adminId = buildInviteDocId(cleanEmail);
  if (!adminId) {
    ownPrimaryAdminEmail = null;
    onStatusChange(false);
    return () => {};
  }

  const path = `${PRIMARY_ADMINS_COLLECTION}/${adminId}`;
  const ref = doc(db, PRIMARY_ADMINS_COLLECTION, adminId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        if (ownPrimaryAdminEmail === cleanEmail) {
          ownPrimaryAdminEmail = null;
        }
        onStatusChange(false);
        return;
      }
      const d = snap.data();
      const docEmail = String(d.email ?? '').trim().toLowerCase();
      const active = docEmail === cleanEmail && d.isActive === true;
      ownPrimaryAdminEmail = active ? cleanEmail : null;
      if (active) {
        activeDesignatedPrimaryAdminEmails.add(cleanEmail);
      } else {
        activeDesignatedPrimaryAdminEmails.delete(cleanEmail);
      }
      onStatusChange(active);
    },
    (error) => {
      if (!auth.currentUser) return;
      if (ownPrimaryAdminEmail === cleanEmail) {
        ownPrimaryAdminEmail = null;
      }
      onStatusChange(false);
      if (onError && error instanceof Error) onError(error);
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'permission-denied') {
        return;
      }
      logFirestoreError(error, OperationType.GET, path);
    },
  );
}

export function subscribeToPrimaryAdmins(
  onData: (admins: PrimaryAdminAccount[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!auth.currentUser) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, PRIMARY_ADMINS_COLLECTION));
  return onSnapshot(
    q,
    (snapshot) => {
      activeDesignatedPrimaryAdminEmails.clear();
      const list: PrimaryAdminAccount[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const email = String(d.email ?? '').trim().toLowerCase();
        const isActive = d.isActive !== false;
        if (email && isActive) {
          activeDesignatedPrimaryAdminEmails.add(email);
        }
        return {
          id: docSnap.id,
          email: String(d.email ?? ''),
          displayName: String(d.displayName ?? 'Admin Utama'),
          isActive,
          ...(typeof d.department === 'string' && d.department
            ? { department: d.department }
            : {}),
          ...(typeof d.jobTitle === 'string' && d.jobTitle
            ? { jobTitle: d.jobTitle }
            : {}),
          ...(typeof d.grantedBy === 'string' && d.grantedBy
            ? { grantedBy: d.grantedBy }
            : {}),
          ...(typeof d.grantedByEmail === 'string' && d.grantedByEmail
            ? { grantedByEmail: d.grantedByEmail }
            : {}),
          createdAt: d.createdAt ?? null,
          updatedAt: d.updatedAt ?? null,
        };
      });
      list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'id'));
      onData(list);
    },
    (error) => {
      if (!auth.currentUser) return;
      logFirestoreError(error, OperationType.LIST, PRIMARY_ADMINS_COLLECTION);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
  );
}

export async function createPrimaryAdminAccount(
  input: CreatePrimaryAdminInput,
  existingUsers: UserProfile[] = [],
): Promise<{ adminId: string; email: string; createdAuthUid?: string }> {
  assertVerifiedPrimaryAdmin();

  const cleanEmail = input.email.trim().toLowerCase().slice(0, 120);
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Format alamat email tidak valid.');
  }
  if (isBootstrappedAdminEmail(cleanEmail)) {
    throw new Error(
      `Email ${cleanEmail} sudah terdaftar secara permanen sebagai Pendiri & Admin Utama.`,
    );
  }

  const cleanName = toTitleCase(input.displayName.trim())
    .slice(0, FIELD_LIMITS.userDisplayNameMax);
  if (!cleanName) {
    throw new Error('Nama lengkap Admin Utama wajib diisi.');
  }

  const adminId = buildInviteDocId(cleanEmail);
  if (!adminId) {
    throw new Error('Email tidak dapat diproses menjadi ID Admin Utama.');
  }

  if (input.method === 'email_password') {
    const pwd = input.password ?? '';
    if (pwd.length < 6) {
      throw new Error('Kata sandi minimal 6 karakter.');
    }
  }

  const primaryRef = doc(db, PRIMARY_ADMINS_COLLECTION, adminId);
  const primaryPath = `${PRIMARY_ADMINS_COLLECTION}/${adminId}`;
  try {
    const existingSnap = await getDocOfflineAware(primaryRef);
    if (existingSnap.exists()) {
      throw new Error(`Email ${cleanEmail} sudah terdaftar di daftar Admin Utama.`);
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('sudah terdaftar')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, primaryPath);
  }

  let createdAuthUid: string | undefined;
  if (input.method === 'email_password') {
    const secondaryAppName = `primary_admin_provisioner_${Date.now()}`;
    const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
    const secondaryAuth = getAuth(secondaryApp);
    try {
      const cred = await createUserWithEmailAndPassword(
        secondaryAuth,
        cleanEmail,
        input.password ?? '',
      );
      createdAuthUid = cred.user.uid;
      await updateProfile(cred.user, { displayName: cleanName }).catch(
        () => undefined,
      );
      await sendEmailVerification(cred.user).catch(() => undefined);
    } catch (authError: unknown) {
      const code =
        authError && typeof authError === 'object' && 'code' in authError
          ? String((authError as { code?: unknown }).code)
          : '';
      if (code === 'auth/email-already-in-use') {
        throw new Error(
          `Email ${cleanEmail} sudah terdaftar di Firebase Auth. Pilih metode "Akun Google / Email Terdaftar" untuk mengangkatnya menjadi Admin Utama.`,
        );
      }
      if (code === 'auth/weak-password') {
        throw new Error(
          'Kata sandi terlalu lemah. Gunakan minimal 6 karakter kombinasi huruf & angka.',
        );
      }
      if (code === 'auth/operation-not-allowed') {
        throw new Error(
          'Login Email & Kata Sandi belum diaktifkan di Firebase Authentication Console. Gunakan metode "Akun Google / Email Terdaftar".',
        );
      }
      throw authError;
    } finally {
      await signOut(secondaryAuth).catch(() => undefined);
      await deleteApp(secondaryApp).catch(() => undefined);
    }
  }

  const actor = getCurrentActor();
  const cleanDepartment = toTitleCase((input.department ?? '').trim())
    .slice(0, FIELD_LIMITS.userDepartmentMax);
  const cleanJobTitle = toTitleCase((input.jobTitle ?? '').trim())
    .slice(0, FIELD_LIMITS.userJobTitleMax);
  const isActive = input.isActive !== false;

  const inviteRef = doc(db, USER_INVITES_COLLECTION, adminId);
  let hasExistingInvite = false;
  try {
    const invSnap = await getDocOfflineAware(inviteRef);
    hasExistingInvite = invSnap.exists();
  } catch {
    hasExistingInvite = false;
  }

  const matchedUser = existingUsers.find(
    (u) => u.email.trim().toLowerCase() === cleanEmail,
  );

  let matchedUserData: Record<string, unknown> | null = null;
  if (matchedUser && matchedUser.uid !== auth.currentUser?.uid) {
    try {
      const matchedSnap = await getDocOfflineAware(doc(db, USERS_COLLECTION, matchedUser.uid));
      if (matchedSnap.exists()) {
        matchedUserData = matchedSnap.data() as Record<string, unknown>;
      }
    } catch {
      matchedUserData = null;
    }
  }

  const batch = writeBatch(db);
  batch.set(primaryRef, {
    email: cleanEmail,
    displayName: cleanName,
    isActive,
    ...(cleanDepartment ? { department: cleanDepartment } : {}),
    ...(cleanJobTitle ? { jobTitle: cleanJobTitle } : {}),
    grantedBy: (actor.changedBy || 'Admin Utama').slice(
      0,
      FIELD_LIMITS.changedByMax,
    ),
    grantedByEmail: actor.changedByEmail.slice(0, FIELD_LIMITS.changedByMax),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (hasExistingInvite) {
    batch.update(inviteRef, {
      displayName: cleanName,
      role: 'admin',
      isActive,
      categoryAccessMode: 'all',
      categoryPermissions: {},
      department: cleanDepartment,
      jobTitle: cleanJobTitle,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(inviteRef, {
      email: cleanEmail,
      displayName: cleanName,
      role: 'admin',
      isActive,
      categoryAccessMode: 'all',
      categoryPermissions: {},
      department: cleanDepartment,
      jobTitle: cleanJobTitle,
      createdBy: (actor.changedBy || 'Admin Utama').slice(
        0,
        FIELD_LIMITS.changedByMax,
      ),
      createdByEmail: actor.changedByEmail.slice(0, FIELD_LIMITS.changedByMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  if (matchedUser && matchedUser.uid !== auth.currentUser?.uid && matchedUserData) {
    const userRef = doc(db, USERS_COLLECTION, matchedUser.uid);
    const hasValidUid =
      typeof matchedUserData.uid === 'string' && matchedUserData.uid === matchedUser.uid;
    const hasValidEmail =
      typeof matchedUserData.email === 'string' && matchedUserData.email.trim().length >= 3;
    const hasValidCreatedAt = matchedUserData.createdAt instanceof Timestamp;

    batch.update(userRef, {
      ...(!hasValidUid ? { uid: matchedUser.uid } : {}),
      ...(!hasValidEmail ? { email: cleanEmail } : {}),
      ...(!hasValidCreatedAt ? { createdAt: serverTimestamp() } : {}),
      displayName: cleanName,
      role: 'admin',
      isActive,
      categoryAccessMode: 'all',
      categoryPermissions: {},
      ...(cleanDepartment ? { department: cleanDepartment } : {}),
      ...(cleanJobTitle ? { jobTitle: cleanJobTitle } : {}),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await commitWithOfflineSupport(batch.commit());
    if (isActive) {
      activeDesignatedPrimaryAdminEmails.add(cleanEmail);
    }
    return {
      adminId,
      email: cleanEmail,
      createdAuthUid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, primaryPath);
  }
}

export async function createAccountWithEmailPassword(input: {
  email: string;
  password: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  department?: string;
  jobTitle?: string;
  categoryAccessMode?: CategoryAccessMode;
  categoryPermissions?: UserCategoryPermissionsMap;
}): Promise<string> {
  const cleanEmail = input.email.trim().toLowerCase().slice(0, 160);
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Alamat email pengguna tidak valid.');
  }
  const pwd = input.password ?? '';
  if (pwd.length < 6) {
    throw new Error('Kata sandi minimal 6 karakter.');
  }

  const cleanName = toTitleCase(input.displayName.trim()).slice(0, 120);
  if (!cleanName) {
    throw new Error('Nama lengkap wajib diisi.');
  }

  const cleanRole = typeof input.role === 'string' ? input.role.trim() : '';
  if (!isValidRoleSlug(cleanRole)) {
    throw new Error('Level peran tidak valid.');
  }

  const cleanCategoryMode = normalizeUserCategoryAccessMode(input.categoryAccessMode);
  const cleanCategoryPerms =
    cleanCategoryMode === 'restricted'
      ? normalizeUserCategoryPermissions(input.categoryPermissions)
      : {};

  const secondaryAppName = `account_provisioner_${Date.now()}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, pwd);
    await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
    await sendEmailVerification(cred.user).catch(() => {});

    const ref = doc(db, USERS_COLLECTION, cred.user.uid);
    try {
      await commitWithOfflineSupport(
        setDoc(ref, {
          uid: cred.user.uid,
          email: cleanEmail,
          displayName: cleanName,
          role: cleanRole,
          isActive: Boolean(input.isActive),
          categoryAccessMode: cleanCategoryMode,
          categoryPermissions: cleanCategoryPerms,
          ...(input.department ? { department: toTitleCase(input.department.trim()).slice(0, FIELD_LIMITS.userDepartmentMax) } : {}),
          ...(input.jobTitle ? { jobTitle: toTitleCase(input.jobTitle.trim()).slice(0, FIELD_LIMITS.userJobTitleMax) } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } catch (fsErr) {
      handleFirestoreError(
        fsErr,
        OperationType.WRITE,
        `${USERS_COLLECTION}/${cred.user.uid}`,
      );
    }

    const inviteId = buildInviteDocId(cleanEmail);
    if (inviteId) {
      const inviteRef = doc(db, USER_INVITES_COLLECTION, inviteId);
      const dept = input.department ? toTitleCase(input.department.trim()).slice(0, FIELD_LIMITS.userDepartmentMax) : '';
      const job = input.jobTitle ? toTitleCase(input.jobTitle.trim()).slice(0, FIELD_LIMITS.userJobTitleMax) : '';
      try {
        const invSnap = await getDocOfflineAware(inviteRef);
        if (invSnap.exists()) {
          await commitWithOfflineSupport(
            updateDoc(inviteRef, {
              displayName: cleanName,
              role: cleanRole,
              isActive: Boolean(input.isActive),
              categoryAccessMode: cleanCategoryMode,
              categoryPermissions: cleanCategoryPerms,
              department: dept,
              jobTitle: job,
              updatedAt: serverTimestamp(),
            }),
          );
        } else {
          await commitWithOfflineSupport(
            setDoc(inviteRef, {
              email: cleanEmail,
              displayName: cleanName,
              role: cleanRole,
              isActive: Boolean(input.isActive),
              categoryAccessMode: cleanCategoryMode,
              categoryPermissions: cleanCategoryPerms,
              department: dept,
              jobTitle: job,
              createdBy: 'Admin Utama',
              createdByEmail: (auth.currentUser?.email || '').trim().slice(0, 160),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
          );
        }
      } catch {
        // Non-blocking invite sync after user profile creation
      }
    }

    return cred.user.uid;
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'auth/email-already-in-use') {
      const inviteId = buildInviteDocId(cleanEmail);
      if (inviteId) {
        const inviteRef = doc(db, USER_INVITES_COLLECTION, inviteId);
        const invitePath = `${USER_INVITES_COLLECTION}/${inviteId}`;
        const dept = input.department ? toTitleCase(input.department.trim()).slice(0, FIELD_LIMITS.userDepartmentMax) : '';
        const job = input.jobTitle ? toTitleCase(input.jobTitle.trim()).slice(0, FIELD_LIMITS.userJobTitleMax) : '';
        try {
          const invSnap = await getDocOfflineAware(inviteRef);
          if (invSnap.exists()) {
            await commitWithOfflineSupport(
              updateDoc(inviteRef, {
                displayName: cleanName,
                role: cleanRole,
                isActive: Boolean(input.isActive),
                categoryAccessMode: cleanCategoryMode,
                categoryPermissions: cleanCategoryPerms,
                department: dept,
                jobTitle: job,
                updatedAt: serverTimestamp(),
              }),
            );
          } else {
            await commitWithOfflineSupport(
              setDoc(inviteRef, {
                email: cleanEmail,
                displayName: cleanName,
                role: cleanRole,
                isActive: Boolean(input.isActive),
                categoryAccessMode: cleanCategoryMode,
                categoryPermissions: cleanCategoryPerms,
                department: dept,
                jobTitle: job,
                createdBy: 'Admin Utama',
                createdByEmail: (auth.currentUser?.email || '').trim().slice(0, 160),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }),
            );
          }
          return inviteId;
        } catch (fsErr) {
          handleFirestoreError(fsErr, OperationType.WRITE, invitePath);
        }
      }
      throw new Error(`Email ${cleanEmail} sudah terdaftar di Firebase Auth.`);
    }
    if (code === 'auth/weak-password') {
      throw new Error(
        'Kata sandi terlalu lemah. Gunakan minimal 6 karakter kombinasi huruf & angka.',
      );
    }
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Login Email & Kata Sandi belum diaktifkan di Firebase Authentication Console.',
      );
    }
    if (code === 'auth/invalid-email') {
      throw new Error('Format alamat email tidak valid.');
    }
    throw err;
  } finally {
    await signOut(secondaryAuth).catch(() => {});
    await deleteApp(secondaryApp).catch(() => {});
  }
}

export async function updatePrimaryAdminAccount(
  adminId: string,
  input: {
    displayName: string;
    isActive: boolean;
    department?: string;
    jobTitle?: string;
  },
): Promise<void> {
  assertVerifiedPrimaryAdmin();
  const cleanName = toTitleCase(input.displayName.trim())
    .slice(0, FIELD_LIMITS.userDisplayNameMax);
  if (!cleanName) {
    throw new Error('Nama lengkap Admin Utama wajib diisi.');
  }
  const ref = doc(db, PRIMARY_ADMINS_COLLECTION, adminId);
  const path = `${PRIMARY_ADMINS_COLLECTION}/${adminId}`;
  try {
    await commitWithOfflineSupport(
      updateDoc(ref, {
        displayName: cleanName,
        isActive: input.isActive,
        department: toTitleCase((input.department ?? '').trim())
          .slice(0, FIELD_LIMITS.userDepartmentMax),
        jobTitle: toTitleCase((input.jobTitle ?? '').trim())
          .slice(0, FIELD_LIMITS.userJobTitleMax),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePrimaryAdminAccount(adminId: string): Promise<void> {
  assertVerifiedPrimaryAdmin();
  if (
    BOOTSTRAPPED_ADMIN_EMAILS.some(
      (rootEmail) => adminId === buildInviteDocId(rootEmail),
    )
  ) {
    throw new Error('Akun Pendiri Utama tidak dapat dihapus.');
  }
  const ref = doc(db, PRIMARY_ADMINS_COLLECTION, adminId);
  try {
    await commitWithOfflineSupport(deleteDoc(ref));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${PRIMARY_ADMINS_COLLECTION}/${adminId}`,
    );
  }
}

export function subscribeToRolePermissions(
  onData: (config: RolePermissionsConfig) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!auth.currentUser) {
    onData(DEFAULT_ROLE_PERMISSIONS);
    return () => {};
  }
  const path = `${APP_SETTINGS_COLLECTION}/${ROLE_PERMISSIONS_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, ROLE_PERMISSIONS_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_ROLE_PERMISSIONS);
        return;
      }
      onData(normalizeRolePermissionsConfig(snap.data()));
    },
    (error) => {
      if (!auth.currentUser) return;
      logFirestoreError(error, OperationType.GET, path);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
  );
}

export async function saveRolePermissions(
  config: RolePermissionsConfig,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !isEmailPrimaryAdmin(currentUser.email)) {
    throw new Error(
      'Hanya Admin Utama yang dapat mengubah otorisasi level dan tampilan menu.',
    );
  }

  const normalized = normalizeRolePermissionsConfig(config);
  const actor = getCurrentActor();
  const path = `${APP_SETTINGS_COLLECTION}/${ROLE_PERMISSIONS_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, ROLE_PERMISSIONS_DOC_ID);
  const roleOrder = getOrderedRoleIds(normalized);
  const safeRoleMeta = normalized.roleMeta ?? createDefaultRoleMeta();
  const safeUpdatedBy =
    actor.changedBy.trim().slice(0, FIELD_LIMITS.changedByMax) || 'Admin Utama';
  const safeUpdatedByEmail = (currentUser.email || actor.changedByEmail || '')
    .trim()
    .slice(0, FIELD_LIMITS.changedByMax);

  try {
    await commitWithOfflineSupport(
      setDoc(ref, {
        roles: normalized.roles,
        roleOrder,
        capabilityDefinitions: normalized.capabilityDefinitions ?? [],
        roleMeta: safeRoleMeta,
        updatedBy: safeUpdatedBy,
        updatedByEmail: safeUpdatedByEmail,
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToDashboardLayout(
  onData: (config: DashboardLayoutConfig, rawData?: unknown) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!auth.currentUser) {
    onData(normalizeDashboardLayoutConfig(DEFAULT_DASHBOARD_LAYOUT), null);
    return () => {};
  }
  const path = `${APP_SETTINGS_COLLECTION}/${DASHBOARD_LAYOUT_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, DASHBOARD_LAYOUT_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        setLastPersistedDashboardWidgetIds(null);
        onData(normalizeDashboardLayoutConfig(DEFAULT_DASHBOARD_LAYOUT), null);
        return;
      }
      const rawData = snap.data() as { widgets?: Array<{ id?: unknown }> } | undefined;
      const rawIds = Array.isArray(rawData?.widgets)
        ? rawData.widgets
            .map((w) => (w && typeof w.id === 'string' ? w.id : ''))
            .filter(Boolean)
        : [];
      setLastPersistedDashboardWidgetIds(rawIds);
      onData(normalizeDashboardLayoutConfig(rawData), rawData);
    },
    (error) => {
      if (!auth.currentUser) return;
      logFirestoreError(error, OperationType.GET, path);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
  );
}

export async function saveDashboardLayout(
  config: DashboardLayoutConfig,
): Promise<void> {
  assertVerifiedPrimaryAdmin();

  const normalized = normalizeDashboardLayoutConfig(config);
  const widgetsToSave = normalized.widgets.slice(0, 40).map((w) => ({
    id: w.id,
    visible: Boolean(w.visible),
    span: w.span === 'half' ? 'half' : 'full',
  }));
  const actor = getCurrentActor();
  const path = `${APP_SETTINGS_COLLECTION}/${DASHBOARD_LAYOUT_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, DASHBOARD_LAYOUT_DOC_ID);

  try {
    await commitWithOfflineSupport(
      setDoc(ref, {
        widgets: widgetsToSave,
        visibleKpis: normalized.visibleKpis.slice(0, 4),
        updatedBy: (actor.changedBy || 'Admin Utama').slice(0, FIELD_LIMITS.changedByMax),
        updatedByEmail: actor.changedByEmail.slice(0, FIELD_LIMITS.changedByMax),
        updatedAt: serverTimestamp(),
      }),
    );
    setLastPersistedDashboardWidgetIds(widgetsToSave.map((w) => w.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToSidebarLayout(
  onData: (config: SidebarLayoutConfig) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!auth.currentUser) {
    onData(normalizeSidebarLayoutConfig(DEFAULT_SIDEBAR_LAYOUT));
    return () => {};
  }
  const path = `${APP_SETTINGS_COLLECTION}/${SIDEBAR_LAYOUT_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, SIDEBAR_LAYOUT_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(normalizeSidebarLayoutConfig(DEFAULT_SIDEBAR_LAYOUT));
        return;
      }
      onData(normalizeSidebarLayoutConfig(snap.data()));
    },
    (error) => {
      if (!auth.currentUser) return;
      logFirestoreError(error, OperationType.GET, path);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
  );
}

export async function saveSidebarLayout(
  config: SidebarLayoutConfig,
): Promise<void> {
  assertVerifiedPrimaryAdmin();

  const normalized = normalizeSidebarLayoutConfig(config);
  const actor = getCurrentActor();
  const path = `${APP_SETTINGS_COLLECTION}/${SIDEBAR_LAYOUT_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, SIDEBAR_LAYOUT_DOC_ID);

  const sanitizedItems = normalized.items.slice(0, 40).map((item) => ({
    id: item.id,
    kind: item.kind,
    label: item.label.slice(0, 60),
    iconName: item.iconName.slice(0, 40),
    visible: Boolean(item.visible),
    parentId: item.parentId || '',
    groupDisplayMode: item.groupDisplayMode === 'tabs' ? 'tabs' : 'submenu',
    ...(item.kind === 'custom' && item.targetView
      ? { targetView: item.targetView }
      : {}),
    ...(item.kind === 'custom' && item.categorySlug
      ? { categorySlug: item.categorySlug.slice(0, 40) }
      : {}),
    ...(item.kind === 'custom' && item.openCreateModal
      ? { openCreateModal: true }
      : {}),
    ...(item.badgeText ? { badgeText: item.badgeText.slice(0, 16) } : {}),
  }));

  try {
    await commitWithOfflineSupport(
      setDoc(ref, {
        items: sanitizedItems,
        updatedBy: (actor.changedBy || 'Admin Utama').slice(
          0,
          FIELD_LIMITS.changedByMax,
        ),
        updatedByEmail: actor.changedByEmail.slice(
          0,
          FIELD_LIMITS.changedByMax,
        ),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToAppMenuControls(
  onData: (config: AppMenuControlsConfig) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!auth.currentUser) {
    onData(normalizeAppMenuControlsConfig(DEFAULT_APP_MENU_CONTROLS));
    return () => {};
  }
  const path = `${APP_SETTINGS_COLLECTION}/${APP_MENU_CONTROLS_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, APP_MENU_CONTROLS_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(normalizeAppMenuControlsConfig(DEFAULT_APP_MENU_CONTROLS));
        return;
      }
      onData(normalizeAppMenuControlsConfig(snap.data()));
    },
    (error) => {
      if (!auth.currentUser) return;
      logFirestoreError(error, OperationType.GET, path);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
  );
}

export async function saveAppMenuControls(
  config: AppMenuControlsConfig,
): Promise<void> {
  assertVerifiedPrimaryAdmin();

  const normalized = normalizeAppMenuControlsConfig(config);
  const actor = getCurrentActor();
  const path = `${APP_SETTINGS_COLLECTION}/${APP_MENU_CONTROLS_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, APP_MENU_CONTROLS_DOC_ID);

  try {
    await commitWithOfflineSupport(
      setDoc(ref, {
        ...normalized,
        updatedBy: (actor.changedBy || 'Admin Utama').slice(
          0,
          FIELD_LIMITS.changedByMax,
        ),
        updatedByEmail: actor.changedByEmail.slice(
          0,
          FIELD_LIMITS.changedByMax,
        ),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToCategorySchemas(
  onData: (schemas: Record<string, CategorySchemaConfig>) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!auth.currentUser) {
    onData(loadCategorySchemasFromCache());
    return () => {};
  }
  const path = `${APP_SETTINGS_COLLECTION}/${CATEGORY_SCHEMAS_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, CATEGORY_SCHEMAS_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        const cached = loadCategorySchemasFromCache();
        onData(cached);
        return;
      }
      const raw = snap.data();
      const rawSchemas = raw?.schemas && typeof raw.schemas === 'object' ? raw.schemas : {};
      const normalized: Record<string, CategorySchemaConfig> = {};
      for (const [key, val] of Object.entries(rawSchemas)) {
        normalized[key.toLowerCase()] = normalizeCategorySchemaConfig(val, key);
      }
      saveCategorySchemasToCache(normalized);
      onData(normalized);
    },
    (error) => {
      if (!auth.currentUser) return;
      logFirestoreError(error, OperationType.GET, path);
      const cached = loadCategorySchemasFromCache();
      onData(cached);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
  );
}

export async function saveCategorySchemaConfig(
  categoryId: string,
  schema: CategorySchemaConfig,
  currentSchemas?: Record<string, CategorySchemaConfig>,
): Promise<void> {
  assertVerifiedPrimaryAdmin();

  const cleanCatId = categoryId.trim().toLowerCase();
  const normalizedSchema = normalizeCategorySchemaConfig(schema, cleanCatId);
  const actor = getCurrentActor();
  const path = `${APP_SETTINGS_COLLECTION}/${CATEGORY_SCHEMAS_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, CATEGORY_SCHEMAS_DOC_ID);

  const baseSchemas: Record<string, CategorySchemaConfig> = {
    ...(currentSchemas || loadCategorySchemasFromCache()),
  };
  baseSchemas[cleanCatId] = {
    ...normalizedSchema,
    updatedBy: (actor.changedBy || 'Admin Utama').slice(0, FIELD_LIMITS.changedByMax),
    updatedByEmail: actor.changedByEmail.slice(0, FIELD_LIMITS.changedByMax),
    updatedAt: getLocalDateTimeString(),
  };

  saveCategorySchemasToCache(baseSchemas);

  try {
    const sanitizedSchemas = JSON.parse(JSON.stringify(baseSchemas)) as Record<
      string,
      CategorySchemaConfig
    >;
    await commitWithOfflineSupport(
      setDoc(ref, {
        schemas: sanitizedSchemas,
        updatedBy: (actor.changedBy || 'Admin Utama').slice(0, FIELD_LIMITS.changedByMax),
        updatedByEmail: actor.changedByEmail.slice(0, FIELD_LIMITS.changedByMax),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resetCategorySchemaToDefault(
  categoryId: string,
  categoryRecord?: InventoryCategoryRecord | null,
  currentSchemas?: Record<string, CategorySchemaConfig>,
): Promise<void> {
  assertVerifiedPrimaryAdmin();

  const cleanCatId = categoryId.trim().toLowerCase();
  const defSchema = createDefaultCategorySchema(
    cleanCatId,
    categoryRecord?.namaKategori || cleanCatId,
    categoryRecord?.kodeKategori || 'BRG',
  );

  await saveCategorySchemaConfig(cleanCatId, defSchema, currentSchemas);
}

export function subscribeToSessionSecurityConfig(
  onData: (config: SessionSecurityConfig) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!auth.currentUser) {
    onData(normalizeSessionSecurityConfig(DEFAULT_SESSION_SECURITY_CONFIG));
    return () => {};
  }
  const path = `${APP_SETTINGS_COLLECTION}/${SESSION_SECURITY_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, SESSION_SECURITY_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(normalizeSessionSecurityConfig(DEFAULT_SESSION_SECURITY_CONFIG));
        return;
      }
      onData(normalizeSessionSecurityConfig(snap.data()));
    },
    (error) => {
      if (!auth.currentUser) return;
      logFirestoreError(error, OperationType.GET, path);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
  );
}

export async function saveSessionSecurityConfig(
  config: SessionSecurityConfig,
): Promise<void> {
  assertVerifiedPrimaryAdmin();

  const normalized = normalizeSessionSecurityConfig(config);
  const actor = getCurrentActor();
  const path = `${APP_SETTINGS_COLLECTION}/${SESSION_SECURITY_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, SESSION_SECURITY_DOC_ID);

  try {
    await commitWithOfflineSupport(
      setDoc(ref, {
        ...normalized,
        updatedBy: (actor.changedBy || 'Admin Utama').slice(
          0,
          FIELD_LIMITS.changedByMax,
        ),
        updatedByEmail: actor.changedByEmail.slice(
          0,
          FIELD_LIMITS.changedByMax,
        ),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToLetterheadConfig(
  onData: (config: CompanyLetterheadConfig, exists?: boolean) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!auth.currentUser) {
    onData(normalizeLetterheadConfig(DEFAULT_LETTERHEAD_CONFIG), false);
    return () => {};
  }
  const path = `${APP_SETTINGS_COLLECTION}/${LETTERHEAD_CONFIG_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, LETTERHEAD_CONFIG_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(normalizeLetterheadConfig(DEFAULT_LETTERHEAD_CONFIG), false);
        return;
      }
      onData(normalizeLetterheadConfig(snap.data()), true);
    },
    (error) => {
      if (!auth.currentUser) return;
      logFirestoreError(error, OperationType.GET, path);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
  );
}

export async function saveLetterheadConfigToFirestore(
  config: CompanyLetterheadConfig,
): Promise<void> {
  assertVerifiedPrimaryAdmin();

  const normalized = normalizeLetterheadConfig(config);
  const actor = getCurrentActor();
  const path = `${APP_SETTINGS_COLLECTION}/${LETTERHEAD_CONFIG_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, LETTERHEAD_CONFIG_DOC_ID);
  const safeMax = Math.min(FIELD_LIMITS.changedByMax, 160);

  try {
    const payload = JSON.parse(JSON.stringify(normalized));
    await commitWithOfflineSupport(
      setDoc(ref, {
        ...payload,
        updatedBy: (actor.changedBy || 'Admin Utama').slice(0, safeMax),
        updatedByEmail: actor.changedByEmail.slice(0, safeMax),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToBackupSchedule(
  onData: (config: BackupScheduleConfig) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!auth.currentUser) {
    onData(normalizeBackupScheduleConfig(DEFAULT_BACKUP_SCHEDULE));
    return () => {};
  }
  const path = `${APP_SETTINGS_COLLECTION}/${BACKUP_SCHEDULE_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, BACKUP_SCHEDULE_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        const fallback = normalizeBackupScheduleConfig(DEFAULT_BACKUP_SCHEDULE);
        saveCachedBackupSchedule(fallback);
        onData(fallback);
        return;
      }
      const normalized = normalizeBackupScheduleConfig(snap.data());
      saveCachedBackupSchedule(normalized);
      onData(normalized);
    },
    (error) => {
      if (!auth.currentUser) return;
      logFirestoreError(error, OperationType.GET, path);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
  );
}

export async function saveBackupScheduleConfig(
  config: BackupScheduleConfig,
): Promise<BackupScheduleConfig> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('Silakan login terlebih dahulu untuk menyimpan jadwal backup.');
  }

  const normalized = normalizeBackupScheduleConfig(config);
  const recomputedNext = normalized.enabled
    ? normalized.nextBackupAt || computeNextBackupAt(normalized)
    : '';
  const finalConfig: BackupScheduleConfig = {
    ...normalized,
    nextBackupAt: recomputedNext,
  };

  const actor = getCurrentActor();
  const path = `${APP_SETTINGS_COLLECTION}/${BACKUP_SCHEDULE_DOC_ID}`;
  const ref = doc(db, APP_SETTINGS_COLLECTION, BACKUP_SCHEDULE_DOC_ID);

  saveCachedBackupSchedule(finalConfig);

  try {
    await commitWithOfflineSupport(
      setDoc(ref, {
        enabled: finalConfig.enabled,
        frequency: finalConfig.frequency,
        dayOfWeek: finalConfig.dayOfWeek,
        dayOfMonth: finalConfig.dayOfMonth,
        timeOfDay: finalConfig.timeOfDay,
        autoDownloadWhenDue: finalConfig.autoDownloadWhenDue,
        lastBackupAt: finalConfig.lastBackupAt,
        lastBackupBy: finalConfig.lastBackupBy,
        lastBackupByEmail: finalConfig.lastBackupByEmail,
        lastBackupFileName: finalConfig.lastBackupFileName,
        lastBackupItemCount: finalConfig.lastBackupItemCount,
        lastBackupHistoryCount: finalConfig.lastBackupHistoryCount,
        nextBackupAt: finalConfig.nextBackupAt,
        updatedBy: (actor.changedBy || 'Administrator').slice(0, 160),
        updatedByEmail: (current.email ?? '').trim().slice(0, 160),
        updatedAt: serverTimestamp(),
      }),
    );
    return finalConfig;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordCompletedDatabaseBackup(params: {
  currentConfig: BackupScheduleConfig;
  fileName: string;
  totalItems: number;
  totalHistory: number;
  backedUpAtIso?: string;
}): Promise<BackupScheduleConfig> {
  const current = auth.currentUser;
  const nowIso = params.backedUpAtIso || new Date().toISOString();
  const actor = getCurrentActor();

  const nextSchedule = computeNextBackupAt(params.currentConfig, {
    fromDate: new Date(nowIso),
    afterCompletedBackup: true,
  });

  const updatedConfig = normalizeBackupScheduleConfig({
    ...params.currentConfig,
    lastBackupAt: nowIso,
    lastBackupBy: (actor.changedBy || 'Administrator').slice(0, 160),
    lastBackupByEmail: (current?.email ?? actor.changedByEmail ?? '').slice(0, 160),
    lastBackupFileName: params.fileName.slice(0, 120),
    lastBackupItemCount: Math.max(0, Math.round(params.totalItems)),
    lastBackupHistoryCount: Math.max(0, Math.round(params.totalHistory)),
    nextBackupAt: params.currentConfig.enabled ? nextSchedule : '',
  });

  if (current?.uid) {
    setOverdueAutoNotifiedDay(current.uid, '');
  }
  saveCachedBackupSchedule(updatedConfig);

  if (!current) {
    return updatedConfig;
  }

  let canPersistServerSchedule = isEmailPrimaryAdmin(current.email);
  if (!canPersistServerSchedule) {
    try {
      const userSnap = await getDocOfflineAware(doc(db, USERS_COLLECTION, current.uid));
      if (userSnap.exists()) {
        const userData = userSnap.data();
        canPersistServerSchedule = userData?.role === 'admin' && userData?.isActive !== false;
      }
    } catch {
      canPersistServerSchedule = false;
    }
  }

  if (!canPersistServerSchedule) {
    return updatedConfig;
  }

  return saveBackupScheduleConfig(updatedConfig);
}

export async function reassignRoleReferences(
  targetRole: UserRole,
  userUids: string[],
  inviteIds: string[],
): Promise<void> {
  const cleanRole = typeof targetRole === 'string' ? targetRole.trim() : '';
  if (!isValidRoleSlug(cleanRole)) {
    throw new Error('Level tujuan pengalihan akun tidak valid.');
  }
  const ops: Array<{ ref: DocumentReference<DocumentData> }> = [];
  for (const uid of userUids) {
    if (uid && uid.trim()) {
      ops.push({ ref: doc(db, USERS_COLLECTION, uid.trim()) });
    }
  }
  for (const inviteId of inviteIds) {
    if (inviteId && inviteId.trim()) {
      ops.push({ ref: doc(db, USER_INVITES_COLLECTION, inviteId.trim()) });
    }
  }
  if (ops.length === 0) return;

  try {
    const chunkSize = 400;
    for (let i = 0; i < ops.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const item of ops.slice(i, i + chunkSize)) {
        batch.update(item.ref, {
          role: cleanRole,
          updatedAt: serverTimestamp(),
        });
      }
      await commitWithOfflineSupport(batch.commit());
    }
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'permission-denied') {
      for (const uid of userUids) {
        if (uid && uid.trim()) {
          await updateUserDocWithLegacyRepair(uid.trim(), {
            role: cleanRole,
            updatedAt: serverTimestamp(),
          });
        }
      }
      for (const inviteId of inviteIds) {
        if (inviteId && inviteId.trim()) {
          const inviteRef = doc(db, USER_INVITES_COLLECTION, inviteId.trim());
          try {
            await commitWithOfflineSupport(
              updateDoc(inviteRef, {
                role: cleanRole,
                updatedAt: serverTimestamp(),
              }),
            );
          } catch (inviteErr) {
            handleFirestoreError(
              inviteErr,
              OperationType.UPDATE,
              `${USER_INVITES_COLLECTION}/${inviteId.trim()}`,
            );
          }
        }
      }
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, USERS_COLLECTION);
  }
}

async function resolveCurrentRolePermissionsConfig(
  providedConfig?: RolePermissionsConfig,
): Promise<RolePermissionsConfig> {
  if (providedConfig) {
    return normalizeRolePermissionsConfig(providedConfig);
  }
  const ref = doc(db, APP_SETTINGS_COLLECTION, ROLE_PERMISSIONS_DOC_ID);
  const path = `${APP_SETTINGS_COLLECTION}/${ROLE_PERMISSIONS_DOC_ID}`;
  try {
    const snap = await getDocOfflineAware(ref);
    if (!snap.exists()) {
      return DEFAULT_ROLE_PERMISSIONS;
    }
    return normalizeRolePermissionsConfig(snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function assertVerifiedPrimaryAdmin(): void {
  const currentUser = auth.currentUser;
  if (!currentUser || !isEmailPrimaryAdmin(currentUser.email)) {
    throw new Error(
      'Hanya Admin Utama yang dapat menambah, mengubah, atau menghapus level akses.',
    );
  }
}

export async function createCustomRole(
  input: CreateCustomRoleInput,
  options?: {
    currentConfig?: RolePermissionsConfig;
    persist?: (config: RolePermissionsConfig) => Promise<void>;
  },
): Promise<{ roleId: UserRole; config: RolePermissionsConfig }> {
  assertVerifiedPrimaryAdmin();

  const cleanLabel = input.label.trim().slice(0, FIELD_LIMITS.roleLabelMax);
  if (!cleanLabel) {
    throw new Error('Nama role/level akses baru wajib diisi.');
  }

  const baseConfig = await resolveCurrentRolePermissionsConfig(options?.currentConfig);
  const orderedRoles = getOrderedRoleIds(baseConfig);
  if (orderedRoles.length >= ROLE_MAX_COUNT) {
    throw new Error(`Maksimal ${ROLE_MAX_COUNT} level akses dapat dikonfigurasi.`);
  }

  const rawSlug = (input.roleKey ?? '').trim()
    ? input.roleKey!.trim().toLowerCase()
    : slugifyRoleKey(cleanLabel);

  if (!isValidRoleSlug(rawSlug)) {
    throw new Error(
      'ID / kode level harus 2–40 karakter dan hanya boleh huruf, angka, garis bawah (_), atau tanda hubung (-).',
    );
  }

  const existingSlugSet = new Set(orderedRoles.map((r) => r.toLowerCase()));
  if (existingSlugSet.has(rawSlug)) {
    throw new Error(`Kode level "${rawSlug}" sudah terdaftar. Gunakan nama atau kode lain.`);
  }

  const cleanDesc =
    (input.shortDesc ?? '').trim().slice(0, FIELD_LIMITS.roleShortDescMax) ||
    `Level akses kustom untuk peran ${cleanLabel}.`;

  const templateKey = input.menuTemplate ?? 'operator';
  const templateMenus: RoleMenuVisibilityMap =
    templateKey === 'all_except_db'
      ? { ...DEFAULT_ROLE_MENUS.admin, database: false, settings: true }
      : { ...DEFAULT_ROLE_MENUS[templateKey] };

  const mergedMenus: RoleMenuVisibilityMap = {
    ...templateMenus,
    ...(input.menus ?? {}),
  };

  const newPolicy: RoleAuthorizationPolicy = {
    capabilities: {
      canView: input.capabilities?.canView ?? true,
      canCreate: input.capabilities?.canCreate ?? false,
      canEdit: input.capabilities?.canEdit ?? false,
      canChangeStatus: input.capabilities?.canChangeStatus ?? false,
      canDelete: input.capabilities?.canDelete ?? false,
      canManageUsers: input.capabilities?.canManageUsers ?? false,
      canExport: input.capabilities?.canExport ?? true,
    },
    menus: mergedMenus,
    enabledCustomCapabilities: Array.isArray(input.enabledCustomCapabilities)
      ? [...input.enabledCustomCapabilities]
      : [],
  };

  const nextConfig = normalizeRolePermissionsConfig({
    ...baseConfig,
    roleOrder: [...orderedRoles, rawSlug],
    roles: {
      ...baseConfig.roles,
      [rawSlug]: newPolicy,
    },
    roleMeta: {
      ...(baseConfig.roleMeta ?? createDefaultRoleMeta()),
      [rawSlug]: {
        label: cleanLabel,
        shortDesc: cleanDesc,
      },
    },
  });

  const persistFn = options?.persist ?? saveRolePermissions;
  await persistFn(nextConfig);
  return { roleId: rawSlug, config: nextConfig };
}

export async function updateRoleAuthorization(
  roleId: UserRole,
  updates: UpdateRoleAuthorizationInput,
  options?: {
    currentConfig?: RolePermissionsConfig;
    persist?: (config: RolePermissionsConfig) => Promise<void>;
  },
): Promise<RolePermissionsConfig> {
  assertVerifiedPrimaryAdmin();

  const cleanRoleId = typeof roleId === 'string' ? roleId.trim() : '';
  if (!isValidRoleSlug(cleanRoleId)) {
    throw new Error('ID level akses tidak valid.');
  }

  const baseConfig = await resolveCurrentRolePermissionsConfig(options?.currentConfig);
  const existingPolicy = baseConfig.roles[cleanRoleId];
  if (!existingPolicy) {
    throw new Error(`Level akses "${cleanRoleId}" tidak ditemukan dalam konfigurasi.`);
  }

  const existingMeta = getRoleMeta(cleanRoleId, baseConfig);
  const nextLabel =
    updates.label !== undefined
      ? updates.label.trim().slice(0, FIELD_LIMITS.roleLabelMax) || existingMeta.label
      : existingMeta.label;
  const nextDesc =
    updates.shortDesc !== undefined
      ? updates.shortDesc.trim().slice(0, FIELD_LIMITS.roleShortDescMax) || existingMeta.shortDesc
      : existingMeta.shortDesc;

  const nextPolicy: RoleAuthorizationPolicy = {
    capabilities: {
      ...existingPolicy.capabilities,
      ...(updates.capabilities ?? {}),
    },
    menus: {
      ...existingPolicy.menus,
      ...(updates.menus ?? {}),
    },
    enabledCustomCapabilities:
      updates.enabledCustomCapabilities !== undefined
        ? [...updates.enabledCustomCapabilities]
        : [...(existingPolicy.enabledCustomCapabilities ?? [])],
  };

  const nextConfig = normalizeRolePermissionsConfig({
    ...baseConfig,
    roles: {
      ...baseConfig.roles,
      [cleanRoleId]: nextPolicy,
    },
    roleMeta: {
      ...(baseConfig.roleMeta ?? createDefaultRoleMeta()),
      [cleanRoleId]: {
        label: nextLabel,
        shortDesc: nextDesc,
      },
    },
  });

  const persistFn = options?.persist ?? saveRolePermissions;
  await persistFn(nextConfig);
  return nextConfig;
}

export async function deleteCustomRole(
  roleId: UserRole,
  options?: {
    reassignToRole?: UserRole;
    userUids?: string[];
    inviteIds?: string[];
    currentConfig?: RolePermissionsConfig;
    persist?: (config: RolePermissionsConfig) => Promise<void>;
  },
): Promise<RolePermissionsConfig> {
  assertVerifiedPrimaryAdmin();

  const cleanRoleId = typeof roleId === 'string' ? roleId.trim() : '';
  if (!isValidRoleSlug(cleanRoleId) || isCoreUserRole(cleanRoleId)) {
    throw new Error('Level inti sistem (Admin, Operator, Viewer) tidak dapat dihapus.');
  }

  const reassignTarget = options?.reassignToRole ?? 'viewer';
  if (!isValidRoleSlug(reassignTarget) || reassignTarget === cleanRoleId) {
    throw new Error('Level tujuan pengalihan akun tidak valid.');
  }

  const userUids = options?.userUids ?? [];
  const inviteIds = options?.inviteIds ?? [];
  if (userUids.length > 0 || inviteIds.length > 0) {
    await reassignRoleReferences(reassignTarget, userUids, inviteIds);
  }

  const baseConfig = await resolveCurrentRolePermissionsConfig(options?.currentConfig);
  const nextRoles = { ...baseConfig.roles };
  delete nextRoles[cleanRoleId];
  const nextRoleMeta = { ...(baseConfig.roleMeta ?? createDefaultRoleMeta()) };
  delete nextRoleMeta[cleanRoleId];
  const nextOrder = getOrderedRoleIds(baseConfig).filter((r) => r !== cleanRoleId);

  const nextConfig = normalizeRolePermissionsConfig({
    ...baseConfig,
    roleOrder: nextOrder,
    roles: nextRoles,
    roleMeta: nextRoleMeta,
  });

  const persistFn = options?.persist ?? saveRolePermissions;
  await persistFn(nextConfig);
  return nextConfig;
}

function generateSafeId(prefix = 'item'): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now()}_${randomPart}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function getLocalDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getLocalDateTimeString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

function getCurrentActor(): {
  changedBy: string;
  changedByEmail: string;
  changedByUid: string;
} {
  const current = auth.currentUser;
  const email = (current?.email || '').trim().slice(0, FIELD_LIMITS.changedByMax);
  const displayName = (current?.displayName || '').trim();
  const changedBy = (displayName || email || 'Pengguna Sistem').slice(
    0,
    FIELD_LIMITS.changedByMax,
  );
  const changedByUid = (current?.uid || '').trim().slice(0, FIELD_LIMITS.ownerIdMax);
  return { changedBy, changedByEmail: email, changedByUid };
}

export const NOTIFIKASI_COLLECTION = 'notifikasi';

export function getLocalTimeString(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function isImportantStatus(statusName: string): boolean {
  if (!statusName) return false;
  const s = statusName.toLowerCase();
  return (
    s.includes('rusak') ||
    s.includes('hilang') ||
    s.includes('perbaikan') ||
    s.includes('servis') ||
    s.includes('non-aktif') ||
    s.includes('afkir') ||
    s.includes('kritis') ||
    s.includes('kadaluarsa') ||
    s.includes('perhatian')
  );
}

function buildNotifikasiItemPayload(params: {
  tipe: 'penambahan_barang' | 'perubahan_status' | 'peringatan' | 'info';
  judul: string;
  pesan: string;
  level: 'info' | 'penting' | 'kritis';
  itemId: string;
  namaBarang: string;
  kodeBarang?: string;
  snBarang: string;
  kategori?: string;
  statusSebelum?: string;
  statusSesudah?: string;
  isPenting?: boolean;
}) {
  const { changedBy, changedByEmail, changedByUid } = getCurrentActor();
  const tanggal = getLocalDateString();
  const jam = getLocalTimeString();
  const cleanJudul = params.judul.trim().slice(0, 160) || 'Notifikasi Inventaris';
  const cleanPesan = params.pesan.trim().slice(0, 500) || 'Pembaruan data inventaris.';
  const cleanItemId = params.itemId.trim().slice(0, 128) || 'sistem';
  const cleanNamaBarang = params.namaBarang.trim().slice(0, 160) || 'Aset Inventaris';
  const cleanSnBarang = params.snBarang.trim().slice(0, 80);
  const cleanKodeBarang = params.kodeBarang?.trim().slice(0, 80);
  const cleanKategori = params.kategori?.trim().slice(0, 120);
  const cleanStatusSebelum = params.statusSebelum?.trim().slice(0, 60);
  const cleanStatusSesudah = params.statusSesudah?.trim().slice(0, 60);
  return {
    tipe: params.tipe,
    judul: cleanJudul,
    pesan: cleanPesan,
    level: params.level,
    itemId: cleanItemId,
    namaBarang: cleanNamaBarang,
    ...(cleanKodeBarang ? { kodeBarang: cleanKodeBarang } : {}),
    snBarang: cleanSnBarang,
    ...(cleanKategori ? { kategori: cleanKategori } : {}),
    ...(cleanStatusSebelum ? { statusSebelum: cleanStatusSebelum } : {}),
    ...(cleanStatusSesudah ? { statusSesudah: cleanStatusSesudah } : {}),
    isPenting: params.isPenting !== undefined ? params.isPenting : true,
    dibuatOleh: (changedBy || 'Pengguna Sistem').slice(0, FIELD_LIMITS.changedByMax),
    ...(changedByEmail ? { dibuatOlehEmail: changedByEmail.slice(0, FIELD_LIMITS.changedByMax) } : {}),
    ...(changedByUid ? { dibuatOlehUid: changedByUid.slice(0, FIELD_LIMITS.ownerIdMax) } : {}),
    dibaca: false,
    tanggal,
    jam,
    createdAt: serverTimestamp(),
  };
}

export function sanitizeInventoryInput(
  input: InventoryFormInput,
): InventoryFormInput {
  const namaBarang = input.namaBarang.trim().slice(0, FIELD_LIMITS.namaBarangMax);
  const modelBarang = toUppercaseText(input.modelBarang.trim())
    .slice(0, FIELD_LIMITS.modelBarangMax);
  const snBarang = input.snBarang.trim().slice(0, FIELD_LIMITS.snBarangMax);
  let pengguna = toUppercaseText(input.pengguna.trim()).slice(0, FIELD_LIMITS.penggunaMax);
  const lokasiBarang = (input.lokasiBarang ?? '')
    .trim()
    .slice(0, FIELD_LIMITS.lokasiBarangMax);
  const normalizedImages = getItemImages({
    gambar: input.gambar,
    gambarList: input.gambarList,
  }).filter((img) => img.length <= FIELD_LIMITS.gambarMax);
  const gambar = normalizedImages[0] ?? '';
  const gambarList = normalizedImages.slice(0, FIELD_LIMITS.maxImagesPerItem);
  const rawQr = (input.qrcode.trim() || `INV-${snBarang}`).slice(
    0,
    FIELD_LIMITS.qrcodeMax,
  );
  const tanggal = FIELD_LIMITS.tanggalPattern.test(input.tanggal.trim())
    ? input.tanggal.trim()
    : getLocalDateTimeString();
  const rawStatus = (input.statusBarang ?? '').trim().slice(0, FIELD_LIMITS.statusNamaMax);
  const statusBarang: InventoryStatus = rawStatus || 'Tersedia';
  const statusLower = statusBarang.toLowerCase();
  const isDigunakanOrPindah = statusLower.includes('digunakan');
  const isKembali = statusLower.includes('kembali');

  if (
    isKembali ||
    (isStatusTersediaOrStandby(statusBarang) &&
      pengguna.toLowerCase() === 'barang standby')
  ) {
    pengguna = '';
  }

  const keterangan = shouldClearStatusDescription(statusBarang)
    ? ''
    : toTitleCase((input.keterangan ?? '').trim()).slice(
        0,
        FIELD_LIMITS.keteranganMax,
      );
  const kodeBarang = (input.kodeBarang ?? '')
    .trim()
    .slice(0, FIELD_LIMITS.kodeBarangMax);
  const ipAddress = (input.ipAddress ?? '')
    .trim()
    .slice(0, FIELD_LIMITS.ipAddressMax);
  const noSimCard = (input.noSimCard ?? '')
    .trim()
    .slice(0, FIELD_LIMITS.noSimCardMax);
  const idRadio = (input.idRadio ?? '')
    .trim()
    .slice(0, FIELD_LIMITS.idRadioMax);

  const parsedJumlah = Number(input.jumlahBarang);
  const parsedMinStok = Number(input.minStok);
  const jumlahBarang = Number.isFinite(parsedJumlah)
    ? Math.max(0, Math.round(parsedJumlah))
    : 1;
  const minStok = Number.isFinite(parsedMinStok)
    ? Math.max(0, Math.round(parsedMinStok))
    : 1;

  if (!namaBarang) {
    throw new Error('Nama barang wajib diisi.');
  }
  if (!modelBarang) {
    throw new Error('Model barang wajib diisi.');
  }
  if (!snBarang) {
    throw new Error('SN barang wajib diisi.');
  }
  if (!rawQr) {
    throw new Error('Kode QR wajib diisi.');
  }

  if (isDigunakanOrPindah) {
    if (!pengguna) {
      throw new Error(`Nama pengguna wajib diisi untuk status barang "${statusBarang}".`);
    }
  }

  const rawPenggantiAda = Boolean(input.penggantiAda);
  const rawSnPengganti = (input.snPengganti ?? '').trim().slice(0, FIELD_LIMITS.snBarangMax);
  const clearPengganti = shouldClearStatusDescription(statusBarang);
  const penggantiAda = clearPengganti ? false : rawPenggantiAda;
  const snPengganti = clearPengganti || !penggantiAda ? '' : rawSnPengganti;

  const cleanCustomAttributes = sanitizeCustomAttributesMap(input.customAttributes);

  return {
    namaBarang,
    modelBarang,
    kodeBarang,
    ipAddress,
    noSimCard,
    idRadio,
    snBarang,
    pengguna,
    ...(lokasiBarang ? { lokasiBarang } : {}),
    gambar,
    gambarList,
    qrcode: rawQr,
    tanggal,
    statusBarang,
    keterangan,
    penggantiAda,
    ...(snPengganti ? { snPengganti } : {}),
    jumlahBarang,
    minStok,
    allowedForUserMovement: Boolean(input.allowedForUserMovement),
    ...(cleanCustomAttributes ? { customAttributes: cleanCustomAttributes } : {}),
  };
}

function sanitizeCustomAttributesMap(
  raw: unknown,
): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = key.trim().slice(0, 80);
    if (!cleanKey || value === undefined) continue;
    if (typeof value === 'string') {
      const trimmed = value.trim().slice(0, 500);
      if (trimmed) cleaned[cleanKey] = trimmed;
    } else if (typeof value === 'number') {
      if (Number.isFinite(value)) cleaned[cleanKey] = value;
    } else if (typeof value === 'boolean') {
      cleaned[cleanKey] = value;
    } else if (Array.isArray(value)) {
      const items = value
        .map((entry) => String(entry ?? '').trim().slice(0, 120))
        .filter(Boolean)
        .slice(0, 30);
      if (items.length > 0) cleaned[cleanKey] = items;
    } else if (value === null) {
      cleaned[cleanKey] = null;
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

function buildHistoryPayload(params: {
  itemId: string;
  ownerId: string;
  fieldChanged: HistoryFieldChanged;
  previousPengguna: string;
  newPengguna: string;
  previousStatus: '' | InventoryStatus;
  newStatus: InventoryStatus;
  changeSummary?: string;
}) {
  const { changedBy, changedByEmail, changedByUid } = getCurrentActor();
  const safeOwnerId =
    (params.ownerId || '').trim().slice(0, FIELD_LIMITS.ownerIdMax) ||
    changedByUid ||
    'system';
  return {
    itemId: params.itemId,
    ownerId: safeOwnerId,
    changedBy: (changedBy || 'Pengguna Sistem').slice(0, FIELD_LIMITS.changedByMax),
    changedByEmail: changedByEmail.slice(0, FIELD_LIMITS.changedByMax),
    changedByUid: changedByUid.slice(0, FIELD_LIMITS.ownerIdMax),
    tanggal: getLocalDateString(),
    fieldChanged: params.fieldChanged,
    previousPengguna: params.previousPengguna.slice(0, FIELD_LIMITS.penggunaMax),
    newPengguna: params.newPengguna.slice(0, FIELD_LIMITS.penggunaMax),
    previousStatus: params.previousStatus.slice(0, FIELD_LIMITS.statusNamaMax),
    newStatus: (params.newStatus || 'Tersedia').slice(0, FIELD_LIMITS.statusNamaMax),
    changeSummary: (params.changeSummary ?? '').trim().slice(0, 400),
    createdAt: serverTimestamp(),
  };
}

function buildActivityLogPayload(params: {
  itemId: string;
  ownerId: string;
  fieldChanged: HistoryFieldChanged;
  previousPengguna: string;
  newPengguna: string;
  previousStatus: '' | InventoryStatus;
  newStatus: InventoryStatus;
  changeSummary?: string;
  itemName: string;
  itemModel: string;
  itemSn: string;
  isDeletedItem?: boolean;
}) {
  const base = buildHistoryPayload(params);
  return {
    ...base,
    itemName: (params.itemName.trim() || 'Aset Inventaris').slice(0, FIELD_LIMITS.namaBarangMax),
    itemModel: params.itemModel.trim().slice(0, FIELD_LIMITS.modelBarangMax),
    itemSn: (params.itemSn.trim() || params.itemId).slice(0, FIELD_LIMITS.snBarangMax),
    isDeletedItem: Boolean(params.isDeletedItem),
  };
}

function normalizeSerialNumberKey(sn: string): string {
  return sn.trim().replace(/\s+/g, ' ').toLowerCase();
}

export interface DuplicateSerialMatch {
  id: string;
  namaBarang: string;
  modelBarang: string;
  kodeBarang?: string;
  snBarang: string;
  statusBarang: string;
  pengguna: string;
}

async function fetchInventoryDocsForValidation(
  _ownerId: string,
  _isAdmin?: boolean,
) {
  const currentUser = auth.currentUser;
  if (!currentUser) return [];

  const q = query(collection(db, INVENTORY_COLLECTION));

  let snapshot;
  try {
    if (!isOfflineMode()) {
      try {
        snapshot = await getDocsFromServer(q);
      } catch {
        snapshot = await getDocsOfflineAware(q);
      }
    } else {
      snapshot = await getDocsOfflineAware(q);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, INVENTORY_COLLECTION);
  }

  return snapshot.docs;
}

export async function checkSerialNumberExistsInDatabase(
  snBarang: string,
  options?: {
    ownerId?: string;
    excludeItemId?: string;
    isAdmin?: boolean;
  },
): Promise<DuplicateSerialMatch | null> {
  const normalized = normalizeSerialNumberKey(snBarang);
  if (!normalized) return null;

  const docs = await fetchInventoryDocsForValidation(
    options?.ownerId || '',
    options?.isAdmin,
  );

  for (const docSnap of docs) {
    if (options?.excludeItemId && docSnap.id === options.excludeItemId) {
      continue;
    }
    const data = docSnap.data();
    const rawSn = String(data.snBarang ?? '').trim();
    const existingSn = normalizeSerialNumberKey(rawSn);
    if (existingSn && existingSn === normalized) {
      const kode = String(data.kodeBarang ?? '').trim();
      return {
        id: docSnap.id,
        namaBarang: String(data.namaBarang ?? 'barang lain').trim(),
        modelBarang: String(data.modelBarang ?? '').trim(),
        ...(kode ? { kodeBarang: kode } : {}),
        snBarang: rawSn || snBarang.trim(),
        statusBarang: String(data.statusBarang ?? 'Tersedia').trim(),
        pengguna: String(data.pengguna ?? '').trim(),
      };
    }
  }

  return null;
}

export async function getNextSequentialKodeBarangFromDatabase(
  params: {
    selectedCategoryId?: string | null;
    namaBarang?: string;
    modelBarang?: string;
    qrcode?: string;
  },
  options?: {
    ownerId?: string;
    excludeItemId?: string;
    isAdmin?: boolean;
    categories?: DeviceCategoryDefinition[];
  },
): Promise<string> {
  const prefix = resolveKodeBarangPrefix(params, options?.categories);
  if (!prefix) return '';

  const docs = await fetchInventoryDocsForValidation(
    options?.ownerId || '',
    options?.isAdmin,
  );

  const existingCodes: string[] = [];
  for (const docSnap of docs) {
    if (options?.excludeItemId && docSnap.id === options.excludeItemId) {
      continue;
    }
    const data = docSnap.data();
    const rawKode = String(data.kodeBarang ?? '').trim();
    if (rawKode) {
      existingCodes.push(rawKode);
    }
  }

  return computeNextSequentialKodeBarang(prefix, existingCodes);
}

export function normalizeRadioIdKey(id: string): string {
  return id.trim().replace(/\s+/g, ' ').toLowerCase();
}

export interface DuplicateRadioIdMatch {
  id: string;
  namaBarang: string;
  modelBarang: string;
  kodeBarang?: string;
  snBarang?: string;
  idRadio: string;
  statusBarang: string;
  pengguna: string;
}

export async function checkRadioIdExistsInDatabase(
  idRadio: string,
  options?: {
    ownerId?: string;
    excludeItemId?: string;
    isAdmin?: boolean;
  },
): Promise<DuplicateRadioIdMatch | null> {
  const normalized = normalizeRadioIdKey(idRadio);
  if (!normalized) return null;

  const docs = await fetchInventoryDocsForValidation(
    options?.ownerId || '',
    options?.isAdmin,
  );

  for (const docSnap of docs) {
    if (options?.excludeItemId && docSnap.id === options.excludeItemId) {
      continue;
    }
    const data = docSnap.data();
    const rawRadioId = String(data.idRadio ?? '').trim();
    const existingRadioId = normalizeRadioIdKey(rawRadioId);
    if (existingRadioId && existingRadioId === normalized) {
      const kode = String(data.kodeBarang ?? '').trim();
      return {
        id: docSnap.id,
        namaBarang: String(data.namaBarang ?? 'barang lain').trim(),
        modelBarang: String(data.modelBarang ?? '').trim(),
        ...(kode ? { kodeBarang: kode } : {}),
        snBarang: String(data.snBarang ?? '').trim(),
        idRadio: rawRadioId || idRadio.trim(),
        statusBarang: String(data.statusBarang ?? 'Tersedia').trim(),
        pengguna: String(data.pengguna ?? '').trim(),
      };
    }
  }

  return null;
}

export function normalizeIpKey(ip: string): string {
  return ip.trim().replace(/\s+/g, '').toLowerCase();
}

export function normalizeSimKey(sim: string): string {
  return sim.trim().replace(/\s+/g, '').toLowerCase();
}

export interface DuplicateIpMatch {
  id: string;
  namaBarang: string;
  modelBarang: string;
  kodeBarang?: string;
  snBarang?: string;
  ipAddress: string;
  statusBarang: string;
  pengguna: string;
}

export interface DuplicateSimMatch {
  id: string;
  namaBarang: string;
  modelBarang: string;
  kodeBarang?: string;
  snBarang?: string;
  noSimCard: string;
  statusBarang: string;
  pengguna: string;
}

export async function checkIpAddressExistsInDatabase(
  ipAddress: string,
  options?: {
    ownerId?: string;
    excludeItemId?: string;
    isAdmin?: boolean;
  },
): Promise<DuplicateIpMatch | null> {
  const normalized = normalizeIpKey(ipAddress);
  if (!normalized) return null;

  const docs = await fetchInventoryDocsForValidation(
    options?.ownerId || '',
    options?.isAdmin,
  );

  for (const docSnap of docs) {
    if (options?.excludeItemId && docSnap.id === options.excludeItemId) {
      continue;
    }
    const data = docSnap.data();
    const rawIp = String(data.ipAddress ?? data.ipBarang ?? '').trim();
    const existingIp = normalizeIpKey(rawIp);
    if (existingIp && existingIp === normalized) {
      const kode = String(data.kodeBarang ?? '').trim();
      return {
        id: docSnap.id,
        namaBarang: String(data.namaBarang ?? 'barang lain').trim(),
        modelBarang: String(data.modelBarang ?? '').trim(),
        ...(kode ? { kodeBarang: kode } : {}),
        snBarang: String(data.snBarang ?? '').trim(),
        ipAddress: rawIp || ipAddress.trim(),
        statusBarang: String(data.statusBarang ?? 'Tersedia').trim(),
        pengguna: String(data.pengguna ?? '').trim(),
      };
    }
  }

  return null;
}

export async function checkSimCardExistsInDatabase(
  noSimCard: string,
  options?: {
    ownerId?: string;
    excludeItemId?: string;
    isAdmin?: boolean;
  },
): Promise<DuplicateSimMatch | null> {
  const normalized = normalizeSimKey(noSimCard);
  if (!normalized) return null;

  const docs = await fetchInventoryDocsForValidation(
    options?.ownerId || '',
    options?.isAdmin,
  );

  for (const docSnap of docs) {
    if (options?.excludeItemId && docSnap.id === options.excludeItemId) {
      continue;
    }
    const data = docSnap.data();
    const rawSim = String(data.noSimCard ?? data.simCard ?? '').trim();
    const existingSim = normalizeSimKey(rawSim);
    if (existingSim && existingSim === normalized) {
      const kode = String(data.kodeBarang ?? '').trim();
      return {
        id: docSnap.id,
        namaBarang: String(data.namaBarang ?? 'barang lain').trim(),
        modelBarang: String(data.modelBarang ?? '').trim(),
        ...(kode ? { kodeBarang: kode } : {}),
        snBarang: String(data.snBarang ?? '').trim(),
        noSimCard: rawSim || noSimCard.trim(),
        statusBarang: String(data.statusBarang ?? 'Tersedia').trim(),
        pengguna: String(data.pengguna ?? '').trim(),
      };
    }
  }

  return null;
}

function assertUniqueRadioIdFromDocs(
  docs: Awaited<ReturnType<typeof fetchInventoryDocsForValidation>>,
  idRadio: string,
  excludeItemId?: string,
): void {
  const normalized = normalizeRadioIdKey(idRadio);
  if (!normalized) return;
  for (const docSnap of docs) {
    if (excludeItemId && docSnap.id === excludeItemId) continue;
    const data = docSnap.data();
    const existingRadioId = normalizeRadioIdKey(String(data.idRadio ?? ''));
    if (existingRadioId && existingRadioId === normalized) {
      const existingName = String(data.namaBarang ?? 'barang lain').trim();
      const existingModel = String(data.modelBarang ?? '').trim();
      const modelSuffix = existingModel ? ` (${existingModel})` : '';
      throw new Error(
        `ID Radio "${idRadio.trim()}" sudah terdaftar pada "${existingName}"${modelSuffix}. ID Radio tidak boleh ada dobel input.`,
      );
    }
  }
}

function assertUniqueSerialFromDocs(
  docs: Awaited<ReturnType<typeof fetchInventoryDocsForValidation>>,
  snBarang: string,
  excludeItemId?: string,
): void {
  const normalized = normalizeSerialNumberKey(snBarang);
  for (const docSnap of docs) {
    if (excludeItemId && docSnap.id === excludeItemId) continue;
    const data = docSnap.data();
    const existingSn = normalizeSerialNumberKey(String(data.snBarang ?? ''));
    if (existingSn && existingSn === normalized) {
      const existingName = String(data.namaBarang ?? 'barang lain').trim();
      const existingModel = String(data.modelBarang ?? '').trim();
      const modelSuffix = existingModel ? ` (${existingModel})` : '';
      throw new Error(
        `SN Barang "${snBarang.trim()}" sudah terdaftar pada "${existingName}"${modelSuffix}. Gunakan SN lain yang unik.`,
      );
    }
  }
}

function assertUniqueIpFromDocs(
  docs: Awaited<ReturnType<typeof fetchInventoryDocsForValidation>>,
  ipAddress: string,
  excludeItemId?: string,
): void {
  const normalized = normalizeIpKey(ipAddress);
  if (!normalized) return;
  for (const docSnap of docs) {
    if (excludeItemId && docSnap.id === excludeItemId) continue;
    const data = docSnap.data();
    const existingIp = normalizeIpKey(String(data.ipAddress ?? data.ipBarang ?? ''));
    if (existingIp && existingIp === normalized) {
      const existingName = String(data.namaBarang ?? 'barang lain').trim();
      const existingModel = String(data.modelBarang ?? '').trim();
      const modelSuffix = existingModel ? ` (${existingModel})` : '';
      throw new Error(
        `IP Address "${ipAddress.trim()}" sudah terdaftar pada "${existingName}"${modelSuffix}. IP Address tidak boleh ada dobel input.`,
      );
    }
  }
}

function assertUniqueSimFromDocs(
  docs: Awaited<ReturnType<typeof fetchInventoryDocsForValidation>>,
  noSimCard: string,
  excludeItemId?: string,
): void {
  const normalized = normalizeSimKey(noSimCard);
  if (!normalized) return;
  for (const docSnap of docs) {
    if (excludeItemId && docSnap.id === excludeItemId) continue;
    const data = docSnap.data();
    const existingSim = normalizeSimKey(String(data.noSimCard ?? data.simCard ?? ''));
    if (existingSim && existingSim === normalized) {
      const existingName = String(data.namaBarang ?? 'barang lain').trim();
      const existingModel = String(data.modelBarang ?? '').trim();
      const modelSuffix = existingModel ? ` (${existingModel})` : '';
      throw new Error(
        `Nomor SIM Card "${noSimCard.trim()}" sudah terdaftar pada "${existingName}"${modelSuffix}. Nomor SIM Card tidak boleh ada dobel input.`,
      );
    }
  }
}

export async function createInventoryItem(
  ownerId: string,
  input: InventoryFormInput,
  options?: {
    categories?: DeviceCategoryDefinition[];
    categorySchema?: CategorySchemaConfig | null;
  },
): Promise<string> {
  const clean = sanitizeInventoryInput(input);
  const idRadioRequired = options?.categorySchema
    ? Boolean(
        options.categorySchema.standardFields.idRadio.enabled &&
          options.categorySchema.standardFields.idRadio.required,
      )
    : requiresIdRadioForCategory(
        {
          namaBarang: clean.namaBarang,
          modelBarang: clean.modelBarang,
          qrcode: clean.qrcode,
        },
        options?.categories,
      );
  if (idRadioRequired && !clean.idRadio) {
    throw new Error('ID Radio wajib diisi untuk perangkat Radio HT / Radio RIG.');
  }
  const docs = await fetchInventoryDocsForValidation(ownerId);
  assertUniqueSerialFromDocs(docs, clean.snBarang);
  if (clean.idRadio) {
    assertUniqueRadioIdFromDocs(docs, clean.idRadio);
  }
  if (clean.ipAddress) {
    assertUniqueIpFromDocs(docs, clean.ipAddress);
  }
  if (clean.noSimCard) {
    assertUniqueSimFromDocs(docs, clean.noSimCard);
  }

  const schemaKodeEnabled = options?.categorySchema
    ? options.categorySchema.standardFields.kodeBarang.enabled
    : undefined;
  const kodePrefix =
    schemaKodeEnabled === false
      ? ''
      : resolveKodeBarangPrefix(
          {
            namaBarang: clean.namaBarang,
            modelBarang: clean.modelBarang,
            qrcode: clean.qrcode,
          },
          options?.categories,
        ) ||
        (schemaKodeEnabled
          ? (options?.categorySchema?.standardFields.kodeBarang.prefixOverride?.trim().toUpperCase() ||
              'BRG')
          : '');
  if (kodePrefix && !clean.kodeBarang) {
    const existingCodes = docs
      .map((d) => String(d.data().kodeBarang ?? '').trim())
      .filter(Boolean);
    clean.kodeBarang = computeNextSequentialKodeBarang(
      kodePrefix,
      existingCodes,
    ).slice(0, FIELD_LIMITS.kodeBarangMax);
  }

  const id = generateSafeId('ast');
  const historyId = generateSafeId('hist');
  const itemRef = doc(db, INVENTORY_COLLECTION, id);
  const historyRef = doc(
    db,
    INVENTORY_COLLECTION,
    id,
    HISTORY_SUBCOLLECTION,
    historyId,
  );
  const activityLogRef = doc(db, ACTIVITY_LOGS_COLLECTION, historyId);

  const safeOwnerId = (auth.currentUser?.uid || ownerId || '').trim().slice(0, FIELD_LIMITS.ownerIdMax);
  const actor = getCurrentActor();
  const actionTime = getLocalDateTimeString();
  const summaryText = (
    clean.keterangan
      ? `Pencatatan awal (${clean.statusBarang}) · Keterangan: ${clean.keterangan}`
      : `Pencatatan awal (${clean.statusBarang})`
  ).slice(0, 400);

  const batch = writeBatch(db);
  batch.set(itemRef, {
    ownerId: safeOwnerId,
    ...clean,
    lastStatusChangedBy: actor.changedBy,
    lastStatusChangedByEmail: actor.changedByEmail,
    lastStatusChangedByUid: actor.changedByUid,
    lastStatusChangedAt: actionTime,
    lastActionBy: actor.changedBy,
    lastActionByEmail: actor.changedByEmail,
    lastActionLabel: `Pencatatan Awal (${clean.statusBarang})`.slice(0, 200),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(
    historyRef,
    buildHistoryPayload({
      itemId: id,
      ownerId: safeOwnerId,
      fieldChanged: 'dibuat',
      previousPengguna: '',
      newPengguna: clean.pengguna,
      previousStatus: '',
      newStatus: clean.statusBarang,
      changeSummary: summaryText,
    }),
  );
  batch.set(
    activityLogRef,
    buildActivityLogPayload({
      itemId: id,
      ownerId: safeOwnerId,
      fieldChanged: 'dibuat',
      previousPengguna: '',
      newPengguna: clean.pengguna,
      previousStatus: '',
      newStatus: clean.statusBarang,
      changeSummary: summaryText,
      itemName: clean.namaBarang,
      itemModel: clean.modelBarang,
      itemSn: clean.snBarang,
      isDeletedItem: false,
    }),
  );

  const notifId = generateSafeId('ntf');
  const notifRef = doc(db, NOTIFIKASI_COLLECTION, notifId);
  batch.set(
    notifRef,
    buildNotifikasiItemPayload({
      tipe: 'penambahan_barang',
      judul: 'Penambahan Barang Baru',
      pesan: `Barang "${clean.namaBarang}" (SN: ${clean.snBarang}) ditambahkan dengan status "${clean.statusBarang}".`,
      level: 'penting',
      itemId: id,
      namaBarang: clean.namaBarang,
      kodeBarang: clean.kodeBarang,
      snBarang: clean.snBarang,
      statusSesudah: clean.statusBarang,
      isPenting: true,
    }),
  );

  try {
    await commitWithOfflineSupport(batch.commit());
    return id;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `${INVENTORY_COLLECTION}/${id}`,
    );
  }
}

function normalizeNonNegInt(value: unknown, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(1000000, Math.max(0, Math.round(num)));
}

async function commitInventoryUpdateWithLegacyRepair(params: {
  itemId: string;
  previousItem?: InventoryItem;
  itemUpdates: Record<string, unknown>;
  extraWrites?: Array<{
    ref: DocumentReference<DocumentData>;
    data: Record<string, unknown>;
    syncOwnerId?: boolean;
  }>;
}): Promise<void> {
  const { itemId, previousItem, itemUpdates, extraWrites = [] } = params;
  const itemRef = doc(db, INVENTORY_COLLECTION, itemId);
  const path = `${INVENTORY_COLLECTION}/${itemId}`;

  if (typeof itemUpdates.idRadio === 'string' && itemUpdates.idRadio.trim()) {
    const docs = await fetchInventoryDocsForValidation(previousItem?.ownerId || '');
    assertUniqueRadioIdFromDocs(docs, itemUpdates.idRadio, itemId);
  }

  try {
    if (extraWrites.length === 0) {
      await commitWithOfflineSupport(updateDoc(itemRef, itemUpdates));
      return;
    }
    const batch = writeBatch(db);
    batch.update(itemRef, itemUpdates);
    for (const writeOp of extraWrites) {
      batch.set(writeOp.ref, writeOp.data);
    }
    await commitWithOfflineSupport(batch.commit());
    return;
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'permission-denied') {
      try {
        const snap = await getDocOfflineAware(itemRef);
        if (snap.exists()) {
          const existing = snap.data();
          const rawOwnerId =
            typeof existing.ownerId === 'string' &&
            existing.ownerId.trim().length > 0 &&
            existing.ownerId.length <= FIELD_LIMITS.ownerIdMax
              ? existing.ownerId
              : (previousItem?.ownerId ?? '').trim() || auth.currentUser?.uid || 'system';
          const cleanOwnerId = rawOwnerId.slice(0, FIELD_LIMITS.ownerIdMax);

          const hasValidExistingStr = (val: unknown, min: number, max: number): val is string =>
            typeof val === 'string' && val.length >= min && val.length <= max;

          const cleanNama =
            itemUpdates.namaBarang !== undefined
              ? (String(itemUpdates.namaBarang).trim() || 'Aset Inventaris').slice(0, FIELD_LIMITS.namaBarangMax)
              : hasValidExistingStr(existing.namaBarang, 1, FIELD_LIMITS.namaBarangMax)
                ? existing.namaBarang
                : (String(previousItem?.namaBarang ?? '').trim() || 'Aset Inventaris').slice(0, FIELD_LIMITS.namaBarangMax);

          const cleanModel =
            itemUpdates.modelBarang !== undefined
              ? (String(itemUpdates.modelBarang).trim() || '-').slice(0, FIELD_LIMITS.modelBarangMax)
              : hasValidExistingStr(existing.modelBarang, 1, FIELD_LIMITS.modelBarangMax)
                ? existing.modelBarang
                : (String(previousItem?.modelBarang ?? '').trim() || '-').slice(0, FIELD_LIMITS.modelBarangMax);

          const cleanSn =
            itemUpdates.snBarang !== undefined
              ? (String(itemUpdates.snBarang).trim() || itemId).slice(0, FIELD_LIMITS.snBarangMax)
              : hasValidExistingStr(existing.snBarang, 1, FIELD_LIMITS.snBarangMax)
                ? existing.snBarang
                : (String(previousItem?.snBarang ?? '').trim() || itemId).slice(0, FIELD_LIMITS.snBarangMax);

          const cleanPengguna =
            itemUpdates.pengguna !== undefined
              ? String(itemUpdates.pengguna).trim().slice(0, FIELD_LIMITS.penggunaMax)
              : hasValidExistingStr(existing.pengguna, 0, FIELD_LIMITS.penggunaMax)
                ? existing.pengguna
                : String(previousItem?.pengguna ?? '').trim().slice(0, FIELD_LIMITS.penggunaMax);

          const cleanQr =
            itemUpdates.qrcode !== undefined
              ? (String(itemUpdates.qrcode).trim() || `INV-${cleanSn}`).slice(0, FIELD_LIMITS.qrcodeMax)
              : hasValidExistingStr(existing.qrcode, 1, FIELD_LIMITS.qrcodeMax)
                ? existing.qrcode
                : (String(previousItem?.qrcode ?? '').trim() || `INV-${cleanSn}`).slice(0, FIELD_LIMITS.qrcodeMax);

          const cleanTanggal =
            itemUpdates.tanggal !== undefined
              ? (FIELD_LIMITS.tanggalPattern.test(String(itemUpdates.tanggal).trim())
                  ? String(itemUpdates.tanggal).trim()
                  : getLocalDateTimeString())
              : typeof existing.tanggal === 'string' && FIELD_LIMITS.tanggalPattern.test(existing.tanggal)
                ? existing.tanggal
                : previousItem?.tanggal && FIELD_LIMITS.tanggalPattern.test(previousItem.tanggal)
                  ? previousItem.tanggal
                  : getLocalDateTimeString();

          const cleanStatus =
            itemUpdates.statusBarang !== undefined
              ? (String(itemUpdates.statusBarang).trim() || 'Tersedia').slice(0, FIELD_LIMITS.statusNamaMax)
              : hasValidExistingStr(existing.statusBarang, 1, FIELD_LIMITS.statusNamaMax)
                ? existing.statusBarang
                : (String(previousItem?.statusBarang ?? '').trim() || 'Tersedia').slice(0, FIELD_LIMITS.statusNamaMax);

          const hasImageUpdate =
            itemUpdates.gambarList !== undefined || itemUpdates.gambar !== undefined;
          let cleanGambar: string;
          let cleanGambarList: string[] | null | undefined;
          if (hasImageUpdate) {
            const imgSource = {
              gambar: typeof itemUpdates.gambar === 'string' ? itemUpdates.gambar : existing.gambar,
              gambarList: Array.isArray(itemUpdates.gambarList)
                ? (itemUpdates.gambarList as string[])
                : undefined,
            };
            const normalized = getItemImages(imgSource)
              .filter((img) => img.length <= FIELD_LIMITS.gambarMax)
              .slice(0, FIELD_LIMITS.maxImagesPerItem);
            cleanGambar = normalized[0] ?? '';
            cleanGambarList = normalized;
          } else {
            cleanGambar =
              typeof existing.gambar === 'string' && existing.gambar.length <= FIELD_LIMITS.gambarMax
                ? existing.gambar
                : typeof previousItem?.gambar === 'string' && previousItem.gambar.length <= FIELD_LIMITS.gambarMax
                  ? previousItem.gambar
                  : '';
            if ('gambarList' in existing) {
              if (existing.gambarList === null) {
                cleanGambarList = null;
              } else if (
                Array.isArray(existing.gambarList) &&
                existing.gambarList.length <= FIELD_LIMITS.maxImagesPerItem &&
                existing.gambarList.every(
                  (img) => typeof img === 'string' && img.length <= FIELD_LIMITS.gambarMax,
                )
              ) {
                cleanGambarList = existing.gambarList as string[];
              } else {
                cleanGambarList = getItemImages({
                  gambar: cleanGambar,
                  gambarList: Array.isArray(existing.gambarList)
                    ? (existing.gambarList as string[])
                    : previousItem?.gambarList,
                })
                  .filter((img) => img.length <= FIELD_LIMITS.gambarMax)
                  .slice(0, FIELD_LIMITS.maxImagesPerItem);
              }
            }
          }

          const hasValidExistingCount = (val: unknown): val is number =>
            typeof val === 'number' && Number.isFinite(val) && val >= 0 && val <= 1_000_000;

          const cleanJumlah =
            itemUpdates.jumlahBarang !== undefined
              ? normalizeNonNegInt(itemUpdates.jumlahBarang, 1)
              : hasValidExistingCount(existing.jumlahBarang)
                ? existing.jumlahBarang
                : normalizeNonNegInt(previousItem?.jumlahBarang, 1);

          const cleanMinStok =
            itemUpdates.minStok !== undefined
              ? normalizeNonNegInt(itemUpdates.minStok, 1)
              : hasValidExistingCount(existing.minStok)
                ? existing.minStok
                : normalizeNonNegInt(previousItem?.minStok, 1);

          const cleanDoc: Record<string, unknown> = {
            ownerId: cleanOwnerId,
            namaBarang: cleanNama,
            modelBarang: cleanModel,
            snBarang: cleanSn,
            pengguna: cleanPengguna,
            gambar: cleanGambar,
            qrcode: cleanQr,
            tanggal: cleanTanggal,
            statusBarang: cleanStatus,
            jumlahBarang: cleanJumlah,
            minStok: cleanMinStok,
            createdAt: isFirestoreTimestampLike(existing.createdAt)
              ? existing.createdAt
              : serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (cleanGambarList !== undefined) {
            cleanDoc.gambarList = cleanGambarList;
          }

          if (typeof itemUpdates.penggantiAda === 'boolean') {
            cleanDoc.penggantiAda = itemUpdates.penggantiAda;
          } else if (itemUpdates.penggantiAda === null) {
            cleanDoc.penggantiAda = null;
          } else if ('penggantiAda' in existing) {
            if (
              existing.penggantiAda === null ||
              typeof existing.penggantiAda === 'boolean'
            ) {
              cleanDoc.penggantiAda = existing.penggantiAda;
            } else {
              cleanDoc.penggantiAda = Boolean(previousItem?.penggantiAda);
            }
          }

          if (typeof itemUpdates.allowedForUserMovement === 'boolean') {
            cleanDoc.allowedForUserMovement = itemUpdates.allowedForUserMovement;
          } else if ('allowedForUserMovement' in existing) {
            if (
              existing.allowedForUserMovement === null ||
              typeof existing.allowedForUserMovement === 'boolean'
            ) {
              cleanDoc.allowedForUserMovement = existing.allowedForUserMovement;
            } else {
              cleanDoc.allowedForUserMovement = Boolean(previousItem?.allowedForUserMovement);
            }
          }

          const optionalStringFields: Array<{ key: string; max: number }> = [
            { key: 'kodeBarang', max: FIELD_LIMITS.kodeBarangMax },
            { key: 'ipAddress', max: FIELD_LIMITS.ipAddressMax },
            { key: 'noSimCard', max: FIELD_LIMITS.noSimCardMax },
            { key: 'idRadio', max: FIELD_LIMITS.idRadioMax },
            { key: 'keterangan', max: FIELD_LIMITS.keteranganMax },
            { key: 'snPengganti', max: FIELD_LIMITS.snBarangMax },
            { key: 'lokasiBarang', max: FIELD_LIMITS.lokasiBarangMax },
          ];
          for (const { key, max } of optionalStringFields) {
            if (itemUpdates[key] !== undefined) {
              const candidate = itemUpdates[key];
              if (candidate === null) {
                cleanDoc[key] = null;
              } else if (typeof candidate === 'string') {
                cleanDoc[key] = candidate.trim().slice(0, max);
              }
            } else if (key in existing) {
              if (existing[key] === null) {
                cleanDoc[key] = null;
              } else if (typeof existing[key] === 'string' && existing[key].length <= max) {
                cleanDoc[key] = existing[key];
              }
            }
          }

          const auditStringFields: Array<{ key: string; max: number }> = [
            { key: 'lastStatusChangedBy', max: FIELD_LIMITS.changedByMax },
            { key: 'lastStatusChangedByEmail', max: FIELD_LIMITS.changedByMax },
            { key: 'lastStatusChangedByUid', max: FIELD_LIMITS.ownerIdMax },
            { key: 'lastStatusChangedAt', max: 40 },
            { key: 'lastActionBy', max: FIELD_LIMITS.changedByMax },
            { key: 'lastActionByEmail', max: FIELD_LIMITS.changedByMax },
            { key: 'lastActionLabel', max: 200 },
          ];
          for (const { key, max } of auditStringFields) {
            if (itemUpdates[key] !== undefined) {
              if (itemUpdates[key] === null) {
                cleanDoc[key] = null;
              } else if (typeof itemUpdates[key] === 'string') {
                cleanDoc[key] = (itemUpdates[key] as string).slice(0, max);
              }
            } else if (key in existing) {
              if (existing[key] === null) {
                cleanDoc[key] = null;
              } else if (typeof existing[key] === 'string' && existing[key].length <= max) {
                cleanDoc[key] = existing[key];
              }
            }
          }

          if (itemUpdates.customAttributes !== undefined) {
            if (itemUpdates.customAttributes === null) {
              cleanDoc.customAttributes = null;
            } else {
              const sanitizedCustom = sanitizeCustomAttributesMap(itemUpdates.customAttributes);
              if (sanitizedCustom) {
                cleanDoc.customAttributes = sanitizedCustom;
              } else {
                cleanDoc.customAttributes = null;
              }
            }
          } else if ('customAttributes' in existing) {
            if (existing.customAttributes === null) {
              cleanDoc.customAttributes = null;
            } else {
              const sanitizedExisting = sanitizeCustomAttributesMap(existing.customAttributes);
              if (sanitizedExisting) {
                cleanDoc.customAttributes = sanitizedExisting;
              }
            }
          }

          await commitWithOfflineSupport(setDoc(itemRef, cleanDoc));
          if (extraWrites.length > 0) {
            const postBatch = writeBatch(db);
            for (const writeOp of extraWrites) {
              postBatch.set(
                writeOp.ref,
                writeOp.syncOwnerId
                  ? { ...writeOp.data, ownerId: cleanOwnerId }
                  : writeOp.data,
              );
            }
            try {
              await commitWithOfflineSupport(postBatch.commit());
            } catch (postError) {
              handleFirestoreError(
                postError,
                OperationType.WRITE,
                extraWrites[0]?.ref.path ?? path,
              );
            }
          }
          return;
        }
      } catch (repairError) {
        handleFirestoreError(repairError, OperationType.UPDATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateInventoryItem(
  previousItem: InventoryItem,
  input: InventoryFormInput,
  options?: {
    categories?: DeviceCategoryDefinition[];
    categorySchema?: CategorySchemaConfig | null;
  },
): Promise<void> {
  const clean = sanitizeInventoryInput({
    ...input,
    lokasiBarang:
      input.lokasiBarang !== undefined
        ? input.lokasiBarang
        : (previousItem.lokasiBarang ?? ''),
    allowedForUserMovement:
      input.allowedForUserMovement ?? Boolean(previousItem.allowedForUserMovement),
  });
  const idRadioRequired = options?.categorySchema
    ? Boolean(
        options.categorySchema.standardFields.idRadio.enabled &&
          options.categorySchema.standardFields.idRadio.required,
      )
    : requiresIdRadioForCategory(
        {
          namaBarang: clean.namaBarang,
          modelBarang: clean.modelBarang,
          qrcode: clean.qrcode,
        },
        options?.categories,
      );
  if (idRadioRequired && !clean.idRadio) {
    throw new Error('ID Radio wajib diisi untuk perangkat Radio HT / Radio RIG.');
  }
  const docs = await fetchInventoryDocsForValidation(previousItem.ownerId);
  assertUniqueSerialFromDocs(docs, clean.snBarang, previousItem.id);
  if (clean.idRadio) {
    assertUniqueRadioIdFromDocs(docs, clean.idRadio, previousItem.id);
  }
  if (clean.ipAddress) {
    assertUniqueIpFromDocs(docs, clean.ipAddress, previousItem.id);
  }
  if (clean.noSimCard) {
    assertUniqueSimFromDocs(docs, clean.noSimCard, previousItem.id);
  }

  const schemaKodeEnabled = options?.categorySchema
    ? options.categorySchema.standardFields.kodeBarang.enabled
    : undefined;
  const kodePrefix =
    schemaKodeEnabled === false
      ? ''
      : resolveKodeBarangPrefix(
          {
            namaBarang: clean.namaBarang,
            modelBarang: clean.modelBarang,
            qrcode: clean.qrcode,
          },
          options?.categories,
        ) ||
        (schemaKodeEnabled
          ? (options?.categorySchema?.standardFields.kodeBarang.prefixOverride?.trim().toUpperCase() ||
              'BRG')
          : '');
  if (kodePrefix) {
    const existingLockedCode = ((clean.kodeBarang || previousItem.kodeBarang) ?? '').trim();
    if (existingLockedCode) {
      clean.kodeBarang = existingLockedCode.slice(0, FIELD_LIMITS.kodeBarangMax);
    } else {
      const existingCodes = docs
        .filter((d) => d.id !== previousItem.id)
        .map((d) => String(d.data().kodeBarang ?? '').trim())
        .filter(Boolean);
      clean.kodeBarang = computeNextSequentialKodeBarang(
        kodePrefix,
        existingCodes,
      ).slice(0, FIELD_LIMITS.kodeBarangMax);
    }
  }

  const penggunaChanged =
    clean.pengguna !== (previousItem.pengguna || '').trim();
  const statusChanged = clean.statusBarang !== previousItem.statusBarang;
  const namaChanged = clean.namaBarang !== (previousItem.namaBarang || '').trim();
  const modelChanged = clean.modelBarang !== (previousItem.modelBarang || '').trim();
  const prevKodeBarang = (previousItem.kodeBarang || '').trim();
  const nextKodeBarang = (clean.kodeBarang || '').trim();
  const kodeBarangChanged = nextKodeBarang !== prevKodeBarang;
  const prevIpAddress = (previousItem.ipAddress || '').trim();
  const nextIpAddress = (clean.ipAddress || '').trim();
  const ipAddressChanged = nextIpAddress !== prevIpAddress;
  const prevNoSimCard = (previousItem.noSimCard || '').trim();
  const nextNoSimCard = (clean.noSimCard || '').trim();
  const noSimCardChanged = nextNoSimCard !== prevNoSimCard;
  const prevIdRadio = (previousItem.idRadio || '').trim();
  const nextIdRadio = (clean.idRadio || '').trim();
  const idRadioChanged = nextIdRadio !== prevIdRadio;
  const snChanged = clean.snBarang !== (previousItem.snBarang || '').trim();
  const jumlahChanged =
    clean.jumlahBarang !== (previousItem.jumlahBarang ?? 1);
  const minStokChanged = clean.minStok !== (previousItem.minStok ?? 1);
  const tanggalChanged = clean.tanggal !== (previousItem.tanggal || '').trim();
  const qrChanged = clean.qrcode !== (previousItem.qrcode || '').trim();
  const prevKeterangan = (previousItem.keterangan || '').trim();
  const nextKeterangan = (clean.keterangan || '').trim();
  const keteranganChanged = nextKeterangan !== prevKeterangan;
  const prevLokasiBarang = (previousItem.lokasiBarang || '').trim();
  const nextLokasiBarang = (clean.lokasiBarang || '').trim();
  const lokasiChanged = nextLokasiBarang !== prevLokasiBarang;
  const prevImages = getItemImages(previousItem);
  const nextImages = clean.gambarList ?? (clean.gambar ? [clean.gambar] : []);
  const gambarChanged =
    JSON.stringify(nextImages) !== JSON.stringify(prevImages);

  const summaryParts: string[] = [];
  if (statusChanged) {
    summaryParts.push(
      `Status: ${previousItem.statusBarang} → ${clean.statusBarang}`,
    );
  }
  if (keteranganChanged) {
    summaryParts.push(
      nextKeterangan
        ? `Keterangan: ${nextKeterangan}`
        : 'Keterangan dikosongkan',
    );
  }
  if (penggunaChanged) {
    summaryParts.push(
      `Pengguna: ${previousItem.pengguna || 'Kosong'} → ${clean.pengguna || 'Kosong'}`,
    );
  }
  if (jumlahChanged) {
    summaryParts.push(
      `Jumlah: ${previousItem.jumlahBarang ?? 1} → ${clean.jumlahBarang} unit`,
    );
  }
  if (minStokChanged) {
    summaryParts.push(
      `Min Stok: ${previousItem.minStok ?? 1} → ${clean.minStok} unit`,
    );
  }
  if (namaChanged) {
    summaryParts.push(`Nama diubah ke "${clean.namaBarang}"`);
  }
  if (modelChanged) {
    summaryParts.push(`Model diubah ke "${clean.modelBarang}"`);
  }
  if (kodeBarangChanged) {
    summaryParts.push(
      `Kode Barang: ${prevKodeBarang || 'Kosong'} → ${nextKodeBarang || 'Kosong'}`,
    );
  }
  if (ipAddressChanged) {
    summaryParts.push(
      `IP Address: ${prevIpAddress || 'Kosong'} → ${nextIpAddress || 'Kosong'}`,
    );
  }
  if (noSimCardChanged) {
    summaryParts.push(
      `Nomor SIM Card: ${prevNoSimCard || 'Kosong'} → ${nextNoSimCard || 'Kosong'}`,
    );
  }
  if (idRadioChanged) {
    summaryParts.push(
      `ID Radio: ${prevIdRadio || 'Kosong'} → ${nextIdRadio || 'Kosong'}`,
    );
  }
  if (snChanged) {
    summaryParts.push(`SN: ${previousItem.snBarang} → ${clean.snBarang}`);
  }
  if (tanggalChanged) {
    summaryParts.push(`Tanggal: ${previousItem.tanggal} → ${clean.tanggal}`);
  }
  if (qrChanged) {
    summaryParts.push('Kode QR diperbarui');
  }
  if (gambarChanged) {
    summaryParts.push(
      nextImages.length > 1
        ? `Foto barang diperbarui (${nextImages.length} foto)`
        : 'Foto barang diperbarui',
    );
  }
  const prevPenggantiAda = Boolean(previousItem.penggantiAda);
  const nextPenggantiAda = Boolean(clean.penggantiAda);
  const prevSnPengganti = (previousItem.snPengganti || '').trim();
  const nextSnPengganti = (clean.snPengganti || '').trim();
  const penggantiChanged =
    prevPenggantiAda !== nextPenggantiAda || prevSnPengganti !== nextSnPengganti;
  if (penggantiChanged) {
    if (nextPenggantiAda && nextSnPengganti) {
      summaryParts.push(`SN Pengganti: ${nextSnPengganti}`);
    } else if (!nextPenggantiAda && prevPenggantiAda) {
      summaryParts.push('Pengganti: Tidak Ada');
    }
  }

  if (lokasiChanged) {
    summaryParts.push(
      `Lokasi: ${prevLokasiBarang || 'Kosong'} → ${nextLokasiBarang || 'Kosong'}`,
    );
  }

  const clearCustomAttributes =
    input.customAttributes !== undefined &&
    !clean.customAttributes &&
    Boolean(previousItem.customAttributes && Object.keys(previousItem.customAttributes).length > 0);
  const customAttrsUpdate = clearCustomAttributes ? { customAttributes: null } : {};
  const clearedOptionalFieldsUpdate = {
    ...(previousItem.lokasiBarang && !clean.lokasiBarang ? { lokasiBarang: '' } : {}),
    ...(previousItem.snPengganti && !clean.snPengganti ? { snPengganti: '' } : {}),
  };

  if (summaryParts.length === 0) {
    await commitInventoryUpdateWithLegacyRepair({
      itemId: previousItem.id,
      previousItem,
      itemUpdates: {
        ...clean,
        ...clearedOptionalFieldsUpdate,
        ...customAttrsUpdate,
        updatedAt: serverTimestamp(),
      },
    });
    return;
  }

  const fieldChanged: HistoryFieldChanged =
    penggunaChanged && statusChanged
      ? 'keduanya'
      : penggunaChanged
        ? 'pengguna'
        : statusChanged
          ? 'statusBarang'
          : 'dataBarang';

  const actor = getCurrentActor();
  const actionTime = getLocalDateTimeString();
  const changeSummary = summaryParts.join(' · ').slice(0, 400);
  const lastActionLabel = (
    statusChanged
      ? `Ubah Status (${previousItem.statusBarang} → ${clean.statusBarang})`
      : penggunaChanged
        ? `Alih Pengguna (${clean.pengguna || 'Kosong'})`
        : summaryParts[0] || 'Pembaruan Data Barang'
  ).slice(0, 200);

  const historyId = generateSafeId('hist');
  const historyRef = doc(
    db,
    INVENTORY_COLLECTION,
    previousItem.id,
    HISTORY_SUBCOLLECTION,
    historyId,
  );
  const activityLogRef = doc(db, ACTIVITY_LOGS_COLLECTION, historyId);

  const itemUpdates: Record<string, unknown> = {
    ...clean,
    ...clearedOptionalFieldsUpdate,
    ...customAttrsUpdate,
    lastActionBy: actor.changedBy,
    lastActionByEmail: actor.changedByEmail,
    lastActionLabel,
    updatedAt: serverTimestamp(),
  };

  if (statusChanged) {
    itemUpdates.lastStatusChangedBy = actor.changedBy;
    itemUpdates.lastStatusChangedByEmail = actor.changedByEmail;
    itemUpdates.lastStatusChangedByUid = actor.changedByUid;
    itemUpdates.lastStatusChangedAt = actionTime;
  }

  const safeOwnerId =
    typeof previousItem.ownerId === 'string' &&
    previousItem.ownerId.trim().length > 0 &&
    previousItem.ownerId.length <= FIELD_LIMITS.ownerIdMax
      ? previousItem.ownerId
      : (auth.currentUser?.uid || '').trim();
  const extraWrites: Array<{
    ref: DocumentReference<DocumentData>;
    data: Record<string, unknown>;
    syncOwnerId?: boolean;
  }> = [
    {
      ref: historyRef,
      syncOwnerId: true,
      data: buildHistoryPayload({
        itemId: previousItem.id,
        ownerId: safeOwnerId,
        fieldChanged,
        previousPengguna: previousItem.pengguna || '',
        newPengguna: clean.pengguna,
        previousStatus: previousItem.statusBarang,
        newStatus: clean.statusBarang,
        changeSummary,
      }),
    },
    {
      ref: activityLogRef,
      syncOwnerId: true,
      data: buildActivityLogPayload({
        itemId: previousItem.id,
        ownerId: safeOwnerId,
        fieldChanged,
        previousPengguna: previousItem.pengguna || '',
        newPengguna: clean.pengguna,
        previousStatus: previousItem.statusBarang,
        newStatus: clean.statusBarang,
        changeSummary,
        itemName: clean.namaBarang,
        itemModel: clean.modelBarang,
        itemSn: clean.snBarang,
        isDeletedItem: false,
      }),
    },
  ];

  if (statusChanged) {
    const isCrit = isImportantStatus(clean.statusBarang);
    const notifId = generateSafeId('ntf');
    const notifRef = doc(db, NOTIFIKASI_COLLECTION, notifId);
    extraWrites.push({
      ref: notifRef,
      data: buildNotifikasiItemPayload({
        tipe: 'perubahan_status',
        judul: isCrit
          ? `Perhatian: Status ${clean.statusBarang}`
          : `Perubahan Status: ${clean.statusBarang}`,
        pesan: `Status barang "${clean.namaBarang}" (SN: ${clean.snBarang}) diubah dari "${previousItem.statusBarang}" menjadi "${clean.statusBarang}".`,
        level: isCrit ? 'kritis' : 'penting',
        itemId: previousItem.id,
        namaBarang: clean.namaBarang,
        kodeBarang: clean.kodeBarang,
        snBarang: clean.snBarang,
        statusSebelum: previousItem.statusBarang,
        statusSesudah: clean.statusBarang,
        isPenting: true,
      }),
    });
  }

  await commitInventoryUpdateWithLegacyRepair({
    itemId: previousItem.id,
    previousItem,
    itemUpdates,
    extraWrites,
  });
}

export async function setInventoryItemMovementPermission(
  itemId: string,
  allowed: boolean,
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Sesi akun tidak ditemukan. Silakan masuk ulang terlebih dahulu.');
  }
  await commitInventoryUpdateWithLegacyRepair({
    itemId,
    itemUpdates: {
      allowedForUserMovement: Boolean(allowed),
      updatedAt: serverTimestamp(),
    },
  });
}

export async function bulkSetInventoryItemsMovementPermission(
  itemIds: string[],
  allowed: boolean,
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Sesi akun tidak ditemukan. Silakan masuk ulang terlebih dahulu.');
  }
  const cleanIds = Array.from(new Set(itemIds.map((id) => id.trim()).filter(Boolean)));
  if (cleanIds.length === 0) return;

  const CHUNK_SIZE = 450;
  for (let i = 0; i < cleanIds.length; i += CHUNK_SIZE) {
    const chunk = cleanIds.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const id of chunk) {
      batch.update(doc(db, INVENTORY_COLLECTION, id), {
        allowedForUserMovement: Boolean(allowed),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await commitWithOfflineSupport(batch.commit());
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'permission-denied') {
        for (const id of chunk) {
          await commitInventoryUpdateWithLegacyRepair({
            itemId: id,
            itemUpdates: {
              allowedForUserMovement: Boolean(allowed),
              updatedAt: serverTimestamp(),
            },
          });
        }
        continue;
      }
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        INVENTORY_COLLECTION,
      );
    }
  }
}

export async function syncInventoryLocationFromMovement(
  previousItem: InventoryItem,
  nextLocation: string,
  options?: { previousLocation?: string },
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Sesi akun tidak ditemukan. Silakan masuk ulang terlebih dahulu.');
  }
  const cleanLokasi = nextLocation.trim().slice(
    0,
    FIELD_LIMITS.lokasiBarangMax,
  );
  const currentStoredLocation = (previousItem.lokasiBarang || '').trim();
  if (!cleanLokasi || cleanLokasi === currentStoredLocation) {
    return;
  }

  const prevLokasi = (
    options?.previousLocation?.trim() ||
    currentStoredLocation ||
    'Gudang Utama'
  ).slice(0, FIELD_LIMITS.lokasiBarangMax);
  const preservedPengguna = (previousItem.pengguna || '').trim();

  const actor = getCurrentActor();
  const historyId = generateSafeId('hist');
  const historyRef = doc(
    db,
    INVENTORY_COLLECTION,
    previousItem.id,
    HISTORY_SUBCOLLECTION,
    historyId,
  );
  const activityLogRef = doc(db, ACTIVITY_LOGS_COLLECTION, historyId);
  const changeSummary = (
    preservedPengguna
      ? `Mutasi Lokasi: ${prevLokasi} → ${cleanLokasi} · Pengguna tetap: ${preservedPengguna}`
      : `Mutasi Lokasi: ${prevLokasi} → ${cleanLokasi}`
  ).slice(0, 400);
  const lastActionLabel = `Mutasi Lokasi (${prevLokasi} → ${cleanLokasi})`.slice(0, 200);

  const safeOwnerId =
    typeof previousItem.ownerId === 'string' &&
    previousItem.ownerId.trim().length > 0 &&
    previousItem.ownerId.length <= FIELD_LIMITS.ownerIdMax
      ? previousItem.ownerId
      : (auth.currentUser?.uid || '').trim();
  await commitInventoryUpdateWithLegacyRepair({
    itemId: previousItem.id,
    previousItem,
    itemUpdates: {
      lokasiBarang: cleanLokasi,
      lastActionBy: actor.changedBy,
      lastActionByEmail: actor.changedByEmail,
      lastActionLabel,
      updatedAt: serverTimestamp(),
    },
    extraWrites: [
      {
        ref: historyRef,
        syncOwnerId: true,
        data: buildHistoryPayload({
          itemId: previousItem.id,
          ownerId: safeOwnerId,
          fieldChanged: 'dataBarang',
          previousPengguna: preservedPengguna,
          newPengguna: preservedPengguna,
          previousStatus: previousItem.statusBarang,
          newStatus: previousItem.statusBarang,
          changeSummary,
        }),
      },
      {
        ref: activityLogRef,
        syncOwnerId: true,
        data: buildActivityLogPayload({
          itemId: previousItem.id,
          ownerId: safeOwnerId,
          fieldChanged: 'dataBarang',
          previousPengguna: preservedPengguna,
          newPengguna: preservedPengguna,
          previousStatus: previousItem.statusBarang,
          newStatus: previousItem.statusBarang,
          changeSummary,
          itemName: previousItem.namaBarang,
          itemModel: previousItem.modelBarang,
          itemSn: previousItem.snBarang,
          isDeletedItem: false,
        }),
      },
    ],
  });
}

export async function quickUpdateInventoryStatus(
  previousItem: InventoryItem,
  statusBarang: InventoryStatus,
  pengguna: string,
  options?: {
    keterangan?: string;
    gambarList?: string[];
    penggantiAda?: boolean;
    snPengganti?: string;
  },
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Sesi akun tidak ditemukan. Silakan masuk ulang terlebih dahulu.');
  }
  const rawQuickStatus = (statusBarang ?? '')
    .trim()
    .slice(0, FIELD_LIMITS.statusNamaMax);
  const safeStatus: InventoryStatus = rawQuickStatus || 'Tersedia';
  const statusLower = safeStatus.toLowerCase();
  const isDigunakanOrPindah = statusLower.includes('digunakan');
  const isKembali = statusLower.includes('kembali');

  let safePengguna = toTitleCase(pengguna.trim()).slice(0, FIELD_LIMITS.penggunaMax);
  if (
    isKembali ||
    (isStatusTersediaOrStandby(safeStatus) &&
      safePengguna.toLowerCase() === 'barang standby')
  ) {
    safePengguna = '';
  }

  const hasGambarOption = options?.gambarList !== undefined;
  const normalizedImages = hasGambarOption
    ? getItemImages({
        gambar: options?.gambarList?.[0] ?? '',
        gambarList: options?.gambarList,
      })
        .filter((img) => img.length <= FIELD_LIMITS.gambarMax)
        .slice(0, FIELD_LIMITS.maxImagesPerItem)
    : [];
  const nextGambar = normalizedImages[0] ?? '';
  const prevImages = getItemImages(previousItem);
  const gambarChanged =
    hasGambarOption &&
    JSON.stringify(normalizedImages) !== JSON.stringify(prevImages);

  if (isDigunakanOrPindah) {
    if (!safePengguna) {
      throw new Error(`Nama pengguna wajib diisi untuk status barang "${safeStatus}".`);
    }
  }

  const clearKeterangan = shouldClearStatusDescription(safeStatus);
  const hasKeteranganOption = options?.keterangan !== undefined || clearKeterangan;
  const nextKeterangan = clearKeterangan
    ? ''
    : hasKeteranganOption
      ? toTitleCase((options?.keterangan ?? '').trim()).slice(0, FIELD_LIMITS.keteranganMax)
      : (previousItem.keterangan ?? '').trim();
  const keteranganChanged =
    hasKeteranganOption && nextKeterangan !== (previousItem.keterangan ?? '').trim();

  const clearPengganti = shouldClearStatusDescription(safeStatus);
  const hasPenggantiOption = options?.penggantiAda !== undefined || clearPengganti;
  const nextPenggantiAda = clearPengganti ? false : Boolean(options?.penggantiAda);
  const nextSnPengganti =
    clearPengganti || !nextPenggantiAda
      ? ''
      : (options?.snPengganti ?? '').trim().slice(0, FIELD_LIMITS.snBarangMax);
  const penggantiChanged =
    hasPenggantiOption &&
    (nextPenggantiAda !== Boolean(previousItem.penggantiAda) ||
      nextSnPengganti !== (previousItem.snPengganti || '').trim());

  const penggunaChanged = safePengguna !== (previousItem.pengguna || '').trim();
  const statusChanged = safeStatus !== previousItem.statusBarang;
  const shouldClearKode = false;
  const kodeChanged = false;

  if (
    !penggunaChanged &&
    !statusChanged &&
    !keteranganChanged &&
    !gambarChanged &&
    !penggantiChanged &&
    !kodeChanged
  ) {
    return;
  }

  const fieldChanged: HistoryFieldChanged =
    penggunaChanged && statusChanged
      ? 'keduanya'
      : penggunaChanged
        ? 'pengguna'
        : statusChanged
          ? 'statusBarang'
          : 'dataBarang';

  const summaryParts: string[] = [];
  if (statusChanged) {
    summaryParts.push(`Status: ${previousItem.statusBarang} → ${safeStatus}`);
  }
  if (keteranganChanged) {
    summaryParts.push(
      nextKeterangan
        ? `Keterangan: ${nextKeterangan}`
        : 'Keterangan dikosongkan',
    );
  }
  if (penggantiChanged) {
    if (nextPenggantiAda && nextSnPengganti) {
      summaryParts.push(`SN Pengganti: ${nextSnPengganti}`);
    } else if (!nextPenggantiAda && previousItem.penggantiAda) {
      summaryParts.push('Pengganti: Tidak Ada');
    }
  }
  if (penggunaChanged) {
    summaryParts.push(
      `Pengguna: ${previousItem.pengguna || 'Kosong'} → ${safePengguna || 'Kosong'}`,
    );
  }
  if (gambarChanged) {
    summaryParts.push(
      normalizedImages.length > 1
        ? `Foto barang diperbarui (${normalizedImages.length} foto)`
        : 'Foto barang diperbarui',
    );
  }
  const changeSummary = summaryParts.join(' · ').slice(0, 400);
  const lastActionLabel = (
    statusChanged
      ? `Ubah Status (${previousItem.statusBarang} → ${safeStatus})`
      : keteranganChanged
        ? `Perbarui Keterangan (${safeStatus})`
        : penggunaChanged
          ? `Alih Pengguna (${safePengguna || 'Kosong'})`
          : summaryParts[0] || `Perbarui Status (${safeStatus})`
  ).slice(0, 200);

  const actor = getCurrentActor();
  const actionTime = getLocalDateTimeString();

  const historyId = generateSafeId('hist');
  const historyRef = doc(
    db,
    INVENTORY_COLLECTION,
    previousItem.id,
    HISTORY_SUBCOLLECTION,
    historyId,
  );
  const activityLogRef = doc(db, ACTIVITY_LOGS_COLLECTION, historyId);
  const safeOwnerId =
    typeof previousItem.ownerId === 'string' &&
    previousItem.ownerId.trim().length > 0 &&
    previousItem.ownerId.length <= FIELD_LIMITS.ownerIdMax
      ? previousItem.ownerId
      : (auth.currentUser?.uid || '').trim();
  const safeJumlahBarang = Number.isFinite(Number(previousItem.jumlahBarang))
    ? Math.max(0, Math.round(Number(previousItem.jumlahBarang)))
    : 1;
  const safeMinStok = Number.isFinite(Number(previousItem.minStok))
    ? Math.max(0, Math.round(Number(previousItem.minStok)))
    : 1;

  const itemUpdates: Record<string, unknown> = {
    statusBarang: safeStatus,
    pengguna: safePengguna,
    jumlahBarang: safeJumlahBarang,
    minStok: safeMinStok,
    ...(hasKeteranganOption ? { keterangan: nextKeterangan } : {}),
    ...(hasGambarOption ? { gambar: nextGambar, gambarList: normalizedImages } : {}),
    ...(hasPenggantiOption
      ? {
          penggantiAda: nextPenggantiAda,
          snPengganti: nextSnPengganti,
        }
      : {}),
    lastActionBy: actor.changedBy,
    lastActionByEmail: actor.changedByEmail,
    lastActionLabel,
    updatedAt: serverTimestamp(),
  };

  if (statusChanged) {
    itemUpdates.lastStatusChangedBy = actor.changedBy;
    itemUpdates.lastStatusChangedByEmail = actor.changedByEmail;
    itemUpdates.lastStatusChangedByUid = actor.changedByUid;
    itemUpdates.lastStatusChangedAt = actionTime;
  }

  const extraWrites: Array<{
    ref: DocumentReference<DocumentData>;
    data: Record<string, unknown>;
    syncOwnerId?: boolean;
  }> = [
    {
      ref: historyRef,
      syncOwnerId: true,
      data: buildHistoryPayload({
        itemId: previousItem.id,
        ownerId: safeOwnerId,
        fieldChanged,
        previousPengguna: previousItem.pengguna || '',
        newPengguna: safePengguna,
        previousStatus: previousItem.statusBarang,
        newStatus: safeStatus,
        changeSummary,
      }),
    },
    {
      ref: activityLogRef,
      syncOwnerId: true,
      data: buildActivityLogPayload({
        itemId: previousItem.id,
        ownerId: safeOwnerId,
        fieldChanged,
        previousPengguna: previousItem.pengguna || '',
        newPengguna: safePengguna,
        previousStatus: previousItem.statusBarang,
        newStatus: safeStatus,
        changeSummary,
        itemName: previousItem.namaBarang,
        itemModel: previousItem.modelBarang,
        itemSn: previousItem.snBarang,
        isDeletedItem: false,
      }),
    },
  ];

  if (statusChanged) {
    const isCrit = isImportantStatus(safeStatus);
    const notifId = generateSafeId('ntf');
    const notifRef = doc(db, NOTIFIKASI_COLLECTION, notifId);
    extraWrites.push({
      ref: notifRef,
      data: buildNotifikasiItemPayload({
        tipe: 'perubahan_status',
        judul: isCrit
          ? `Perhatian: Status ${safeStatus}`
          : `Perubahan Status: ${safeStatus}`,
        pesan: `Status barang "${previousItem.namaBarang}" (SN: ${previousItem.snBarang}) diubah dari "${previousItem.statusBarang}" menjadi "${safeStatus}".`,
        level: isCrit ? 'kritis' : 'penting',
        itemId: previousItem.id,
        namaBarang: previousItem.namaBarang,
        kodeBarang: shouldClearKode ? '' : previousItem.kodeBarang,
        snBarang: previousItem.snBarang,
        statusSebelum: previousItem.statusBarang,
        statusSesudah: safeStatus,
        isPenting: true,
      }),
    });
  }

  await commitInventoryUpdateWithLegacyRepair({
    itemId: previousItem.id,
    previousItem,
    itemUpdates,
    extraWrites,
  });
}

export async function deleteInventoryItem(
  itemOrId: InventoryItem | string,
  ownerIdArg?: string,
): Promise<void> {
  const id = typeof itemOrId === 'string' ? itemOrId : itemOrId.id;
  const itemRef = doc(db, INVENTORY_COLLECTION, id);

  let itemSnapshot: InventoryItem | null =
    typeof itemOrId === 'string' ? null : itemOrId;

  if (!itemSnapshot) {
    try {
      const snap = await getDocOfflineAware(itemRef);
      if (snap.exists()) {
        const d = snap.data();
        itemSnapshot = {
          id: snap.id,
          ownerId: String(d.ownerId ?? ownerIdArg ?? ''),
          namaBarang: String(d.namaBarang ?? 'Aset Inventaris'),
          modelBarang: String(d.modelBarang ?? ''),
          ...(typeof d.kodeBarang === 'string' && d.kodeBarang.trim()
            ? { kodeBarang: d.kodeBarang.trim() }
            : {}),
          ...(typeof d.ipAddress === 'string' && d.ipAddress.trim()
            ? { ipAddress: d.ipAddress.trim() }
            : {}),
          ...(typeof d.noSimCard === 'string' && d.noSimCard.trim()
            ? { noSimCard: d.noSimCard.trim() }
            : {}),
          ...(typeof d.idRadio === 'string' && d.idRadio.trim()
            ? { idRadio: d.idRadio.trim() }
            : {}),
          snBarang: String(d.snBarang ?? snap.id),
          pengguna: String(d.pengguna ?? ''),
          ...(typeof d.lokasiBarang === 'string' && d.lokasiBarang.trim()
            ? { lokasiBarang: d.lokasiBarang.trim() }
            : {}),
          gambar: String(d.gambar ?? ''),
          qrcode: String(d.qrcode ?? ''),
          tanggal: String(d.tanggal ?? getLocalDateString()),
          statusBarang: String(d.statusBarang ?? 'Tersedia'),
          jumlahBarang: typeof d.jumlahBarang === 'number' ? d.jumlahBarang : 1,
          minStok: typeof d.minStok === 'number' ? d.minStok : 1,
          allowedForUserMovement: Boolean(d.allowedForUserMovement),
        };
      }
    } catch {
      // Fallback gracefully if metadata fetch fails
    }
  }

  const ownerId = (
    itemSnapshot?.ownerId ||
    ownerIdArg ||
    auth.currentUser?.uid ||
    'system'
  )
    .trim()
    .slice(0, FIELD_LIMITS.ownerIdMax);
  const historyQuery = query(
    collection(db, INVENTORY_COLLECTION, id, HISTORY_SUBCOLLECTION),
    where('itemId', '==', id),
  );

  const actor = getCurrentActor();
  const deleteLogId = generateSafeId('del');
  const activityLogRef = doc(db, ACTIVITY_LOGS_COLLECTION, deleteLogId);
  const itemName = itemSnapshot?.namaBarang || 'Aset Inventaris';
  const itemModel = itemSnapshot?.modelBarang || '';
  const itemSn = itemSnapshot?.snBarang || id;
  const previousStatus = itemSnapshot?.statusBarang || '';
  const previousPengguna = itemSnapshot?.pengguna || '';
  const summaryParts = [
    `Menghapus barang "${itemName}" (SN: ${itemSn})`,
    previousStatus ? `Status terakhir: ${previousStatus}` : '',
    previousPengguna ? `Pengguna terakhir: ${previousPengguna}` : '',
    `Dihapus oleh ${actor.changedBy}`,
  ].filter(Boolean);

  try {
    const historySnap = await getDocsOfflineAware(historyQuery);
    const CHUNK_SIZE = 400;
    const historyDocs = historySnap.docs;

    for (let i = 0; i < historyDocs.length; i += CHUNK_SIZE) {
      const slice = historyDocs.slice(i, i + CHUNK_SIZE);
      const isLastSlice = i + CHUNK_SIZE >= historyDocs.length;
      const batch = writeBatch(db);
      slice.forEach((docSnap) => {
        batch.delete(docSnap.ref);
      });
      if (isLastSlice) {
        batch.set(
          activityLogRef,
          buildActivityLogPayload({
            itemId: id,
            ownerId,
            fieldChanged: 'dihapus',
            previousPengguna,
            newPengguna: '',
            previousStatus,
            newStatus: 'Dihapus',
            changeSummary: summaryParts.join(' · '),
            itemName,
            itemModel,
            itemSn,
            isDeletedItem: true,
          }),
        );
        batch.delete(itemRef);
      }
      await commitWithOfflineSupport(batch.commit());
    }

    if (historyDocs.length === 0) {
      const batch = writeBatch(db);
      batch.set(
        activityLogRef,
        buildActivityLogPayload({
          itemId: id,
          ownerId,
          fieldChanged: 'dihapus',
          previousPengguna,
          newPengguna: '',
          previousStatus,
          newStatus: 'Dihapus',
          changeSummary: summaryParts.join(' · '),
          itemName,
          itemModel,
          itemSn,
          isDeletedItem: true,
        }),
      );
      batch.delete(itemRef);
      await commitWithOfflineSupport(batch.commit());
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${INVENTORY_COLLECTION}/${id}`,
    );
  }
}

function parseHistoryDoc(
  id: string,
  d: Record<string, unknown>,
  fallbackItemId: string,
  fallbackOwnerId: string,
): InventoryHistoryEntry {
  const rawPrevStatus = String(d.previousStatus ?? '')
    .trim()
    .slice(0, FIELD_LIMITS.statusNamaMax);
  const prevStatus: '' | InventoryStatus = rawPrevStatus;
  const rawNextStatus = String(d.newStatus ?? '')
    .trim()
    .slice(0, FIELD_LIMITS.statusNamaMax);
  const nextStatus: InventoryStatus = rawNextStatus || 'Tersedia';
  const fieldChanged: HistoryFieldChanged =
    d.fieldChanged === 'pengguna' ||
    d.fieldChanged === 'statusBarang' ||
    d.fieldChanged === 'keduanya' ||
    d.fieldChanged === 'dibuat' ||
    d.fieldChanged === 'dataBarang' ||
    d.fieldChanged === 'dihapus'
      ? d.fieldChanged
      : 'dibuat';

  return {
    id,
    itemId: String(d.itemId ?? fallbackItemId),
    ownerId: String(d.ownerId ?? fallbackOwnerId),
    changedBy: String(d.changedBy ?? ''),
    changedByEmail: String(d.changedByEmail ?? ''),
    changedByUid: d.changedByUid ? String(d.changedByUid) : undefined,
    tanggal: String(d.tanggal ?? ''),
    fieldChanged,
    previousPengguna: String(d.previousPengguna ?? ''),
    newPengguna: String(d.newPengguna ?? ''),
    previousStatus: prevStatus,
    newStatus: nextStatus,
    changeSummary: d.changeSummary ? String(d.changeSummary) : undefined,
    itemName: d.itemName ? String(d.itemName) : undefined,
    itemModel: d.itemModel ? String(d.itemModel) : undefined,
    itemSn: d.itemSn ? String(d.itemSn) : undefined,
    isDeletedItem:
      typeof d.isDeletedItem === 'boolean'
        ? d.isDeletedItem
        : fieldChanged === 'dihapus',
    createdAt: (d.createdAt as InventoryHistoryEntry['createdAt']) ?? null,
  };
}

export function subscribeToItemHistory(
  itemId: string,
  ownerId: string,
  onData: (entries: InventoryHistoryEntry[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!auth.currentUser || !itemId) {
    onData([]);
    return () => {};
  }

  const path = `${INVENTORY_COLLECTION}/${itemId}/${HISTORY_SUBCOLLECTION}`;
  const q = query(
    collection(db, INVENTORY_COLLECTION, itemId, HISTORY_SUBCOLLECTION),
    where('itemId', '==', itemId),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const entries: InventoryHistoryEntry[] = snapshot.docs.map((docSnap) =>
        parseHistoryDoc(
          docSnap.id,
          docSnap.data() as Record<string, unknown>,
          itemId,
          ownerId,
        ),
      );

      entries.sort((a, b) => {
        const msA = toTimestampMillis(a.createdAt);
        const msB = toTimestampMillis(b.createdAt);
        return msB - msA;
      });

      onData(entries);
    },
    (error) => {
      if (!auth.currentUser) return;
      logFirestoreError(error, OperationType.LIST, path);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
  );
}

function sortHistoryEntriesDesc(
  entries: InventoryHistoryEntry[],
): InventoryHistoryEntry[] {
  return [...entries].sort((a, b) => {
    const msA = toTimestampMillis(a.createdAt);
    const msB = toTimestampMillis(b.createdAt);
    if (msB !== msA) return msB - msA;
    return b.tanggal.localeCompare(a.tanggal);
  });
}

export function subscribeToActivityLogs(
  ownerId: string,
  _isAdmin: boolean,
  onData: (entries: InventoryHistoryEntry[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!auth.currentUser) {
    onData([]);
    return () => {};
  }

  const q = query(collection(db, ACTIVITY_LOGS_COLLECTION));

  return onSnapshot(
    q,
    (snapshot) => {
      const entries = snapshot.docs.map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        return parseHistoryDoc(
          docSnap.id,
          d,
          String(d.itemId ?? ''),
          String(d.ownerId ?? ownerId),
        );
      });
      onData(sortHistoryEntriesDesc(entries));
    },
    (error) => {
      if (!auth.currentUser) return;
      logFirestoreError(error, OperationType.LIST, ACTIVITY_LOGS_COLLECTION);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
  );
}

export async function fetchAllInventoryHistory(
  items: InventoryItem[],
  options?: { ownerId?: string; isAdmin?: boolean },
): Promise<InventoryHistoryEntry[]> {
  const currentUser = auth.currentUser;
  if (!currentUser || items.length === 0) {
    return [];
  }

  const activeUid = options?.ownerId || currentUser.uid || '';

  const activityLogsPromise: Promise<InventoryHistoryEntry[]> = (async () => {
    if (!auth.currentUser) return [];
    const q = query(collection(db, ACTIVITY_LOGS_COLLECTION));
    try {
      const snapshot = await getDocsOfflineAware(q);
      return snapshot.docs.map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        return parseHistoryDoc(
          docSnap.id,
          d,
          String(d.itemId ?? ''),
          String(d.ownerId ?? activeUid),
        );
      });
    } catch {
      return [];
    }
  })();

  const perItemPromise: Promise<InventoryHistoryEntry[][]> = Promise.all(
    items.map(async (item) => {
      if (!auth.currentUser) return [];
      const path = `${INVENTORY_COLLECTION}/${item.id}/${HISTORY_SUBCOLLECTION}`;
      const q = query(
        collection(db, INVENTORY_COLLECTION, item.id, HISTORY_SUBCOLLECTION),
        where('itemId', '==', item.id),
      );
      try {
        const snapshot = await getDocsOfflineAware(q);
        return snapshot.docs.map((docSnap) =>
          parseHistoryDoc(
            docSnap.id,
            docSnap.data() as Record<string, unknown>,
            item.id,
            item.ownerId,
          ),
        );
      } catch (error) {
        const code =
          error && typeof error === 'object' && 'code' in error
            ? String((error as { code?: unknown }).code)
            : '';
        if (isOfflineMode() || !auth.currentUser || code === 'not-found') {
          return [];
        }
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }),
  );

  const [activityLogs, perItemResults] = await Promise.all([
    activityLogsPromise,
    perItemPromise,
  ]);

  const deduped = new Map<string, InventoryHistoryEntry>();
  for (const entry of perItemResults.flat()) {
    deduped.set(entry.id, entry);
  }
  for (const logEntry of activityLogs) {
    const existing = deduped.get(logEntry.id);
    if (existing) {
      deduped.set(logEntry.id, {
        ...existing,
        ...logEntry,
        createdAt: logEntry.createdAt ?? existing.createdAt,
      });
    } else {
      deduped.set(logEntry.id, logEntry);
    }
  }

  return sortHistoryEntriesDesc(Array.from(deduped.values()));
}

export async function seedSampleInventory(ownerId: string): Promise<void> {
  const today = getLocalDateString();
  const samples: InventoryFormInput[] = [
    {
      namaBarang: 'Laptop Kerja Aurora 14',
      modelBarang: 'Aurora Book Pro 14 M3',
      snBarang: 'SN-AUR-2026-0041',
      pengguna: 'Rijal Pratama (Desain Produk)',
      gambar: PRESET_ASSET_IMAGES[0]?.src ?? '',
      qrcode: 'INV|SN-AUR-2026-0041|AURORA-14',
      tanggal: today,
      statusBarang: 'Digunakan',
      jumlahBarang: 5,
      minStok: 2,
    },
    {
      namaBarang: 'Monitor Studio 27"',
      modelBarang: 'Dell UltraSharp U2723QE',
      snBarang: 'SN-DLU-2026-1182',
      pengguna: 'Nadia Kusuma (Teknik)',
      gambar: PRESET_ASSET_IMAGES[1]?.src ?? '',
      qrcode: 'INV|SN-DLU-2026-1182|U2723QE',
      tanggal: today,
      statusBarang: 'Digunakan',
      jumlahBarang: 10,
      minStok: 3,
    },
    {
      namaBarang: 'Kamera Dokumentasi Mirrorless',
      modelBarang: 'Fujifilm X-T4 XF35mm',
      snBarang: 'SN-FJX-2025-0914',
      pengguna: 'Gudang Media',
      gambar: PRESET_ASSET_IMAGES[2]?.src ?? '',
      qrcode: 'INV|SN-FJX-2025-0914|FUJI-XT4',
      tanggal: '2026-10-28',
      statusBarang: 'Tersedia',
      jumlahBarang: 3,
      minStok: 1,
    },
    {
      namaBarang: 'Access Point & Router Kantor',
      modelBarang: 'Axiom AP-720 Enterprise',
      snBarang: 'SN-AXM-2025-3307',
      pengguna: 'Tim Infrastruktur IT',
      gambar: PRESET_ASSET_IMAGES[3]?.src ?? '',
      qrcode: 'INV|SN-AXM-2025-3307|AXM-720',
      tanggal: '2026-10-14',
      statusBarang: 'Perbaikan',
      jumlahBarang: 2,
      minStok: 2,
    },
  ];

  // Query existing items to prevent duplicate sample seeding
  const existingSnSet = new Set<string>();
  try {
    const q = query(collection(db, INVENTORY_COLLECTION));
    const existingSnap = await getDocsOfflineAware(q);
    existingSnap.docs.forEach((d) => {
      const sn = String(d.data().snBarang ?? '').trim().toLowerCase();
      if (sn) existingSnSet.add(sn);
    });
  } catch (err) {
    console.warn('Gagal memverifikasi duplikat data contoh:', err);
  }

  const missingSamples = samples.filter(
    (s) => !existingSnSet.has(s.snBarang.trim().toLowerCase()),
  );

  if (missingSamples.length === 0) {
    return;
  }

  const safeOwnerId = (auth.currentUser?.uid || ownerId || '').trim().slice(0, FIELD_LIMITS.ownerIdMax);
  const actor = getCurrentActor();
  const actionTime = getLocalDateTimeString();

  const batch = writeBatch(db);
  for (let i = 0; i < missingSamples.length; i++) {
    const id = generateSafeId(`sample${i + 1}`);
    const histId = generateSafeId(`hist${i + 1}`);
    const clean = sanitizeInventoryInput(missingSamples[i]);
    const ref = doc(db, INVENTORY_COLLECTION, id);
    const histRef = doc(
      db,
      INVENTORY_COLLECTION,
      id,
      HISTORY_SUBCOLLECTION,
      histId,
    );
    const activityLogRef = doc(db, ACTIVITY_LOGS_COLLECTION, histId);

    batch.set(ref, {
      ownerId: safeOwnerId,
      ...clean,
      lastStatusChangedBy: actor.changedBy,
      lastStatusChangedByEmail: actor.changedByEmail,
      lastStatusChangedByUid: actor.changedByUid,
      lastStatusChangedAt: actionTime,
      lastActionBy: actor.changedBy,
      lastActionByEmail: actor.changedByEmail,
      lastActionLabel: `Pencatatan Awal (${clean.statusBarang})`.slice(0, 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(
      histRef,
      buildHistoryPayload({
        itemId: id,
        ownerId: safeOwnerId,
        fieldChanged: 'dibuat',
        previousPengguna: '',
        newPengguna: clean.pengguna,
        previousStatus: '',
        newStatus: clean.statusBarang,
        changeSummary: `Pencatatan awal (${clean.statusBarang})`,
      }),
    );
    batch.set(
      activityLogRef,
      buildActivityLogPayload({
        itemId: id,
        ownerId: safeOwnerId,
        fieldChanged: 'dibuat',
        previousPengguna: '',
        newPengguna: clean.pengguna,
        previousStatus: '',
        newStatus: clean.statusBarang,
        changeSummary: `Pencatatan awal (${clean.statusBarang})`,
        itemName: clean.namaBarang,
        itemModel: clean.modelBarang,
        itemSn: clean.snBarang,
        isDeletedItem: false,
      }),
    );
  }

  try {
    await commitWithOfflineSupport(batch.commit());
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, INVENTORY_COLLECTION);
  }
}

export async function cleanupDuplicateInventoryItems(
  ownerId?: string,
): Promise<{ removedCount: number }> {
  const q = ownerId
    ? query(
        collection(db, INVENTORY_COLLECTION),
        where('ownerId', '==', ownerId),
      )
    : query(collection(db, INVENTORY_COLLECTION));

  let snapshot;
  try {
    snapshot = await getDocsOfflineAware(q);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, INVENTORY_COLLECTION);
  }

  const seenSnMap = new Map<string, { id: string; seconds: number }>();
  const duplicateIdsToDelete: string[] = [];

  for (const docSnap of snapshot.docs) {
    const d = docSnap.data();
    const snKey = String(d.snBarang ?? '').trim().toLowerCase();
    if (!snKey) continue;

    const docSeconds =
      (d.updatedAt as { seconds?: number })?.seconds ??
      (d.createdAt as { seconds?: number })?.seconds ??
      0;

    const existing = seenSnMap.get(snKey);
    if (!existing) {
      seenSnMap.set(snKey, { id: docSnap.id, seconds: docSeconds });
    } else {
      // Duplicate found! Keep the newer one, mark older for deletion
      if (docSeconds > existing.seconds) {
        duplicateIdsToDelete.push(existing.id);
        seenSnMap.set(snKey, { id: docSnap.id, seconds: docSeconds });
      } else {
        duplicateIdsToDelete.push(docSnap.id);
      }
    }
  }

  if (duplicateIdsToDelete.length === 0) {
    return { removedCount: 0 };
  }

  const batchSize = 400;
  for (let i = 0; i < duplicateIdsToDelete.length; i += batchSize) {
    const batch = writeBatch(db);
    const chunk = duplicateIdsToDelete.slice(i, i + batchSize);
    for (const id of chunk) {
      batch.delete(doc(db, INVENTORY_COLLECTION, id));
    }
    try {
      await commitWithOfflineSupport(batch.commit());
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, INVENTORY_COLLECTION);
    }
  }

  return { removedCount: duplicateIdsToDelete.length };
}

export async function createDatabaseBackup(
  items: InventoryItem[],
): Promise<InventoryBackupPayload> {
  const current = auth.currentUser;
  const historyEntries = await fetchAllInventoryHistory(items, {
    ownerId: current?.uid,
    isAdmin: isCurrentUserPrimaryAdmin(),
  });

  const backupItems: InventoryBackupItem[] = items.map((item) => ({
    id: item.id,
    ownerId: item.ownerId,
    namaBarang: item.namaBarang,
    modelBarang: item.modelBarang,
    ...(item.kodeBarang ? { kodeBarang: item.kodeBarang } : {}),
    ...(item.ipAddress ? { ipAddress: item.ipAddress } : {}),
    ...(item.noSimCard ? { noSimCard: item.noSimCard } : {}),
    ...(item.idRadio ? { idRadio: item.idRadio } : {}),
    snBarang: item.snBarang,
    pengguna: item.pengguna,
    ...(item.lokasiBarang ? { lokasiBarang: item.lokasiBarang } : {}),
    gambar: item.gambar,
    gambarList: getItemImages(item),
    qrcode: item.qrcode,
    tanggal: item.tanggal,
    statusBarang: item.statusBarang,
    ...(!shouldClearStatusDescription(item.statusBarang) && item.keterangan
      ? { keterangan: item.keterangan }
      : {}),
    ...(!shouldClearStatusDescription(item.statusBarang) &&
    (item.penggantiAda || item.snPengganti)
      ? {
          penggantiAda: Boolean(item.penggantiAda || item.snPengganti),
          ...(item.snPengganti ? { snPengganti: item.snPengganti } : {}),
        }
      : {}),
    jumlahBarang: item.jumlahBarang,
    minStok: item.minStok,
    allowedForUserMovement: Boolean(item.allowedForUserMovement),
    ...(item.customAttributes ? { customAttributes: item.customAttributes } : {}),
    lastStatusChangedBy: item.lastStatusChangedBy,
    lastStatusChangedByEmail: item.lastStatusChangedByEmail,
    lastStatusChangedByUid: item.lastStatusChangedByUid,
    lastStatusChangedAt: item.lastStatusChangedAt,
    lastActionBy: item.lastActionBy,
    lastActionByEmail: item.lastActionByEmail,
    lastActionLabel: item.lastActionLabel,
  }));

  const backupHistory: InventoryBackupHistory[] = historyEntries.map((entry) => ({
    id: entry.id,
    itemId: entry.itemId,
    changedBy: entry.changedBy,
    changedByEmail: entry.changedByEmail,
    changedByUid: entry.changedByUid,
    tanggal: entry.tanggal,
    fieldChanged: entry.fieldChanged,
    previousPengguna: entry.previousPengguna,
    newPengguna: entry.newPengguna,
    previousStatus: entry.previousStatus,
    newStatus: entry.newStatus,
    changeSummary: entry.changeSummary,
  }));

  return {
    format: 'inventa-backup-v1',
    exportedAt: new Date().toISOString(),
    exportedBy: {
      uid: current?.uid ?? '',
      email: current?.email ?? '',
      displayName: current?.displayName || current?.email || 'Administrator',
    },
    stats: {
      totalItems: backupItems.length,
      totalHistory: backupHistory.length,
    },
    items: backupItems,
    history: backupHistory,
  };
}

export function parseBackupFile(rawJson: string): InventoryBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('File backup tidak valid. Pastikan file berformat JSON yang benar.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Struktur file backup tidak dikenali.');
  }

  const obj = parsed as Record<string, unknown>;
  const rawItems = Array.isArray(obj.items) ? obj.items : null;
  if (!rawItems) {
    throw new Error('File backup tidak memiliki daftar "items" yang valid.');
  }

  const validFieldChanged = new Set<HistoryFieldChanged>([
    'pengguna',
    'statusBarang',
    'keduanya',
    'dibuat',
    'dataBarang',
    'dihapus',
  ]);

  const items: InventoryBackupItem[] = rawItems.map((raw, idx) => {
    if (!raw || typeof raw !== 'object') {
      throw new Error(`Data barang pada baris ke-${idx + 1} tidak valid.`);
    }
    const r = raw as Record<string, unknown>;
    const namaBarang = String(r.namaBarang ?? r.nama_barang ?? '')
      .trim()
      .slice(0, FIELD_LIMITS.namaBarangMax);
    const modelBarang = String(r.modelBarang ?? r.model_barang ?? '')
      .trim()
      .slice(0, FIELD_LIMITS.modelBarangMax);
    const snBarang = String(r.snBarang ?? r.sn_barang ?? '')
      .trim()
      .slice(0, FIELD_LIMITS.snBarangMax);

    if (!namaBarang || !modelBarang || !snBarang) {
      throw new Error(
        `Barang pada baris ke-${idx + 1} tidak lengkap (Nama, Model, dan SN wajib ada).`,
      );
    }

    const rawGambar = String(r.gambar ?? '').trim();
    const safeGambar =
      rawGambar.length <= FIELD_LIMITS.gambarMax ? rawGambar : '';
    const rawGambarList = Array.isArray(r.gambarList)
      ? r.gambarList
          .map((g) => String(g ?? '').trim())
          .filter((g) => g.length > 0 && g.length <= FIELD_LIMITS.gambarMax)
          .slice(0, FIELD_LIMITS.maxImagesPerItem)
      : undefined;
    const rawQr = String(r.qrcode ?? `INV-${snBarang}`).trim();
    const qrcode = (rawQr || `INV-${snBarang}`).slice(0, FIELD_LIMITS.qrcodeMax);
    const rawTanggal = String(r.tanggal ?? '').trim();
    const tanggal = FIELD_LIMITS.tanggalPattern.test(rawTanggal)
      ? rawTanggal
      : getLocalDateString();
    const rawStatus = String(r.statusBarang ?? r.status_barang ?? 'Tersedia')
      .trim()
      .slice(0, FIELD_LIMITS.statusNamaMax);
    const statusBarang: InventoryStatus = rawStatus || 'Tersedia';

    const rawKodeBarang = String(r.kodeBarang ?? r.kode_barang ?? '')
      .trim()
      .slice(0, FIELD_LIMITS.kodeBarangMax);
    const rawIpAddress = String(r.ipAddress ?? r.ip_address ?? '')
      .trim()
      .slice(0, FIELD_LIMITS.ipAddressMax);
    const rawNoSimCard = String(r.noSimCard ?? r.no_sim_card ?? '')
      .trim()
      .slice(0, FIELD_LIMITS.noSimCardMax);
    const rawIdRadio = String(r.idRadio ?? r.id_radio ?? '')
      .trim()
      .slice(0, FIELD_LIMITS.idRadioMax);

    return {
      id: r.id ? String(r.id) : undefined,
      ownerId: r.ownerId ? String(r.ownerId) : undefined,
      namaBarang,
      modelBarang,
      ...(rawKodeBarang ? { kodeBarang: rawKodeBarang } : {}),
      ...(rawIpAddress ? { ipAddress: rawIpAddress } : {}),
      ...(rawNoSimCard ? { noSimCard: rawNoSimCard } : {}),
      ...(rawIdRadio ? { idRadio: rawIdRadio } : {}),
      snBarang,
      pengguna: String(r.pengguna ?? '')
        .trim()
        .slice(0, FIELD_LIMITS.penggunaMax),
      ...(typeof r.lokasiBarang === 'string' && r.lokasiBarang.trim()
        ? {
            lokasiBarang: r.lokasiBarang
              .trim()
              .slice(0, FIELD_LIMITS.lokasiBarangMax),
          }
        : {}),
      gambar: safeGambar,
      ...(rawGambarList && rawGambarList.length > 0
        ? { gambarList: rawGambarList }
        : {}),
      qrcode,
      tanggal,
      statusBarang,
      ...(!shouldClearStatusDescription(statusBarang) &&
      typeof r.keterangan === 'string' &&
      r.keterangan.trim()
        ? { keterangan: r.keterangan.trim().slice(0, FIELD_LIMITS.keteranganMax) }
        : {}),
      ...(!shouldClearStatusDescription(statusBarang) &&
      (typeof r.penggantiAda === 'boolean' ||
        (typeof r.snPengganti === 'string' && r.snPengganti.trim()))
        ? {
            penggantiAda: Boolean(
              r.penggantiAda ||
                (typeof r.snPengganti === 'string' && r.snPengganti.trim()),
            ),
            ...(typeof r.snPengganti === 'string' && r.snPengganti.trim()
              ? { snPengganti: r.snPengganti.trim().slice(0, FIELD_LIMITS.snBarangMax) }
              : {}),
          }
        : {}),
      jumlahBarang: typeof r.jumlahBarang === 'number' ? r.jumlahBarang : undefined,
      minStok: typeof r.minStok === 'number' ? r.minStok : undefined,
      allowedForUserMovement:
        typeof r.allowedForUserMovement === 'boolean'
          ? r.allowedForUserMovement
          : undefined,
      ...(sanitizeCustomAttributesMap(r.customAttributes)
        ? { customAttributes: sanitizeCustomAttributesMap(r.customAttributes) }
        : {}),
      lastStatusChangedBy: r.lastStatusChangedBy
        ? String(r.lastStatusChangedBy).slice(0, FIELD_LIMITS.changedByMax)
        : undefined,
      lastStatusChangedByEmail: r.lastStatusChangedByEmail
        ? String(r.lastStatusChangedByEmail).slice(0, FIELD_LIMITS.changedByMax)
        : undefined,
      lastStatusChangedByUid: r.lastStatusChangedByUid
        ? String(r.lastStatusChangedByUid).slice(0, FIELD_LIMITS.ownerIdMax)
        : undefined,
      lastStatusChangedAt: r.lastStatusChangedAt
        ? String(r.lastStatusChangedAt).slice(0, 40)
        : undefined,
      lastActionBy: r.lastActionBy
        ? String(r.lastActionBy).slice(0, FIELD_LIMITS.changedByMax)
        : undefined,
      lastActionByEmail: r.lastActionByEmail
        ? String(r.lastActionByEmail).slice(0, FIELD_LIMITS.changedByMax)
        : undefined,
      lastActionLabel: r.lastActionLabel
        ? String(r.lastActionLabel).slice(0, 200)
        : undefined,
    };
  });

  const rawHistory = Array.isArray(obj.history) ? obj.history : [];
  const history: InventoryBackupHistory[] = [];
  for (const raw of rawHistory) {
    if (!raw || typeof raw !== 'object') continue;
    const h = raw as Record<string, unknown>;
    const itemId = String(h.itemId ?? h.barang_id ?? '').trim();
    if (!itemId) continue;

    const rawTanggal = String(h.tanggal ?? '').trim();
    const dateOnlyMatch = /^(\d{4}-\d{2}-\d{2})/.exec(rawTanggal);
    const tanggal = dateOnlyMatch ? dateOnlyMatch[1] : getLocalDateString();
    const rawFc = String(h.fieldChanged ?? 'dibuat') as HistoryFieldChanged;
    const fieldChanged: HistoryFieldChanged = validFieldChanged.has(rawFc)
      ? rawFc
      : 'dibuat';
    const prevSt = String(h.previousStatus ?? '')
      .trim()
      .slice(0, FIELD_LIMITS.statusNamaMax);
    const previousStatus: '' | InventoryStatus = prevSt;
    const nextSt = String(h.newStatus ?? 'Tersedia')
      .trim()
      .slice(0, FIELD_LIMITS.statusNamaMax);
    const newStatus: InventoryStatus = nextSt || 'Tersedia';

    history.push({
      id: h.id ? String(h.id) : undefined,
      itemId,
      changedBy: (String(h.changedBy ?? '').trim() || 'Backup Restore').slice(
        0,
        FIELD_LIMITS.changedByMax,
      ),
      changedByEmail: String(h.changedByEmail ?? '')
        .trim()
        .slice(0, FIELD_LIMITS.changedByMax),
      changedByUid: h.changedByUid
        ? String(h.changedByUid).trim().slice(0, FIELD_LIMITS.ownerIdMax)
        : undefined,
      tanggal,
      fieldChanged,
      previousPengguna: String(h.previousPengguna ?? '')
        .trim()
        .slice(0, FIELD_LIMITS.penggunaMax),
      newPengguna: String(h.newPengguna ?? '')
        .trim()
        .slice(0, FIELD_LIMITS.penggunaMax),
      previousStatus,
      newStatus,
      changeSummary: h.changeSummary
        ? String(h.changeSummary).trim().slice(0, 400)
        : undefined,
    });
  }

  const exportedByRaw =
    obj.exportedBy && typeof obj.exportedBy === 'object'
      ? (obj.exportedBy as Record<string, unknown>)
      : {};

  return {
    format: 'inventa-backup-v1',
    exportedAt: String(obj.exportedAt ?? new Date().toISOString()),
    exportedBy: {
      uid: String(exportedByRaw.uid ?? ''),
      email: String(exportedByRaw.email ?? ''),
      displayName: String(exportedByRaw.displayName ?? 'Tidak diketahui'),
    },
    stats: {
      totalItems: items.length,
      totalHistory: history.length,
    },
    items,
    history,
  };
}

export async function formatInventoryDatabase(
  items: InventoryItem[],
  options?: { deleteUsersAndAdmins?: boolean },
): Promise<{ deletedItems: number; deletedHistory: number; deletedUsers: number }> {
  const actor = getCurrentActor();
  const isPrimaryAdminActor = isCurrentUserPrimaryAdmin();
  const deleteRefs: DocumentReference[] = [];
  const primaryOnlyDeleteRefs: DocumentReference[] = [];
  const auditLogOps: Array<{ ref: DocumentReference; data: Record<string, unknown> }> = [];
  let deletedHistory = 0;
  let deletedUsers = 0;
  const shouldDeleteUsersAndAdmins = options?.deleteUsersAndAdmins !== false;

  for (const item of items) {
    const historyPath = `${INVENTORY_COLLECTION}/${item.id}/${HISTORY_SUBCOLLECTION}`;
    const historyQuery = query(
      collection(db, INVENTORY_COLLECTION, item.id, HISTORY_SUBCOLLECTION),
      where('itemId', '==', item.id),
    );
    try {
      const snap = await getDocsOfflineAware(historyQuery);
      snap.docs.forEach((docSnap) => {
        deleteRefs.push(docSnap.ref);
        deletedHistory += 1;
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, historyPath);
    }

    const delLogRef = doc(db, ACTIVITY_LOGS_COLLECTION, generateSafeId('del'));
    const summaryParts = [
      `Menghapus barang "${item.namaBarang}" (SN: ${item.snBarang}) via format database`,
      item.statusBarang ? `Status terakhir: ${item.statusBarang}` : '',
      item.pengguna ? `Pengguna terakhir: ${item.pengguna}` : '',
      `Dihapus oleh ${actor.changedBy}`,
    ].filter(Boolean);

    auditLogOps.push({
      ref: delLogRef,
      data: buildActivityLogPayload({
        itemId: item.id,
        ownerId: item.ownerId,
        fieldChanged: 'dihapus',
        previousPengguna: item.pengguna || '',
        newPengguna: '',
        previousStatus: item.statusBarang || '',
        newStatus: 'Dihapus',
        changeSummary: summaryParts.join(' · '),
        itemName: item.namaBarang,
        itemModel: item.modelBarang || '',
        itemSn: item.snBarang || item.id,
        isDeletedItem: true,
      }),
    });

    deleteRefs.push(doc(db, INVENTORY_COLLECTION, item.id));
  }

  // Delete all item movements (pergerakan barang)
  try {
    const itemMovementsSnap = await getDocsOfflineAware(query(collection(db, ITEM_MOVEMENTS_COLLECTION)));
    itemMovementsSnap.docs.forEach((docSnap) => {
      deleteRefs.push(docSnap.ref);
    });
  } catch (error) {
    console.warn('Gagal membersihkan itemMovements saat format database:', error);
  }

  // Delete all activity logs (requires Primary Admin / bootstrapped admin in Firestore rules)
  if (isPrimaryAdminActor) {
    try {
      const activityLogsSnap = await getDocsOfflineAware(query(collection(db, ACTIVITY_LOGS_COLLECTION)));
      activityLogsSnap.docs.forEach((docSnap) => {
        primaryOnlyDeleteRefs.push(docSnap.ref);
      });
    } catch (error) {
      console.warn('Gagal membersihkan activity_logs saat format database:', error);
    }
  }

  // Also delete all category definitions (kategori barang)
  try {
    const categoriesSnap = await getDocsOfflineAware(query(collection(db, CATEGORIES_COLLECTION)));
    categoriesSnap.docs.forEach((docSnap) => {
      deleteRefs.push(docSnap.ref);
    });
  } catch (error) {
    console.warn('Gagal membersihkan categories saat format database:', error);
  }

  if (shouldDeleteUsersAndAdmins) {
    // Delete registered users except Primary Admin (Admin Utama) and the currently signed-in admin
    const usersQuery = query(collection(db, USERS_COLLECTION));
    try {
      const usersSnap = await getDocsOfflineAware(usersQuery);
      usersSnap.docs.forEach((docSnap) => {
        const data = docSnap.data();
        const email = String(data.email ?? '').trim();
        const role = String(data.role ?? '').trim();
        const isPrimary = isEmailPrimaryAdmin(email);
        if (
          !isPrimary &&
          docSnap.id !== auth.currentUser?.uid &&
          (isPrimaryAdminActor || role !== 'admin')
        ) {
          deleteRefs.push(docSnap.ref);
          deletedUsers += 1;
        }
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, USERS_COLLECTION);
    }

    if (isPrimaryAdminActor) {
      // Delete user invites (requires Primary Admin privileges in Firestore rules)
      const invitesQuery = query(collection(db, USER_INVITES_COLLECTION));
      try {
        const invitesSnap = await getDocsOfflineAware(invitesQuery);
        invitesSnap.docs.forEach((docSnap) => {
          primaryOnlyDeleteRefs.push(docSnap.ref);
        });
      } catch (error) {
        console.warn('Gagal membersihkan user_invites saat format database:', error);
      }

      // Delete designated primary admins except root bootstrapped admins
      const primaryAdminsQuery = query(collection(db, PRIMARY_ADMINS_COLLECTION));
      try {
        const primarySnap = await getDocsOfflineAware(primaryAdminsQuery);
        primarySnap.docs.forEach((docSnap) => {
          const data = docSnap.data();
          const email = String(data.email ?? '').trim().toLowerCase();
          if (!isBootstrappedAdminEmail(email)) {
            primaryOnlyDeleteRefs.push(docSnap.ref);
          }
        });
      } catch (error) {
        console.warn('Gagal membersihkan primary_admins saat format database:', error);
      }
    }
  }

  const CHUNK_SIZE = 400;
  for (let i = 0; i < auditLogOps.length; i += CHUNK_SIZE) {
    const slice = auditLogOps.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    slice.forEach((op) => batch.set(op.ref, op.data));
    try {
      await commitWithOfflineSupport(batch.commit());
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, ACTIVITY_LOGS_COLLECTION);
    }
  }

  for (let i = 0; i < deleteRefs.length; i += CHUNK_SIZE) {
    const slice = deleteRefs.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    slice.forEach((ref) => batch.delete(ref));
    try {
      await commitWithOfflineSupport(batch.commit());
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, INVENTORY_COLLECTION);
    }
  }

  for (let i = 0; i < primaryOnlyDeleteRefs.length; i += CHUNK_SIZE) {
    const slice = primaryOnlyDeleteRefs.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    slice.forEach((ref) => batch.delete(ref));
    try {
      await commitWithOfflineSupport(batch.commit());
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, PRIMARY_ADMINS_COLLECTION);
    }
  }

  return {
    deletedItems: items.length,
    deletedHistory,
    deletedUsers,
  };
}

export async function resetAllInventoryHistory(
  items: InventoryItem[],
): Promise<{ deletedHistory: number; deletedActivityLogs: number }> {
  const currentUser = auth.currentUser;
  if (!currentUser || !isEmailPrimaryAdmin(currentUser.email)) {
    throw new Error('Hanya Admin Utama yang dapat mereset dan membersihkan riwayat perubahan.');
  }

  const deleteRefs: DocumentReference[] = [];
  let deletedHistory = 0;

  for (const item of items) {
    const historyPath = `${INVENTORY_COLLECTION}/${item.id}/${HISTORY_SUBCOLLECTION}`;
    const historyQuery = query(
      collection(db, INVENTORY_COLLECTION, item.id, HISTORY_SUBCOLLECTION),
      where('itemId', '==', item.id),
    );
    try {
      const snap = await getDocsOfflineAware(historyQuery);
      snap.docs.forEach((docSnap) => {
        deleteRefs.push(docSnap.ref);
        deletedHistory += 1;
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, historyPath);
    }
  }

  const activityLogsQuery = query(collection(db, ACTIVITY_LOGS_COLLECTION));
  let deletedActivityLogs = 0;
  try {
    const activitySnap = await getDocsOfflineAware(activityLogsQuery);
    activitySnap.docs.forEach((docSnap) => {
      deleteRefs.push(docSnap.ref);
      deletedActivityLogs += 1;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ACTIVITY_LOGS_COLLECTION);
  }

  const CHUNK_SIZE = 400;
  for (let i = 0; i < deleteRefs.length; i += CHUNK_SIZE) {
    const slice = deleteRefs.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    slice.forEach((ref) => batch.delete(ref));
    try {
      await commitWithOfflineSupport(batch.commit());
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, INVENTORY_COLLECTION);
    }
  }

  return {
    deletedHistory,
    deletedActivityLogs,
  };
}

export async function restoreInventoryDatabase(
  ownerId: string,
  backup: InventoryBackupPayload,
  existingItems: InventoryItem[],
  mode: RestoreMode,
): Promise<RestoreDatabaseResult> {
  const safeOwnerId = (auth.currentUser?.uid || ownerId || '').trim().slice(0, FIELD_LIMITS.ownerIdMax);
  const VALID_FIELD_CHANGED: ReadonlyArray<HistoryFieldChanged> = [
    'pengguna',
    'statusBarang',
    'keduanya',
    'dibuat',
    'dataBarang',
    'dihapus',
  ];

  let deletedOldItems = 0;
  const existingSnSet = new Set<string>();

  if (mode === 'replace') {
    const formatted = await formatInventoryDatabase(existingItems, {
      deleteUsersAndAdmins: false,
    });
    deletedOldItems = formatted.deletedItems;
  } else {
    existingItems.forEach((item) => {
      existingSnSet.add(item.snBarang.trim().toLowerCase());
    });
  }

  const historyByOldItemId = new Map<string, InventoryBackupHistory[]>();
  for (const entry of backup.history) {
    const list = historyByOldItemId.get(entry.itemId) ?? [];
    list.push(entry);
    historyByOldItemId.set(entry.itemId, list);
  }

  interface PendingWriteOp {
    ref: DocumentReference;
    data: Record<string, unknown>;
  }

  const MAX_BATCH = 400;
  let currentBatchOps: PendingWriteOp[] = [];
  const allBatches: PendingWriteOp[][] = [];

  const flushBatch = () => {
    if (currentBatchOps.length > 0) {
      allBatches.push(currentBatchOps);
      currentBatchOps = [];
    }
  };

  let restoredItems = 0;
  let restoredHistory = 0;
  let skippedDuplicates = 0;

  for (let idx = 0; idx < backup.items.length; idx++) {
    const rawItem = backup.items[idx];
    const clean = sanitizeInventoryInput({
      namaBarang: rawItem.namaBarang,
      modelBarang: rawItem.modelBarang,
      kodeBarang: rawItem.kodeBarang ?? '',
      ipAddress: rawItem.ipAddress ?? '',
      noSimCard: rawItem.noSimCard ?? '',
      idRadio: rawItem.idRadio ?? '',
      snBarang: rawItem.snBarang,
      pengguna: rawItem.pengguna,
      ...(rawItem.lokasiBarang ? { lokasiBarang: rawItem.lokasiBarang } : {}),
      gambar: rawItem.gambar,
      gambarList: rawItem.gambarList,
      qrcode: rawItem.qrcode,
      tanggal: rawItem.tanggal,
      statusBarang: rawItem.statusBarang,
      keterangan: rawItem.keterangan ?? '',
      penggantiAda: Boolean(rawItem.penggantiAda),
      snPengganti: rawItem.snPengganti ?? '',
      jumlahBarang: rawItem.jumlahBarang ?? 1,
      minStok: rawItem.minStok ?? 1,
      allowedForUserMovement: Boolean(rawItem.allowedForUserMovement),
      ...(rawItem.customAttributes ? { customAttributes: rawItem.customAttributes } : {}),
    });

    const snKey = clean.snBarang.trim().toLowerCase();
    if (existingSnSet.has(snKey)) {
      skippedDuplicates += 1;
      continue;
    }
    existingSnSet.add(snKey);

    const newItemId = generateSafeId(`rst${idx + 1}`);
    const itemRef = doc(db, INVENTORY_COLLECTION, newItemId);
    const linkedHistory = rawItem.id
      ? historyByOldItemId.get(rawItem.id) ?? []
      : [];

    const historyPayloads: PendingWriteOp[] =
      linkedHistory.length > 0
        ? linkedHistory.map((h, hIdx) => {
            const histId = generateSafeId(`hist${hIdx + 1}`);
            const safeFieldChanged: HistoryFieldChanged = VALID_FIELD_CHANGED.includes(
              h.fieldChanged,
            )
              ? h.fieldChanged
              : 'dibuat';
            const safePreviousStatus = String(h.previousStatus ?? '')
              .trim()
              .slice(0, FIELD_LIMITS.statusNamaMax);
            const safeNewStatus =
              String(h.newStatus ?? '')
                .trim()
                .slice(0, FIELD_LIMITS.statusNamaMax) || 'Tersedia';
            return {
              ref: doc(
                db,
                INVENTORY_COLLECTION,
                newItemId,
                HISTORY_SUBCOLLECTION,
                histId,
              ),
              data: {
                itemId: newItemId,
                ownerId: safeOwnerId,
                changedBy: (h.changedBy || 'Backup Restore').slice(
                  0,
                  FIELD_LIMITS.changedByMax,
                ),
                changedByEmail: (h.changedByEmail || '').slice(
                  0,
                  FIELD_LIMITS.changedByMax,
                ),
                changedByUid: (h.changedByUid || '').slice(
                  0,
                  FIELD_LIMITS.ownerIdMax,
                ),
                tanggal:
                  /^(\d{4}-\d{2}-\d{2})/.exec(String(h.tanggal ?? '').trim())?.[1] ??
                  getLocalDateString(),
                fieldChanged: safeFieldChanged,
                previousPengguna: String(h.previousPengguna ?? '').slice(
                  0,
                  FIELD_LIMITS.penggunaMax,
                ),
                newPengguna: String(h.newPengguna ?? '').slice(0, FIELD_LIMITS.penggunaMax),
                previousStatus: safePreviousStatus,
                newStatus: safeNewStatus,
                changeSummary: (h.changeSummary || '').slice(0, 400),
                createdAt: serverTimestamp(),
              },
            };
          })
        : [
            {
              ref: doc(
                db,
                INVENTORY_COLLECTION,
                newItemId,
                HISTORY_SUBCOLLECTION,
                generateSafeId('hist'),
              ),
              data: buildHistoryPayload({
                itemId: newItemId,
                ownerId: safeOwnerId,
                fieldChanged: 'dibuat',
                previousPengguna: '',
                newPengguna: clean.pengguna,
                previousStatus: '',
                newStatus: clean.statusBarang,
              }),
            },
          ];

    const itemOp: PendingWriteOp = {
      ref: itemRef,
      data: {
        ownerId: safeOwnerId,
        ...clean,
        ...(rawItem.lastStatusChangedBy
          ? {
              lastStatusChangedBy: rawItem.lastStatusChangedBy.slice(
                0,
                FIELD_LIMITS.changedByMax,
              ),
            }
          : {}),
        ...(rawItem.lastStatusChangedByEmail
          ? {
              lastStatusChangedByEmail: rawItem.lastStatusChangedByEmail.slice(
                0,
                FIELD_LIMITS.changedByMax,
              ),
            }
          : {}),
        ...(rawItem.lastStatusChangedByUid
          ? {
              lastStatusChangedByUid: rawItem.lastStatusChangedByUid.slice(
                0,
                FIELD_LIMITS.ownerIdMax,
              ),
            }
          : {}),
        ...(rawItem.lastStatusChangedAt
          ? {
              lastStatusChangedAt: rawItem.lastStatusChangedAt.slice(0, 40),
            }
          : {}),
        ...(rawItem.lastActionBy
          ? {
              lastActionBy: rawItem.lastActionBy.slice(
                0,
                FIELD_LIMITS.changedByMax,
              ),
            }
          : {}),
        ...(rawItem.lastActionByEmail
          ? {
              lastActionByEmail: rawItem.lastActionByEmail.slice(
                0,
                FIELD_LIMITS.changedByMax,
              ),
            }
          : {}),
        ...(rawItem.lastActionLabel
          ? {
              lastActionLabel: rawItem.lastActionLabel.slice(0, 200),
            }
          : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    };

    const totalGroupOps = 1 + historyPayloads.length;
    if (totalGroupOps <= MAX_BATCH) {
      if (currentBatchOps.length + totalGroupOps > MAX_BATCH) {
        flushBatch();
      }
      currentBatchOps.push(itemOp, ...historyPayloads);
    } else {
      flushBatch();
      allBatches.push([itemOp]);
      for (let h = 0; h < historyPayloads.length; h += MAX_BATCH) {
        allBatches.push(historyPayloads.slice(h, h + MAX_BATCH));
      }
    }

    restoredItems += 1;
    restoredHistory += historyPayloads.length;
  }

  flushBatch();

  for (const ops of allBatches) {
    const batch = writeBatch(db);
    ops.forEach((op) => {
      batch.set(op.ref, op.data);
    });
    try {
      await commitWithOfflineSupport(batch.commit());
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, INVENTORY_COLLECTION);
    }
  }

  return {
    restoredItems,
    restoredHistory,
    skippedDuplicates,
    deletedOldItems,
  };
}

export function sanitizeInventoryStatusInput(
  input: InventoryStatusFormInput,
): InventoryStatusFormInput {
  const namaStatus = toTitleCase(
    input.namaStatus.trim().replace(/\s+/g, ' '),
  ).slice(0, FIELD_LIMITS.statusNamaMax);
  const rawKode = input.kodeStatus
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .slice(0, FIELD_LIMITS.statusKodeMax);
  const autoKode = namaStatus
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 3)
    .toUpperCase();
  const kodeStatus = (rawKode || autoKode || 'STS').slice(
    0,
    FIELD_LIMITS.statusKodeMax,
  );
  const warna: StatusColorKey = STATUS_COLOR_KEYS.includes(input.warna)
    ? input.warna
    : 'blue';
  const ikon: StatusIconKey = STATUS_ICON_KEYS.includes(input.ikon)
    ? input.ikon
    : 'Tag';
  const keterangan = toTitleCase(input.keterangan.trim())
    .slice(0, FIELD_LIMITS.statusKeteranganMax);
  const urutan = Math.min(1000, Math.max(0, Math.round(Number(input.urutan) || 0)));
  const aktif = Boolean(input.aktif);

  if (!namaStatus) {
    throw new Error('Nama status barang wajib diisi.');
  }
  if (!kodeStatus) {
    throw new Error('Kode status barang wajib diisi.');
  }

  return {
    namaStatus,
    kodeStatus,
    warna,
    ikon,
    keterangan,
    urutan,
    aktif,
  };
}

async function ensureUniqueStatusNameAndCode(
  _ownerId: string,
  namaStatus: string,
  kodeStatus: string,
  excludeStatusId?: string,
): Promise<void> {
  const q = query(collection(db, STATUSES_COLLECTION));
  let snap;
  try {
    snap = await getDocsOfflineAware(q);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, STATUSES_COLLECTION);
  }

  const targetName = namaStatus.trim().toLowerCase();
  const targetCode = kodeStatus.trim().toLowerCase();

  for (const docSnap of snap.docs) {
    if (excludeStatusId && docSnap.id === excludeStatusId) continue;
    const d = docSnap.data();
    const existingName = String(d.namaStatus ?? '').trim().toLowerCase();
    const existingCode = String(d.kodeStatus ?? '').trim().toLowerCase();
    if (existingName === targetName) {
      throw new Error(
        `Nama status "${namaStatus}" sudah terdaftar. Gunakan nama status lain.`,
      );
    }
    if (existingCode === targetCode) {
      throw new Error(
        `Kode status "${kodeStatus}" sudah digunakan pada status "${String(d.namaStatus ?? '')}".`,
      );
    }
  }
}

export async function seedDefaultInventoryStatuses(
  ownerId: string,
  existingStatuses: InventoryStatusRecord[] = [],
  onlySlugs?: string[],
  existingDocIds: string[] = [],
): Promise<number> {
  const safeOwnerId = (auth.currentUser?.uid || ownerId || '').trim().slice(0, FIELD_LIMITS.ownerIdMax);
  const existingNames = new Set(
    existingStatuses.map((s) => s.namaStatus.trim().toLowerCase()),
  );
  const existingCodes = new Set(
    existingStatuses.map((s) => s.kodeStatus.trim().toLowerCase()),
  );
  const existingIds = new Set([
    ...existingStatuses.map((s) => s.id),
    ...existingDocIds.filter(Boolean),
  ]);
  const slugFilter = onlySlugs
    ? new Set(onlySlugs.map((slug) => slug.trim().toLowerCase()))
    : null;
  const safeOwnerPrefix = safeOwnerId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'user';

  const initialMissing = DEFAULT_STATUS_DEFINITIONS.filter((def) => {
    if (slugFilter && !slugFilter.has(def.slug.toLowerCase())) return false;
    const docId = `sts_${safeOwnerPrefix}_${def.slug}`;
    return (
      !existingNames.has(def.namaStatus.toLowerCase()) &&
      !existingCodes.has(def.kodeStatus.toLowerCase()) &&
      !existingIds.has(docId)
    );
  });

  if (initialMissing.length === 0) return 0;

  let maxServerOrder = existingStatuses.reduce(
    (maxVal, s) => Math.max(maxVal, Number(s.urutan) || 0),
    0,
  );
  let serverCount = existingStatuses.length;

  try {
    const q = query(collection(db, STATUSES_COLLECTION));
    let serverSnap: QuerySnapshot<DocumentData>;
    try {
      serverSnap = await getDocsFromServer(q);
    } catch {
      serverSnap = await getDocsOfflineAware(q);
    }
    serverCount = Math.max(serverCount, serverSnap.size);
    for (const docSnap of serverSnap.docs) {
      existingIds.add(docSnap.id);
      const d = docSnap.data();
      const name = String(d.namaStatus ?? '').trim().toLowerCase();
      const code = String(d.kodeStatus ?? '').trim().toLowerCase();
      if (name) existingNames.add(name);
      if (code) existingCodes.add(code);
      if (typeof d.urutan === 'number' && Number.isFinite(d.urutan)) {
        maxServerOrder = Math.max(maxServerOrder, d.urutan);
      }
    }
  } catch {
    // Proceed with known local records if server check is unavailable
  }

  const missing = initialMissing.filter((def) => {
    const docId = `sts_${safeOwnerPrefix}_${def.slug}`;
    return (
      !existingNames.has(def.namaStatus.toLowerCase()) &&
      !existingCodes.has(def.kodeStatus.toLowerCase()) &&
      !existingIds.has(docId)
    );
  });

  if (missing.length === 0) return 0;

  let nextOrder = serverCount > 0 ? maxServerOrder : 0;

  const batch = writeBatch(db);
  for (const def of missing) {
    const docId = `sts_${safeOwnerPrefix}_${def.slug}`;
    const ref = doc(db, STATUSES_COLLECTION, docId);
    const assignedOrder =
      serverCount > 0
        ? Math.min(1000, ++nextOrder)
        : def.urutan;
    batch.set(ref, {
      ownerId: safeOwnerId,
      namaStatus: def.namaStatus,
      kodeStatus: def.kodeStatus,
      warna: def.warna,
      ikon: def.ikon,
      keterangan: def.keterangan,
      urutan: assignedOrder,
      aktif: def.aktif,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await commitWithOfflineSupport(batch.commit());
    return missing.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, STATUSES_COLLECTION);
  }
}

export async function resequenceInventoryStatuses(
  orderedStatuses: InventoryStatusRecord[],
): Promise<number> {
  const updates: Array<{ record: InventoryStatusRecord; urutan: number }> = [];
  orderedStatuses.forEach((record, index) => {
    const expectedOrder = Math.min(1000, index + 1);
    if (record.urutan !== expectedOrder) {
      updates.push({ record, urutan: expectedOrder });
    }
  });

  if (updates.length === 0) return 0;

  const MAX_OPS = 400;
  try {
    for (let i = 0; i < updates.length; i += MAX_OPS) {
      const slice = updates.slice(i, i + MAX_OPS);
      const batch = writeBatch(db);
      for (const entry of slice) {
        const ref = doc(db, STATUSES_COLLECTION, entry.record.id);
        batch.update(ref, {
          urutan: entry.urutan,
          updatedAt: serverTimestamp(),
        });
      }
      await commitWithOfflineSupport(batch.commit());
    }
    return updates.length;
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'permission-denied') {
      const fallbackUid = (auth.currentUser?.uid || '').trim().slice(0, FIELD_LIMITS.ownerIdMax);
      try {
        for (const entry of updates) {
          const rec = entry.record;
          const clean = sanitizeInventoryStatusInput({
            namaStatus: rec.namaStatus,
            kodeStatus: rec.kodeStatus,
            warna: rec.warna,
            ikon: rec.ikon,
            keterangan: rec.keterangan,
            urutan: entry.urutan,
            aktif: rec.aktif,
          });
          const ref = doc(db, STATUSES_COLLECTION, rec.id);
          await commitWithOfflineSupport(
            setDoc(ref, {
              ownerId: rec.ownerId.trim().slice(0, FIELD_LIMITS.ownerIdMax) || fallbackUid,
              ...clean,
              createdAt: rec.createdAt instanceof Timestamp ? rec.createdAt : serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
          );
        }
        return updates.length;
      } catch (repairErr) {
        handleFirestoreError(repairErr, OperationType.UPDATE, STATUSES_COLLECTION);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, STATUSES_COLLECTION);
  }
}

export async function createInventoryStatus(
  ownerId: string,
  input: InventoryStatusFormInput,
): Promise<string> {
  const safeOwnerId = (auth.currentUser?.uid || ownerId || '').trim().slice(0, FIELD_LIMITS.ownerIdMax);
  const clean = sanitizeInventoryStatusInput(input);
  await ensureUniqueStatusNameAndCode(safeOwnerId, clean.namaStatus, clean.kodeStatus);

  const id = generateSafeId('sts');
  const ref = doc(db, STATUSES_COLLECTION, id);

  try {
    await commitWithOfflineSupport(
      setDoc(ref, {
        ownerId: safeOwnerId,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return id;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `${STATUSES_COLLECTION}/${id}`,
    );
  }
}

export async function updateInventoryStatus(
  previousRecord: InventoryStatusRecord,
  input: InventoryStatusFormInput,
  options?: {
    syncItems?: boolean;
    matchingItems?: InventoryItem[];
  },
): Promise<{ updatedItemsCount: number }> {
  const clean = sanitizeInventoryStatusInput(input);
  await ensureUniqueStatusNameAndCode(
    previousRecord.ownerId,
    clean.namaStatus,
    clean.kodeStatus,
    previousRecord.id,
  );

  const statusRef = doc(db, STATUSES_COLLECTION, previousRecord.id);
  const nameChanged =
    clean.namaStatus.trim() !== previousRecord.namaStatus.trim();
  const itemsToSync =
    nameChanged && options?.syncItems && options.matchingItems
      ? options.matchingItems
      : [];

  const actor = getCurrentActor();
  const actionTime = getLocalDateTimeString();

  if (itemsToSync.length === 0) {
    try {
      await commitWithOfflineSupport(
        updateDoc(statusRef, {
          ...clean,
          updatedAt: serverTimestamp(),
        }),
      );
      return { updatedItemsCount: 0 };
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'permission-denied') {
        try {
          const fallbackUid = (auth.currentUser?.uid || '').trim().slice(0, FIELD_LIMITS.ownerIdMax);
          await commitWithOfflineSupport(
            setDoc(statusRef, {
              ownerId: previousRecord.ownerId.trim().slice(0, FIELD_LIMITS.ownerIdMax) || fallbackUid,
              ...clean,
              createdAt:
                previousRecord.createdAt instanceof Timestamp
                  ? previousRecord.createdAt
                  : serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
          );
          return { updatedItemsCount: 0 };
        } catch (repairErr) {
          handleFirestoreError(
            repairErr,
            OperationType.UPDATE,
            `${STATUSES_COLLECTION}/${previousRecord.id}`,
          );
        }
      }
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${STATUSES_COLLECTION}/${previousRecord.id}`,
      );
    }
  }

  const buildItemStatusUpdatePayload = (label: string) => ({
    statusBarang: clean.namaStatus,
    lastStatusChangedBy: actor.changedBy,
    lastStatusChangedByEmail: actor.changedByEmail,
    lastStatusChangedByUid: actor.changedByUid,
    lastStatusChangedAt: actionTime,
    lastActionBy: actor.changedBy,
    lastActionByEmail: actor.changedByEmail,
    lastActionLabel: label.slice(0, 200),
    updatedAt: serverTimestamp(),
  });

  const MAX_OPS = 400;
  const statusBatch = writeBatch(db);
  statusBatch.update(statusRef, {
    ...clean,
    updatedAt: serverTimestamp(),
  });

  const firstSlice = itemsToSync.slice(0, MAX_OPS - 1);
  for (const item of firstSlice) {
    const itemRef = doc(db, INVENTORY_COLLECTION, item.id);
    statusBatch.update(
      itemRef,
      buildItemStatusUpdatePayload(`Sinkron Status (${previousRecord.namaStatus} → ${clean.namaStatus})`),
    );
  }

  try {
    await commitWithOfflineSupport(statusBatch.commit());
    for (let i = firstSlice.length; i < itemsToSync.length; i += MAX_OPS) {
      const slice = itemsToSync.slice(i, i + MAX_OPS);
      const extraBatch = writeBatch(db);
      for (const item of slice) {
        const itemRef = doc(db, INVENTORY_COLLECTION, item.id);
        extraBatch.update(
          itemRef,
          buildItemStatusUpdatePayload(`Sinkron Status (${previousRecord.namaStatus} → ${clean.namaStatus})`),
        );
      }
      await commitWithOfflineSupport(extraBatch.commit());
    }
    return { updatedItemsCount: itemsToSync.length };
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'permission-denied') {
      try {
        await commitWithOfflineSupport(
          updateDoc(statusRef, {
            ...clean,
            updatedAt: serverTimestamp(),
          }),
        );
      } catch (statusErr) {
        handleFirestoreError(
          statusErr,
          OperationType.UPDATE,
          `${STATUSES_COLLECTION}/${previousRecord.id}`,
        );
      }
      for (const item of itemsToSync) {
        await commitInventoryUpdateWithLegacyRepair({
          itemId: item.id,
          previousItem: item,
          itemUpdates: buildItemStatusUpdatePayload(
            `Sinkron Status (${previousRecord.namaStatus} → ${clean.namaStatus})`,
          ),
        });
      }
      return { updatedItemsCount: itemsToSync.length };
    }
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${STATUSES_COLLECTION}/${previousRecord.id}`,
    );
  }
}

export async function deleteInventoryStatus(
  statusRecord: InventoryStatusRecord,
  options?: {
    reassignTo?: string;
    matchingItems?: InventoryItem[];
  },
): Promise<{ reassignedItemsCount: number }> {
  const statusRef = doc(db, STATUSES_COLLECTION, statusRecord.id);
  const reassignTo = options?.reassignTo?.trim().slice(0, FIELD_LIMITS.statusNamaMax);
  const itemsToReassign =
    reassignTo && options?.matchingItems ? options.matchingItems : [];

  const actor = getCurrentActor();
  const actionTime = getLocalDateTimeString();

  if (itemsToReassign.length === 0) {
    try {
      await commitWithOfflineSupport(deleteDoc(statusRef));
      return { reassignedItemsCount: 0 };
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `${STATUSES_COLLECTION}/${statusRecord.id}`,
      );
    }
  }

  const buildReassignPayload = () => ({
    statusBarang: reassignTo,
    lastStatusChangedBy: actor.changedBy,
    lastStatusChangedByEmail: actor.changedByEmail,
    lastStatusChangedByUid: actor.changedByUid,
    lastStatusChangedAt: actionTime,
    lastActionBy: actor.changedBy,
    lastActionByEmail: actor.changedByEmail,
    lastActionLabel: `Alih Status (${statusRecord.namaStatus} → ${reassignTo})`.slice(0, 200),
    updatedAt: serverTimestamp(),
  });

  const MAX_OPS = 400;
  try {
    for (let i = 0; i < itemsToReassign.length; i += MAX_OPS) {
      const slice = itemsToReassign.slice(i, i + MAX_OPS);
      const batch = writeBatch(db);
      for (const item of slice) {
        const itemRef = doc(db, INVENTORY_COLLECTION, item.id);
        batch.update(itemRef, buildReassignPayload());
      }
      if (i + MAX_OPS >= itemsToReassign.length) {
        batch.delete(statusRef);
      }
      await commitWithOfflineSupport(batch.commit());
    }
    return { reassignedItemsCount: itemsToReassign.length };
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'permission-denied') {
      for (const item of itemsToReassign) {
        await commitInventoryUpdateWithLegacyRepair({
          itemId: item.id,
          previousItem: item,
          itemUpdates: buildReassignPayload(),
        });
      }
      try {
        await commitWithOfflineSupport(deleteDoc(statusRef));
        return { reassignedItemsCount: itemsToReassign.length };
      } catch (delErr) {
        handleFirestoreError(
          delErr,
          OperationType.DELETE,
          `${STATUSES_COLLECTION}/${statusRecord.id}`,
        );
      }
    }
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${STATUSES_COLLECTION}/${statusRecord.id}`,
    );
  }
}

function buildSafeCategorySlug(rawSlug: string | undefined, namaKategori: string): string {
  const source = (rawSlug?.trim() || namaKategori.trim()).toLowerCase();
  const cleaned = source
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  if (cleaned && /^[a-z0-9_-]{1,40}$/.test(cleaned)) {
    return cleaned;
  }
  return `kat-${Date.now().toString(36)}`.slice(0, 40);
}

export function sanitizeInventoryCategoryInput(
  input: InventoryCategoryFormInput,
): Omit<InventoryCategoryFormInput, 'slug'> & { slug: string } {
  const namaKategori = toTitleCase(
    input.namaKategori.trim().replace(/\s+/g, ' '),
  ).slice(0, FIELD_LIMITS.categoryNamaMax);
  const rawKode = input.kodeKategori
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .slice(0, FIELD_LIMITS.categoryKodeMax);
  const autoKode = namaKategori
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 4)
    .toUpperCase();
  const kodeKategori = (rawKode || autoKode || 'KAT').slice(
    0,
    FIELD_LIMITS.categoryKodeMax,
  );
  const slug = buildSafeCategorySlug(input.slug, namaKategori);
  const warna: StatusColorKey = STATUS_COLOR_KEYS.includes(input.warna)
    ? input.warna
    : 'blue';
  const ikon: StatusIconKey = STATUS_ICON_KEYS.includes(input.ikon)
    ? input.ikon
    : 'Tag';
  const keterangan = toTitleCase(input.keterangan.trim())
    .slice(0, FIELD_LIMITS.categoryKeteranganMax);
  const urutan = Math.min(1000, Math.max(0, Math.round(Number(input.urutan) || 0)));
  const aktif = Boolean(input.aktif);

  const modelSaran: string[] = [];
  const seenModel = new Set<string>();
  for (const rawModel of input.modelSaran ?? []) {
    const clean = toTitleCase(
      String(rawModel).trim().replace(/\s+/g, ' '),
    ).slice(0, FIELD_LIMITS.categoryModelMax);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seenModel.has(key)) continue;
    seenModel.add(key);
    modelSaran.push(clean);
    if (modelSaran.length >= 15) break;
  }

  const kataKunci: string[] = [];
  const seenKw = new Set<string>();
  for (const rawKw of input.kataKunci ?? []) {
    const clean = String(rawKw)
      .trim()
      .toLowerCase()
      .slice(0, FIELD_LIMITS.categoryKeywordMax);
    if (!clean || seenKw.has(clean)) continue;
    seenKw.add(clean);
    kataKunci.push(clean);
    if (kataKunci.length >= 20) break;
  }
  if (kataKunci.length === 0 && namaKategori) {
    kataKunci.push(namaKategori.toLowerCase().slice(0, FIELD_LIMITS.categoryKeywordMax));
  }

  const customSchema = input.customSchema && typeof input.customSchema === 'object' ? input.customSchema : undefined;

  if (!namaKategori) {
    throw new Error('Nama kategori barang wajib diisi.');
  }
  if (!kodeKategori) {
    throw new Error('Kode kategori (awalan QR) wajib diisi.');
  }

  return {
    slug,
    namaKategori,
    kodeKategori,
    warna,
    ikon,
    keterangan,
    modelSaran,
    kataKunci,
    urutan,
    aktif,
    ...(customSchema ? { customSchema } : {}),
  };
}

async function ensureUniqueCategoryIdentity(
  _ownerId: string,
  slug: string,
  namaKategori: string,
  kodeKategori: string,
  previousRecord?: {
    id?: string;
    slug?: string;
    namaKategori?: string;
    kodeKategori?: string;
  },
): Promise<void> {
  const q = query(collection(db, CATEGORIES_COLLECTION));
  let snap;
  try {
    snap = await getDocsOfflineAware(q);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, CATEGORIES_COLLECTION);
  }

  const targetSlug = slug.trim().toLowerCase();
  const targetName = namaKategori.trim().toLowerCase();
  const targetCode = kodeKategori.trim().toLowerCase();

  const prevName = previousRecord?.namaKategori?.trim().toLowerCase();
  const prevCode = previousRecord?.kodeKategori?.trim().toLowerCase();
  const prevSlug = previousRecord?.slug?.trim().toLowerCase();
  const excludeId = previousRecord?.id;

  const nameWasChanged = !prevName || targetName !== prevName;
  const codeWasChanged = !prevCode || targetCode !== prevCode;
  const slugWasChanged = !prevSlug || targetSlug !== prevSlug;

  for (const docSnap of snap.docs) {
    if (excludeId && docSnap.id === excludeId) continue;
    const d = docSnap.data();
    const existingSlug = String(d.slug ?? '').trim().toLowerCase();
    const existingName = String(d.namaKategori ?? '').trim().toLowerCase();
    const existingCode = String(d.kodeKategori ?? '').trim().toLowerCase();

    if (nameWasChanged && existingName === targetName) {
      throw new Error(
        `Nama kategori "${namaKategori}" sudah terdaftar. Gunakan nama kategori lain.`,
      );
    }
    if (codeWasChanged && existingCode === targetCode) {
      throw new Error(
        `Kode kategori "${kodeKategori}" sudah dipakai pada kategori "${String(d.namaKategori ?? '')}".`,
      );
    }
    if (slugWasChanged && existingSlug === targetSlug) {
      throw new Error(
        `Slug kategori "${slug}" sudah dipakai. Ubah nama atau slug kategori.`,
      );
    }
  }
}

export async function seedDefaultInventoryCategories(
  ownerId: string,
  existingCategories: InventoryCategoryRecord[] = [],
  existingDocIds: string[] = [],
): Promise<number> {
  const safeOwnerId = (auth.currentUser?.uid || ownerId || '').trim().slice(0, FIELD_LIMITS.ownerIdMax);
  const existingNames = new Set(
    existingCategories.map((c) => c.namaKategori.trim().toLowerCase()),
  );
  const existingSlugs = new Set(
    existingCategories.map((c) => c.slug.trim().toLowerCase()),
  );
  const existingIds = new Set([
    ...existingCategories.map((c) => c.id),
    ...existingDocIds.filter(Boolean),
  ]);
  const safeOwnerPrefix =
    safeOwnerId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'user';

  const initialMissing = DEFAULT_CATEGORY_DEFINITIONS.filter((def) => {
    const docId = `cat_${safeOwnerPrefix}_${def.slug}`;
    return (
      !existingNames.has(def.namaKategori.toLowerCase()) &&
      !existingSlugs.has(def.slug.toLowerCase()) &&
      !existingIds.has(docId)
    );
  });

  if (initialMissing.length === 0) return 0;

  try {
    const q = query(collection(db, CATEGORIES_COLLECTION));
    let serverSnap: QuerySnapshot<DocumentData>;
    try {
      serverSnap = await getDocsFromServer(q);
    } catch {
      serverSnap = await getDocsOfflineAware(q);
    }
    for (const docSnap of serverSnap.docs) {
      existingIds.add(docSnap.id);
      const d = docSnap.data();
      const name = String(d.namaKategori ?? '').trim().toLowerCase();
      const slug = String(d.slug ?? '').trim().toLowerCase();
      if (name) existingNames.add(name);
      if (slug) existingSlugs.add(slug);
    }
  } catch {
    // Proceed with known local records if server check is unavailable
  }

  const missing = initialMissing.filter((def) => {
    const docId = `cat_${safeOwnerPrefix}_${def.slug}`;
    return (
      !existingNames.has(def.namaKategori.toLowerCase()) &&
      !existingSlugs.has(def.slug.toLowerCase()) &&
      !existingIds.has(docId)
    );
  });

  if (missing.length === 0) return 0;

  const batch = writeBatch(db);
  for (const def of missing) {
    const docId = `cat_${safeOwnerPrefix}_${def.slug}`;
    const ref = doc(db, CATEGORIES_COLLECTION, docId);
    batch.set(ref, {
      ownerId: safeOwnerId,
      slug: def.slug,
      namaKategori: def.namaKategori,
      kodeKategori: def.kodeKategori,
      warna: def.warna,
      ikon: def.ikon,
      keterangan: def.keterangan,
      modelSaran: def.modelSaran,
      kataKunci: def.kataKunci,
      urutan: def.urutan,
      aktif: def.aktif,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await commitWithOfflineSupport(batch.commit());
    return missing.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, CATEGORIES_COLLECTION);
  }
}

export async function createInventoryCategory(
  ownerId: string,
  input: InventoryCategoryFormInput,
): Promise<string> {
  const safeOwnerId = (auth.currentUser?.uid || ownerId || '').trim().slice(0, FIELD_LIMITS.ownerIdMax);
  const clean = sanitizeInventoryCategoryInput(input);
  await ensureUniqueCategoryIdentity(
    safeOwnerId,
    clean.slug,
    clean.namaKategori,
    clean.kodeKategori,
  );

  const id = generateSafeId('cat');
  const ref = doc(db, CATEGORIES_COLLECTION, id);

  try {
    await commitWithOfflineSupport(
      setDoc(ref, {
        ownerId: safeOwnerId,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return id;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `${CATEGORIES_COLLECTION}/${id}`,
    );
  }
}

export async function updateInventoryCategory(
  previousRecord: InventoryCategoryRecord,
  input: InventoryCategoryFormInput,
  options?: {
    syncItems?: boolean;
    matchingItems?: InventoryItem[];
  },
): Promise<{ updatedItemsCount: number }> {
  const clean = sanitizeInventoryCategoryInput({
    ...input,
    slug: input.slug?.trim() || previousRecord.slug,
  });
  await ensureUniqueCategoryIdentity(
    previousRecord.ownerId,
    clean.slug,
    clean.namaKategori,
    clean.kodeKategori,
    previousRecord,
  );

  const catRef = doc(db, CATEGORIES_COLLECTION, previousRecord.id);
  const nameChanged =
    clean.namaKategori.trim() !== previousRecord.namaKategori.trim();
  const itemsToSync =
    nameChanged && options?.syncItems && options.matchingItems
      ? options.matchingItems.filter(
          (it) =>
            it.namaBarang.trim().toLowerCase() ===
            previousRecord.namaKategori.trim().toLowerCase(),
        )
      : [];

  const actor = getCurrentActor();

  // 1. Always commit category update first
  try {
    await commitWithOfflineSupport(
      updateDoc(catRef, {
        ...clean,
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'permission-denied') {
      try {
        const fallbackUid = (auth.currentUser?.uid || '').trim().slice(0, FIELD_LIMITS.ownerIdMax);
        await commitWithOfflineSupport(
          setDoc(catRef, {
            ownerId: previousRecord.ownerId.trim().slice(0, FIELD_LIMITS.ownerIdMax) || fallbackUid,
            ...clean,
            createdAt:
              previousRecord.createdAt instanceof Timestamp
                ? previousRecord.createdAt
                : serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );
      } catch (repairErr) {
        handleFirestoreError(
          repairErr,
          OperationType.UPDATE,
          `${CATEGORIES_COLLECTION}/${previousRecord.id}`,
        );
      }
    } else {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${CATEGORIES_COLLECTION}/${previousRecord.id}`,
      );
    }
  }

  // 2. Synchronize connected inventory items if requested
  if (itemsToSync.length === 0) {
    return { updatedItemsCount: 0 };
  }

  const buildCatItemSyncPayload = () => ({
    namaBarang: clean.namaKategori,
    lastActionBy: actor.changedBy,
    lastActionByEmail: actor.changedByEmail,
    lastActionLabel: `Sinkron Kategori (${previousRecord.namaKategori} → ${clean.namaKategori})`.slice(
      0,
      200,
    ),
    updatedAt: serverTimestamp(),
  });

  const MAX_OPS = 400;
  let syncedCount = 0;
  try {
    for (let i = 0; i < itemsToSync.length; i += MAX_OPS) {
      const slice = itemsToSync.slice(i, i + MAX_OPS);
      const batch = writeBatch(db);
      for (const item of slice) {
        const itemRef = doc(db, INVENTORY_COLLECTION, item.id);
        batch.update(itemRef, buildCatItemSyncPayload());
      }
      try {
        await commitWithOfflineSupport(batch.commit());
        syncedCount += slice.length;
      } catch (batchErr) {
        const code =
          batchErr && typeof batchErr === 'object' && 'code' in batchErr
            ? String((batchErr as { code?: unknown }).code)
            : '';
        if (code === 'permission-denied') {
          for (const item of slice) {
            await commitInventoryUpdateWithLegacyRepair({
              itemId: item.id,
              previousItem: item,
              itemUpdates: buildCatItemSyncPayload(),
            });
            syncedCount += 1;
          }
        } else {
          throw batchErr;
        }
      }
    }
  } catch (syncErr) {
    console.warn(
      'Gagal menyinkronkan sebagian unit barang pada kategori yang diubah:',
      syncErr,
    );
  }

  return { updatedItemsCount: syncedCount };
}

export async function deleteInventoryCategory(
  categoryRecord: InventoryCategoryRecord,
): Promise<void> {
  const catRef = doc(db, CATEGORIES_COLLECTION, categoryRecord.id);
  try {
    await commitWithOfflineSupport(deleteDoc(catRef));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${CATEGORIES_COLLECTION}/${categoryRecord.id}`,
    );
  }
}

export const ITEM_MOVEMENTS_COLLECTION = 'itemMovements';

export interface ItemMovementInput {
  itemId: string;
  kodeBarang?: string;
  namaBarang: string;
  siapa: string;
  dimana: string;
  kapan: string;
  fotoBukti: string;
  keterangan?: string;
  tipeMutasi?: string;
  lokasiAsal?: string;
  nomorReferensi?: string;
  penerima?: string;
  kondisiBarang?: string;
  penggunaBarang?: string;
  syncMasterPengguna?: boolean;
}

export function subscribeToItemMovements(
  onData: (records: ItemMovementRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!auth.currentUser) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, ITEM_MOVEMENTS_COLLECTION));
  return onSnapshot(
    q,
    (snapshot) => {
      const records: ItemMovementRecord[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        records.push({
          id: docSnap.id,
          itemId: String(data.itemId || ''),
          kodeBarang: String(data.kodeBarang || ''),
          namaBarang: String(data.namaBarang || ''),
          siapa: String(data.siapa || ''),
          dimana: String(data.dimana || ''),
          kapan: String(data.kapan || ''),
          fotoBukti: String(data.fotoBukti || ''),
          keterangan: String(data.keterangan || ''),
          createdByEmail: String(data.createdByEmail || ''),
          createdAt: data.createdAt || null,
          tipeMutasi: String(data.tipeMutasi || 'Transfer / Relokasi'),
          lokasiAsal: String(data.lokasiAsal || ''),
          nomorReferensi: String(data.nomorReferensi || ''),
          penerima: String(data.penerima || ''),
          kondisiBarang: String(data.kondisiBarang || 'Baik / Siap Pakai'),
          penggunaBarang: String(data.penggunaBarang || ''),
          syncMasterPengguna: Boolean(data.syncMasterPengguna),
        });
      });
      records.sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(records);
    },
    (error) => {
      if (!auth.currentUser) return;
      logFirestoreError(error, OperationType.LIST, ITEM_MOVEMENTS_COLLECTION);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
  );
}

export async function createItemMovement(input: ItemMovementInput): Promise<string> {
  const actor = getCurrentActor();
  const id = generateSafeId('mov');
  const ref = doc(db, ITEM_MOVEMENTS_COLLECTION, id);
  const payload = {
    itemId: input.itemId.trim().slice(0, 128),
    kodeBarang: (input.kodeBarang || '').trim().slice(0, FIELD_LIMITS.kodeBarangMax),
    namaBarang: (input.namaBarang.trim() || 'Aset Inventaris').slice(0, FIELD_LIMITS.namaBarangMax),
    siapa: (input.siapa.trim() || actor.changedBy || 'Petugas').slice(0, 160),
    dimana: (input.dimana.trim() || 'Gudang Utama').slice(0, 160),
    kapan: (input.kapan.trim() || getLocalDateTimeString()).slice(0, 40),
    fotoBukti: (input.fotoBukti || '').slice(0, FIELD_LIMITS.gambarMax),
    keterangan: (input.keterangan || '').trim().slice(0, FIELD_LIMITS.keteranganMax),
    tipeMutasi: (input.tipeMutasi || 'Transfer / Relokasi').trim().slice(0, 120),
    lokasiAsal: (input.lokasiAsal || '').trim().slice(0, 160),
    nomorReferensi: (input.nomorReferensi || '').trim().slice(0, 80),
    penerima: (input.penerima || '').trim().slice(0, 160),
    kondisiBarang: (input.kondisiBarang || 'Baik / Siap Pakai').trim().slice(0, 80),
    penggunaBarang: (input.penggunaBarang || '').trim().slice(0, 120),
    syncMasterPengguna: Boolean(input.syncMasterPengguna),
    createdByEmail: actor.changedByEmail.slice(0, 160),
    createdAt: serverTimestamp(),
  };
  try {
    await commitWithOfflineSupport(setDoc(ref, payload));
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, ITEM_MOVEMENTS_COLLECTION);
    throw error;
  }
}

export async function deleteItemMovement(id: string): Promise<void> {
  const ref = doc(db, ITEM_MOVEMENTS_COLLECTION, id);
  try {
    await commitWithOfflineSupport(deleteDoc(ref));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, ITEM_MOVEMENTS_COLLECTION);
    throw error;
  }
}

export const MASTER_LOCATIONS_COLLECTION = 'master_locations';

function sanitizeMasterLocationInput(input: LocationFormInput): {
  kode: string;
  nama: string;
  kategori: string;
  gedung: string;
  lantaiZona: string;
  pic: string;
  kontak: string;
  akses: string;
  kapasitas: string;
  status: LocationStatus;
  deskripsi: string;
  urutan: number;
} {
  const kode = input.kode
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .slice(0, 40);
  const nama = input.nama.trim().replace(/\s+/g, ' ').slice(0, 160);
  const kategori = (input.kategori || 'Gudang & Logistik').trim().slice(0, 80);
  const gedung = input.gedung.trim().replace(/\s+/g, ' ').slice(0, 120);
  const lantaiZona = (input.lantaiZona || '').trim().slice(0, 120);
  const pic = (input.pic || '').trim().slice(0, 120);
  const kontak = (input.kontak || '').trim().slice(0, 80);
  const akses = (input.akses || 'Akses Bebas Staf').trim().slice(0, 120);
  const kapasitas = (input.kapasitas || '').trim().slice(0, 120);
  const status: LocationStatus = LOCATION_STATUS_LIST.includes(input.status)
    ? input.status
    : 'Aktif / Siaga';
  const deskripsi = (input.deskripsi || '').trim().slice(0, 400);
  const urutan = Math.min(10000, Math.max(0, Math.round(Number(input.urutan) || 0)));

  if (!kode) {
    throw new Error('Kode lokasi wajib diisi.');
  }
  if (!nama) {
    throw new Error('Nama lokasi tujuan wajib diisi.');
  }
  if (!gedung) {
    throw new Error('Gedung atau fasilitas lokasi wajib diisi.');
  }

  return {
    kode,
    nama,
    kategori,
    gedung,
    lantaiZona,
    pic,
    kontak,
    akses,
    kapasitas,
    status,
    deskripsi,
    urutan,
  };
}

async function ensureUniqueMasterLocationIdentity(
  kode: string,
  nama: string,
  excludeId?: string,
): Promise<void> {
  const q = query(collection(db, MASTER_LOCATIONS_COLLECTION));
  let snap;
  try {
    snap = await getDocsOfflineAware(q);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, MASTER_LOCATIONS_COLLECTION);
  }

  const targetKode = kode.trim().toLowerCase();
  const targetNama = nama.trim().toLowerCase();

  for (const docSnap of snap.docs) {
    if (excludeId && docSnap.id === excludeId) continue;
    const d = docSnap.data();
    const existingKode = String(d.kode ?? '').trim().toLowerCase();
    const existingNama = String(d.nama ?? '').trim().toLowerCase();

    if (existingKode === targetKode) {
      throw new Error(
        `Kode lokasi "${kode}" sudah digunakan oleh "${String(d.nama ?? '')}".`,
      );
    }
    if (existingNama === targetNama) {
      throw new Error(
        `Nama lokasi "${nama}" sudah terdaftar dengan kode "${String(d.kode ?? '')}".`,
      );
    }
  }
}

export function subscribeToMasterLocations(
  onData: (locations: LocationRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!auth.currentUser) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, MASTER_LOCATIONS_COLLECTION));
  return onSnapshot(
    q,
    (snapshot) => {
      const records: LocationRecord[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const rawStatus = String(d.status || 'Aktif / Siaga') as LocationStatus;
        records.push({
          id: docSnap.id,
          ownerId: String(d.ownerId || ''),
          kode: String(d.kode || ''),
          nama: String(d.nama || ''),
          kategori: String(d.kategori || 'Gudang & Logistik'),
          gedung: String(d.gedung || ''),
          lantaiZona: String(d.lantaiZona || ''),
          pic: String(d.pic || ''),
          kontak: String(d.kontak || ''),
          akses: String(d.akses || ''),
          kapasitas: String(d.kapasitas || ''),
          status: LOCATION_STATUS_LIST.includes(rawStatus)
            ? rawStatus
            : 'Aktif / Siaga',
          deskripsi: String(d.deskripsi || ''),
          urutan: typeof d.urutan === 'number' ? d.urutan : 999,
          isDefault: Boolean(d.isDefault),
          isCustom: !Boolean(d.isDefault),
        });
      });
      records.sort((a, b) => {
        const ua = a.urutan ?? 999;
        const ub = b.urutan ?? 999;
        if (ua !== ub) return ua - ub;
        return a.kode.localeCompare(b.kode);
      });
      onData(records);
    },
    (error) => {
      if (!auth.currentUser) return;
      logFirestoreError(error, OperationType.LIST, MASTER_LOCATIONS_COLLECTION);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
  );
}

export async function seedDefaultMasterLocations(
  ownerId: string,
  existingLocations: LocationRecord[] = [],
): Promise<number> {
  const safeOwnerId = (auth.currentUser?.uid || ownerId || '').trim().slice(0, FIELD_LIMITS.ownerIdMax);
  const existingKodes = new Set(
    existingLocations.map((l) => l.kode.trim().toLowerCase()),
  );
  const existingNamas = new Set(
    existingLocations.map((l) => l.nama.trim().toLowerCase()),
  );
  const existingIds = new Set(existingLocations.map((l) => l.id));

  const initialMissing = DEFAULT_MASTER_LOCATIONS.filter((def) => {
    return (
      !existingIds.has(def.id) &&
      !existingKodes.has(def.kode.toLowerCase()) &&
      !existingNamas.has(def.nama.toLowerCase())
    );
  });

  if (initialMissing.length === 0) return 0;

  try {
    const q = query(collection(db, MASTER_LOCATIONS_COLLECTION));
    let serverSnap: QuerySnapshot<DocumentData>;
    try {
      serverSnap = await getDocsFromServer(q);
    } catch {
      serverSnap = await getDocsOfflineAware(q);
    }
    for (const docSnap of serverSnap.docs) {
      existingIds.add(docSnap.id);
      const d = docSnap.data();
      const kode = String(d.kode ?? '').trim().toLowerCase();
      const nama = String(d.nama ?? '').trim().toLowerCase();
      if (kode) existingKodes.add(kode);
      if (nama) existingNamas.add(nama);
    }
  } catch {
    // Proceed with known local records if server check is unavailable
  }

  const missing = initialMissing.filter((def) => {
    return (
      !existingIds.has(def.id) &&
      !existingKodes.has(def.kode.toLowerCase()) &&
      !existingNamas.has(def.nama.toLowerCase())
    );
  });

  if (missing.length === 0) return 0;

  const batch = writeBatch(db);
  missing.forEach((def, idx) => {
    const ref = doc(db, MASTER_LOCATIONS_COLLECTION, def.id);
    batch.set(ref, {
      ownerId: safeOwnerId,
      kode: def.kode.slice(0, 40),
      nama: def.nama.slice(0, 160),
      kategori: String(def.kategori).slice(0, 80),
      gedung: def.gedung.slice(0, 120),
      lantaiZona: def.lantaiZona.slice(0, 120),
      pic: def.pic.slice(0, 120),
      kontak: def.kontak.slice(0, 80),
      akses: def.akses.slice(0, 120),
      kapasitas: def.kapasitas.slice(0, 120),
      status: def.status,
      deskripsi: def.deskripsi.slice(0, 400),
      urutan: def.urutan ?? idx + 1,
      isDefault: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await commitWithOfflineSupport(batch.commit());
    return missing.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, MASTER_LOCATIONS_COLLECTION);
    throw error;
  }
}

export async function createMasterLocation(
  ownerId: string,
  input: LocationFormInput,
): Promise<string> {
  const safeOwnerId = (auth.currentUser?.uid || ownerId || '').trim().slice(0, FIELD_LIMITS.ownerIdMax);
  const clean = sanitizeMasterLocationInput(input);
  await ensureUniqueMasterLocationIdentity(clean.kode, clean.nama);

  const id = generateSafeId('loc');
  const ref = doc(db, MASTER_LOCATIONS_COLLECTION, id);

  try {
    await commitWithOfflineSupport(
      setDoc(ref, {
        ownerId: safeOwnerId,
        ...clean,
        isDefault: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return id;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `${MASTER_LOCATIONS_COLLECTION}/${id}`,
    );
    throw error;
  }
}

export async function updateMasterLocation(
  previousRecord: LocationRecord,
  input: LocationFormInput,
): Promise<void> {
  const clean = sanitizeMasterLocationInput({
    ...input,
    urutan: input.urutan ?? previousRecord.urutan ?? 99,
  });
  await ensureUniqueMasterLocationIdentity(
    clean.kode,
    clean.nama,
    previousRecord.id,
  );

  const ref = doc(db, MASTER_LOCATIONS_COLLECTION, previousRecord.id);
  try {
    await commitWithOfflineSupport(
      updateDoc(ref, {
        ...clean,
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${MASTER_LOCATIONS_COLLECTION}/${previousRecord.id}`,
    );
    throw error;
  }
}

export async function deleteMasterLocation(locationId: string): Promise<void> {
  const ref = doc(db, MASTER_LOCATIONS_COLLECTION, locationId);
  try {
    await commitWithOfflineSupport(deleteDoc(ref));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${MASTER_LOCATIONS_COLLECTION}/${locationId}`,
    );
    throw error;
  }
}

export async function deleteAllMasterLocations(locations: LocationRecord[]): Promise<number> {
  if (locations.length === 0) return 0;
  const CHUNK_SIZE = 400;
  let deletedCount = 0;
  for (let i = 0; i < locations.length; i += CHUNK_SIZE) {
    const slice = locations.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    slice.forEach((loc) => {
      const ref = doc(db, MASTER_LOCATIONS_COLLECTION, loc.id);
      batch.delete(ref);
      deletedCount += 1;
    });
    try {
      await commitWithOfflineSupport(batch.commit());
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, MASTER_LOCATIONS_COLLECTION);
      throw error;
    }
  }
  return deletedCount;
}



