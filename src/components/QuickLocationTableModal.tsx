import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  MapPin,
  Search,
  X,
  Check,
  Building,
  Building2,
  User,
  Phone,
  Shield,
  Plus,
  Download,
  CheckCircle2,
  Trash2,
  RotateCcw,
  Pencil,
  RefreshCw,
} from 'lucide-react';
import {
  LOCATION_CATEGORY_LIST,
  LOCATION_STATUS_LIST,
  type LocationRecord,
  type LocationStatus,
  exportLocationsToCSV,
} from '../utils/locationCatalog';
import {
  createMasterLocation,
  updateMasterLocation,
  deleteMasterLocation,
  seedDefaultMasterLocations,
} from '../lib/firebase';
import { CustomSelectMenu } from './MovementSelectMenu';

interface QuickLocationTableModalProps {
  isOpen: boolean;
  onClose: () => void;
  locations: LocationRecord[];
  selectedLocationName: string;
  onSelectLocation: (loc: LocationRecord, autoFillPic: boolean) => void;
  ownerId: string;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  initialEditingLocation?: LocationRecord | null;
  initialOpenAddForm?: boolean;
  selectionEnabled?: boolean;
  notifySuccess?: (title: string, message: string) => void;
  notifyError?: (title: string, message: string) => void;
}

const CATEGORY_FILTER_OPTIONS = ['Semua', ...LOCATION_CATEGORY_LIST];

