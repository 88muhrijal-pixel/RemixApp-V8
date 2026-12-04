import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  deleteDoc,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import {
  auth,
  commitWithOfflineSupport,
  db,
  getDocOfflineAware,
  getDocsOfflineAware,
  handleFirestoreError,
  logFirestoreError,
} from './firebase';
import { OperationType, parseLocalDateTimeMs } from '../types/inventory';
import type { NotifikasiItem } from '../types/notifikasi';

export const NOTIFIKASI_COLLECTION = 'notifikasi';

function generateNotifId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).substring(2, 8);
  return `ntf_${ts}_${rand}`;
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

function formatLocalDateYmd(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatLocalTimeHHmm(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function parseNotifTimestampMs(item: NotifikasiItem): number {
  const serverMs = item.createdAt?.toMillis?.();
  if (typeof serverMs === 'number' && Number.isFinite(serverMs)) {
    return serverMs;
  }
  if (!item.tanggal) return 0;
  const trimmedDate = item.tanggal.trim();
  const dateOnlyMatch = /^(\d{4}-\d{2}-\d{2})/.exec(trimmedDate);
  const normalizedTime = (item.jam || '00:00').trim().replace(/\./g, ':');
  const timePart = /^\d{2}:\d{2}(:\d{2})?$/.test(normalizedTime)
    ? normalizedTime
    : '00:00';
  if (dateOnlyMatch) {
    const parsed = parseLocalDateTimeMs(`${dateOnlyMatch[1]} ${timePart}`);
    if (parsed > 0) return parsed;
  }
  return parseLocalDateTimeMs(trimmedDate);
}

export function buildNotifikasiPayload(
  params: Omit<NotifikasiItem, 'id' | 'createdAt'>,
): Record<string, unknown> {
  const now = new Date();
  const rawDate = (params.tanggal ?? '').trim();
  const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? rawDate
    : formatLocalDateYmd(now);
  const rawTime = (params.jam ? params.jam.trim().replace(/\./g, ':') : '');
  const timeStr = /^\d{2}:\d{2}(:\d{2})?$/.test(rawTime)
    ? rawTime
    : formatLocalTimeHHmm(now);

  const cleanJudul = params.judul.trim().slice(0, 160) || 'Notifikasi Inventaris';
  const cleanPesan = params.pesan.trim().slice(0, 500) || 'Pembaruan data inventaris.';
  const cleanItemId = params.itemId.trim().slice(0, 128) || 'sistem';
  const cleanNamaBarang = params.namaBarang.trim().slice(0, 160) || 'Aset Inventaris';
  const cleanDibuatOleh = params.dibuatOleh.trim().slice(0, 160) || 'Sistem';
  const cleanKodeBarang = params.kodeBarang?.trim().slice(0, 80);
  const cleanKategori = params.kategori?.trim().slice(0, 120);
  const cleanStatusSebelum = params.statusSebelum?.trim().slice(0, 60);
  const cleanStatusSesudah = params.statusSesudah?.trim().slice(0, 60);
  const cleanEmail = params.dibuatOlehEmail?.trim().slice(0, 160);
  const cleanUid = params.dibuatOlehUid?.trim().slice(0, 128);

  return {
    tipe: params.tipe,
    judul: cleanJudul,
    pesan: cleanPesan,
    level: params.level,
    itemId: cleanItemId,
    namaBarang: cleanNamaBarang,
    ...(cleanKodeBarang ? { kodeBarang: cleanKodeBarang } : {}),
    snBarang: (params.snBarang ?? '').trim().slice(0, 80),
    ...(cleanKategori ? { kategori: cleanKategori } : {}),
    ...(cleanStatusSebelum ? { statusSebelum: cleanStatusSebelum } : {}),
    ...(cleanStatusSesudah ? { statusSesudah: cleanStatusSesudah } : {}),
    isPenting: Boolean(params.isPenting),
    dibuatOleh: cleanDibuatOleh,
    ...(cleanEmail ? { dibuatOlehEmail: cleanEmail } : {}),
    ...(cleanUid ? { dibuatOlehUid: cleanUid } : {}),
    dibaca: Boolean(params.dibaca),
    ...(params.dibacaAt ? { dibacaAt: params.dibacaAt.slice(0, 40) } : {}),
    ...(params.dibacaOleh ? { dibacaOleh: params.dibacaOleh.slice(0, 128) } : {}),
    tanggal: dateStr,
    jam: timeStr,
    createdAt: serverTimestamp(),
  };
}

/**
 * Stage writing a notification inside an existing Firestore writeBatch
 */
export function queueNotifikasiInBatch(
  batch: WriteBatch,
  params: Omit<NotifikasiItem, 'id' | 'createdAt'>,
): string {
  const notifId = generateNotifId();
  const notifRef = doc(db, NOTIFIKASI_COLLECTION, notifId);
  batch.set(notifRef, buildNotifikasiPayload(params));
  return notifId;
}

/**
 * Creates a notification record directly in Firestore
 */
export async function createNotifikasi(
  params: Omit<NotifikasiItem, 'id' | 'createdAt'>,
): Promise<string> {
  const notifId = generateNotifId();
  const notifRef = doc(db, NOTIFIKASI_COLLECTION, notifId);
  const payload = buildNotifikasiPayload(params);

  try {
    const batch = writeBatch(db);
    batch.set(notifRef, payload);
    await commitWithOfflineSupport(batch.commit());
    return notifId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `${NOTIFIKASI_COLLECTION}/${notifId}`,
    );
  }
}

/**
 * Real-time listener for all notifikasi records (ordered by latest)
 */
export function subscribeToNotifikasi(
  onData: (items: NotifikasiItem[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  if (!auth.currentUser) {
    onData([]);
    return () => {};
  }

  const q = query(
    collection(db, NOTIFIKASI_COLLECTION),
    limit(100),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const results: NotifikasiItem[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        results.push({
          id: docSnap.id,
          tipe: d.tipe ?? 'info',
          judul: d.judul ?? '',
          pesan: d.pesan ?? '',
          level: d.level ?? 'info',
          itemId: d.itemId ?? '',
          namaBarang: d.namaBarang ?? '',
          kodeBarang: d.kodeBarang,
          snBarang: d.snBarang ?? '',
          kategori: d.kategori,
          statusSebelum: d.statusSebelum,
          statusSesudah: d.statusSesudah,
          isPenting: Boolean(d.isPenting),
          dibuatOleh: d.dibuatOleh ?? '',
          dibuatOlehEmail: d.dibuatOlehEmail,
          dibuatOlehUid: d.dibuatOlehUid,
          dibaca: Boolean(d.dibaca),
          dibacaAt: d.dibacaAt,
          dibacaOleh: d.dibacaOleh,
          tanggal: d.tanggal ?? '',
          jam: d.jam ?? '',
          createdAt: d.createdAt ?? null,
        });
      });

      // Sort in-memory descending by timestamp or date/time
      results.sort((a, b) => parseNotifTimestampMs(b) - parseNotifTimestampMs(a));

      onData(results);
    },
    (error) => {
      if (!auth.currentUser) return;
      logFirestoreError(error, OperationType.LIST, NOTIFIKASI_COLLECTION);
      if (onError) {
        onError(error);
      }
    },
  );
}

function buildRepairedNotifikasiPayload(
  raw: Record<string, unknown>,
  notifId: string,
  now: string,
  adminUid?: string,
) {
  const tipeRaw = String(raw.tipe ?? '').trim();
  const tipe =
    tipeRaw === 'penambahan_barang' ||
    tipeRaw === 'perubahan_status' ||
    tipeRaw === 'peringatan' ||
    tipeRaw === 'info'
      ? tipeRaw
      : 'info';
  const levelRaw = String(raw.level ?? '').trim();
  const level =
    levelRaw === 'info' || levelRaw === 'penting' || levelRaw === 'kritis'
      ? levelRaw
      : 'info';
  const rawTanggal = String(raw.tanggal ?? '').trim();
  const dateOnlyMatch = /^(\d{4}-\d{2}-\d{2})/.exec(rawTanggal);
  const tanggal = dateOnlyMatch ? dateOnlyMatch[1] : formatLocalDateYmd();
  const rawJam = String(raw.jam ?? '').trim().replace(/\./g, ':');
  const jam = /^\d{2}:\d{2}(:\d{2})?$/.test(rawJam) ? rawJam : formatLocalTimeHHmm();

  return {
    tipe,
    judul: (String(raw.judul ?? '').trim() || 'Notifikasi Inventaris').slice(0, 160),
    pesan: (String(raw.pesan ?? '').trim() || 'Pembaruan data inventaris.').slice(0, 500),
    level,
    itemId: (String(raw.itemId ?? '').trim() || notifId).slice(0, 128),
    namaBarang: (String(raw.namaBarang ?? '').trim() || 'Aset Inventaris').slice(0, 160),
    ...(typeof raw.kodeBarang === 'string' && raw.kodeBarang.trim()
      ? { kodeBarang: raw.kodeBarang.trim().slice(0, 80) }
      : {}),
    snBarang: String(raw.snBarang ?? '').trim().slice(0, 80),
    ...(typeof raw.kategori === 'string' && raw.kategori.trim()
      ? { kategori: raw.kategori.trim().slice(0, 120) }
      : {}),
    ...(typeof raw.statusSebelum === 'string' && raw.statusSebelum.trim()
      ? { statusSebelum: raw.statusSebelum.trim().slice(0, 60) }
      : {}),
    ...(typeof raw.statusSesudah === 'string' && raw.statusSesudah.trim()
      ? { statusSesudah: raw.statusSesudah.trim().slice(0, 60) }
      : {}),
    isPenting: typeof raw.isPenting === 'boolean' ? raw.isPenting : true,
    dibuatOleh: (String(raw.dibuatOleh ?? '').trim() || 'Sistem').slice(0, 160),
    ...(typeof raw.dibuatOlehEmail === 'string' && raw.dibuatOlehEmail.trim()
      ? { dibuatOlehEmail: raw.dibuatOlehEmail.trim().slice(0, 160) }
      : {}),
    ...(typeof raw.dibuatOlehUid === 'string' && raw.dibuatOlehUid.trim()
      ? { dibuatOlehUid: raw.dibuatOlehUid.trim().slice(0, 128) }
      : {}),
    dibaca: true,
    dibacaAt: now.slice(0, 40),
    ...(adminUid ? { dibacaOleh: adminUid.slice(0, 128) } : {}),
    tanggal,
    jam,
    createdAt: raw.createdAt instanceof Timestamp ? raw.createdAt : serverTimestamp(),
  };
}

/**
 * Mark a single notification as read
 */
export async function markNotifikasiAsRead(
  notifId: string,
  adminUid?: string,
): Promise<void> {
  const notifRef = doc(db, NOTIFIKASI_COLLECTION, notifId);
  const now = new Date().toISOString();
  try {
    await commitWithOfflineSupport(
      updateDoc(notifRef, {
        dibaca: true,
        dibacaAt: now,
        ...(adminUid ? { dibacaOleh: adminUid } : {}),
      }),
    );
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'permission-denied') {
      try {
        const snap = await getDocOfflineAware(notifRef);
        if (snap.exists()) {
          const repaired = buildRepairedNotifikasiPayload(
            snap.data() as Record<string, unknown>,
            notifId,
            now,
            adminUid,
          );
          await commitWithOfflineSupport(setDoc(notifRef, repaired));
          return;
        }
      } catch {
        // Fall through to standard Firestore error handler
      }
    }
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${NOTIFIKASI_COLLECTION}/${notifId}`,
    );
  }
}

/**
 * Mark all given unread notifications as read
 */
export async function markAllNotifikasiAsRead(
  notifIds: string[],
  adminUid?: string,
): Promise<void> {
  const uniqueIds = Array.from(
    new Set(notifIds.filter((id) => typeof id === 'string' && id.trim().length > 0)),
  );
  if (uniqueIds.length === 0) return;

  const now = new Date().toISOString();
  const CHUNK_SIZE = 400;

  for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    chunk.forEach((id) => {
      const ref = doc(db, NOTIFIKASI_COLLECTION, id);
      batch.update(ref, {
        dibaca: true,
        dibacaAt: now,
        ...(adminUid ? { dibacaOleh: adminUid } : {}),
      });
    });

    try {
      await commitWithOfflineSupport(batch.commit());
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'permission-denied') {
        for (const id of chunk) {
          await markNotifikasiAsRead(id, adminUid);
        }
        continue;
      }
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        NOTIFIKASI_COLLECTION,
      );
    }
  }
}

/**
 * Delete a notification record (Admin only)
 */
export async function deleteNotifikasi(notifId: string): Promise<void> {
  const notifRef = doc(db, NOTIFIKASI_COLLECTION, notifId);
  try {
    await commitWithOfflineSupport(deleteDoc(notifRef));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${NOTIFIKASI_COLLECTION}/${notifId}`,
    );
  }
}

