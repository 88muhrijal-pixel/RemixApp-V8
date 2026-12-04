import React, { useEffect, useMemo, useState } from 'react';
import {
  Building,
  Building2,
  Download,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  User,
} from 'lucide-react';
import {
  deleteMasterLocation,
  deleteAllMasterLocations,
  seedDefaultMasterLocations,
  subscribeToMasterLocations,
} from '../lib/firebase';
import {
  LOCATION_CATEGORY_LIST,
  exportLocationsToCSV,
  type LocationRecord,
} from '../utils/locationCatalog';
import { QuickLocationTableModal } from './QuickLocationTableModal';
import { PortalMultiSelectMenu } from './TableMenuControls';
import { useNotification } from './NotificationProvider';

interface MasterLokasiSettingsPanelProps {
  ownerId: string;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  allowCrud?: boolean;
  onOpenMovementView?: () => void;
}

export const MasterLokasiSettingsPanel: React.FC<MasterLokasiSettingsPanelProps> = ({
  ownerId,
  canCreate,
  canEdit,
  canDelete,
  allowCrud = true,
  onOpenMovementView,
}) => {
  const { notifySuccess, notifyError } = useNotification();
  const [locations, setLocations] = useState<LocationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [restoring, setRestoring] = useState(false);

  // Modal state for Create / Update via QuickLocationTableModal
  const [modalOpen, setModalOpen] = useState(false);
  const [modalOpenAdd, setModalOpenAdd] = useState(false);
  const [modalEditingLoc, setModalEditingLoc] = useState<LocationRecord | null>(null);

  const effectiveCanCreate = canCreate && allowCrud;
  const effectiveCanEdit = canEdit && allowCrud;
  const effectiveCanDelete = canDelete && allowCrud;

  useEffect(() => {
    if (!ownerId) {
      setLocations([]);
      setLoading(false);
      return;
    }
    const unsub = subscribeToMasterLocations(
      (data) => {
        setLocations(data);
        setLoading(false);
      },
      (err) => {
        console.warn('Gagal memuat master lokasi di Pengaturan:', err);
        setLoading(false);
      },
    );
    return () => unsub();
  }, [ownerId]);

  const filteredLocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return locations.filter((loc) => {
      const catOk = categoryFilter.length === 0 || categoryFilter.includes(loc.kategori);
      if (!catOk) return false;
      if (!q) return true;
      return (
        loc.kode.toLowerCase().includes(q) ||
        loc.nama.toLowerCase().includes(q) ||
        loc.kategori.toLowerCase().includes(q) ||
        loc.gedung.toLowerCase().includes(q) ||
        loc.lantaiZona.toLowerCase().includes(q) ||
        loc.pic.toLowerCase().includes(q) ||
        loc.kontak.toLowerCase().includes(q) ||
        loc.akses.toLowerCase().includes(q) ||
        loc.deskripsi.toLowerCase().includes(q)
      );
    });
  }, [locations, searchQuery, categoryFilter]);

  const stats = useMemo(() => {
    const activeCount = locations.filter((l) => l.status === 'Aktif / Siaga').length;
    const categoryCount = new Set(locations.map((l) => l.kategori)).size;
    const buildingCount = new Set(locations.map((l) => l.gedung)).size;
    return {
      total: locations.length,
      activeCount,
      categoryCount,
      buildingCount,
    };
  }, [locations]);

  const handleDelete = async (loc: LocationRecord) => {
    if (!effectiveCanDelete) return;
    setDeletingId(loc.id);
    try {
      await deleteMasterLocation(loc.id);
      setConfirmDeleteId(null);
      notifySuccess(
        'Lokasi Dihapus',
        `Lokasi "${loc.nama}" (${loc.kode}) telah dihapus dari database master.`,
      );
    } catch (err) {
      notifyError(
        'Gagal Menghapus Lokasi',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menghapus lokasi.',
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleRestoreDefaults = async () => {
    if (!ownerId || !effectiveCanCreate) return;
    setRestoring(true);
    try {
      const added = await seedDefaultMasterLocations(ownerId, locations);
      setConfirmRestore(false);
      if (added > 0) {
        notifySuccess(
          'Lokasi Default Dipulihkan',
          `${added} titik lokasi standar berhasil ditambahkan kembali.`,
        );
      } else {
        notifySuccess(
          'Data Sudah Lengkap',
          'Seluruh lokasi default sistem sudah tersedia di Master Lokasi.',
        );
      }
    } catch (err) {
      notifyError(
        'Gagal Memulihkan Default',
        err instanceof Error ? err.message : 'Terjadi kendala saat memulihkan lokasi default.',
      );
    } finally {
      setRestoring(false);
    }
  };

  const handleDeleteAll = async () => {
    if (!effectiveCanDelete || locations.length === 0) return;
    setDeletingAll(true);
    try {
      const count = await deleteAllMasterLocations(locations);
      setConfirmDeleteAll(false);
      notifySuccess(
        'Semua Lokasi Dihapus',
        `Sebanyak ${count} titik lokasi master berhasil dihapus dari database.`,
      );
    } catch (err) {
      notifyError(
        'Gagal Menghapus Semua Lokasi',
        err instanceof Error ? err.message : 'Terjadi kendala saat menghapus data lokasi.',
      );
    } finally {
      setDeletingAll(false);
    }
  };

  const categoryOptions = LOCATION_CATEGORY_LIST.map((cat) => ({
    value: cat,
    label: cat,
  }));

  return (
    <div className="space-y-6">
      {/* Header Panel */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
              <MapPin className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Pengaturan Master Data
                </span>
                <span aria-hidden="true">/</span>
                <span className="font-mono tabular-nums">
                  {locations.length} Lokasi Terdaftar
                </span>
                {!allowCrud && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-amber-700 dark:text-amber-300">
                      Mode Baca-Saja (CRUD Dinonaktifkan)
                    </span>
                  </>
                )}
              </div>
              <h2 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white">
                Master Lokasi Tujuan Mutasi &amp; Distribusi Barang (CRUD)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Kelola daftar lengkap lokasi tujuan, gedung, penanggung jawab (PIC), kontak, akses keamanan, dan kapasitas ruangan untuk form mutasi barang.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenMovementView && (
              <button
                type="button"
                onClick={onOpenMovementView}
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                <Building2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Buka Pergerakan Barang</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => exportLocationsToCSV(filteredLocations)}
              className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Ekspor CSV</span>
            </button>

            {effectiveCanCreate && (
              <button
                type="button"
                onClick={() => {
                  setModalEditingLoc(null);
                  setModalOpenAdd(true);
                  setModalOpen(true);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Lokasi</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* KPI Strip (Flat 4-Column Divided Grid) */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-2xl border border-slate-200/90 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Titik Lokasi
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {stats.total}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Status Aktif / Siaga
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {stats.activeCount}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Kategori Terpakai
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {stats.categoryCount}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Gedung / Fasilitas
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {stats.buildingCount}
          </div>
        </div>
      </div>

      {/* Main CRUD Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        {/* Filter Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kode lokasi, nama tujuan, gedung, PIC..."
                className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="w-full sm:w-60">
              <PortalMultiSelectMenu
                ariaLabel="Filter kategori lokasi"
                headerLabel="Kategori Lokasi"
                allLabel="Semua Kategori"
                leadingIcon={Building}
                fullWidth
                values={categoryFilter}
                onChange={setCategoryFilter}
                options={categoryOptions}
              />
            </div>

            {(searchQuery.trim() !== '' || categoryFilter.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter([]);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Filter</span>
              </button>
            )}
          </div>

          {(effectiveCanCreate || effectiveCanDelete) && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {effectiveCanDelete && locations.length > 0 && (
                <>
                  {!confirmDeleteAll ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAll(true)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-3 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                      <span>Hapus Semua Data</span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs dark:border-red-800 dark:bg-red-950/50">
                      <span className="font-medium text-red-900 dark:text-red-200">
                        Hapus {locations.length} lokasi?
                      </span>
                      <button
                        type="button"
                        disabled={deletingAll}
                        onClick={() => void handleDeleteAll()}
                        className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                      >
                        {deletingAll ? 'Menghapus...' : 'Ya, Hapus Semua'}
                      </button>
                      <button
                        type="button"
                        disabled={deletingAll}
                        onClick={() => setConfirmDeleteAll(false)}
                        className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  )}
                </>
              )}

              {effectiveCanCreate && (
                <>
                  {!confirmRestore ? (
                    <button
                      type="button"
                      onClick={() => setConfirmRestore(true)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Muat Default</span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs dark:border-emerald-800 dark:bg-emerald-950/50">
                      <span className="font-medium text-emerald-900 dark:text-emerald-200">
                        Pulihkan lokasi standar?
                      </span>
                      <button
                        type="button"
                        disabled={restoring}
                        onClick={() => void handleRestoreDefaults()}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                      >
                        {restoring ? 'Memuat...' : 'Ya, Pulihkan'}
                      </button>
                      <button
                        type="button"
                        disabled={restoring}
                        onClick={() => setConfirmRestore(false)}
                        className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Table */}
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Memuat data master lokasi dari Firestore...
          </div>
        ) : filteredLocations.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center px-4">
            <Building2 className="h-9 w-9 text-slate-300 dark:text-slate-600" />
            <h3 className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
              Tidak ada lokasi yang cocok
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Ubah kata kunci pencarian, reset filter, atau tambahkan lokasi baru.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 font-bold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    Kode
                  </th>
                  <th scope="col" className="px-4 py-3 min-w-[220px]">
                    Nama Lokasi &amp; Deskripsi
                  </th>
                  <th scope="col" className="px-3.5 py-3 min-w-[150px]">
                    Kategori &amp; Status
                  </th>
                  <th scope="col" className="px-3.5 py-3 min-w-[170px]">
                    Gedung &amp; Lantai/Zona
                  </th>
                  <th scope="col" className="px-3.5 py-3 min-w-[170px]">
                    Penanggung Jawab (PIC)
                  </th>
                  <th scope="col" className="px-3.5 py-3 min-w-[150px]">
                    Akses &amp; Kapasitas
                  </th>
                  {(effectiveCanEdit || effectiveCanDelete) && (
                    <th scope="col" className="px-4 py-3 text-right min-w-[130px]">
                      Aksi
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredLocations.map((loc) => {
                  const isConfirming = confirmDeleteId === loc.id;
                  const isDeleting = deletingId === loc.id;
                  return (
                    <tr
                      key={loc.id}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px] font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {loc.kode}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {loc.nama}
                        </div>
                        <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                          {loc.deskripsi}
                        </div>
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {loc.kategori}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {loc.status}
                        </div>
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {loc.gedung}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {loc.lantaiZona}
                        </div>
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200">
                          <User className="h-3 w-3 shrink-0 text-slate-400" />
                          <span>{loc.pic}</span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <Phone className="h-3 w-3 shrink-0 text-slate-400" />
                          <span className="font-mono">{loc.kontak}</span>
                        </div>
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="flex items-center gap-1 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                          <Shield className="h-3 w-3 shrink-0 text-slate-400" />
                          <span>{loc.akses}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {loc.kapasitas}
                        </div>
                      </td>
                      {(effectiveCanEdit || effectiveCanDelete) && (
                        <td className="px-4 py-3 text-right">
                          {isConfirming ? (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => void handleDelete(loc)}
                                className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                              >
                                {isDeleting ? '...' : 'Ya, Hapus'}
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {effectiveCanEdit && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setModalEditingLoc(loc);
                                    setModalOpenAdd(false);
                                    setModalOpen(true);
                                  }}
                                  title="Edit lokasi ini"
                                  className="inline-flex min-h-[30px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 text-slate-600 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {effectiveCanDelete && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(loc.id)}
                                  title="Hapus lokasi ini"
                                  className="inline-flex min-h-[30px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 text-red-600 hover:border-red-300 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800 dark:text-red-400 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Create / Update */}
      <QuickLocationTableModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setModalEditingLoc(null);
          setModalOpenAdd(false);
        }}
        locations={locations}
        selectedLocationName=""
        onSelectLocation={() => {}}
        ownerId={ownerId}
        canCreate={effectiveCanCreate}
        canEdit={effectiveCanEdit}
        canDelete={effectiveCanDelete}
        selectionEnabled={false}
        initialEditingLocation={modalEditingLoc}
        initialOpenAddForm={modalOpenAdd}
        notifySuccess={notifySuccess}
        notifyError={notifyError}
      />
    </div>
  );
};
