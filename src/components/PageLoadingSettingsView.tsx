import { useState, useEffect, useCallback, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Maximize2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
  Play,
  Grid,
  Zap,
  Activity,
} from 'lucide-react';
import {
  DEFAULT_PAGE_LOADING_CONFIG,
  getPageLoadingConfig,
  savePageLoadingConfig,
  type LoadingSpinnerVariant,
  type PageLoadingConfig,
} from '../utils/pageLoadingConfig';
import { MintDiskSpinner, PageLoadingScreen } from './PageLoadingScreen';
import { useNotification } from './NotificationProvider';

interface SpinnerOption {
  variant: LoadingSpinnerVariant;
  title: string;
  subtitle: string;
}

const SPINNER_OPTIONS: SpinnerOption[] = [
  {
    variant: 'arc',
    title: 'Busur Presisi (Orbital Arc)',
    subtitle: 'Cincin gradien berputar halus dengan aksen finder QR presisi tinggi.',
  },
  {
    variant: 'dots',
    title: 'Matriks Titik (Dot Matrix)',
    subtitle: '12 titik orbital kalibrasi berputar dengan densitas luminansi dinamis.',
  },
  {
    variant: 'segments',
    title: 'Segmen Radial (Radial Radar)',
    subtitle: '16 bilah radial presisi berputar layaknya dial instrumen teknis.',
  },
];

const PHASE_DURATION_PRESETS = [
  { label: 'Cepat (1.2d)', value: 1200 },
  { label: 'Standar (1.8d)', value: 1800 },
  { label: 'Tenang (2.5d)', value: 2500 },
  { label: 'Lambat (3.2d)', value: 3200 },
];