const FIRESTORE_DELETE_BATCH_LIMIT = 450;

/**
 * Delete multiple notification records by ID using chunked Firestore writeBatches (Admin only)
 */
export async function deleteNotifikasiBatch(notifIds: string[]): Promise<number> {
  const uniqueIds = Array.from(new Set(notifIds.filter((id) => typeof id === 'string' && id.trim().length > 0)));
  if (uniqueIds.length === 0) return 0;

  try {
    let deletedCount = 0;
    for (let i = 0; i < uniqueIds.length; i += FIRESTORE_DELETE_BATCH_LIMIT) {
      const chunk = uniqueIds.slice(i, i + FIRESTORE_DELETE_BATCH_LIMIT);
      const batch = writeBatch(db);
      chunk.forEach((id) => {
        batch.delete(doc(db, NOTIFIKASI_COLLECTION, id));
      });
      await commitWithOfflineSupport(batch.commit());
      deletedCount += chunk.length;
    }
    return deletedCount;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      NOTIFIKASI_COLLECTION,
    );
  }
}

/**
 * Reset notification history across the entire Firestore `notifikasi` collection (Admin only).
 * Queries all records directly so items beyond the 100-doc real-time listener window are also cleared.
 */
export async function resetAllNotifikasiHistory(options?: {
  onlyRead?: boolean;
}): Promise<number> {
  try {
    const snapshot = await getDocsOfflineAware(collection(db, NOTIFIKASI_COLLECTION));
    const docsToDelete = options?.onlyRead
      ? snapshot.docs.filter((docSnap) => Boolean(docSnap.data()?.dibaca))
      : snapshot.docs;

    if (docsToDelete.length === 0) return 0;

    let deletedCount = 0;
    for (let i = 0; i < docsToDelete.length; i += FIRESTORE_DELETE_BATCH_LIMIT) {
      const chunk = docsToDelete.slice(i, i + FIRESTORE_DELETE_BATCH_LIMIT);
      const batch = writeBatch(db);
      chunk.forEach((docSnap) => {
        batch.delete(docSnap.ref);
      });
      await commitWithOfflineSupport(batch.commit());
      deletedCount += chunk.length;
    }
    return deletedCount;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      NOTIFIKASI_COLLECTION,
    );
  }
}

