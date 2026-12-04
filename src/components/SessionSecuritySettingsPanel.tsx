import { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Monitor,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Tablet,
} from 'lucide-react';
import {
  clampIdleTimeoutMinutes,
  DEFAULT_SESSION_SECURITY_CONFIG,
  MAX_IDLE_TIMEOUT_MINUTES,
  MIN_IDLE_TIMEOUT_MINUTES,
  normalizeSessionSecurityConfig,
  type SessionSecurityConfig,
} from '../utils/sessionSecurityConfig';

interface SessionSecuritySettingsPanelProps {
  config: SessionSecurityConfig;
  loading?: boolean;
  currentDeviceFormFactor: 'mobile' | 'tablet' | 'desktop';
  onSave: (next: SessionSecurityConfig) => Promise<void>;
}

const TIMEOUT_PRESET_MINUTES = [1, 3, 5, 10, 15, 30, 60] as const;

export function SessionSecuritySettingsPanel({
  config,
  loading = false,
  currentDeviceFormFactor,
  onSave,
}: SessionSecuritySettingsPanelProps) {
  const normalizedSaved = useMemo(
    () => normalizeSessionSecurityConfig(config),
    [config],
  );
  const [draft, setDraft] = useState<SessionSecurityConfig>(normalizedSaved);
  const [minutesInput, setMinutesInput] = useState<string>(
    String(normalizedSaved.idleTimeoutMinutes),
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(normalizedSaved);
    setMinutesInput(String(normalizedSaved.idleTimeoutMinutes));
  }, [normalizedSaved]);

  const hasChanges =
    JSON.stringify(draft) !== JSON.stringify(normalizedSaved);

  const isAppliedOnCurrentDevice =
    draft.autoLogoutEnabled &&
    ((currentDeviceFormFactor === 'mobile' && draft.applyOnMobile) ||
      (currentDeviceFormFactor === 'tablet' && draft.applyOnTablet) ||
      (currentDeviceFormFactor === 'desktop' && draft.applyOnDesktop));

  const currentDeviceLabel =
    currentDeviceFormFactor === 'mobile'
      ? 'Mobile (< 768px)'
      : currentDeviceFormFactor === 'tablet'
        ? 'Tablet / Layar Sentuh'
        : 'Desktop (Mouse & Keyboard)';

  const handleMinutesChange = (rawValue: string) => {
    setMinutesInput(rawValue);
    if (rawValue.trim() === '') return;
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) return;
    setDraft((prev) => ({
      ...prev,
      idleTimeoutMinutes: clampIdleTimeoutMinutes(parsed),
    }));
  };

  const handleMinutesBlur = () => {
    const clamped = clampIdleTimeoutMinutes(
      minutesInput.trim() === '' ? draft.idleTimeoutMinutes : minutesInput,
    );
    setDraft((prev) => ({ ...prev, idleTimeoutMinutes: clamped }));
    setMinutesInput(String(clamped));
  };

  const handleSave = async () => {
    const clamped = clampIdleTimeoutMinutes(
      minutesInput.trim() === '' ? draft.idleTimeoutMinutes : minutesInput,
    );
    const nextConfig = normalizeSessionSecurityConfig({
      ...draft,
      idleTimeoutMinutes: clamped,
    });
    setDraft(nextConfig);
    setMinutesInput(String(clamped));
    setSaving(true);
    try {
      await onSave(nextConfig);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200/90 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 @[820px]/main:flex-row @[820px]/main:items-center @[820px]/main:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Otoritas Eksklusif Admin Utama</span>
              <span aria-hidden="true">·</span>
              <span>Sinkronisasi Global Firestore</span>
              {hasChanges && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-blue-600 dark:text-sky-400">
                    Perubahan belum disimpan
                  </span>
                </>
              )}
            </div>
            <h2 className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-white">
              Logout Otomatis Saat Tidak Ada Aktivitas
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
              Kelola batas durasi inaktivitas (dalam menit) sebelum aplikasi melakukan logout otomatis pada perangkat pengguna (mobile, tablet, dan desktop). Pengaturan ini tersimpan di Firestore dan berlaku secara global.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setDraft(DEFAULT_SESSION_SECURITY_CONFIG);
                setMinutesInput(
                  String(DEFAULT_SESSION_SECURITY_CONFIG.idleTimeoutMinutes),
                );
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Default (5 Menit)</span>
            </button>
            <button
              type="button"
              disabled={saving || loading || !hasChanges}
              onClick={() => void handleSave()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 @[920px]/main:grid-cols-12">
        {/* Konfigurasi Utama */}
        <div className="@[920px]/main:col-span-8 space-y-6">
          <div className="rounded-xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-5">
            <label className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 cursor-pointer dark:border-slate-800 dark:bg-slate-800/50">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Aktifkan Logout Otomatis Saat Tidak Aktif
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Jika diaktifkan, sesi pengguna akan otomatis keluar apabila tidak ada sentuhan, ketikan, klik, atau guliran halaman selama durasi yang ditentukan.
                </p>
              </div>
              <input
                type="checkbox"
                checked={draft.autoLogoutEnabled}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    autoLogoutEnabled: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600 rounded cursor-pointer"
              />
            </label>

            {/* Pengaturan Durasi Waktu */}
            <div
              className={`space-y-4 transition-opacity ${
                draft.autoLogoutEnabled ? 'opacity-100' : 'opacity-50 pointer-events-none'
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <label
                    htmlFor="idle-timeout-minutes-input"
                    className="block text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    Durasi Batas Tidak Aktif (Menit)
                  </label>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Pilih preset cepat atau masukkan angka antara {MIN_IDLE_TIMEOUT_MINUTES} hingga {MAX_IDLE_TIMEOUT_MINUTES} menit.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="relative">
                    <Clock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      id="idle-timeout-minutes-input"
                      type="number"
                      min={MIN_IDLE_TIMEOUT_MINUTES}
                      max={MAX_IDLE_TIMEOUT_MINUTES}
                      step={1}
                      value={minutesInput}
                      onChange={(e) => handleMinutesChange(e.target.value)}
                      onBlur={handleMinutesBlur}
                      className="w-28 rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    menit
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {TIMEOUT_PRESET_MINUTES.map((preset) => {
                  const active = draft.idleTimeoutMinutes === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setDraft((prev) => ({
                          ...prev,
                          idleTimeoutMinutes: preset,
                        }));
                        setMinutesInput(String(preset));
                      }}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-sky-500 dark:bg-blue-950/60 dark:text-sky-300'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {preset} Menit{preset === 5 ? ' (Standar)' : ''}
                    </button>
                  );
                })}
              </div>

              {/* Cakupan Tampilan Perangkat */}
              <div className="border-t border-slate-100 pt-4 dark:border-slate-800 space-y-2.5">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Berlaku pada Tampilan Perangkat
                </p>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs cursor-pointer hover:bg-slate-50/60 dark:border-slate-800 dark:hover:bg-slate-800/40">
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Smartphone className="h-4 w-4 shrink-0 text-blue-600 dark:text-sky-400" />
                    <span className="min-w-0">
                      <span className="block font-semibold text-slate-800 dark:text-slate-100">
                        Tampilan Mobile (&lt; 768px)
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Otomatis logout saat ponsel tidak digunakan selama {draft.idleTimeoutMinutes} menit.
                      </span>
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.applyOnMobile}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        applyOnMobile: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 shrink-0 accent-blue-600 rounded cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs cursor-pointer hover:bg-slate-50/60 dark:border-slate-800 dark:hover:bg-slate-800/40">
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Tablet className="h-4 w-4 shrink-0 text-blue-600 dark:text-sky-400" />
                    <span className="min-w-0">
                      <span className="block font-semibold text-slate-800 dark:text-slate-100">
                        Tampilan Tablet (768px – 1149px / Layar Sentuh)
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Otomatis logout saat tablet tidak digunakan selama {draft.idleTimeoutMinutes} menit.
                      </span>
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.applyOnTablet}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        applyOnTablet: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 shrink-0 accent-blue-600 rounded cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs cursor-pointer hover:bg-slate-50/60 dark:border-slate-800 dark:hover:bg-slate-800/40">
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Monitor className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                    <span className="min-w-0">
                      <span className="block font-semibold text-slate-800 dark:text-slate-100">
                        Tampilan Desktop (&ge; 1150px dengan Mouse)
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Opsional: aktifkan juga logout otomatis pada komputer desktop.
                      </span>
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.applyOnDesktop}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        applyOnDesktop: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 shrink-0 accent-blue-600 rounded cursor-pointer"
                  />
                </label>
              </div>

              <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs cursor-pointer dark:border-slate-800 dark:bg-slate-800/40">
                  <span className="min-w-0">
                    <span className="block font-semibold text-slate-800 dark:text-slate-100">
                      Tampilkan Notifikasi Peringatan 30 Detik Sebelum Logout
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      Memberi kesempatan pengguna menyentuh layar untuk memperpanjang sesi sebelum otomatis keluar.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.showCountdownWarning}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        showCountdownWarning: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 shrink-0 accent-blue-600 rounded cursor-pointer"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Ringkasan Status Aktif */}
        <div className="@[920px]/main:col-span-4 space-y-6">
          <div className="rounded-xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-sky-400">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Status Pemantauan Sesi
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Ringkasan perangkat &amp; aturan aktif
                </p>
              </div>
            </div>

            <dl className="space-y-2.5 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">
                  Perangkat Saat Ini
                </dt>
                <dd className="font-semibold text-slate-900 dark:text-white text-right">
                  {currentDeviceLabel}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">
                  Pemantauan di Perangkat Ini
                </dt>
                <dd
                  className={`font-semibold ${
                    isAppliedOnCurrentDevice
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {isAppliedOnCurrentDevice ? 'Aktif' : 'Tidak Berlaku'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">
                  Batas Tidak Aktif
                </dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {draft.idleTimeoutMinutes} menit
                </dd>
              </div>
            </dl>

            <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 p-3 text-[11px] leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
              Sistem menghitung waktu berdasarkan jam perangkat, sehingga tetap akurat meskipun layar mobile atau tablet sempat terkunci (sleep) atau berpindah aplikasi.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