export function PageLoadingSettingsView() {
  const { notifySuccess, notifyError } = useNotification();
  const [config, setConfig] = useState<PageLoadingConfig>(getPageLoadingConfig);
  const [newPhaseText, setNewPhaseText] = useState('');
  const [previewMode, setPreviewMode] = useState<'screen' | 'inline'>('screen');
  const [showFullscreenTest, setShowFullscreenTest] = useState(false);
  const [fullscreenSecondsLeft, setFullscreenSecondsLeft] = useState(6);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Load saved config on mount or sync
  useEffect(() => {
    const handleUpdate = () => {
      setConfig(getPageLoadingConfig());
      setHasUnsavedChanges(false);
    };

    window.addEventListener('storage', handleUpdate);
    window.addEventListener('inventa_page_loading_change', handleUpdate);
    return () => {
      window.removeEventListener('storage', handleUpdate);
      window.removeEventListener('inventa_page_loading_change', handleUpdate);
    };
  }, []);

  // Countdown timer for fullscreen test modal
  useEffect(() => {
    if (!showFullscreenTest) return;
    setFullscreenSecondsLeft(6);

    const interval = window.setInterval(() => {
      setFullscreenSecondsLeft((prev) => {
        if (prev <= 1) {
          setShowFullscreenTest(false);
          return 6;
        }
        return prev - 1;
      });
    }, 1000);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowFullscreenTest(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showFullscreenTest]);

  const updateDraft = useCallback((updater: (prev: PageLoadingConfig) => PageLoadingConfig) => {
    setConfig((prev) => {
      const next = updater(prev);
      setHasUnsavedChanges(true);
      return next;
    });
  }, []);

  const handleSave = () => {
    try {
      const cleanedConfig: PageLoadingConfig = {
        ...config,
        defaultMessage: config.defaultMessage.trim() || DEFAULT_PAGE_LOADING_CONFIG.defaultMessage,
        submessage: config.submessage.trim() || DEFAULT_PAGE_LOADING_CONFIG.submessage,
        bootPhases:
          config.bootPhases.length > 0
            ? config.bootPhases
            : DEFAULT_PAGE_LOADING_CONFIG.bootPhases,
      };
      savePageLoadingConfig(cleanedConfig);
      setConfig(cleanedConfig);
      setHasUnsavedChanges(false);
      notifySuccess(
        'Pengaturan Disimpan',
        'Konfigurasi layar pemuatan (loading screen) berhasil diperbarui dan disinkronkan.',
      );
    } catch {
      notifyError('Gagal Menyimpan', 'Terjadi kendala saat menyimpan pengaturan.');
    }
  };

  const handleResetToDefault = () => {
    setConfig(DEFAULT_PAGE_LOADING_CONFIG);
    setHasUnsavedChanges(true);
    notifySuccess(
      'Reset ke Pratinjau Default',
      'Nilai formulir dikembalikan ke bawaan sistem. Klik "Simpan Perubahan" untuk menerapkan.',
    );
  };

  const handleAddPhase = (e?: FormEvent) => {
    if (e) e.preventDefault();
    const text = newPhaseText.trim();
    if (!text) return;
    updateDraft((prev) => ({
      ...prev,
      bootPhases: [...prev.bootPhases, text],
    }));
    setNewPhaseText('');
  };

  const handleDeletePhase = (index: number) => {
    if (config.bootPhases.length <= 1) {
      notifyError('Batas Minimum', 'Layar pemuatan memerlukan minimal 1 fase proses boot.');
      return;
    }
    updateDraft((prev) => ({
      ...prev,
      bootPhases: prev.bootPhases.filter((_, i) => i !== index),
    }));
  };

  const handleMovePhase = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= config.bootPhases.length) return;
    updateDraft((prev) => {
      const nextPhases = [...prev.bootPhases];
      const temp = nextPhases[index];
      nextPhases[index] = nextPhases[targetIndex];
      nextPhases[targetIndex] = temp;
      return {
        ...prev,
        bootPhases: nextPhases,
      };
    });
  };

  const handleResetPhases = () => {
    updateDraft((prev) => ({
      ...prev,
      bootPhases: [...DEFAULT_PAGE_LOADING_CONFIG.bootPhases],
    }));
    notifySuccess(
      'Fase Direset',
      'Daftar fase proses dikembalikan ke 3 tahapan standar aplikasi.',
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-xl border border-slate-200/90 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 @[760px]/main:flex-row @[760px]/main:items-center @[760px]/main:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Pengaturan Layar Pemuatan (Page Loading)
              </h2>
              {hasUnsavedChanges && (
                <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  (Ada perubahan belum disimpan)
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Kelola animasi spinner, teks pesan utama, tahapan proses pembuka sistem (boot phases), dan opsi visual layar pemuatan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetToDefault}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span>Reset Default</span>
            </button>

            <button
              type="button"
              onClick={() => setShowFullscreenTest(true)}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
            >
              <Maximize2 className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
              <span>Uji Layar Penuh</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 shadow-sm cursor-pointer whitespace-nowrap"
            >
              <Save className="h-4 w-4" />
              <span>Simpan Pengaturan</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Two-Column Content Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Form Controls */}
        <div className="space-y-6 lg:col-span-7">
          {/* Section 1: Spinner Variant */}
          <div className="rounded-xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  01. Varian Animasi Pemintal (Spinner)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Pilih gaya estetika cincin pemindai orbital yang berputar di sekitar logo QR.
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {SPINNER_OPTIONS.map((opt) => {
                const isSelected = config.spinnerVariant === opt.variant;
                return (
                  <button
                    key={opt.variant}
                    type="button"
                    onClick={() => updateDraft((prev) => ({ ...prev, spinnerVariant: opt.variant }))}
                    className={`relative flex flex-col items-center justify-between rounded-xl border p-4 text-center transition-all cursor-pointer ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600 dark:border-sky-500 dark:bg-sky-950/40 dark:ring-sky-500'
                        : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-100/60 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="mb-3 flex h-16 w-16 items-center justify-center">
                      <MintDiskSpinner
                        size="md"
                        variant={opt.variant}
                        showScanBeam={config.showScanBeam}
                      />
                    </div>
                    <div className="w-full">
                      <div className="flex items-center justify-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {opt.title}
                        </span>
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                        {opt.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 2: Messages */}
          <div className="rounded-xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              02. Pesan &amp; Subtitle Pemuatan
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Teks yang ditampilkan di bawah pemintal saat aplikasi memuat data.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="loading-default-message"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Pesan Utama (Heading)
                </label>
                <input
                  id="loading-default-message"
                  type="text"
                  value={config.defaultMessage}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, defaultMessage: e.target.value }))
                  }
                  placeholder="Memuat sistem inventaris..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                  Judul pesan berukuran sedang di bawah spinner.
                </p>
              </div>

              <div>
                <label
                  htmlFor="loading-submessage"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Sub-pesan / Tagline Statis
                </label>
                <input
                  id="loading-submessage"
                  type="text"
                  value={config.submessage}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, submessage: e.target.value }))
                  }
                  placeholder="InventaApp"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                  Ditampilkan jika rotasi status proses dinonaktifkan.
                </p>
              </div>
            </div>
          </div>

          {/* Section 3: Rotating Boot Phases */}
          <div className="rounded-xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  03. Rotasi Status Proses Boot (Boot Phases)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Langkah-langkah operasional yang bergantian tampil saat inisialisasi aplikasi.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Rotasi Aktif
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.enableRotatingPhases}
                  onClick={() =>
                    updateDraft((prev) => ({
                      ...prev,
                      enableRotatingPhases: !prev.enableRotatingPhases,
                    }))
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                    config.enableRotatingPhases
                      ? 'border-blue-600 bg-blue-600 dark:border-sky-500 dark:bg-sky-500'
                      : 'border-slate-300 bg-slate-200 dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      config.enableRotatingPhases ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            </div>

            {config.enableRotatingPhases && (
              <div className="mt-4 space-y-4">
                {/* Interval Speed Presets */}
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Durasi Pergantian Fase
                  </label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {PHASE_DURATION_PRESETS.map((preset) => {
                      const isSelected = config.phaseDurationMs === preset.value;
                      return (
                        <button
                          key={preset.value}
                          type="button"
                          onClick={() =>
                            updateDraft((prev) => ({ ...prev, phaseDurationMs: preset.value }))
                          }
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-blue-600 bg-blue-50 text-blue-900 shadow-xs dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-200'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Phase List */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Daftar Fase Proses ({config.bootPhases.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleResetPhases}
                      className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-sky-400 dark:hover:text-sky-300 cursor-pointer"
                    >
                      Reset 3 Fase Default
                    </button>
                  </div>

                  <div className="space-y-2">
                    {config.bootPhases.map((phase, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5 transition-colors dark:border-slate-700 dark:bg-slate-800/80"
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300 tabular-nums">
                          {idx + 1}
                        </span>

                        <input
                          type="text"
                          value={phase}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateDraft((prev) => {
                              const nextPhases = [...prev.bootPhases];
                              nextPhases[idx] = val;
                              return { ...prev, bootPhases: nextPhases };
                            });
                          }}
                          className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:text-white dark:focus:bg-slate-900"
                        />

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMovePhase(idx, 'up')}
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-700 dark:hover:text-slate-200 cursor-pointer"
                            title="Pindah ke atas"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === config.bootPhases.length - 1}
                            onClick={() => handleMovePhase(idx, 'down')}
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-700 dark:hover:text-slate-200 cursor-pointer"
                            title="Pindah ke bawah"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={config.bootPhases.length <= 1}
                            onClick={() => handleDeletePhase(idx)}
                            className="rounded p-1 text-rose-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-30 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 cursor-pointer"
                            title="Hapus fase"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Add Phase Input */}
                  <form onSubmit={handleAddPhase} className="flex items-center gap-2 pt-2">
                    <input
                      type="text"
                      value={newPhaseText}
                      onChange={(e) => setNewPhaseText(e.target.value)}
                      placeholder="Tambah kalimat fase baru (mis: Memverifikasi saldo stok gudang)..."
                      className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={!newPhaseText.trim()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Tambah</span>
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>

          {/* Section 4: Visual & Graphic Effects */}
          <div className="rounded-xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              04. Efek Grafis &amp; Elemen Visual
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Aktifkan atau nonaktifkan elemen dekoratif teknis pada layar pemuatan.
            </p>

            <div className="mt-4 space-y-3">
              {/* Blueprint Grid Toggle */}
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-800/80">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
                    <Grid className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Latar Kisi Cetak Biru (Blueprint Grid)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Pola garis matriks teknis halus dengan gradien memusat di latar belakang.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.showBlueprintGrid}
                  onClick={() =>
                    updateDraft((prev) => ({
                      ...prev,
                      showBlueprintGrid: !prev.showBlueprintGrid,
                    }))
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                    config.showBlueprintGrid
                      ? 'border-blue-600 bg-blue-600 dark:border-sky-500 dark:bg-sky-500'
                      : 'border-slate-300 bg-slate-200 dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      config.showBlueprintGrid ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {/* Scan Beam Toggle */}
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-800/80">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
                    <Zap className="h-4 w-4 text-emerald-500" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Laser Pemindai Optik (Scan Beam)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Sapuan garis laser horizontal beranimasi vertikal di dalam kotak pencari QR.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.showScanBeam}
                  onClick={() =>
                    updateDraft((prev) => ({
                      ...prev,
                      showScanBeam: !prev.showScanBeam,
                    }))
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                    config.showScanBeam
                      ? 'border-blue-600 bg-blue-600 dark:border-sky-500 dark:bg-sky-500'
                      : 'border-slate-300 bg-slate-200 dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      config.showScanBeam ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {/* Progress Bar Toggle */}
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-800/80">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
                    <Activity className="h-4 w-4 text-sky-500" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Bilah Kemajuan (Indeterminate Progress Rail)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Garis kemajuan horizontal bergradien di bawah teks status pemuatan.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.showProgressBar}
                  onClick={() =>
                    updateDraft((prev) => ({
                      ...prev,
                      showProgressBar: !prev.showProgressBar,
                    }))
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                    config.showProgressBar
                      ? 'border-blue-600 bg-blue-600 dark:border-sky-500 dark:bg-sky-500'
                      : 'border-slate-300 bg-slate-200 dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      config.showProgressBar ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Live Sandbox Preview */}
        <div className="space-y-4 lg:col-span-5">
          <div className="sticky top-6 space-y-4">
            <div className="rounded-xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Pratinjau Langsung (Live Sandbox)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Simulasi tampilan langsung mengikuti pengaturan di samping.
                  </p>
                </div>

                {/* Switch between Full Screen simulation and Inline card mockup */}
                <div className="flex items-center rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('screen')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      previewMode === 'screen'
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    Layar Penuh
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('inline')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      previewMode === 'inline'
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    Komponen
                  </button>
                </div>
              </div>

              {/* Preview Container Frame */}
              <div className="mt-4 overflow-hidden rounded-xl border border-slate-200/90 shadow-inner dark:border-slate-800">
                {previewMode === 'screen' ? (
                  <div className="relative h-[430px] w-full overflow-hidden bg-[#F8FAFC] dark:bg-slate-950">
                    <div className="absolute inset-0 flex items-center justify-center scale-90 sm:scale-95">
                      <PageLoadingScreen
                        variant={config.spinnerVariant}
                        message={config.defaultMessage}
                        submessage={config.submessage}
                        phasesOverride={config.bootPhases}
                        showScanBeam={config.showScanBeam}
                        showBlueprintGrid={config.showBlueprintGrid}
                        showProgressBar={config.showProgressBar}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-slate-50 dark:bg-slate-950/40">
                    <PageLoadingScreen
                      inline
                      variant={config.spinnerVariant}
                      message={config.defaultMessage}
                      submessage={config.submessage}
                      phasesOverride={config.bootPhases}
                      showScanBeam={config.showScanBeam}
                      showBlueprintGrid={config.showBlueprintGrid}
                      showProgressBar={config.showProgressBar}
                    />
                  </div>
                )}
              </div>

              {/* Sandbox info and launch full screen test */}
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Varian: </span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {config.spinnerVariant}
                  </span>
                  <span className="mx-1">·</span>
                  <span>Fase: </span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {config.enableRotatingPhases ? `${config.bootPhases.length} langkah` : 'Statis'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowFullscreenTest(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-sky-400 dark:hover:text-sky-300 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Uji Layar Penuh</span>
                </button>
              </div>
            </div>

            {/* Practical Usage Tips Card */}
            <div className="rounded-xl border border-slate-200/90 bg-white p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              <h4 className="font-display font-semibold text-slate-800 dark:text-slate-200">
                Penerapan Otomatis di Seluruh Aplikasi:
              </h4>
              <ul className="mt-2 space-y-1.5 list-disc pl-4 text-[11px] leading-relaxed">
                <li>
                  Layar pembuka utama saat inisialisasi akun &amp; otentikasi.
                </li>
                <li>
                  Layar pemuatan peralihan tabel barang dan pencarian serial.
                </li>
                <li>
                  Komponen pemuat data riwayat histori &amp; pergerakan aset.
                </li>
                <li>
                  Tersinkronisasi otomatis antar tab browser secara langsung tanpa perlu refresh.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Test Modal */}
      {showFullscreenTest && (
        <div className="fixed inset-0 z-[9999] flex flex-col bg-[#F8FAFC] dark:bg-slate-950">
          {/* Top Floating Control Bar */}
          <div className="absolute top-4 right-4 z-50 flex items-center gap-2">
            <span className="rounded-full bg-slate-900/80 px-3 py-1 text-xs font-medium text-white backdrop-blur-xs dark:bg-slate-800/80">
              Menutup otomatis dalam {fullscreenSecondsLeft}d (Tekan ESC)
            </span>
            <button
              type="button"
              onClick={() => setShowFullscreenTest(false)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-white shadow-md transition-colors hover:bg-slate-800 cursor-pointer dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
              aria-label="Tutup Pratinjau Layar Penuh"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="h-full w-full">
            <PageLoadingScreen
              variant={config.spinnerVariant}
              message={config.defaultMessage}
              submessage={config.submessage}
              phasesOverride={config.bootPhases}
              showScanBeam={config.showScanBeam}
              showBlueprintGrid={config.showBlueprintGrid}
              showProgressBar={config.showProgressBar}
            />
          </div>
        </div>
      )}
    </div>
  );
}