/**
 * Test utility: send a sample alert notification for Admin Utama
 */
export async function createTestNotifikasi(
  params?: Partial<Omit<NotifikasiItem, 'id' | 'createdAt'>>,
): Promise<string> {
  const currentUser = auth.currentUser;
  const senderName = currentUser?.displayName?.trim() || 'Admin Utama';
  const senderEmail = currentUser?.email?.trim() || undefined;
  const senderUid = currentUser?.uid?.trim() || undefined;

  return createNotifikasi({
    tipe: params?.tipe ?? 'perubahan_status',
    judul: params?.judul ?? 'Uji Coba: Perubahan Status Barang Kritis',
    pesan:
      params?.pesan ??
      'Perangkat Radio HT Motorola GP328 (SN: TEST-9981) mengalami perubahan status menjadi "Rusak". Harap segera dilakukan tindak lanjut pengecekan.',
    level: params?.level ?? 'kritis',
    itemId: params?.itemId ?? 'test-item-01',
    namaBarang: params?.namaBarang ?? 'Radio HT Motorola GP328',
    kodeBarang: params?.kodeBarang ?? 'HT-0099',
    snBarang: params?.snBarang ?? 'TEST-9981',
    kategori: params?.kategori ?? 'Radio HT',
    statusSebelum: params?.statusSebelum ?? 'Tersedia',
    statusSesudah: params?.statusSesudah ?? 'Rusak',
    isPenting: true,
    dibuatOleh: senderName,
    ...(senderEmail ? { dibuatOlehEmail: senderEmail } : {}),
    ...(senderUid ? { dibuatOlehUid: senderUid } : {}),
    dibaca: false,
    tanggal: formatLocalDateYmd(),
    jam: formatLocalTimeHHmm(),
  });
}