export const QuickLocationTableModal: React.FC<QuickLocationTableModalProps> = ({
  isOpen,
  onClose,
  locations,
  selectedLocationName,
  onSelectLocation,
  ownerId,
  canCreate,
  canEdit,
  canDelete,
  initialEditingLocation = null,
  initialOpenAddForm = false,
  selectionEnabled = true,
  notifySuccess,
  notifyError,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [autoFillPic, setAutoFillPic] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingLocation, setEditingLocation] = useState<LocationRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmRestoreDefaults, setConfirmRestoreDefaults] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  // Form fields (used for both Create and Update)
  const [formKode, setFormKode] = useState('');
  const [formNama, setFormNama] = useState('');
  const [formKategori, setFormKategori] = useState<string>('Gudang & Logistik');
  const [formGedung, setFormGedung] = useState('');
  const [formLantaiZona, setFormLantaiZona] = useState('');
  const [formPic, setFormPic] = useState('');
  const [formKontak, setFormKontak] = useState('');
  const [formAkses, setFormAkses] = useState('Akses Bebas Staf');
  const [formKapasitas, setFormKapasitas] = useState('');
  const [formStatus, setFormStatus] = useState<LocationStatus>('Aktif / Siaga');
  const [formDeskripsi, setFormDeskripsi] = useState('');
  const [formError, setFormError] = useState('');

  const resetFormFields = () => {
    setFormKode('');
    setFormNama('');
    setFormKategori('Gudang & Logistik');
    setFormGedung('');
    setFormLantaiZona('');
    setFormPic('');
    setFormKontak('');
    setFormAkses('Akses Bebas Staf');
    setFormKapasitas('');
    setFormStatus('Aktif / Siaga');
    setFormDeskripsi('');
    setFormError('');
    setEditingLocation(null);
  };

  const populateFormForEdit = (loc: LocationRecord) => {
    setEditingLocation(loc);
    setFormKode(loc.kode);
    setFormNama(loc.nama);
    setFormKategori(loc.kategori || 'Gudang & Logistik');
    setFormGedung(loc.gedung);
    setFormLantaiZona(loc.lantaiZona);
    setFormPic(loc.pic);
    setFormKontak(loc.kontak);
    setFormAkses(loc.akses || 'Akses Bebas Staf');
    setFormKapasitas(loc.kapasitas);
    setFormStatus(loc.status || 'Aktif / Siaga');
    setFormDeskripsi(loc.deskripsi);
    setFormError('');
    setShowForm(true);
  };

  useEffect(() => {
    if (!isOpen) return;
    setFormError('');
    setConfirmDeleteId(null);
    setConfirmRestoreDefaults(false);

    if (initialEditingLocation) {
      populateFormForEdit(initialEditingLocation);
    } else if (initialOpenAddForm && canCreate) {
      resetFormFields();
      setShowForm(true);
    } else {
      resetFormFields();
      setShowForm(false);
    }
  }, [isOpen, initialEditingLocation, initialOpenAddForm, canCreate]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving && !deletingId && !restoring) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, saving, deletingId, restoring]);

  const filteredLocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return locations.filter((loc) => {
      const matchCat =
        selectedCategories.length === 0 || selectedCategories.includes(loc.kategori);
      if (!matchCat) return false;

      if (!q) return true;
      return (
        loc.kode.toLowerCase().includes(q) ||
        loc.nama.toLowerCase().includes(q) ||
        loc.gedung.toLowerCase().includes(q) ||
        loc.lantaiZona.toLowerCase().includes(q) ||
        loc.pic.toLowerCase().includes(q) ||
        loc.kontak.toLowerCase().includes(q) ||
        loc.kategori.toLowerCase().includes(q) ||
        loc.akses.toLowerCase().includes(q) ||
        loc.kapasitas.toLowerCase().includes(q) ||
        loc.status.toLowerCase().includes(q) ||
        loc.deskripsi.toLowerCase().includes(q)
      );
    });
  }, [locations, searchQuery, selectedCategories]);

  const handleSelect = (loc: LocationRecord) => {
    onSelectLocation(loc, autoFillPic);
    onClose();
  };

  const handleOpenAdd = () => {
    if (showForm && !editingLocation) {
      setShowForm(false);
      resetFormFields();
      return;
    }
    resetFormFields();
    setShowForm(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formKode.trim() || !formNama.trim() || !formGedung.trim()) {
      setFormError('Kode lokasi, nama lokasi, dan gedung/fasilitas wajib diisi.');
      return;
    }
    if (!ownerId) {
      setFormError('Sesi pengguna tidak ditemukan. Silakan muat ulang aplikasi.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const payload = {
        kode: formKode.trim().toUpperCase(),
        nama: formNama.trim(),
        kategori: formKategori,
        gedung: formGedung.trim(),
        lantaiZona: formLantaiZona.trim() || 'Lantai 1',
        pic: formPic.trim() || 'Staf Operasional',
        kontak: formKontak.trim() || 'Ext. Umum',
        akses: formAkses.trim() || 'Akses Bebas Staf',
        kapasitas: formKapasitas.trim() || 'Kapasitas Normal',
        status: formStatus,
        deskripsi:
          formDeskripsi.trim() ||
          `Titik lokasi ${formNama.trim()} di ${formGedung.trim()}.`,
        urutan: editingLocation?.urutan ?? locations.length + 1,
      };

      if (editingLocation) {
        await updateMasterLocation(editingLocation, payload);
        notifySuccess?.(
          'Lokasi Diperbarui',
          `Data lokasi "${payload.nama}" (${payload.kode}) berhasil diperbarui.`,
        );
      } else {
        await createMasterLocation(ownerId, payload);
        notifySuccess?.(
          'Lokasi Ditambahkan',
          `Lokasi baru "${payload.nama}" (${payload.kode}) berhasil disimpan ke database.`,
        );
      }

      setShowForm(false);
      resetFormFields();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan data lokasi ke database.';
      setFormError(msg);
      notifyError?.('Gagal Menyimpan Lokasi', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLocation = async (e: React.MouseEvent, loc: LocationRecord) => {
    e.stopPropagation();
    setDeletingId(loc.id);
    try {
      await deleteMasterLocation(loc.id);
      setConfirmDeleteId(null);
      if (editingLocation?.id === loc.id) {
        setShowForm(false);
        resetFormFields();
      }
      notifySuccess?.(
        'Lokasi Dihapus',
        `Lokasi "${loc.nama}" (${loc.kode}) telah dihapus dari tabel master.`,
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghapus data lokasi.';
      notifyError?.('Gagal Menghapus Lokasi', msg);
    } finally {
      setDeletingId(null);
    }
  };

  const handleRestoreDefaults = async () => {
    if (!ownerId) return;
    setRestoring(true);
    try {
      const count = await seedDefaultMasterLocations(ownerId, locations);
      setConfirmRestoreDefaults(false);
      if (count > 0) {
        notifySuccess?.(
          'Lokasi Default Dipulihkan',
          `${count} lokasi standar berhasil ditambahkan kembali.`,
        );
      } else {
        notifySuccess?.(
          'Sudah Lengkap',
          'Seluruh lokasi default sistem sudah tersedia pada tabel.',
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memulihkan lokasi default.';
      notifyError?.('Gagal Memulihkan', msg);
    } finally {
      setRestoring(false);
    }
  };

  if (!isOpen) return null;

  const modalNode = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/70 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-location-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 bg-slate-50/90 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/60 sm:px-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  Master Lokasi
                </span>
                <span aria-hidden="true">/</span>
                <span className="font-mono tabular-nums">
                  {locations.length} Lokasi Terdaftar
                </span>
              </div>
              <h2
                id="quick-location-modal-title"
                className="mt-0.5 text-base font-bold text-slate-900 dark:text-white sm:text-lg"
              >
                {selectionEnabled
                  ? 'Kelola & Pilih Lokasi Tujuan Mutasi'
                  : 'Kelola Data Master Lokasi Tujuan'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
            aria-label="Tutup Modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Toolbar & Filters & Form Area */}
        <div
          className={`shrink-0 space-y-4 p-4 sm:p-6 ${
            showForm
              ? 'max-h-[54dvh] overflow-y-auto border-b border-slate-200 dark:border-slate-800'
              : 'border-b border-slate-200/80 dark:border-slate-800/80'
          }`}
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Search Input */}
            <div className="relative flex-1 lg:max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kode (LOK-...), nama ruangan, gedung, PIC, kontak..."
                className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-4 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2">
              {selectionEnabled && (
                <label className="flex cursor-pointer select-none items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={autoFillPic}
                    onChange={(e) => setAutoFillPic(e.target.checked)}
                    className="h-4 w-4 rounded-sm border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Auto-isi Penerima dengan PIC Lokasi</span>
                </label>
              )}

              {canCreate && (
                <button
                  type="button"
                  onClick={handleOpenAdd}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                    showForm && !editingLocation
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>
                    {showForm && !editingLocation ? 'Tutup Form' : 'Tambah Lokasi'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => exportLocationsToCSV(filteredLocations)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                title="Unduh data tabel lokasi dalam format CSV"
              >
                <Download className="h-3.5 w-3.5 text-emerald-600" />
                <span>Ekspor CSV</span>
              </button>
            </div>
          </div>

          {/* Category Filter Segmented Strip (Multi-select) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs">
            <span className="mr-1 shrink-0 font-medium text-slate-400">Kategori:</span>
            {CATEGORY_FILTER_OPTIONS.map((cat) => {
              const isAll = cat === 'Semua';
              const isSelected = isAll
                ? selectedCategories.length === 0
                : selectedCategories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    if (isAll) {
                      setSelectedCategories([]);
                    } else {
                      setSelectedCategories((prev) =>
                        prev.includes(cat)
                          ? prev.filter((c) => c !== cat)
                          : [...prev, cat],
                      );
                    }
                  }}
                  className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 text-white dark:bg-emerald-600 dark:text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                  }`}
                >
                  {!isAll && (
                    <span
                      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                        isSelected
                          ? 'border-white/80 bg-white text-slate-900 dark:text-emerald-700'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {isSelected && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                    </span>
                  )}
                  <span>{cat}</span>
                </button>
              );
            })}
          </div>

          {/* Form Create / Update Lokasi (Collapsible) */}
          {showForm && (
            <form
              onSubmit={handleSubmitForm}
              className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-xs dark:border-emerald-900/60 dark:bg-emerald-950/20"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                  {editingLocation ? (
                    <>
                      <Pencil className="h-4 w-4 text-amber-600" />
                      <span>Edit Lokasi: {editingLocation.nama}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4 text-emerald-600" />
                      <span>Tambah Master Lokasi Tujuan Baru</span>
                    </>
                  )}
                </h4>
                <span className="text-[11px] text-slate-500">
                  Tersimpan real-time di database Firestore
                </span>
              </div>

              {formError && (
                <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Kode Lokasi <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={formKode}
                    onChange={(e) => setFormKode(e.target.value)}
                    placeholder="Contoh: LOK-CAB-01"
                    className="min-h-[36px] w-full rounded-md border border-slate-300 bg-white px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    required
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Nama Lokasi Tujuan <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={formNama}
                    onChange={(e) => setFormNama(e.target.value)}
                    placeholder="Contoh: Cabang Pembantu Balikpapan"
                    className="min-h-[36px] w-full rounded-md border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Kategori Lokasi
                  </label>
                  <CustomSelectMenu
                    value={formKategori}
                    onChange={setFormKategori}
                    fullWidth
                    ariaLabel="Kategori Lokasi"
                    options={LOCATION_CATEGORY_LIST.map((cat) => ({
                      value: cat,
                      label: cat,
                    }))}
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Gedung / Fasilitas <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={formGedung}
                    onChange={(e) => setFormGedung(e.target.value)}
                    placeholder="Contoh: Gedung Office Sentral"
                    className="min-h-[36px] w-full rounded-md border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Lantai / Zona
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={formLantaiZona}
                    onChange={(e) => setFormLantaiZona(e.target.value)}
                    placeholder="Contoh: Lantai 2 - Zona Barat"
                    className="min-h-[36px] w-full rounded-md border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Penanggung Jawab (PIC)
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={formPic}
                    onChange={(e) => setFormPic(e.target.value)}
                    placeholder="Contoh: Hendra Saputra (Spv Ops)"
                    className="min-h-[36px] w-full rounded-md border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Kontak / Ekstensi
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={formKontak}
                    onChange={(e) => setFormKontak(e.target.value)}
                    placeholder="Contoh: Ext. 210 / 0812-3344-5566"
                    className="min-h-[36px] w-full rounded-md border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Tingkat Akses / Keamanan
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={formAkses}
                    onChange={(e) => setFormAkses(e.target.value)}
                    placeholder="Contoh: Area Terbatas (Kartu RFID)"
                    className="min-h-[36px] w-full rounded-md border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Kapasitas Ruangan
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={formKapasitas}
                    onChange={(e) => setFormKapasitas(e.target.value)}
                    placeholder="Contoh: Kapasitas 50 Unit"
                    className="min-h-[36px] w-full rounded-md border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Status Kesiapan
                  </label>
                  <CustomSelectMenu
                    value={formStatus}
                    onChange={(val) => setFormStatus(val as LocationStatus)}
                    fullWidth
                    ariaLabel="Status Kesiapan"
                    options={LOCATION_STATUS_LIST.map((st) => ({
                      value: st,
                      label: st,
                    }))}
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Deskripsi Fungsi Lokasi
                  </label>
                  <input
                    type="text"
                    maxLength={400}
                    value={formDeskripsi}
                    onChange={(e) => setFormDeskripsi(e.target.value)}
                    placeholder="Keterangan singkat lokasi..."
                    className="min-h-[36px] w-full rounded-md border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div className="mt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setShowForm(false);
                    resetFormFields();
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {saving && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {editingLocation
                      ? saving
                        ? 'Menyimpan...'
                        : 'Simpan Perubahan'
                      : saving
                        ? 'Menyimpan...'
                        : 'Simpan Lokasi Baru'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Currently Selected Location Banner (if any) */}
        {selectedLocationName && (
          <div className="flex items-center justify-between border-b border-emerald-100 bg-emerald-50/70 px-5 py-2 text-xs dark:border-emerald-950 dark:bg-emerald-950/30 sm:px-6">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span className="text-slate-600 dark:text-slate-300">
                Lokasi yang sedang dipilih di formulir:
              </span>
              <strong className="font-semibold text-emerald-800 dark:text-emerald-300">
                {selectedLocationName}
              </strong>
            </div>
            <span className="hidden text-[11px] text-emerald-700 dark:text-emerald-400 sm:inline">
              Klik baris lokasi untuk memilih tujuan mutasi
            </span>
          </div>
        )}

        {/* Table Content Area */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {filteredLocations.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Building2 className="h-10 w-10 text-slate-300 dark:text-slate-600" />
              <h3 className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
                Tidak ada data lokasi yang sesuai
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Coba ubah kata kunci pencarian atau tambah data lokasi baru.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategories([]);
                }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Pencarian</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-bold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                    <th scope="col" className="px-3.5 py-3 whitespace-nowrap">
                      Kode Lokasi
                    </th>
                    <th scope="col" className="px-4 py-3 min-w-[220px]">
                      Nama Lokasi Tujuan
                    </th>
                    <th scope="col" className="px-3.5 py-3 min-w-[140px]">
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
                    <th scope="col" className="px-4 py-3 text-right min-w-[190px]">
                      Aksi &amp; CRUD
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredLocations.map((loc) => {
                    const isSelected =
                      selectedLocationName.trim().toLowerCase() ===
                        loc.nama.trim().toLowerCase() ||
                      selectedLocationName.trim().toLowerCase() ===
                        loc.kode.trim().toLowerCase();
                    const isDeletingThis = deletingId === loc.id;

                    return (
                      <tr
                        key={loc.id}
                        onClick={selectionEnabled ? () => handleSelect(loc) : undefined}
                        className={`transition-colors ${
                          selectionEnabled ? 'cursor-pointer ' : ''
                        }${
                          selectionEnabled && isSelected
                            ? 'bg-emerald-50/80 font-medium dark:bg-emerald-950/40'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        {/* Kode */}
                        <td className="px-3.5 py-3 whitespace-nowrap font-mono text-[11px] font-bold tabular-nums text-slate-800 dark:text-slate-200">
                          {loc.kode}
                        </td>

                        {/* Nama & Deskripsi */}
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {loc.nama}
                          </div>
                          <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                            {loc.deskripsi}
                          </div>
                        </td>

                        {/* Kategori & Status */}
                        <td className="px-3.5 py-3">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {loc.kategori}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {loc.status}
                          </div>
                        </td>

                        {/* Gedung & Lantai */}
                        <td className="px-3.5 py-3">
                          <div className="flex items-start gap-1.5">
                            <Building className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <div>
                              <div className="font-semibold text-slate-800 dark:text-slate-200">
                                {loc.gedung}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {loc.lantaiZona}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* PIC & Kontak */}
                        <td className="px-3.5 py-3">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200">
                              <User className="h-3 w-3 shrink-0 text-slate-400" />
                              <span>{loc.pic}</span>
                            </div>
                            <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                              <Phone className="h-3 w-3 shrink-0 text-slate-400" />
                              <span className="font-mono">{loc.kontak}</span>
                            </div>
                          </div>
                        </td>

                        {/* Akses & Kapasitas */}
                        <td className="px-3.5 py-3">
                          <div className="flex items-center gap-1 text-[11px] text-slate-700 dark:text-slate-300">
                            <Shield className="h-3 w-3 shrink-0 text-slate-400" />
                            <span>{loc.akses}</span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {loc.kapasitas}
                          </div>
                        </td>

                        {/* Aksi & CRUD */}
                        <td
                          className="px-4 py-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {confirmDeleteId === loc.id ? (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={isDeletingThis}
                                onClick={(e) => handleDeleteLocation(e, loc)}
                                className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700 disabled:opacity-50"
                              >
                                {isDeletingThis ? 'Menghapus...' : 'Ya, Hapus'}
                              </button>
                              <button
                                type="button"
                                disabled={isDeletingThis}
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => populateFormForEdit(loc)}
                                  title="Edit lokasi ini"
                                  className="inline-flex min-h-[30px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-slate-600 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}

                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(loc.id)}
                                  title="Hapus lokasi ini"
                                  className="inline-flex min-h-[30px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-slate-500 hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}

                              {selectionEnabled && (
                                <button
                                  type="button"
                                  onClick={() => handleSelect(loc)}
                                  className={`inline-flex min-h-[30px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold shadow-xs transition-colors ${
                                    isSelected
                                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                      : 'border border-slate-300 bg-white text-slate-700 hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                                  }`}
                                >
                                  {isSelected ? (
                                    <>
                                      <Check className="h-3.5 w-3.5" />
                                      <span>Terpilih</span>
                                    </>
                                  ) : (
                                    <>
                                      <MapPin className="h-3.5 w-3.5" />
                                      <span>Pilih</span>
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/90 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-800/60 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Menampilkan <strong>{filteredLocations.length}</strong> dari{' '}
              <strong>{locations.length}</strong> lokasi master
            </span>
            {canCreate && (
              <>
                <span aria-hidden="true">·</span>
                {!confirmRestoreDefaults ? (
                  <button
                    type="button"
                    onClick={() => setConfirmRestoreDefaults(true)}
                    className="text-[11px] font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    Pulihkan Lokasi Default Sistem
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-2 text-[11px]">
                    <span className="text-slate-700 dark:text-slate-300">
                      Tambahkan lokasi standar yang hilang?
                    </span>
                    <button
                      type="button"
                      disabled={restoring}
                      onClick={handleRestoreDefaults}
                      className="rounded bg-emerald-600 px-2 py-0.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {restoring ? 'Memulihkan...' : 'Ya, Pulihkan'}
                    </button>
                    <button
                      type="button"
                      disabled={restoring}
                      onClick={() => setConfirmRestoreDefaults(false)}
                      className="rounded bg-slate-200 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                    >
                      Batal
                    </button>
                  </span>
                )}
              </>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalNode, document.body)
    : modalNode;
};
