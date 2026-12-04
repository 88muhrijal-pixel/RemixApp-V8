import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCheck,
  Clock,
  Eye,
  PackagePlus,
  Search,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { NotifikasiFilter, NotifikasiItem } from '../types/notifikasi';
import {
  createTestNotifikasi,
  deleteNotifikasi,
  markAllNotifikasiAsRead,
  markNotifikasiAsRead,
} from '../lib/notifikasiFirebase';
import { useNotification } from './NotificationProvider';

interface AdminNotifikasiModalProps {
  open: boolean;
  onClose: () => void;
  notifications: NotifikasiItem[];
  unreadCount: number;
  loading?: boolean;
  adminUid: string;
  onOpenItemDetail?: (itemId: string) => void;
  onOpenResetSettings?: () => void;
}

export function AdminNotifikasiModal({
  open,
  onClose,
  notifications,
  unreadCount: _unreadCount,
  loading = false,
  adminUid,
  onOpenItemDetail,
  onOpenResetSettings,
}: AdminNotifikasiModalProps) {
  const { notifySuccess, notifyError } = useNotification();
  const [activeFilter, setActiveFilter] = useState<NotifikasiFilter>('semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const filteredItems = useMemo(() => {
    return notifications.filter((notif) => {
      // Tab filter
      if (activeFilter === 'penambahan' && notif.tipe !== 'penambahan_barang') {
        return false;
      }
      if (activeFilter === 'status_penting' && notif.tipe !== 'perubahan_status') {
        return false;
      }
      if (activeFilter === 'belum_dibaca' && notif.dibaca) {
        return false;
      }

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = notif.namaBarang.toLowerCase().includes(q);
        const matchesSn = notif.snBarang.toLowerCase().includes(q);
        const matchesKode = (notif.kodeBarang || '').toLowerCase().includes(q);
        const matchesMsg = notif.pesan.toLowerCase().includes(q);
        const matchesActor = notif.dibuatOleh.toLowerCase().includes(q);
        const matchesStatus = (notif.statusSesudah || '').toLowerCase().includes(q);
        if (!matchesName && !matchesSn && !matchesKode && !matchesMsg && !matchesActor && !matchesStatus) {
          return false;
        }
      }

      return true;
    });
  }, [notifications, activeFilter, searchQuery]);

  const counts = useMemo(() => {
    return {
      semua: notifications.length,
      penambahan: notifications.filter((n) => n.tipe === 'penambahan_barang').length,
      status_penting: notifications.filter((n) => n.tipe === 'perubahan_status').length,
      belum_dibaca: notifications.filter((n) => !n.dibaca).length,
      sudah_dibaca: notifications.filter((n) => n.dibaca).length,
    };
  }, [notifications]);

  const handleMarkAllRead = async () => {
    const unreadIds = notifications.filter((n) => !n.dibaca).map((n) => n.id);
    if (unreadIds.length === 0) return;
    setActionInProgress('all_read');
    try {
      await markAllNotifikasiAsRead(unreadIds, adminUid);
      notifySuccess(
        'Semua Notifikasi Ditandai Dibaca',
        `${unreadIds.length} notifikasi berhasil diperbarui sebagai sudah dibaca.`,
      );
    } catch (err) {
      notifyError(
        'Gagal Memperbarui Notifikasi',
        err instanceof Error ? err.message : 'Terjadi kendala saat memperbarui status dibaca.',
      );
    } finally {
      setActionInProgress(null);
    }
  };

  const handleToggleRead = async (notif: NotifikasiItem) => {
    setActionInProgress(notif.id);
    try {
      if (!notif.dibaca) {
        await markNotifikasiAsRead(notif.id, adminUid);
      }
    } catch (err) {
      notifyError(
        'Gagal Memperbarui Notifikasi',
        err instanceof Error ? err.message : 'Terjadi kendala saat memperbarui notifikasi.',
      );
    } finally {
      setActionInProgress(null);
    }
  };

  const handleDelete = async (notifId: string) => {
    setActionInProgress(notifId);
    try {
      await deleteNotifikasi(notifId);
      notifySuccess(
        'Notifikasi Dihapus',
        'Rekaman notifikasi berhasil dihapus dari tabel notifikasi.',
      );
    } catch (err) {
      notifyError(
        'Gagal Menghapus Notifikasi',
        err instanceof Error ? err.message : 'Terjadi kendala saat menghapus notifikasi.',
      );
    } finally {
      setActionInProgress(null);
    }
  };

  const handleSendTestAlert = async () => {
    setSendingTest(true);
    try {
      await createTestNotifikasi();
      notifySuccess(
        'Notifikasi Uji Coba Terkirim',
        'Data berhasil dicatat ke tabel "notifikasi" dan alert real-time akan muncul.',
      );
    } catch (err) {
      notifyError(
        'Gagal Mengirim Uji Coba',
        err instanceof Error ? err.message : 'Terjadi kendala saat mengirim notifikasi.',
      );
    } finally {
      setSendingTest(false);
    }
  };

  const modalNode = (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={onClose}
          />

          {/* Modal Container */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-admin-notifikasi-title"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative flex flex-col w-full max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200 dark:bg-slate-900 dark:border-slate-800"
          >
            {/* Modal Header */}
            <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-linear-to-r from-slate-900 via-[#0f294a] to-slate-900 px-5 py-4 text-white dark:border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400 ring-1 ring-amber-400/30">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="modal-admin-notifikasi-title"
                      className="font-display text-base font-bold text-white tracking-wide"
                    >
                      Pusat Notifikasi Admin Utama
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30 whitespace-nowrap">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                      Live Firestore · tabel notifikasi
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-300">
                    Pemantauan peringatan real-time atas penambahan barang dan perubahan status penting aset
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleSendTestAlert}
                  disabled={sendingTest || actionInProgress !== null}
                  title="Kirim notifikasi simulasi untuk menguji sistem alert"
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20 active:scale-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  <span>{sendingTest ? 'Mengirim...' : 'Uji Coba Alert'}</span>
                </button>

                {onOpenResetSettings && (
                  <button
                    type="button"
                    onClick={onOpenResetSettings}
                    title="Menu reset notifikasi & log dipindahkan ke Pengaturan Aplikasi"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 border border-white/15 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/20 active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-sky-300" />
                    <span className="hidden sm:inline">Kelola Reset di Pengaturan</span>
                    <span className="sm:hidden">Pengaturan</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup jendela notifikasi"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/15 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Toolbar: Filter Tabs & Search */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/50">
              {/* Category Filter Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                <button
                  type="button"
                  onClick={() => setActiveFilter('semua')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    activeFilter === 'semua'
                      ? 'bg-slate-900 text-white shadow-xs dark:bg-sky-600'
                      : 'bg-white text-slate-600 hover:bg-slate-200/70 border border-slate-200 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  Semua ({counts.semua})
                </button>

                <button
                  type="button"
                  onClick={() => setActiveFilter('penambahan')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    activeFilter === 'penambahan'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-white text-emerald-700 hover:bg-emerald-50 border border-emerald-200 dark:bg-slate-800 dark:border-emerald-900/60 dark:text-emerald-300'
                  }`}
                >
                  <PackagePlus className="h-3.5 w-3.5" />
                  <span>Penambahan ({counts.penambahan})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveFilter('status_penting')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    activeFilter === 'status_penting'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-white text-amber-800 hover:bg-amber-50 border border-amber-200 dark:bg-slate-800 dark:border-amber-900/60 dark:text-amber-300'
                  }`}
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>Status Penting ({counts.status_penting})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveFilter('belum_dibaca')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    activeFilter === 'belum_dibaca'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'bg-white text-rose-700 hover:bg-rose-50 border border-rose-200 dark:bg-slate-800 dark:border-rose-900/60 dark:text-rose-300'
                  }`}
                >
                  <span>Belum Dibaca ({counts.belum_dibaca})</span>
                </button>
              </div>

              {/* Search & Actions */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-56">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari aset / SN / status..."
                    className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {counts.belum_dibaca > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    disabled={actionInProgress !== null}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-50 border border-sky-200 px-3 py-1.5 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-100 active:scale-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 dark:bg-sky-950/50 dark:border-sky-800 dark:text-sky-300"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Tandai Semua Dibaca</span>
                    <span className="sm:hidden">Tandai Dibaca</span>
                  </button>
                )}
              </div>
            </div>

            {/* Notification List Container */}
            <div className="min-h-[240px] flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 p-2 sm:p-3">
              {loading && notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-slate-500">
                  <Clock className="h-8 w-8 animate-spin text-sky-500 mb-2" />
                  <p className="text-sm font-medium">Memuat data dari tabel notifikasi...</p>
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 mb-3 dark:bg-slate-800">
                    <Shield className="h-6 w-6" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    Tidak Ada Notifikasi
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 max-w-sm dark:text-slate-400">
                    {searchQuery
                      ? 'Tidak ditemukan notifikasi yang cocok dengan kata kunci pencarian.'
                      : activeFilter === 'belum_dibaca'
                        ? 'Semua notifikasi penting telah dibaca oleh Admin Utama.'
                        : 'Setiap penambahan barang baru atau perubahan status operasional penting akan tercatat secara real-time di sini.'}
                  </p>
                  <button
                    type="button"
                    onClick={handleSendTestAlert}
                    disabled={sendingTest}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-all hover:bg-slate-800 cursor-pointer dark:bg-sky-600 dark:hover:bg-sky-500"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                    <span>Coba Kirim Notifikasi Uji Coba Sekarang</span>
                  </button>
                </div>
              ) : (
                filteredItems.map((notif) => {
                  const isNewItem = notif.tipe === 'penambahan_barang';
                  const isCritical = notif.level === 'kritis';
                  const isUnread = !notif.dibaca;

                  return (
                    <div
                      key={notif.id}
                      className={`group relative rounded-xl p-3.5 transition-all mb-2 ${
                        isUnread
                          ? isCritical
                            ? 'bg-rose-50/80 border border-rose-200 dark:bg-rose-950/30 dark:border-rose-900/60'
                            : isNewItem
                              ? 'bg-emerald-50/80 border border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-900/60'
                              : 'bg-amber-50/80 border border-amber-200 dark:bg-amber-950/30 dark:border-amber-900/60'
                          : 'bg-white hover:bg-slate-50 border border-slate-100 dark:bg-slate-800/40 dark:border-slate-800 dark:hover:bg-slate-800/80'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          {/* Status Icon Indicator */}
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-xs ring-1 ${
                              isCritical
                                ? 'bg-rose-100 text-rose-700 ring-rose-300 dark:bg-rose-900/50 dark:text-rose-300 dark:ring-rose-800'
                                : isNewItem
                                  ? 'bg-emerald-100 text-emerald-700 ring-emerald-300 dark:bg-emerald-900/50 dark:text-emerald-300 dark:ring-emerald-800'
                                  : 'bg-amber-100 text-amber-700 ring-amber-300 dark:bg-amber-900/50 dark:text-amber-300 dark:ring-amber-800'
                            }`}
                          >
                            {isCritical ? (
                              <AlertCircle className="h-5 w-5" />
                            ) : isNewItem ? (
                              <PackagePlus className="h-5 w-5" />
                            ) : (
                              <AlertTriangle className="h-5 w-5" />
                            )}
                          </div>

                          {/* Content Body */}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isUnread && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-1.5 py-0.5 text-[9px] font-bold text-white uppercase tracking-wider">
                                  Baru
                                </span>
                              )}

                              <span
                                className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                  isCritical
                                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                    : isNewItem
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                }`}
                              >
                                {isNewItem
                                  ? 'Penambahan Barang'
                                  : isCritical
                                    ? 'Status Kritis / Rusak'
                                    : 'Perubahan Status'}
                              </span>

                              <h4 className="font-display text-xs font-bold text-slate-900 dark:text-white truncate">
                                {notif.judul}
                              </h4>
                            </div>

                            {/* Message Description */}
                            <p className="mt-1 text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
                              {notif.pesan}
                            </p>

                            {/* Metadata Badges */}
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {notif.namaBarang}
                              </span>
                              <span>·</span>
                              <span className="font-mono text-[10px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                                SN: {notif.snBarang}
                              </span>
                              {notif.statusSebelum && notif.statusSesudah && (
                                <>
                                  <span>·</span>
                                  <span className="inline-flex items-center gap-1">
                                    <span className="text-slate-400 line-through">
                                      {notif.statusSebelum}
                                    </span>
                                    <ArrowRight className="h-2.5 w-2.5 text-slate-400" />
                                    <span
                                      className={`font-semibold ${
                                        isCritical
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-amber-600 dark:text-amber-400'
                                      }`}
                                    >
                                      {notif.statusSesudah}
                                    </span>
                                  </span>
                                </>
                              )}
                              <span>·</span>
                              <span>
                                Oleh: <strong>{notif.dibuatOleh}</strong>
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Right Action Buttons */}
                        <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/60 dark:border-slate-800">
                          <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                            {notif.tanggal} {notif.jam}
                          </span>

                          <div className="flex items-center gap-1.5">
                            {onOpenItemDetail && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenItemDetail(notif.itemId);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-sky-50 border border-sky-200 px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition-colors hover:bg-sky-100 cursor-pointer dark:bg-sky-950/60 dark:border-sky-800 dark:text-sky-300"
                              >
                                <Eye className="h-3 w-3" />
                                <span>Lihat Unit</span>
                              </button>
                            )}

                            {isUnread && (
                              <button
                                type="button"
                                onClick={() => handleToggleRead(notif)}
                                disabled={actionInProgress !== null}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-1 text-[11px] font-medium text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50 cursor-pointer dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-300"
                              >
                                <Check className="h-3 w-3" />
                                <span className="hidden sm:inline">Dibaca</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleDelete(notif.id)}
                              disabled={actionInProgress !== null}
                              title="Hapus rekaman notifikasi ini"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:hover:bg-rose-950/50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
                <span className="tabular-nums">
                  Menampilkan <strong>{filteredItems.length}</strong> dari <strong>{notifications.length}</strong> total rekaman notifikasi
                </span>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-slate-200 px-4 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalNode, document.body)
    : modalNode;
}
